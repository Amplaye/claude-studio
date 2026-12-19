// Il motore. Una sessione = un processo `claude` in ingresso/uscita streaming.
//
// Si usa la modalita' a input streaming (prompt = AsyncIterable): il processo resta
// vivo fra un turno e l'altro, ed e' l'unica in cui funzionano interrupt,
// setPermissionMode e canUseTool. Il generatore di input si sblocca a ogni messaggio
// e si chiude solo con dispose(), altrimenti il processo non morirebbe mai.
import { randomUUID } from 'node:crypto';
import { query } from '@anthropic-ai/claude-agent-sdk';
import type {
  HookInput,
  HookJSONOutput,
  Options,
  PermissionMode,
  PermissionResult,
  PermissionUpdate,
  Query,
  SDKMessage,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk';
import type { KeepwarmState, RecalledNote, SentFile, Thinking, TurnCtx, TurnModelUsage, Wire } from './protocol';
import { LOCAL_COMMANDS } from '../shared/localCommands';
import { versionOf } from './cli';
import { toChoices } from './models';

/**
 * Tutto quello che serve per chiedere il permesso. `id` e' il `tool_use_id`:
 * lo stesso che arriva col `tool_start`, cosi' la scheda si aggancia al tool giusto
 * anche con piu' richieste in volo insieme.
 */
export interface AskRequest {
  id: string;
  tool: string;
  input: Record<string, unknown>;
  /** Frase gia' pronta dal motore ("Claude vuole leggere foo.txt"): meglio ricostruirla. */
  title?: string;
  displayName?: string;
  description?: string;
  /** Regole da rimandare indietro come `updatedPermissions` per "consenti sempre". */
  suggestions?: PermissionUpdate[];
  /** Scatta se il turno viene interrotto: la scheda va tolta di mezzo. */
  signal: AbortSignal;
  /**
   * Per gli strumenti MCP: chi li serve. `source: 'sdk'` sono i server ospitati qui
   * dentro — i nostri — e l'SDK raccomanda di fidarsi di questo, non del nome.
   */
  mcpServer?: { name: string; source: string };
  /** Se chiede un agente: il suo id (e' il task_id delle notizie task_*). */
  agentId?: string;
}

export type PermissionAsker = (r: AskRequest) => Promise<PermissionResult>;

export interface SessionOptions {
  cwd: string;
  cliPath?: string;
  emit: (e: Wire) => void;
  ask: PermissionAsker;
  permissionMode?: PermissionMode;
  /** Il ponte con l'editor, se c'e' un editor vero da questa parte. */
  ide?: Options['mcpServers'];
  /** Id di una conversazione da riprendere. */
  resume?: string;
  /** Riprendi su un ramo nuovo, lasciando intatta quella originale. */
  fork?: boolean;
  /** Con `resume`: riprendi solo fino a questo messaggio compreso (e' "/rewind"). */
  resumeAt?: string;
  /** '' = il modello predefinito della CLI, quello che useresti da terminale. */
  model?: string;
  /** '' solo se il modello non prende livelli d'impegno. */
  effort?: string;
  /** Acceso o spento: non c'e' piu' un "decidi tu" da passare al motore. */
  thinking?: Thinking;
  /**
   * Suona prima che uno strumento tocchi un file, e si aspetta: e' li' che i
   * checkpoint mettono da parte com'era. Dopo, il contenuto di prima non esiste
   * piu' da nessuna parte. Chi non tiene checkpoint non lo passa.
   */
  beforeTool?: (tool: string, input: Record<string, unknown>) => Promise<void>;
  /**
   * Il ricordo automatico: le note da mettere accanto a un tuo messaggio, o niente.
   * Chi non tiene una memoria non lo passa.
   */
  recall?: (prompt: string) => { context: string; notes: RecalledNote[] } | null;
  /**
   * Le altre sessioni vive nella stessa cartella, dette a parole — o niente se sei
   * sola. Riceve l'id di questa conversazione, che non conta come vicina.
   */
  neighbours?: (selfId: string) => string | null;
  /**
   * Un tuo messaggio entra davvero nel discorso: adesso, non quando l'hai scritto —
   * uno scritto a turno in corso aspetta in fila, e aprire il suo checkpoint prima
   * spezzerebbe a meta' quello del turno che sta ancora lavorando. Riceve l'uuid
   * che il messaggio avra' nella trascrizione e torna l'id del checkpoint.
   */
  starting?: (prompt: string, uuid: string) => number | undefined;
  /** I mod che il motore carica a ogni accensione (mod/keepwarm, dall'estensione installata). */
  plugins?: Options['plugins'];
}

/**
 * Lo stato che il mod keepwarm scrive come `[keepwarm] {json}`, o undefined. Il JSON
 * si prende fra la prima e l'ultima graffa: la risposta sintetica puo' avere coda.
 */
export function keepwarmState(text: unknown): KeepwarmState | undefined {
  if (typeof text !== 'string') return undefined;
  const at = text.indexOf('[keepwarm] {');
  if (at < 0) return undefined;
  try {
    const v = JSON.parse(text.slice(text.indexOf('{', at), text.lastIndexOf('}') + 1));
    return v && typeof v === 'object' && typeof v.on === 'boolean' ? v : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Il `result` di /keepwarm, come lo scrive la CLI (provato su 2.1.352): `keepwarm: ` e
 * poi lo stato o l'uso, o `keepwarm registered /keepwarm but no answer came back…` se il
 * mod e' caduto. Senza il prefisso, per una CLI che un giorno lo togliesse.
 */
const KEEPWARM_RESULT = /^\s*(keepwarm(:| registered \/keepwarm)|\[keepwarm\]|Uso: \/keepwarm)/;

/**
 * "Sempre acceso" su un modello vecchio vuole un tetto di token, non una parola:
 * si passa un budget largo, che sui modelli nuovi vale comunque come "pensa".
 */
const THINK_BUDGET = 31999;

/**
 * Come si chiude un turno.
 *
 * Il preset di Claude Code non dice niente sulla lunghezza della chiusura, e il
 * risultato e' il muro di testo che ti tocca leggere ogni volta: il riassunto del
 * codice che hai gia' visto scorrere, file per file, piu' il resoconto del
 * ragionamento. La riga che conta — cosa e' cambiato, e cosa manca ancora — sta in
 * fondo a tutto, se c'e'.
 *
 * Si aggiunge in coda al preset, non al posto suo: `append` lascia intatte le
 * istruzioni di Claude Code e ci mette sotto queste. Sta nel prompt di sistema,
 * quindi si paga una volta per sessione e poi si rilegge dalla cache.
 *
 * L'ultima riga non e' una gentilezza: senza, un "spiegami com'e' fatto" o un
 * "scrivimi il piano" tornerebbero in cinque punti, cioe' questa regola romperebbe
 * proprio le risposte che devono essere lunghe.
 */
/**
 * Il piano, mentre lo esegui.
 *
 * Il pannello dei passi ha qualcosa da disegnare solo quando si apre un sub-agent, e
 * un turno normale non ne apre nessuno: restava la riga di cosa sta facendo *adesso*,
 * che risponde alla meta' piccola della domanda. Quella grande — "quante cose ci sono
 * da fare e a che punto siamo" — non aveva nessuna risposta da quando la CLI ha
 * smesso di avere TodoWrite.
 *
 * Lo strumento che manca ce lo mette l'estensione (vedi engine/ide.ts). Questa e' la
 * riga che glielo fa usare, e la soglia conta quanto lo strumento: senza, una domanda
 * da una riga si porterebbe dietro una lista di un passo solo, che e' rumore con una
 * barra di avanzamento sopra.
 */
const PLANNING = [
  '## The plan on screen',
  '',
  'The person you are working for is watching a panel beside the chat, and for most',
  'of a long turn that panel is the only thing they can see. `mcp__editor__plan` is',
  'what fills it: the steps, which one you are on, how many are left.',
  '',
  'The rule, and it is a rule and not a suggestion: **if the job will take more than',
  'two tool calls, call `mcp__editor__plan` before the first one.** Send the whole',
  'checklist; each call replaces the last. Call it again every time a step starts and',
  'every time one finishes, keeping exactly one step `in_progress`.',
  '',
  'Reading three files to answer a question is more than two tool calls. So is an',
  'edit followed by a test run. Do not weigh up whether the job is "simple enough" to',
  'skip it — count the calls.',
  '',
  'Steps are short and concrete, one line each: what changes, not how you will do it.',
  '',
  'Two things skip it, and only these two: something you can answer without touching',
  'anything, and a job that really is one edit or one command.',
].join('\n');

const CLOSING = [
  '## Closing a turn',
  '',
  'Close every turn with a short recap, not a report. At most five lines, one fact each:',
  '',
  '- what actually changed (files, behaviour), not how you got there;',
  "- what is left, blocked, or needs a decision from the user — say it plainly, don't bury it;",
  '- nothing else: no walkthrough of the code you just wrote, no restating the request,',
  '  no summary of your own reasoning, no list of what you considered and skipped.',
  '',
  'If nothing changed, one line saying so is the whole answer.',
  '',
  'This governs the closing recap only. When the user asks for an explanation, a plan,',
  'a review or a report, that *is* the answer: give it in full, at whatever length it needs.',
].join('\n');

/**
 * Il modo di lavorare di Studio: si accorcia l'attesa, mai i controlli.
 *
 * Misurato sulle sessioni vere: il tempo perso stava nei deploy controllati a ogni
 * giro, negli script che aspettano gli agenti e nei sub-agent che riesplorano tutto,
 * non nel modello. Per questo chi scrive o controlla codice resta su Opus.
 */
const WORKING = [
  '## How work runs in Claude Studio',
  '',
  'Quality comes first, speed comes from cutting waiting, never from cutting checks:',
  '',
  '- Every subagent that writes, fixes or reviews code runs on `opus`, small fixes',
  '  included; set the model explicitly. `sonnet` only for pure locating and reading.',
  '- Verify locally (tests, build, a local run) at every iteration. Deploy once, when',
  '  the task is done and green locally; never deploy and poll production to check each change.',
  '- Never block on waiting: no `sleep`/`until`/polling loops or wait scripts for',
  '  background agents or CI. Background agents notify you when they finish; for CI',
  '  start one background watch and do other work meanwhile.',
  '- Overlap independent work: while one agent builds step N, prepare step N+1 (plan,',
  '  brief, tests). Every review still happens before a step is closed.',
  '- Brief each subagent with the exact files to touch, the relevant code map and what',
  '  is already ruled out, so it does not re-explore the codebase from zero.',
  '- Ask the user only for decisions that are really theirs, not for confirmations.',
  '- Subagents that write code at the same time get explicit, disjoint file lists; if',
  '  their files cannot be kept apart, run them one after the other.',
].join('\n');

/**
 * Un comando che sta fermo ad aspettare in primo piano, o null se puo' andare.
 * Passano: quelli in background, le pause brevi (fino a 30 s) e i giri che
 * finiscono da soli entro un minuto (`seq` contato, o un `timeout` corto) — per
 * aspettare che parta un server locale servono. Si fermano: `gh run watch` in
 * primo piano, un `sleep` lungo, e i giri senza fine con dentro uno `sleep`.
 */
export function waitingLoop(input: Record<string, unknown>): string | null {
  if (input.run_in_background === true) return null;
  const cmd = String(input.command ?? '');
  const sleeps = [...cmd.matchAll(/\bsleep\s+(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const watch = /\bgh\s+run\s+watch\b/.test(cmd);
  const loop = /\b(until|while)\b|\bfor\s+\w+\s+in\b/.test(cmd);
  const longest = Math.max(0, ...sleeps);
  let bound = Infinity; // quanto puo' durare il giro, se si sa
  const seq = cmd.match(/\$\(\s*seq\s+(?:(\d+)\s+)?(\d+)\s*\)/);
  if (seq) bound = (Number(seq[2]) - Number(seq[1] ?? 1) + 1) * longest;
  const cap = cmd.match(/\btimeout\s+(\d+)/);
  if (cap) bound = Math.min(bound, Number(cap[1]));
  const waits = watch || longest > 30 || (loop && sleeps.length > 0 && bound > 60);
  if (!waits) return null;
  return (
    'Claude Studio stopped this command: it waits in the foreground (polling, a long sleep or ' +
    '`gh run watch`), and nothing else happens while it waits. Run it with `run_in_background: true` ' +
    'and keep working: you are notified when it finishes. For CI, one background `gh run watch`. ' +
    'Short waits still pass: a sleep up to 30s, or a loop bounded to about a minute ' +
    '(e.g. `for i in $(seq 1 20); do curl -sf localhost:3000 && break; sleep 2; done`).'
  );
}

/**
 * Piu' sessioni nella stessa cartella: un worktree a testa, e git fa da lucchetto.
 *
 * Nessuno sa in anticipo se due lavori toccano gli stessi file — provato sulla
 * pelle: sembravano due cose diverse e avevano file in comune. Quindi isolarsi non
 * e' una valutazione: lo fa chi arriva quando la cartella e' gia' occupata (glielo
 * dice `neighbours`, vedi context/sessions.ts). Il worktree parte dall'HEAD locale,
 * non da origin come farebbe EnterWorktree da solo, perche' i commit non ancora
 * pubblicati devono esserci; e `.claude/worktrees/` va escluso, se no il checkout
 * principale lo vede come una cartella nuova e un `git add -A` se lo porta dietro.
 */
const PARALLEL = [
  '## Parallel sessions on one project',
  '',
  'Sessions sharing one folder share one working copy: their edits, test runs and git',
  'commands collide, and nobody can tell in advance which files two tasks share. So',
  'isolation is not a judgment call. When you are told (or see in `~/.claude/sessions/`)',
  'that another live session works in this same folder, and the request will change',
  'files in a git repository:',
  '',
  '1. Isolate before the first edit, unless you already have uncommitted work of your own',
  '   for this task in this folder (then you stay, and the newcomer isolates):',
  '   - `X="$(git rev-parse --git-common-dir)/info/exclude"; grep -qxF .claude/worktrees/ "$X" || echo .claude/worktrees/ >> "$X"`',
  '   - `git worktree add .claude/worktrees/<name> -b wt/<name> HEAD` (local HEAD, so unpushed commits come along)',
  '   - EnterWorktree with that `path`.',
  '   - Bring what git ignores but the project needs: symlink dependency folders',
  '     (`node_modules`, `.venv`...) from the main checkout, or install fresh if the task',
  '     changes dependencies; copy env files with `cp`, never print them.',
  "   - Other sessions' uncommitted changes in the main checkout are theirs: never stash,",
  '     reset, checkout, clean, add or commit them.',
  '2. Announce once: `ListAgents`, then one `SendMessage` to each session working in this',
  '   same project (match its name or folder; message nobody else, and if none matches,',
  '   skip it) with what you are doing, the files or area you expect to touch, your branch.',
  '3. Work and verify (tests, build) inside the worktree. Commits on your own `wt/` branch',
  '   and the local merge below are part of this method; push only when the user or the',
  '   project says so.',
  '4. Integrate, with git as the lock: commit; rebase onto the local main branch; run the',
  '   tests again; then `git -C <main checkout> merge --ff-only wt/<name>`. If main moved',
  '   meanwhile, rebase and test again. Rebase conflicts: resolve them keeping both',
  "   sides' intent and test again; ask the user only if the two intents contradict. If",
  "   git refuses because another session's uncommitted changes touch the same files,",
  '   force nothing: leave the branch ready and tell that session and the user which',
  '   files collide.',
  '5. Only once the merge has succeeded (never before): tell those same sessions what',
  '   landed and which files changed, then',
  '   `ExitWorktree` with `remove`.',
  "6. Outside git: never start a second copy of a server on a port that is taken (use a",
  '   free one), and never reset, reseed or delete a shared database or temp data.',
  '',
  'Alone in the folder, or only reading and answering: none of this, work as usual.',
].join('\n');

/**
 * Il plan mode, come lo gestisce Studio (vedi chat/planGuard.ts).
 *
 * Nessuna richiesta di permesso: le risolve l'estensione, leggere si' e cambiare no. Il
 * modello deve saperlo, o un rifiuto arrivato da solo lo spinge a cercare un'altra
 * strada per fare la stessa cosa; e deve sapere che a ExitPlanMode nessuno approva
 * niente — il piano si esegue dopo, in una conversazione nuova.
 *
 * Fissa dall'inizio della sessione, come le altre due: sta nel prompt di sistema, e
 * cambiarla a meta' — per esempio solo quando si entra in plan mode — butterebbe via
 * la cache del prompt a ogni cambio di modalita'.
 */
const PLAN_MODE = [
  '## Plan mode in Claude Studio',
  '',
  'In plan mode nobody is asked about permissions: Claude Studio settles them. Reading —',
  'files, searches, read-only commands — goes through; anything that would change',
  'something is refused on the spot, with the reason. A refusal is not an obstacle to get',
  'around another way: if the step is needed, it belongs in the plan.',
  '',
  'Write the whole plan in the plan file, then close with ExitPlanMode. Nobody approves it',
  'there: the user runs the plan later, in a new conversation. Do not start carrying it',
  'out, and do not ask whether to.',
].join('\n');

/**
 * Un messaggio in attesa di partire. `echo` e' quello che si vede in chat — il
 * messaggio vero puo' portarsi dietro anche il codice selezionato, che nella chat
 * sarebbe un muro — e `files` sono le pastiglie degli allegati, che si disegnano
 * uguali sia in coda che nel discorso.
 */
type Outgoing = {
  id: string;
  text: string;
  images?: { mime: string; data: string }[];
  echo?: string;
  files?: SentFile[];
  /** Era in fila dietro a un turno in corso: allora la sua uscita va annunciata. */
  queued: boolean;
  /**
   * Da quando puo' entrare in un turno che sta ancora andando.
   *
   * Aspettare la fine del turno voleva dire che quello che scrivi mentre Claude
   * lavora non serve a niente finche' non ha finito di fare la cosa sbagliata: il
   * piano lo cambi dopo, cioe' quando non c'e' piu' niente da cambiare. Ma partire
   * all'istante toglie il ripensamento — e un messaggio scritto di fretta mentre
   * guardi lavorare e' proprio quello che si vuole poter correggere.
   *
   * Quindi una finestra: la pastiglia resta li', si corregge e si ritira, e finita
   * la finestra il messaggio entra nel turno in corso invece di aspettarne la fine.
   * Ogni modifica la fa ripartire, perche' il tempo per ripensarci si conta da
   * quando hai smesso di scrivere.
   */
  dopo?: number;
  /** Mandato dall'estensione, non da te: nel discorso non ci va. */
  silent?: boolean;
  /** Un comando a cui risponde un mod (/keepwarm): niente turno, niente busy, niente fine turno. */
  cmd?: boolean;
  /** L'uuid che avra' nella trascrizione: e' il punto a cui "/rewind" sa tornare. */
  uuid: string;
};

/**
 * Quanto resta a portata di mano un messaggio scritto mentre Claude lavora.
 *
 * E' il tempo per rileggerlo e correggerlo. Scaduto, entra nel turno in corso: e'
 * li' che serve, perche' un piano lo si cambia mentre si sta svolgendo, non dopo.
 */
const RIPENSAMENTO = 15000;

let seq = 0;

export class Session {
  private pending: Outgoing[] = [];
  private wake?: () => void;
  private disposed = false;
  private q?: Query;
  private running?: Promise<void>;
  /** Quale accensione e' quella buona: il generatore di un motore morto non deve rubare messaggi. */
  private gen = 0;
  /** Quando e' partito l'ultimo motore: il suo file in ~/.claude/sessions e' nato dopo. */
  startedAt = 0;

  /**
   * Con un sub-agent al lavoro ci sono piu' messaggi in volo insieme, e i loro
   * blocchi hanno indici che ripartono da zero: tenere un solo "messaggio in corso"
   * li farebbe accavallare. Si tiene quindi un filo per ciascuno, con chiave il
   * sub-agent che lo produce ('' per il discorso principale).
   */
  private msgOf = new Map<string, string>();
  /** "<filo>#<indice del blocco>" -> testo accumulato dallo streaming. */
  private acc = new Map<string, { id: string; kind: 'text' | 'thinking'; text: string }>();
  /** Messaggi che hanno prodotto almeno un blocco in streaming. */
  private streamed = new Set<string>();
  /**
   * Quanto contesto occupa l'ultima chiamata API del filo principale, tenuto a
   * pezzi invece che sommato.
   *
   * NON si puo' usare l'usage del messaggio 'result': quello e' cumulativo su
   * tutto il turno, e siccome ogni chiamata API rilegge la cache i
   * cache_read_input_tokens si sommano ad ogni tool-use. Un turno con dieci
   * round trip arrivava a dichiarare milioni di token su una finestra da 1M,
   * da cui le percentuali sopra il 100%. L'usage dei singoli messaggi
   * assistant, invece, e' per chiamata: e' quello che misura il contesto.
   *
   * A pezzi e non solo sommati perche' il totale nasconde la cosa che si vuole
   * sapere: una cache buttata via si vede come `cacheRead` che crolla e
   * `cacheCreate` che esplode, mentre il totale resta li' dov'era.
   */
  private ctx: TurnCtx = { input: 0, cacheRead: 0, cacheCreate: 0, output: 0 };
  /**
   * Il modello che ha davvero risposto, come lo dichiara il messaggio. Non e'
   * detto sia quello chiesto: la CLI puo' risolvere un alias, o servire altro.
   */
  private served = '';
  /**
   * La finestra vera, come la dice la CLI a fine turno: `max` e' la finestra intera,
   * `at` il punto in cui scatta la compattazione automatica (da 2.1.334 sui modelli
   * da 1M e' verso i 400K, non in fondo). Vuota finche' il primo turno non chiude.
   */
  window?: { max: number; at: number };
  /**
   * `result.modelUsage` com'era alla fine del turno prima. E' cumulativo sulla
   * sessione, quindi il consumo del turno e' la differenza fra i due.
   */
  private usedBefore: Record<string, any> = {};

  /**
   * Un turno e' partito e non e' ancora finito. Non e' `busy`: quello si accende gia'
   * quando scrivi, ed e' quello che fa comparire il bottone di stop. Questo si accende
   * quando il messaggio esce davvero verso la CLI, ed e' cio' che tiene fermi in fila
   * quelli dietro (vedi `input`).
   */
  private turning = false;

  /** Il timer che apre la finestra del prossimo in fila. Uno solo: si rifa' a ogni modifica. */
  private varco?: ReturnType<typeof setTimeout>;

  /**
   * I messaggi tuoi partiti verso la CLI e non ancora visti dall'hook del ricordo.
   *
   * La CLI dice chi ha scritto un prompt nel campo `source` — ma dall'Agent SDK quel
   * campo non arriva (provato: 2.1.286), e quando arriva per noi direbbe `sdk` sia per
   * te sia per l'autofix. Chi l'ha scritto lo sappiamo noi: e' tuo se e' passato di qui.
   */
  private yours: { text: string; echo: string }[] = [];

  /** L'ultimo testo del filo principale in questo turno: il `result` d'errore che lo ripete non e' un banner. */
  private lastSaid = '';
  /** Quando ha risposto l'ultima chiamata API del filo principale: da li' corre la cache. */

  private cacheAt = 0;
  /** Il TTL della cache: 1h in abbonamento, 5m con una chiave API (vedi l'init). */
  private ttl: '5m' | '1h' = '1h';

  sessionId?: string;
  model = '';
  busy = false;
  /**
   * La versione della CLI che questo processo sta facendo girare, presa quando si
   * accende; '' finche' e' spento. Non quella sul disco adesso: se la CLI si aggiorna
   * a sessione accesa, questo processo resta il vecchio, e i suoi modelli pure.
   */
  cliVersion = '';

  constructor(private o: SessionOptions) {}

  /**
   * Manda un messaggio. La prima volta accende anche il processo.
   *
   * Con un turno gia' in corso il messaggio non parte: si mette in fila, e la CLI lo
   * prendera' quando avra' finito. Prima entrava lo stesso nel discorso, disegnato
   * come se fosse partito — non c'era modo di capire che stava aspettando, ne' di
   * ritirarlo. Ora finche' aspetta e' una pastiglia sopra la barra di scrittura, e il
   * suo posto nel discorso se lo prende quando parte davvero.
   */
  send(
    text: string,
    images?: { mime: string; data: string }[],
    echo?: string,
    files?: SentFile[],
    /** Non e' roba tua: non entra nel discorso come se l'avessi scritto tu. Chi lo
        manda si disegna la sua card (vedi l'autofix in chat/controller.ts). */
    silent?: boolean
  ) {
    if (this.disposed) return;
    // `files` non viaggia verso il motore: i percorsi sono gia' dentro `text`,
    // rimandarli vorrebbe dire scriverli due volte nello stesso messaggio. Resta qui
    // solo per le pastiglie, che sono roba da guardare.
    const queued = this.busy;
    const one: Outgoing = { id: `q${++seq}`, text, images, echo, files, queued, silent: !!silent, uuid: randomUUID() };
    // La finestra e' solo per la roba tua: l'autofix non si corregge a mano, e non
    // deve infilarsi in un turno in corso solo perche' e' scattato un timer.
    if (queued && !silent) this.apri(one);
    this.pending.push(one);
    if (silent) {
      /* niente eco: chi l'ha mandato lo racconta a modo suo */
    } else if (queued) this.o.emit({ k: 'queued', id: one.id, text: echo ?? text, images, files });
    else this.o.emit({ k: 'user', text: echo ?? text, images, files, cp: this.o.starting?.(echo ?? text, one.uuid) });
    this.setBusy(true);
    if (!this.running) this.running = this.run();
    this.wake?.();
  }

  /**
   * Un comando a cui risponde un mod da solo (`/keepwarm 2h`): parte come un messaggio
   * sintetico ma non apre un turno — niente eco, niente busy, e il suo `result` da zero
   * turni non diventa una fine turno (niente suono, niente riga di riepilogo).
   */
  command(text: string) {
    if (this.disposed) return;
    this.pending.push({ id: `q${++seq}`, text, queued: false, silent: true, cmd: true, uuid: randomUUID() });
    if (!this.running) this.running = this.run();
    this.wake?.();
  }

  /**
   * Un messaggio ritirato prima che partisse. Solo quelli fermi in fila: quello che
   * la CLI ha gia' in mano si ferma con l'interrupt, che e' un'altra cosa e ha il suo
   * bottone.
   */
  /** C'e' qualcosa di tuo in fila? L'autofix non passa mai davanti a una tua richiesta. */
  hasQueued(): boolean {
    return this.pending.some((p) => !p.silent);
  }

  cancelQueued(id: string): boolean {
    const at = this.pending.findIndex((p) => p.id === id);
    if (at < 0) return false;
    this.pending.splice(at, 1);
    this.o.emit({ k: 'unqueued', id });
    return true;
  }

  /**
   * Fa ripartire il tempo del ripensamento, e si sveglia da sola quando e' finito.
   *
   * Il timer serve solo a bussare: chi decide e' `input`, che guarda l'ora. Uno solo
   * per tutti perche' i messaggi partono in ordine — il secondo della fila non ha
   * niente da fare finche' il primo non e' uscito.
   */
  private apri(one: Outgoing) {
    one.dopo = Date.now() + RIPENSAMENTO;
    clearTimeout(this.varco);
    this.varco = setTimeout(() => this.wake?.(), RIPENSAMENTO);
  }

  /**
   * Cambiare le parole di un messaggio che non e' ancora partito, senza fargli
   * perdere il posto in fila.
   *
   * Il messaggio vero non e' solo quello che hai scritto: puo' portarsi dietro il
   * codice selezionato nell'editor e l'elenco dei percorsi allegati, appesi in coda
   * da chat/controller.ts. Quella coda va conservata — riscrivere `text` e basta
   * vorrebbe dire che correggere un refuso stacca il PDF che avevi attaccato.
   *
   * Si ritrova per differenza: `full` comincia sempre con l'eco, perche' e' cosi' che
   * viene costruito, quindi quello che resta e' la coda. Se un giorno smettesse di
   * essere vero, la coda si perde ma il messaggio parte lo stesso con le parole
   * nuove: meglio un allegato in meno di una modifica che non si applica.
   */
  editQueued(id: string, text: string): boolean {
    const one = this.pending.find((p) => p.id === id && !p.silent);
    if (!one) return false;
    const was = one.echo ?? one.text;
    const suffix = one.text.startsWith(was) ? one.text.slice(was.length) : '';
    one.text = (text + suffix).trim();
    one.echo = text;
    // Corretto adesso: il tempo per ripensarci si conta da adesso.
    if (one.queued) this.apri(one);
    return true;
  }

  async interrupt() {
    try {
      await this.q?.interrupt();
    } catch {
      /* processo gia' andato: non e' un errore da mostrare */
    }
  }

  /**
   * Risponde con la modalita' davvero in vigore: la CLI puo' metterne un'altra da
   * quella chiesta, e se la rifiuta resta quella di prima.
   */
  async setPermissionMode(mode: PermissionMode): Promise<PermissionMode | undefined> {
    const was = this.o.permissionMode;
    // Tenuta anche qui: se il motore muore, quello che riparte deve avere questa.
    this.o.permissionMode = mode;
    const q = this.q;
    // Motore spento o non ancora partito: gliela si da' all'accensione.
    if (!q || !this.running) return mode;
    try {
      const r = await q.setPermissionMode(mode);
      if (r?.mode) this.o.permissionMode = r.mode;
    } catch {
      // Rifiutata: vale quella di prima. Se invece il motore e' morto nel frattempo,
      // quello che riparte prende questa.
      if (q === this.q && this.running !== undefined) this.o.permissionMode = was;
    }
    return this.o.permissionMode;
  }

  /**
   * Modello, impegno e pensiero si cambiano a sessione accesa: valgono dal turno
   * dopo, senza buttare via la conversazione. Se il motore non e' ancora partito
   * non c'e' niente da dire a nessuno — le stesse scelte gli arrivano come opzioni
   * quando si accende.
   */
  async setModel(model: string) {
    this.o.model = model;
    try {
      await this.q?.setModel(model || undefined);
    } catch {
      /* CLI vecchia o sessione non ancora partita */
    }
  }

  async setEffort(effort: string) {
    this.o.effort = effort;
    try {
      // `null` toglie la scelta dallo strato dei flag e rimette quella di sotto:
      // e' cosi' che si torna ad "automatico" senza riaccendere il processo.
      await this.q?.applyFlagSettings({ effortLevel: (effort || null) as any });
    } catch {
      /* idem */
    }
  }

  async setThinking(v: Thinking) {
    this.o.thinking = v;
    try {
      await this.q?.setMaxThinkingTokens(v === 'off' ? 0 : THINK_BUDGET);
    } catch {
      /* idem */
    }
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.varco);
    this.wake?.();
    void this.interrupt();
  }

  // ---- input streaming --------------------------------------------------

  private async *input(gen: number): AsyncGenerator<SDKUserMessage> {
    while (!this.disposed && gen === this.gen) {
      // Un messaggio per volta, e il prossimo quando la sua finestra e' scaduta.
      //
      // L'SDK tira da questo generatore appena puo': senza una condizione qui il
      // secondo messaggio partiva nello stesso istante in cui lo scrivevi, e la fila
      // la faceva la CLI per conto suo. Il risultato era una coda vera per mezzo
      // secondo — impossibile da vedere, impossibile da ritirare, e soprattutto non
      // nostra. Tenendocela qui il messaggio resta a portata di mano finche' non
      // tocca a lui: si vede, si corregge, si toglie.
      //
      // Ma "a lui" non e' piu' "a turno finito". Aspettare la fine voleva dire che
      // quello che scrivi mentre Claude lavora arriva quando il lavoro e' gia' fatto,
      // e a quel punto non cambia un piano: ne apre un altro. Adesso, passata la
      // finestra del ripensamento, entra nel turno che sta andando — che e' il solo
      // momento in cui puo' ancora cambiare quello che sta per succedere.
      // Un comando aspetta la fine del turno: in mezzo, il suo result si confonderebbe col
      // turno. Ma non tiene fermi i messaggi dietro di lui, che nel turno possono entrare.
      const at = this.turning ? this.pending.findIndex((p) => !p.cmd) : 0;
      const next = this.pending[at];
      if (!next || (this.turning && next.dopo != null && Date.now() < next.dopo)) {
        let mine: (() => void) | undefined;
        await new Promise<void>((r) => {
          this.wake = mine = r;
        });
        // Solo la sua: quella di un motore nuovo, nel frattempo, non si tocca.
        if (this.wake === mine) this.wake = undefined;
        continue; // e se il suo motore e' morto, il `while` lo fa uscire senza prendere niente
      }
      const out = this.pending.splice(at, 1)[0];
      if (out.cmd) {
        yield {
          type: 'user',
          message: { role: 'user', content: out.text },
          parent_tool_use_id: null,
          session_id: this.sessionId ?? '',
          uuid: out.uuid as SDKUserMessage['uuid'],
          // niente isSynthetic: lo spike ha provato il comando cosi', e non si sa se la CLI
          // riconosca uno slash command in un messaggio sintetico
        };
        continue;
      }
      // Da qui il turno e' suo, e nessun altro messaggio passa finche' non finisce.
      this.turning = true;
      // Uno che era in fila parte a turno di prima gia' chiuso, cioe' con `busy` spento.
      this.setBusy(true);
      // Adesso parte davvero: la pastiglia sopra la barra di scrittura lascia il posto
      // al messaggio nel discorso. Quello che non era in fila l'ha gia' fatto in
      // `send`, ed e' il caso normale — la chat non deve aspettare il motore per
      // mostrarti quello che hai appena scritto.
      if (out.queued && !out.silent) {
        this.o.emit({ k: 'unqueued', id: out.id, sent: true });
        const cp = this.o.starting?.(out.echo ?? out.text, out.uuid);
        this.o.emit({ k: 'user', text: out.echo ?? out.text, images: out.images, files: out.files, cp });
      }
      // Le immagini incollate viaggiano come blocchi, prima del testo: e' l'ordine
      // in cui si guardano.
      if (!out.silent && (this.o.recall || this.o.neighbours)) {
        this.yours.push({ text: out.text.trim(), echo: out.echo ?? out.text });
        if (this.yours.length > 8) this.yours.shift();
      }
      const content: any = out.images?.length
        ? [
            ...out.images.map((i) => ({
              type: 'image',
              source: { type: 'base64', media_type: i.mime, data: i.data },
            })),
            { type: 'text', text: out.text },
          ]
        : out.text;
      yield {
        type: 'user',
        message: { role: 'user', content },
        parent_tool_use_id: null,
        session_id: this.sessionId ?? '',
        uuid: out.uuid as SDKUserMessage['uuid'],
        // L'autofix non l'hai scritto tu: la CLI non deve contarlo come tuo.
        ...(out.silent ? { isSynthetic: true } : {}),
      };
    }
  }

  /**
   * I messaggi di sistema con cui la CLI racconta le sue task.
   *
   *   task_started       e' nata, si chiama cosi', e l'ha lanciata questa chiamata
   *   task_progress      sta facendo questo, adesso
   *   task_updated       e' cambiata: quasi sempre "completed" o "failed"
   *   task_notification  e' finita: com'e' andata, e il riassunto
   *
   * Le `skip_transcript` sono faccende interne che nel discorso non si vedono — ma
   * in un pannello delle task ci vanno eccome, e la documentazione dell'SDK lo dice
   * a chiare lettere. Quindi non si filtrano.
   */
  private onTask(m: {
    subtype?: string;
    task_id?: string;
    tool_use_id?: string;
    description?: string;
    subagent_type?: string;
    task_type?: string;
    workflow_name?: string;
    spawn_depth?: number;
    prompt?: string;
    last_tool_name?: string;
    summary?: string;
    status?: string;
    ambient?: boolean;
    usage?: { duration_ms?: number };
    patch?: { status?: string; description?: string; error?: string };
  }) {
    const id = String(m.task_id || '');
    if (!id) return;
    // Chi e' e per chi lavora si sa solo qui: la CLI lo dice una volta, alla nascita,
    // e il resto del filo parla per task_id. Buttarlo voleva dire un ufficio di gente
    // tutta uguale, senza capo e senza compito.
    const toolUseId = m.tool_use_id || undefined;
    const ms = typeof m.usage?.duration_ms === 'number' ? m.usage.duration_ms : undefined;
    if (m.subtype === 'task_started') {
      this.o.emit({
        k: 'task',
        id,
        description: m.description,
        status: 'running',
        toolUseId,
        depth: typeof m.spawn_depth === 'number' ? m.spawn_depth : undefined,
        type: m.subagent_type || kindOf(m.task_type, m.workflow_name),
        brief: m.prompt ? String(m.prompt).slice(0, 600) : undefined,
        ambient: m.ambient || undefined,
      });
    } else if (m.subtype === 'task_progress') {
      // Qui `description` non e' il nome della task: e' cosa sta facendo in questo
      // momento ("Running find …"), che e' la riga che il pannello mostra al posto
      // del nome finche' la task e' quella in corso.
      this.o.emit({
        k: 'task',
        id,
        doing: m.description,
        toolUseId,
        type: m.subagent_type || undefined,
        lastTool: m.last_tool_name || undefined,
        ms,
        summary: m.summary || undefined,
      });
    } else if (m.subtype === 'task_updated') {
      this.o.emit({
        k: 'task',
        id,
        description: m.patch?.description,
        status: m.patch?.status as never,
        error: m.patch?.error || undefined,
      });
    } else if (m.subtype === 'task_notification') {
      // La fine, detta per bene: com'e' andata e il riassunto. Con gli aiutanti in
      // sottofondo e' l'unico segnale che il lavoro e' finito davvero — il turno puo'
      // essersi chiuso da un pezzo.
      this.o.emit({
        k: 'task',
        id,
        status: m.status as never,
        toolUseId,
        ms,
        summary: m.summary || undefined,
        // Fallito o fermato: il riassunto e' il motivo, e la mappa lo mostra come tale.
        error: m.status && m.status !== 'completed' ? m.summary || m.status : undefined,
      });
    }
  }

  private setBusy(v: boolean) {
    if (this.busy === v) return;
    this.busy = v;
    this.o.emit({ k: 'busy', value: v });
  }

  // ---- ciclo principale -------------------------------------------------

  private async run() {
    const options: Options = {
      cwd: this.o.cwd,
      includePartialMessages: true, // e' questo che fa arrivare il testo parola per parola
      // senza questo del sub-agent arrivano solo i tool: il suo discorso resta muto
      forwardSubagentText: true,
      // Solo se scelta: senza, la CLI parte dal `defaultMode` dei settings.
      ...(this.o.permissionMode ? { permissionMode: this.o.permissionMode } : {}),
      canUseTool: this.canUseTool,
      // Senza, la CLI partita in default o acceptEdits rifiuta il passaggio a Yolo a
      // sessione accesa (`--allow-dangerously-skip-permissions`): non cambia la modalita'
      // di partenza, la rende solo raggiungibile.
      allowDangerouslySkipPermissions: true,
      // La mappa ha un Ferma per ogni agente (stop_task): detto alla CLI, lo Stop del
      // turno non si porta piu' via gli agenti in sottofondo, come in Claude Code.
      perTaskStopAffordance: true,
      // Le istruzioni di Claude Code, chieste per nome.
      //
      // Non chiederle non voleva dire "prendi quelle di serie": l'SDK, quando questa
      // riga manca, manda alla CLI un prompt di sistema *vuoto* — `if (s === void 0)
      // p = ""` — cioe' le dice esplicitamente "non hai istruzioni". Che oggi la CLI
      // ignori una stringa vuota e si comporti lo stesso da Claude Code e' un
      // dettaglio della sua implementazione, non una promessa: le si stava dicendo una
      // cosa e contando su un'altra, e il giorno in cui prendesse quel vuoto alla
      // lettera il pannello resterebbe con un modello senza mestiere, senza che qui
      // dentro sia cambiata una virgola. Un prompt di sistema personalizzato lo
      // rispetta eccome — provato — quindi la stringa vuota vive solo di clemenza.
      //
      // Il preset e' la strada documentata per dire "voglio Claude Code": si paga
      // pieno una volta per sessione — sta in testa alla richiesta, dentro la cache
      // del prompt — e da li' in poi si rilegge, che costa una frazione.
      systemPrompt: {
        type: 'preset',
        preset: 'claude_code',
        append: `${PLANNING}\n\n${CLOSING}\n\n${WORKING}\n\n${PARALLEL}\n\n${PLAN_MODE}`,
      },
      // Vuoto vuol dire "non dire niente": la CLI usa quello che useresti da
      // terminale. Si passa solo cio' che hai scelto apposta.
      ...(this.o.model ? { model: this.o.model } : {}),
      ...(this.o.effort ? { effort: this.o.effort as Options['effort'] } : {}),
      // Sempre detto, mai sottinteso. Prima, con "auto", questa riga spariva e la
      // CLI faceva di testa sua — che per i modelli capaci vuol dire comunque
      // ragionamento adattivo, cioe' la stessa cosa di "acceso", ma decisa altrove.
      thinking:
        this.o.thinking === 'off' ? { type: 'disabled' as const } : { type: 'adaptive' as const },
      // Un motore che riparte dopo essere morto riprende la sua conversazione, non
      // quella da cui era nato: senza, il messaggio dopo ne apriva una nuova.
      ...(this.sessionId
        ? { resume: this.sessionId, forkSession: false }
        : this.o.resume
          ? {
              resume: this.o.resume,
              forkSession: !!this.o.fork,
              ...(this.o.resumeAt ? { resumeSessionAt: this.o.resumeAt } : {}),
            }
          : {}),
      ...(this.o.ide ? { mcpServers: this.o.ide } : {}),
      ...(this.o.plugins?.length ? { plugins: this.o.plugins } : {}),
      // Il ricordo automatico. La CLI non lo fa da se' — provato: dall'Agent SDK non
      // arriva nessun `system/memory_recall` — quindi le note giuste le aggiunge un
      // hook, al momento in cui il tuo messaggio entra (vedi `onPrompt`).
      // Lo stesso hook dice anche se la cartella e' condivisa con altre sessioni vive.
      // PreToolUse e non canUseTool per checkpoint e guardiano: canUseTool la CLI lo
      // salta in Yolo e per gli strumenti gia' permessi nei settings — provato.
      hooks: {
        ...(this.o.recall || this.o.neighbours ? { UserPromptSubmit: [{ hooks: [this.onPrompt] }] } : {}),
        PreToolUse: [{ hooks: [this.onTool] }],
      },
      // Chiamiamo la CLI installata sul PC: senza questo l'SDK cerca il proprio
      // binario nativo, che apposta non impacchettiamo.
      ...(this.o.cliPath ? { pathToClaudeCodeExecutable: this.o.cliPath } : {}),
      env: {
        ...process.env,
        FORCE_COLOR: '0',
        NO_COLOR: '1',
        CLAUDE_AGENT_SDK_CLIENT_APP: 'claude-studio',
      },
    };

    try {
      this.cliVersion = this.o.cliPath ? versionOf(this.o.cliPath) : '';
      this.startedAt = Date.now();
      // Lo stato del mod vive nel processo: un motore nuovo parte con keepwarm spento.
      this.o.emit({ k: 'cache', kw: null });
      this.q = query({ prompt: this.input(++this.gen), options });
      for await (const m of this.q) this.onMessage(m);
    } catch (e) {
      if (!this.disposed) {
        this.o.emit({ k: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    } finally {
      this.setBusy(false);
      this.running = undefined;
      // Il turno di un motore morto non finira' mai: chi e' in fila non deve aspettarlo.
      this.turning = false;

    }
  }

  /**
   * Gli slash command veri della CLI — skill, comandi del progetto, plugin —
   * piu' quelli che fa l'interfaccia da se' (vedi chat/commands.ts). Nel menu
   * stanno insieme: da qui dentro sono la stessa cosa, si scrivono uguale.
   */
  private async publishCommands() {
    try {
      const list = (await this.q?.supportedCommands()) ?? [];
      // Quello che risponde la CLI sono le skill: il tipo del SDK lo dice a chiare
      // lettere ("Information about an available skill"). I comandi classici non
      // stanno in quell'elenco, e per questo vanno aggiunti qui sotto.
      const fromCli = list
        .map((c: any) => ({
          name: String(c.name ?? ''),
          description: String(c.description ?? '').slice(0, 200),
          group: 'skill' as const,
          argumentHint: c.argumentHint ? String(c.argumentHint).slice(0, 60) : undefined,
          aliases: Array.isArray(c.aliases) ? c.aliases.map(String).slice(0, 8) : undefined,
        }))
        .filter((c) => c.name);
      // Il motore vince sui doppioni: "clear" e' suo di nome, ma a eseguirlo e'
      // l'interfaccia — il menu pero' deve mostrarne uno solo.
      const seen = new Set(fromCli.map((c) => c.name));
      const mine = LOCAL_COMMANDS.filter((c) => !seen.has(c.name)).map((c) => ({
        ...c,
        group: 'claude' as const,
      }));
      // I classici per primi. Prima venivano in coda e il menu ne mostrava solo i
      // primi quaranta: con abbastanza skill installate, /clear e /rewind cadevano
      // fuori dall'elenco pur essendo i due che si cercano piu' spesso.
      const items = [...mine, ...fromCli];
      if (!items.length) return;
      this.o.emit({ k: 'commands', items });
    } catch {
      /* una CLI piu' vecchia puo' non saperlo dire: si resta senza elenco */
    }
  }

  /**
   * L'elenco dei modelli lo dice la CLI installata, non una lista scritta a mano
   * qui dentro: cosi' non invecchia, e si porta dietro anche quali livelli di
   * impegno accetta ciascuno.
   */
  private async publishModels() {
    try {
      const list = await this.q?.supportedModels();
      if (!list) return;
      this.o.emit({ k: 'models', items: toChoices(list), cli: this.cliVersion });
    } catch {
      /* una CLI piu' vecchia puo' non saperlo dire: resta la scelta predefinita */
    }
  }

  /**
   * Un messaggio sta entrando: se e' tuo, e dice qualcosa, la memoria aggiunge le
   * note che fanno centro — nome, descrizione e data, mai il corpo: se servono,
   * Claude le legge con memory_read.
   *
   * Salta i messaggi che non sono tuoi (l'autofix, le notifiche della CLI), gli slash
   * command e quelli troppo corti per dire di cosa parlano: «ok», «vai», «grazie».
   */
  private onPrompt = async (input: HookInput): Promise<HookJSONOutput> => {
    const i = input as { hook_event_name?: string; prompt?: unknown; source?: string; session_id?: string };
    if (i.hook_event_name !== 'UserPromptSubmit' || typeof i.prompt !== 'string') return {};
    if (i.source && i.source !== 'user' && i.source !== 'sdk') return {};
    const said = i.prompt.trim();
    const at = this.yours.findIndex((y) => y.text === said);
    if (at < 0) return {};
    const { echo } = this.yours.splice(at, 1)[0];
    const words = echo.trim();
    // Prima dei filtri sotto: il lavoro parte spesso proprio da un «vai».
    let shared: string | null = null;
    try {
      // L'id dall'hook, non quello dell'init: al primo messaggio l'init puo' non essere ancora arrivato.
      shared = this.o.neighbours?.(i.session_id || this.sessionId || '') ?? null;
    } catch {
      shared = null; // una cartella delle sessioni illeggibile non deve fermare il messaggio
    }
    const out = (context: string | null) =>
      context ? { hookSpecificOutput: { hookEventName: 'UserPromptSubmit' as const, additionalContext: context } } : {};
    if (!this.o.recall || words.startsWith('/') || words.length < 15 || words.split(/\s+/).length < 3) return out(shared);
    let got: ReturnType<NonNullable<SessionOptions['recall']>> = null;
    try {
      got = this.o.recall(words);
    } catch {
      got = null; // una memoria illeggibile non deve fermare il messaggio
    }
    if (!got || !got.notes.length) return out(shared);
    this.o.emit({ k: 'recalled', notes: got.notes });
    return out([shared, got.context].filter(Boolean).join('\n\n'));
  };

  /**
   * Prima di ogni strumento, in ogni modo (anche Yolo, anche per i sub-agent):
   * il checkpoint prende com'era il file, e il guardiano ferma le attese in primo
   * piano — misurato sulle sessioni vere: ore di `sleep` e di giri a interrogare
   * CI e produzione mentre nessuno lavorava.
   */
  private onTool = async (input: HookInput): Promise<HookJSONOutput> => {
    const i = input as { hook_event_name?: string; tool_name?: string; tool_input?: Record<string, unknown> };
    if (i.hook_event_name !== 'PreToolUse' || !i.tool_name) return {};
    const ti = i.tool_input ?? {};
    // Com'era prima si prende adesso: qui il file e' ancora quello di partenza.
    try {
      await this.o.beforeTool?.(i.tool_name, ti);
    } catch {
      /* un checkpoint mancato non deve fermare lo strumento */
    }
    const why = i.tool_name === 'Bash' ? waitingLoop(ti) : null;
    return why ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: why } } : {};
  };

  private canUseTool = async (
    toolName: string,
    input: Record<string, unknown>,
    opts: {
      signal: AbortSignal;
      toolUseID: string;
      suggestions?: PermissionUpdate[];
      title?: string;
      displayName?: string;
      description?: string;
      mcpServer?: { name: string; source: string };
      agentID?: string;
    }
  ): Promise<PermissionResult> => {
    return this.o.ask({
      id: opts.toolUseID,
      tool: toolName,
      input,
      title: opts.title,
      displayName: opts.displayName,
      description: opts.description,
      suggestions: opts.suggestions,
      signal: opts.signal,
      mcpServer: opts.mcpServer,
      ...(opts.agentID ? { agentId: opts.agentID } : {}),
    });
  };

  /** Ferma un agente solo (stop_task): arrivera' la sua task_notification 'stopped'. */
  async stopTask(taskId: string) {
    try {
      await this.q?.stopTask(taskId);
    } catch {
      /* gia' finito, o motore andato: niente da fermare */
    }
  }

  // ---- traduzione dei messaggi SDK in eventi per la webview --------------

  private onMessage(m: SDKMessage) {
    switch (m.type) {
      case 'system':
        // Lo stato del mod keepwarm, a ogni cambio (vedi mod/keepwarm/hooks/register.ts).
        if ((m as any).subtype === 'ui_log' && (m as any).plugin === 'keepwarm') {
          const kw = keepwarmState((m as any).text);
          if (kw) this.o.emit({ k: 'cache', kw });
          return;
        }
        if (m.subtype === 'init') {
          this.sessionId = m.session_id;
          this.model = m.model;
          // 'none' = login claude.ai (o un token): la cache dura un'ora. Una chiave API, 5 minuti.
          const src = (m as any).apiKeySource;
          this.ttl = src && src !== 'none' ? '5m' : '1h';
          this.o.emit({ k: 'session', id: m.session_id, model: m.model, cwd: this.o.cwd });
          void this.publishCommands();
          void this.publishModels();
        }
        // La modalita' vera la dice la CLI: all'inizio di ogni turno, e ogni volta che
        // cambia — anche quando a cambiarla e' Claude, entrando in plan mode da solo.
        // Il bottone della testata la deve seguire, e con lui le regole del plan mode
        // (vedi chat/controller.ts, `cliMode`).
        {
          const pm = (m as { permissionMode?: unknown }).permissionMode;
          if ((m.subtype === 'init' || (m as any).subtype === 'status') && typeof pm === 'string' && pm) {
            this.o.permissionMode = pm as PermissionMode; // anche quella cambiata da Claude
            this.o.emit({ k: 'cli_mode', value: pm });
          }
        }
        // La lista degli slash command puo' cambiare a meta' sessione (skill trovate
        // per strada): quando cambia si rilegge, non si tiene quella vecchia.
        if ((m as any).subtype === 'commands_changed') void this.publishCommands();
        // Le task, come le racconta la CLI di oggi. Tre messaggi, tre notizie:
        // e' nata, sta facendo questo, e' finita cosi'. Vedi il wire 'task'.
        this.onTask(m as any);
        return;

      case 'stream_event':
        this.onStreamEvent(m.event as any, m.parent_tool_use_id ?? null);
        return;

      case 'assistant': {
        // La risposta di /keepwarm: non e' un turno e non va in chat, e' lo stato del mod.
        if ((m as any).message?.model === '<synthetic>') {
          const c = (m as any).message?.content;
          const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((b: any) => b?.text ?? '').join('') : '';
          const kw = keepwarmState(text);
          if (kw) {
            this.o.emit({ k: 'cache', kw });
            return;
          }
        }
        // Solo il filo principale: un sub-agente ha una finestra sua, e prenderla
        // per buona farebbe crollare la percentuale del discorso principale.
        if (!m.parent_tool_use_id) {
          const said = String((m as any).message?.model ?? '');
          if (said) this.served = said;
          const u: any = (m as any).message?.usage;
          if (u) {
            const c: TurnCtx = {
              input: u.input_tokens ?? 0,
              cacheRead: u.cache_read_input_tokens ?? 0,
              cacheCreate: u.cache_creation_input_tokens ?? 0,
              output: u.output_tokens ?? 0,
            };
            if (c.input + c.cacheRead + c.cacheCreate + c.output > 0) {
              this.ctx = c;
              this.cacheAt = Date.now(); // una richiesta vera del filo principale: la cache riparte da qui
            }
          }
        }
        this.onAssistant(m.message.id, m.message.content as any[], m.parent_tool_use_id ?? null);
        return;
      }

      case 'user':
        this.onToolResults(m.message.content as any, (m as any).tool_use_result);
        return;

      case 'result': {
        // La chiusura di un comando di un mod: zero turni, niente da dire. Prima di
        // toccare lo streaming, che puo' essere di un turno partito subito dietro.
        // Solo la sua, riconosciuta dal testo e non da un contatore: anche /compact o un
        // errore precoce chiudono a zero turni, e un contatore rimasto alto per un result
        // mai arrivato li inghiottiva lasciando il busy acceso.
        if ((m as any).num_turns === 0 && KEEPWARM_RESULT.test(String((m as any).result ?? ''))) return;

        this.acc.clear();
        this.msgOf.clear();
        // Da 2.1.336 anche un `success` puo' chiudere con is_error (auto mode che non ha
        // potuto controllare un'azione): e' un turno fallito come gli altri.
        const ok = m.subtype === 'success' && !m.is_error;
        const models = this.turnUsage((m as any).modelUsage);
        const c = this.ctx;
        this.o.emit({
          k: 'turn_end',
          ok,
          totalUsd: (m as any).total_cost_usd ?? 0,
          turnUsd: models.reduce((s, u) => s + u.costUsd, 0),
          durationMs: (m as any).duration_ms ?? 0,
          // Contesto occupato dall'ultima chiamata, non la somma del turno.
          tokens: c.input + c.cacheRead + c.cacheCreate + c.output,
          ctx: c,
          models,
          model: this.served,
          effort: this.o.effort ?? '',
        });
        // L'orologio della cache: da quando corre, quanto dura, e quanto si riscrive se scade.
        if (this.cacheAt) {
          this.o.emit({ k: 'cache', at: this.cacheAt, ttl: this.ttl, tokens: c.input + c.cacheRead + c.cacheCreate + c.output });
        }
        // Il turno fallito lo dice turn_end; il banner solo se il testo non e' gia' in chat:
        // un `success` con is_error porta in `result` l'ultimo messaggio della CLI, che
        // l'errore l'ha gia' scritto lei come risposta.
        if (!ok) {
          const msg = (m as any).result;
          if (typeof msg === 'string' && msg.trim() && msg.trim() !== this.lastSaid) this.o.emit({ k: 'error', message: msg });
        }
        this.lastSaid = '';
        // Dove scatta davvero la compattazione: una domanda per turno, e 'summary' non
        // riconta niente col token-count. Una CLI che non la sa resta col ripiego.
        void this.q
          ?.getContextUsage({ detail: 'summary' })
          .then((u) => {
            const at = u.isAutoCompactEnabled && u.autoCompactThreshold ? u.autoCompactThreshold : u.maxTokens;
            if (at > 0) this.window = { max: Math.max(u.rawMaxTokens || 0, u.maxTokens, at), at };
          })
          .catch(() => {});
        this.setBusy(false);
        // Turno chiuso — bene o male, interrotto compreso: tocca a chi e' in fila.
        this.turning = false;
        this.wake?.();
        return;
      }
    }
  }

  /**
   * Cosa ha consumato *questo* turno, modello per modello.
   *
   * `result.modelUsage` e' cumulativo sulla sessione — e comprende sub-agent,
   * sidechain e compattazioni, che `result.usage` invece lascia fuori — quindi il
   * turno e' la differenza col turno prima. Un `/clear` a meta' sessione azzera il
   * conteggio del motore: si vede da un numero che va all'indietro, e in quel caso
   * il valore grezzo *e'* gia' il turno.
   */
  private turnUsage(now: unknown): TurnModelUsage[] {
    const cur = (now ?? {}) as Record<string, any>;
    const out: TurnModelUsage[] = [];
    for (const [model, u] of Object.entries(cur)) {
      const p = this.usedBefore[model];
      const reset = !p || (u.inputTokens ?? 0) < (p.inputTokens ?? 0);
      const was = reset ? undefined : p;
      const d: TurnModelUsage = {
        model,
        input: (u.inputTokens ?? 0) - (was?.inputTokens ?? 0),
        output: (u.outputTokens ?? 0) - (was?.outputTokens ?? 0),
        cacheRead: (u.cacheReadInputTokens ?? 0) - (was?.cacheReadInputTokens ?? 0),
        cacheCreate: (u.cacheCreationInputTokens ?? 0) - (was?.cacheCreationInputTokens ?? 0),
        costUsd: (u.costUSD ?? 0) - (was?.costUSD ?? 0),
        contextWindow: u.contextWindow ?? 0,
      };
      // Un modello che questo turno non ha toccato resta nell'elenco cumulativo: la
      // sua differenza e' zero, e una riga di zeri non e' una notizia.
      if (d.input || d.output || d.cacheRead || d.cacheCreate || d.costUsd) out.push(d);
    }
    this.usedBefore = cur;
    return out;
  }

  private onStreamEvent(ev: any, parent: string | null) {
    const thread = parent ?? '';
    const key = `${thread}#${ev?.index}`;

    switch (ev?.type) {
      case 'message_start':
        this.msgOf.set(thread, ev.message?.id || `m${Date.now()}`);
        // si azzera solo il proprio filo: quello del sub-agent va avanti per conto suo
        for (const k of [...this.acc.keys()]) if (k.startsWith(thread + '#')) this.acc.delete(k);
        if (this.streamed.size > 64) this.streamed.clear();
        if (!parent) this.o.emit({ k: 'turn_start' });
        return;

      case 'content_block_start': {
        const kind = blockKind(ev.content_block?.type);
        if (!kind) return; // tool_use: lo prende il messaggio completo, con l'input gia' valido
        const msgId = this.msgOf.get(thread) || 'm';
        const id = `${msgId}_${ev.index}`;
        this.acc.set(key, { id, kind, text: '' });
        this.streamed.add(msgId);
        this.o.emit({ k: 'block_start', id, kind, parent });
        return;
      }

      case 'content_block_delta': {
        const b = this.acc.get(key);
        if (!b) return;
        const d = ev.delta;
        const thinking = d?.type === 'thinking_delta';
        const text = d?.type === 'text_delta' ? d.text : thinking ? d.thinking : '';
        if (!text) return;
        b.text += text;
        this.o.emit({ k: 'delta', id: b.id, kind: b.kind, text, parent });
        return;
      }

      // Il confine giusto per chiudere un blocco e' questo, non il messaggio
      // assistant completo: quello arriva PRIMA che il blocco finisca di scorrere,
      // e chiudere li' lasciava per strada i frammenti arrivati dopo.
      case 'content_block_stop': {
        const b = this.acc.get(key);
        if (!b) return;
        this.acc.delete(key);
        this.o.emit({ k: 'block_final', id: b.id, kind: b.kind, text: b.text, parent });
        return;
      }
    }
  }

  /**
   * Del messaggio assistant completo servono i tool: hanno l'input gia' valido,
   * mentre in streaming arriva a pezzi di JSON. Il testo lo possiede lo streaming;
   * si prende da qui solo se per quel messaggio lo streaming non ha prodotto niente.
   */
  private onAssistant(msgId: string, content: any[], parent: string | null) {
    if (!Array.isArray(content)) return;
    if (!parent) {
      for (const b of content) if (b?.type === 'text' && b.text) this.lastSaid = String(b.text).trim();
    }
    const viaStream = this.streamed.has(msgId);
    content.forEach((b, i) => {
      if (b?.type === 'tool_use') {
        this.o.emit({ k: 'tool_start', id: b.id, name: b.name, input: b.input, parent });
        return;
      }
      if (viaStream) return;
      const kind = blockKind(b?.type);
      if (!kind) return;
      const text = kind === 'text' ? b.text ?? '' : b.thinking ?? '';
      this.o.emit({ k: 'block_final', id: `${msgId}_${i}`, kind, text, parent });
    });
  }

  /**
   * Gli esiti dei tool si agganciano per `tool_use_id`, mai per posizione:
   * con piu' tool in parallelo la posizione attacca l'esito al tool sbagliato.
   */
  private onToolResults(content: any, result?: any) {
    if (!Array.isArray(content)) return;
    const blocks = content.filter((b) => b?.type === 'tool_result');
    // Il risultato strutturato e' del messaggio, non del blocco: vale solo se il blocco e' uno.
    // Per una chiamata Agent porta l'id dell'agente e il rapporto intero, senza la coda per il modello.
    const agent = blocks.length === 1 && result && typeof result.agentId === 'string' ? result : null;
    const report = agent && Array.isArray(agent.content) ? flatten(agent.content) : '';
    for (const b of blocks) {
      this.o.emit({
        k: 'tool_end',
        id: b.tool_use_id,
        ok: !b.is_error,
        text: flatten(b.content),
        ...(agent ? { agentId: agent.agentId } : {}),
        ...(report ? { report } : {}),
      });
    }
  }
}

/**
 * Il genere di una task che non e' un sub-agent: una shell in sottofondo, un
 * workflow, uno strumento MCP lasciato a lavorare. Nell'ufficio sono gente al lavoro
 * come gli altri, e "Bash" dice che cosa sono meglio di un nome vuoto.
 */
function kindOf(type?: string, workflow?: string): string | undefined {
  switch (type) {
    case undefined:
    case '':
    case 'local_agent':
      return undefined;
    case 'local_bash':
      return 'Bash';
    case 'local_workflow':
      return workflow || 'Workflow';
    case 'remote_agent':
      return 'Remote';
    case 'mcp_task':
      return 'MCP';
    default:
      return type;
  }
}

function blockKind(t: unknown): 'text' | 'thinking' | null {
  if (t === 'text') return 'text';
  if (t === 'thinking' || t === 'redacted_thinking') return 'thinking';
  return null;
}

function flatten(c: unknown): string {
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c
    .map((p: any) => (typeof p === 'string' ? p : p?.type === 'text' ? p.text : ''))
    .filter(Boolean)
    .join('\n');
}

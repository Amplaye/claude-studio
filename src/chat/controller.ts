// Lo stato della chat sta qui, non nelle viste. La stessa conversazione puo' essere
// aperta insieme nel pannello laterale e come scheda a tutto schermo: chi si attacca
// dopo si riprende la storia e vede esattamente quello che vede l'altra faccia.
import * as vscode from 'vscode';
import * as fs from 'node:fs';
import * as nodePath from 'node:path';
import type { PermissionResult, PermissionUpdate } from '@anthropic-ai/claude-agent-sdk';
import { claudeCliVersion, findClaudeCli, onCliReset } from '../engine/cli';
import { askModels, familyOf, latestOnly } from '../engine/models';
import type {
  AskKind,
  AskQuestion,
  ModelChoice,
  Mode,
  Pasted,
  Prefs,
  SentFile,
  Skin,
  Thinking,
  Wire,
} from '../engine/protocol';
import { SKINS, needsThinking } from '../engine/protocol';
import { pickFiles, previewFile, readAttachment, stashFile } from './attach';
import { type CommandHost, runLocalCommand } from './commands';
import { inPlans, planDecision } from './planGuard';
import { planName, planSavedMessage } from './planReady';
import { defaultMode, plansDir } from '../context/paths';
import { Checkpoints } from './checkpoints';
import { DEFAULT_PREFS } from '../engine/protocol';
import { ideServer } from '../engine/ide';
import { memoryServer } from '../memory/server';
import { recall, recallContext } from '../memory/memory';
import { setChatBadge } from './badge';
import { owned } from '../context/owned';
import {
  currentSelection,
  diagnosticsSettled,
  errorBaseline,
  fileKey,
  findFiles,
  findSymbols,
  newErrors,
  workspaceRoot,
} from './editor';
import type { AskRequest } from '../engine/session';
import { Session } from '../engine/session';
import { AUTOFIX_LEAD, recentSessions, replaySession, replayUntil, subagentLog } from './history';
import { type Past, page, seqIndex, slimToolEnd } from './pages';
import { sound } from './sound';
import { tips } from './tips';
import { forgetSession, inWorktreeOf, liveSessions, neighbourNotice, readSessionNames, writeSessionName } from '../context/sessions';
import { announceLang, t } from '../shared/i18n';
import { openWeb } from '../shared/browser';
import { tasks } from '../tasks/store';
import { agentStep, stepWhat } from '../tasks/steps';

export interface Surface {
  readonly kind: 'view' | 'panel';
  post(e: Wire): void;
}

/** Oltre questo si buttano via gli eventi piu' vecchi: e' solo materiale da ridisegno. */
const MAX_HISTORY = 4000;

/**
 * Le versioni delle conversazioni, uniche in tutta l'estensione: ogni chat ne prende
 * una nuova quando nasce e ogni volta che si azzera. Una pagina di storia chiesta da
 * una faccia porta quella che aveva in mano, e se nel frattempo la faccia e' passata a
 * un'altra conversazione — o la stessa si e' azzerata — la domanda non vale piu'.
 * Uniche e non per chat: due chat appena nate avrebbero tutte e due la versione 1.
 */
let epochs = 0;

/** Le scelte restano fra una finestra e l'altra: sono tue, non del progetto. */
const PREFS_KEY = 'claudeStudio.prefs';
/**
 * L'elenco dei modelli lo dice la CLI a sessione accesa. Si tiene da parte l'ultimo
 * che ha detto, cosi' il menu ha gia' qualcosa da mostrare prima del primo messaggio.
 */
const MODELS_KEY = 'claudeStudio.models';
/**
 * Quale versione della CLI l'ha detto. L'elenco messo da parte vale finche' sul disco
 * c'e' quella: dopo un aggiornamento parla dei modelli di ieri (vedi `freshModels`).
 * Chiave a parte e non dentro l'elenco: le versioni precedenti leggono ancora un array.
 */
const MODELS_CLI_KEY = 'claudeStudio.models.cli';
// v2: i comandi salvati dalle versioni precedenti non hanno il campo `group`, e senza
// quello finirebbero tutti sotto "Comandi di Claude" — skill comprese — fino al primo
// messaggio della sessione. Cambiare chiave li ignora invece di mostrarli mal divisi.
const COMMANDS_KEY = 'claudeStudio.commands.v2';
/**
 * L'ultima conversazione di *questo* progetto. Ricaricando la finestra il processo
 * muore e la cronologia in memoria se ne va con lui, ma la trascrizione resta sul
 * disco: basta ricordarsi quale, e si torna al lavoro dove lo si era lasciato.
 * Sta in workspaceState perche' una sessione appartiene al progetto, non a te.
 */
const LAST_SESSION_KEY = 'claudeStudio.lastSession';

/** L'ultima modalita' scelta dalla testata: il punto di partenza se i settings tacciono. */
const MODE_KEY = 'claudeStudio.lastMode';

/**
 * Il modello da mettere quando non ce n'e' uno scelto. Non essendoci piu'
 * l'"automatico", qualcuno deve pur essere acceso: si prende quello che la CLI
 * indica come consigliato — ma il suo nome vero, non l'alias 'default', se no
 * sulla carta non si vedrebbe quale sta lavorando. Se l'alias non si sa
 * sciogliere si ripiega sul primo modello vero dell'elenco.
 */
function pickDefaultModel(items: ModelChoice[]): string {
  const real = items.filter((m) => m.value && m.value !== 'default');
  const rec = items.find((m) => m.recommended);
  if (rec?.resolved) {
    // Prima quello che *e'* il consigliato — per nome, o perche' la CLI lo risolve
    // nello stesso modello — e solo dopo quello che gli somiglia ("claude-sonnet-4-5[1m]"
    // → il modello vero col nome piu' corto). Nell'ordine inverso «claude-opus-5-5»
    // comincia con «claude-opus-5»: si sceglieva Opus 5 al posto del 5.5 consigliato,
    // a chiunque non avesse ancora scelto un modello.
    const hit =
      real.find((m) => m.value === rec.resolved) ??
      real.find((m) => m.resolved === rec.resolved) ??
      real.find((m) => rec.resolved.startsWith(m.value));
    if (hit) return hit.value;
  }
  return real[0]?.value ?? '';
}

/**
 * Un modello che non c'e' piu' (Opus 4.8, o il Fable 5.1 tolto perche' ne e' uscito
 * uno nuovo) passa al suo successore, non al consigliato: chi aveva scelto Haiku per
 * spendere poco non deve ritrovarsi su Opus. '' se la famiglia non c'e'.
 */
function sameFamily(items: ModelChoice[], gone: string): string {
  const fam = familyOf(gone)?.family;
  if (!fam) return '';
  return items.find((m) => m.value !== 'default' && familyOf(m.resolved)?.family === fam)?.value ?? '';
}

/**
 * Il livello da accendere quando quello salvato non vale piu' e uno bisogna pur
 * sceglierlo. "Alto" se il modello ce l'ha: e' il livello a cui la CLI stessa lavora
 * di serie sui modelli grossi, ed e' l'ultimo che non obbliga ad accendere il
 * ragionamento — cosi' scegliere per te non ti cambia anche l'altra manopola.
 * Se non c'e', l'ultimo che offre.
 */
function defaultEffort(levels: string[]): string {
  return levels.includes('high') ? 'high' : levels[levels.length - 1] ?? '';
}

interface Pending {
  req: AskRequest;
  kind: AskKind;
  settle: (r: PermissionResult) => void;
}

/** Un contatore per dare a ogni chat un nome interno che non si ripete. */
let keySeq = 0;

/**
 * Ogni chat viva, sotto la sua chiave.
 *
 * La barra di contesto sa da `owned` quale conversazione sta in quale chat, ma sapere
 * chi la tiene non basta per farci qualcosa: chiudere una card vuol dire azzerare
 * *quella* conversazione, e per farlo serve il controller in mano. Le schede le trova
 * ChatPanel.byKey; la chat della sidebar non e' una scheda e li' non c'e'.
 */
/** Gli strumenti che scrivono davvero su un file. Gli altri non sporcano niente. */
const WRITERS = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit']);

/**
 * Il nome col quale il modello vede lo strumento che scrive il piano: e' il nostro,
 * ospitato nel server MCP dell'estensione (engine/ide.ts). Il gemello di questa riga
 * sta in `webview/chat.js` — la webview non e' bundlata e non puo' importare da qui.
 */
const PLAN_TOOL = 'mcp__editor__plan';

/** Un percorso puo' arrivare relativo o gia' intero: qui diventa sempre intero. */
/** Il file che uno strumento di scrittura sta per toccare. */
function writtenFile(input: unknown): string {
  const i = (input ?? {}) as { file_path?: unknown; path?: unknown };
  return String(i.file_path || i.path || '');
}

function absolute(p: string): string {
  return /^([a-zA-Z]:[\\/]|\/)/.test(p) ? p : nodePath.join(workspaceRoot(), p);
}

/**
 * Gli strumenti di Studio: il ponte con l'editor e la memoria. Non chiedono mai, in
 * nessuna modalita': leggono, o mostrano qualcosa a te — una scheda per chiederti se
 * Claude puo' guardare i file aperti sarebbe solo rumore.
 */
const OUR_TOOLS = /^mcp__(editor|memoria)__/;

/** Le due chiamate alla memoria: nell'ufficio, chi le fa va all'archivio. */
const MEMORY_TOOL = /^mcp__memoria__memory_(search|read)$/;

/** Le modalita' che la testata sa mostrare. `dontAsk` e `auto` la CLI le conosce, noi no. */
const MODES = new Set<string>(['default', 'acceptEdits', 'plan', 'bypassPermissions']);

/** Il contesto con cui il plan mode giudica: la cartella dei piani di questo progetto. */
function planCtx() {
  const cwd = workspaceRoot();
  return { plansDir: plansDir(cwd), platform: process.platform, cwd };
}

/**
 * Quante volte l'autofix puo' riprovare su uno stesso messaggio.
 *
 * Due, e non e' un numero scelto a caso: il primo giro sistema gli errori veri, il
 * secondo quelli che ha introdotto sistemando i primi. Da li' in poi, se non ne e'
 * venuto fuori, non ne verra' fuori — e ogni giro in piu' e' un turno intero pagato
 * per vedere lo stesso errore. Al terzo si ferma e te lo dice.
 */
const FIX_ROUNDS = 2;

/**
 * Il passo in corso, in tre parole, per la card del contesto.
 *
 * Il nome dello strumento piu' la sola cosa che dice qualcosa: il file, il comando,
 * il motivo di ricerca. Un percorso si riduce al nome del file — nella colonna del
 * contesto ci stanno quaranta caratteri, e i primi trenta di un percorso assoluto
 * sono sempre gli stessi.
 */
function stepLabel(name: string, input: unknown): string {
  const what = stepWhat(input);
  return what ? `${name} ${what}` : name;
}

export const chats = new Map<string, ChatController>();

export class ChatController {
  private session?: Session;
  /** Quello che si e' detto, numerato: e' da qui che escono le pagine (vedi pages.ts). */
  private history: Past[] = [];
  /** Il numero dell'ultimo evento messo in storia. */
  private seq = 0;
  /** La versione di questa conversazione: cambia a ogni azzeramento (vedi `epochs`). */
  private epoch = ++epochs;
  /** I blocchi con dei pezzetti di streaming in storia, da buttare quando si chiudono. */
  private streaming = new Set<string>();
  /** Com'era il codice prima di ogni messaggio: e' quello che "/rewind" rimette. */
  private readonly checkpoints = new Checkpoints();
  private surfaces = new Set<Surface>();
  private busy = false;
  /** L'orologio della cache, fuso dai pezzi che manda il motore (vedi il wire 'cache'). */
  private cache?: Extract<Wire, { k: 'cache' }>;
  /**
   * I file che questo turno ha scritto, e cosa ci ha scritto dentro.
   *
   * Serve a sapere, a fine turno, dove andare a cercare gli errori che prima non
   * c'erano. Chiave = il `tool_use_id`, perche' il nome del file lo dice la chiamata
   * e l'esito la risposta, e fra le due possono passarne altre tre.
   */
  private writing = new Map<string, string>();
  /** I file toccati dal turno in corso, per nome intero. Si azzera a ogni messaggio tuo. */
  private touched = new Set<string>();
  /**
   * Gli errori che ogni file aveva prima che questo messaggio lo scrivesse la prima
   * volta (vedi `baseline`). Una promessa: se l'editor tarda, lo strumento non
   * aspetta oltre il dovuto, e la risposta si raccoglie a fine turno.
   */
  private errorsBefore = new Map<string, Promise<string[]>>();
  /** Quante volte l'autofix e' gia' ripartito su questo messaggio. */
  private fixRound = 0;
  private mode: Mode = 'bypassPermissions';
  /**
   * La modalita' l'hai scelta tu (o non c'e' un `defaultMode` nei settings, e allora
   * vale Yolo, com'e' sempre stato): si dice al motore. Altrimenti si tace, e la CLI
   * parte da quella dei settings — e' cosi' che "/permissions" conta qualcosa.
   */
  private modeChosen = true;
  /** L'hai cambiata dalla testata, in questa chat. */
  private picked = false;
  /**
   * L'ultima modalita' detta dalla CLI. Conta solo quando cambia: lo stesso valore
   * ripetuto a ogni turno non dice niente, e puo' arrivare in ritardo su un cambio
   * appena chiesto dalla testata — preso per buono, riporterebbe indietro il bottone.
   */
  private cliSaid = '';
  /**
   * La modalita' in cui la CLI e' davvero, confermata da lei (init, status, o la
   * risposta a setPermissionMode). Il Yolo approva da solo solo quando e' questa:
   * finche' il passaggio e' in volo le richieste si fanno, e le chiude `allowAllPending`.
   */
  private cliIn = '';
  /**
   * Il file del piano scritto in plan mode, appena lo si vede passare: e' quello che
   * la scheda «Piano pronto» mostrera' (vedi `planFile`). Si azzera a ogni messaggio.
   */
  private planWritten = '';
  /** Quando e' partito l'ultimo messaggio tuo: il ripiego per trovare il piano. */
  private turnSince = 0;
  /** Conversazione da riprendere alla prossima accensione del motore. */
  private resume?: { id: string; fork: boolean; at?: string };
  /**
   * La conversazione che questa chat ha davanti adesso, motore acceso o spento.
   * Va detta alle facce (wire `sid`): e' quello che ognuna si mette da parte per
   * ritrovarla dopo un reload della finestra. Vuota = schermata nuova.
   */
  private sid = '';
  /**
   * Una riapertura per volta. Al reload la richiesta puo' arrivare due volte quasi
   * insieme — dalla scheda che torna e dal segnaposto del progetto — e senza una
   * coda la stessa conversazione verrebbe riletta e ridisegnata due volte.
   */
  private opening: Promise<void> = Promise.resolve();
  /**
   * Una scheda ha gia' detto qual e' la sua conversazione, tornando da un reload —
   * anche se la risposta e' "nessuna". Da quel momento il segnaposto del progetto
   * (vedi `restoreLast`) non ha piu' niente da dire: la scheda lo sa meglio di lui.
   */
  private claimed = false;
  /**
   * Quello che si vede adesso l'ha rimesso il segnaposto del progetto, e nessuno
   * l'ha ancora toccato. E' roba di ripiego: se poi arriva la scheda vera con la
   * sua conversazione, quella ha la precedenza e questa si lascia sostituire.
   */
  private provisional = false;
  /**
   * Si sta ridisegnando una trascrizione. Gli eventi passano dalla stessa strada di
   * quelli vivi, ed e' giusto per il piano e per le card; ma una ricerca nella memoria
   * o un messaggio fra aiutanti di ieri, ripassati tutti d'un fiato, nell'ufficio
   * farebbero alzare qualcuno adesso e volare dieci buste insieme.
   */
  private replaying = false;
  /** Permessi in attesa di risposta, per tool_use_id. */
  private pending = new Map<string, Pending>();
  private prefs: Prefs;
  private models: ModelChoice[];
  /** La versione della CLI che ha detto `models`; '' se non si sa. */
  private modelsFrom: string;
  private readonly offCli: () => void;
  private commands: { name: string; description: string }[];
  /**
   * Il bollino sull'icona e' uno solo per finestra: lo governa il principale.
   * La barra di contesto invece li ascolta tutti — ogni scheda e' una conversazione
   * vera, con i suoi token, e prima erano tre e se ne vedeva una.
   */
  private readonly primary: boolean;
  /** Chi e' questa chat per la barra di contesto: uno per controller, stabile. */
  readonly key: string;
  private titleFns = new Set<() => void>();

  constructor(
    private readonly ctx: vscode.ExtensionContext,
    opts?: { primary?: boolean }
  ) {
    this.primary = opts?.primary !== false;
    this.key = 'chat' + ++keySeq;
    chats.set(this.key, this);
    this.prefs = { ...DEFAULT_PREFS, ...(ctx.globalState.get<Partial<Prefs>>(PREFS_KEY) ?? {}) };
    // Migrazione: suoni rimossi → si torna a coccola
    if ((this.prefs.sound as string) === 'bell' || (this.prefs.sound as string) === 'soft') {
      this.prefs.sound = 'cozy';
    }
    // L'elenco messo da parte da una versione precedente puo' parlare di modelli
    // che non esistono piu': si tiene solo se e' nel formato di oggi, tanto al
    // primo messaggio la CLI lo ridice comunque.
    // E messo da parte prima che si tenesse solo l'ultima di ogni famiglia: si
    // rifiltra qui, se no le versioni vecchie tornano fino al prossimo elenco.
    this.models = latestOnly(
      (ctx.globalState.get<ModelChoice[]>(MODELS_KEY) ?? []).filter((m) => typeof m?.resolved === 'string')
    );
    this.modelsFrom = ctx.globalState.get<string>(MODELS_CLI_KEY) ?? '';
    this.commands = ctx.globalState.get<{ name: string; description: string }[]>(COMMANDS_KEY) ?? [];
    this.freshModels(false);
    this.startMode();
    // L'aggiornamento automatico gira mezzo minuto dopo l'avvio, cioe' a schede gia'
    // aperte: quando cambia la CLI, ognuna ricontrolla il suo elenco.
    this.offCli = onCliReset(() => this.freshModels(true));
  }

  attach(s: Surface) {
    this.surfaces.add(s);
    this.readopt();
  }

  detach(s: Surface) {
    this.surfaces.delete(s);
  }

  /** Questa conversazione ha ancora una faccia a schermo? */
  hasFaces(): boolean {
    return this.surfaces.size > 0;
  }

  /**
   * Rimette la card di questa conversazione se era stata tolta.
   *
   * Chiudendo la scheda principale la card sparisce (vedi ChatPanel): la
   * conversazione non era piu' da nessuna parte, e una card che dice "sei qui" mentre
   * non c'e' nessun "qui" e' una bugia. Ma la conversazione in memoria c'e' ancora, e
   * riaprendo la scheda si torna dentro — quindi la card deve tornare con lei. Senza
   * questo tornerebbe solo al messaggio successivo, e nel frattempo il pannello
   * direbbe che non hai niente aperto mentre stai leggendo la conversazione.
   */
  private readopt() {
    if (owned.all().some((s) => s.key === this.key)) return;
    const id = this.session?.sessionId ?? this.resume?.id ?? '';
    if (!id) return;
    const first = this.history.find((h) => h.e.k === 'user')?.e as { text?: string } | undefined;
    owned.adopt(this.key, id, currentCwd(), (first?.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 80));
  }

  // ---- come si chiama questa conversazione --------------------------------
  //
  // "Claude Studio #2" non dice niente: con tre schede aperte sono tre etichette
  // identiche e per sapere dove sei devi aprirle a una a una. Il nome e' quello
  // della conversazione — quello che le hai dato, o la prima cosa che hai scritto.

  /** Il nome da scrivere sulla scheda. */
  name(): string {
    const mine = owned.all().find((s) => s.key === this.key);
    const given = mine?.id ? readSessionNames()[mine.id] : '';
    const text = (given || mine?.title || '').replace(/\s+/g, ' ').trim();
    if (!text) return 'Claude Studio';
    return text.length > 42 ? text.slice(0, 41).trimEnd() + '…' : text;
  }

  /** La lingua scelta: serve alle poche scritte che nascono qui e non nella pagina. */
  lang() {
    return this.prefs.lang;
  }

  /** Ogni volta che quel nome puo' essere cambiato. */
  onTitle(fn: () => void): vscode.Disposable {
    this.titleFns.add(fn);
    return { dispose: () => this.titleFns.delete(fn) };
  }

  private titleChanged() {
    for (const fn of this.titleFns) {
      try {
        fn();
      } catch {
        /* un titolo non deve poter buttare giu' la chat */
      }
    }
  }

  /** Rinomina la conversazione aperta qui. Il nome resta scritto sul disco. */
  async rename() {
    const mine = owned.all().find((s) => s.key === this.key);
    if (!mine?.id) {
      void vscode.window.showInformationMessage(
        t(this.prefs.lang, 'rename.none')
      );
      return;
    }
    const val = await vscode.window.showInputBox({
      prompt: t(this.prefs.lang, 'rename.prompt'),
      value: readSessionNames()[mine.id] || mine.title || '',
      placeHolder: t(this.prefs.lang, 'rename.placeholder'),
    });
    if (val === undefined) return; // annullato
    writeSessionName(mine.id, val.trim());
    this.titleChanged();
  }

  /** Il saluto e' per forza per singola faccia: dice anche quale faccia e'. */
  hello(s: Surface) {
    const cwd = currentCwd();
    const cli = findClaudeCli(cliSetting());
    s.post({
      k: 'hello',
      cwd,
      project: cwd.split(/[\\/]/).pop() || cwd,
      cliVersion: cli ? claudeCliVersion(cli) : '',
      surface: s.kind,
      tip: tips.next(),
      // Di chi e' questa faccia, adesso. Nell'ufficio una scheda sola ne tiene tante e
      // le cambia senza ricaricare la pagina: e' da qui che la pagina sa di essere
      // passata a un'altra conversazione, e che il testo non ancora mandato e' rimasto
      // a quella di prima (vedi la bozza in chat.js).
      key: this.key,
      sid: this.sid,
      past: this.history.length > 0,
    });
    // Le preferenze di adesso, non quelle che questa chat si era messa da parte: nel
    // frattempo puo' averle cambiate un'altra conversazione (vedi syncPrefs).
    this.syncPrefs();
    s.post({ k: 'mode', value: this.mode });
    s.post({ k: 'prefs', value: this.prefs });
    if (this.models.length) s.post({ k: 'models', items: this.models });
    if (this.commands.length) s.post({ k: 'commands', items: this.commands });
    s.post({ k: 'neighbours', items: this.neighbours });
    // La coda della conversazione, in un colpo solo. Il resto la pagina lo chiede
    // scorrendo in su (vedi `older`): rimandarla tutta, un evento per messaggio, era
    // quello che rendeva lento ogni cambio di conversazione.
    if (this.history.length) s.post(this.pageWire('replay', this.history.length));
    // Una faccia che si attacca a una conversazione gia' in corso deve saperne l'id
    // subito: e' quello che si mettera' da parte per riaprirla al prossimo reload.
    s.post({ k: 'sid', id: this.sid });
    // E se sta lavorando, da quando: l'orologio della testata riparte da li', non da zero.
    s.post(this.busy ? { k: 'busy', value: true, since: this.turnSince || undefined } : { k: 'busy', value: false });
    if (this.cache) s.post(this.cache);
  }

  /** Una pagina della storia, quella che finisce prima dell'evento in posizione `end`. */
  private pageWire(k: 'replay' | 'older', end: number): Wire {
    const p = page(this.history, end, end >= this.history.length, this.seq + 1);
    // Il tuo ultimo messaggio sta in cima alla chat anche se la coda non arriva fin li'.
    let i = end - 1;
    while (k === 'replay' && i >= 0 && this.history[i].e.k !== 'user') i--;
    const pin = k === 'replay' && i >= 0 && this.history[i].n < p.first ? this.history[i].e : undefined;
    return { k, key: this.key, epoch: this.epoch, ...p, ...(pin ? { pin } : {}) };
  }

  /**
   * La pagina chiede quello che c'era prima del suo primo evento: e' scorsa in su
   * fino in cima. Se nel frattempo la conversazione e' cambiata — azzerata, riaperta,
   * o la faccia e' passata a un'altra — la domanda non vale piu' e non si risponde.
   */
  older(s: Surface, before: number, epoch: number) {
    if (epoch !== this.epoch) return;
    s.post(this.pageWire('older', seqIndex(this.history, before)));
  }

  // ---- le scelte della testata (modello, impegno, pensiero, avvisi) --------

  /**
   * Arriva un pezzo di preferenze per volta: si fondono con quelle che ci sono,
   * si mettono da parte e si passano al motore gia' acceso, cosi' valgono dal
   * turno dopo senza buttare via la conversazione.
   */
  setPrefs(patch: Partial<Prefs>) {
    const before = this.prefs;
    // Cambiando modello, il livello d'impegno di prima puo' non esistere piu' —
    // "massimo" su un modello che arriva ad "alto" e' una parola che il motore non
    // conosce — e alzando l'impegno il ragionamento puo' diventare obbligatorio.
    // Se ne occupa `normalise`, che e' l'unico posto dove queste regole stanno.
    const next = this.normalise({ ...before, ...patch });
    this.prefs = next;
    void this.ctx.globalState.update(PREFS_KEY, this.prefs);
    // The context panel is a webview of its own: it doesn't see this wire, so it
    // gets told separately.
    if (next.lang !== before.lang) announceLang(next.lang);

    if (this.session) {
      if (this.prefs.model !== before.model) void this.session.setModel(this.prefs.model);
      if (this.prefs.effort !== before.effort) void this.session.setEffort(this.prefs.effort);
      if (this.prefs.thinking !== before.thinking) void this.session.setThinking(this.prefs.thinking);
    }
    this.broadcast({ k: 'prefs', value: this.prefs });
  }

  // ---- l'avviso di fine lavoro -------------------------------------------

  /**
   * Questa conversazione ce l'hai davanti adesso? Serve per decidere se accendere
   * il segnalino di "ha finito": la finestra dev'essere in primo piano *e* questa
   * dev'essere la faccia davanti. Con la scheda dietro a un file aperto, o con VS
   * Code minimizzato, non stai guardando.
   */
  private inFront(): boolean {
    if (!vscode.window.state.focused) return false;
    const cur = owned.current();
    return !!cur && cur.key === this.key && !!owned.looking();
  }

  /** Sei tornato a guardare: il bollino ha finito il suo mestiere. */
  onWindowFocus() {
    // Il segnalino della conversazione che hai davanti si spegne: sei tornato, e
    // quella l'hai vista. Le altre restano accese — non le hai ancora guardate.
    const cur = owned.current();
    if (cur?.key === this.key && owned.clearDone(this.key)) this.titleChanged();
    if (!this.primary) return;
    setChatBadge(0);
  }

  /**
   * Il "suona adesso" lo decide qui, non la pagina: solo l'estensione sa se la
   * finestra e' in primo piano. E si dice a una faccia sola — col pannello e la
   * scheda aperti insieme, dirlo a tutte suonerebbe due volte.
   */
  private alert(event: 'done' | 'ask') {
    const p = this.prefs;
    const focused = vscode.window.state.focused;

    // Il numero sul bollino e' quante hanno finito e non le hai ancora viste, non
    // un "1" fisso: con tre conversazioni in corso dice anche quante ti aspettano.
    if (!focused && this.primary) setChatBadge(Math.max(1, owned.doneCount()));
    if (p.sound === 'off') return;
    if (event === 'ask' && !p.soundOnAsk) return;
    if (p.onlyWhenAway && focused) return;

    // Non piu' "una faccia di questa conversazione": una pagina che si senta
    // davvero, in tutta la finestra. Con piu' sessioni aperte la faccia di questa
    // conversazione e' spesso una scheda che non hai mai toccato, e una pagina
    // mai toccata non ha il permesso di suonare (vedi sound.ts).
    sound.play({ k: 'chime', event, sound: p.sound, volume: p.volume });
  }

  /**
   * Il codice selezionato nell'editor si attacca al messaggio vero, non a quello
   * che si legge nella chat: nella chat resta la frase, il muro di codice no.
   */
  send(text: string, images?: Pasted[], withSelection?: boolean, files?: SentFile[]) {
    // I comandi che sono azioni dell'interfaccia si fermano qui: mandarli al
    // motore come testo lascerebbe la chat piena e il contesto intatto — era il
    // difetto di "/clear". Quelli che il motore sa fare passano oltre. Vedi
    // chat/commands.ts.
    if (runLocalCommand(text, this.commandHost())) return;
    // /keepwarm risponde il mod da solo (mod/keepwarm): niente messaggio in chat, niente
    // turno. Ci passa anche il menu dell'orologio della cache.
    if (/^\/keepwarm(\s|$)/.test(text.trim()) && !images?.length && !files?.length) {
      this.ensureSession().command(text.trim());
      return;
    }
    // Hai scritto qui dentro: quello che c'e' non e' piu' di ripiego, e nessuna
    // scheda che torna tardi da un reload puo' piu' portartelo via.
    this.provisional = false;
    let full = text;
    if (withSelection) {
      const sel = currentSelection();
      if (sel) {
        full =
          `${text}\n\n<selection file="${sel.rel}" lines="${sel.lines}">\n${sel.text}\n</selection>`.trim();
      }
    }
    // Gli allegati che non sono immagini si attaccano al messaggio vero come
    // percorsi: e' Claude ad aprirli, con gli strumenti che ha gia'. Un PDF, un
    // CSV, un log da duecento megabyte — nessuno di questi passa di qui dentro,
    // passa solo dove trovarlo. Nella chat resta la frase, come per la selezione.
    if (files?.length) {
      const list = files.map((f) => `- ${f.path}`).join('\n');
      full =
        `${full}\n\n<attachments>\n${list}\n</attachments>\n` +
        `The files above are attached to this message: open them with your tools ` +
        `(Read for text, PDFs and notebooks) before answering.`;
      full = full.trim();
    }
    // I file viaggiano a parte dall'eco: nel messaggio vero sono gia' dentro `full`
    // come percorsi, qui servono solo perche' la chat possa disegnarli attaccati al
    // messaggio, esattamente come fa con le immagini. Checkpoint e partita nuova
    // dell'autofix li apre `starting`, quando il messaggio parte davvero.
    this.ensureSession().send(full, images, text, files);
  }

  /**
   * Un tuo messaggio entra nel discorso (vedi `starting` in engine/session.ts): non
   * quando l'hai scritto, ma quando parte — uno in fila dietro a un turno in corso,
   * aperto subito, spezzerebbe a meta' il checkpoint e l'autofix di quel turno.
   */
  private starting(prompt: string, uuid: string): number {
    // Da qui in poi le modifiche appartengono a questo messaggio: e' il punto a
    // cui "/rewind" sa tornare.
    const cp = this.checkpoints.begin(prompt, uuid);
    // Un messaggio tuo apre una partita nuova per l'autofix: i file toccati tornano a
    // zero, i giri pure, e si fotografa com'erano gli errori *prima*, che e' l'unico
    // modo per distinguere quelli che nascono adesso da quelli di ieri.
    this.touched.clear();
    this.writing.clear();
    this.fixRound = 0;
    this.errorsBefore = new Map();
    this.planWritten = '';
    this.turnSince = Date.now();
    return cp;
  }

  /** Il fermaglio: il selettore di VS Code, senza filtri. */
  async pickAttachments(s: Surface) {
    const items = await pickFiles(this.prefs.lang);
    if (items.length) s.post({ k: 'attached', items });
  }

  /** Un file arrivato dalla pagina e non dal disco: prima diventa un file vero. */
  async stashAttachment(s: Surface, name: string, data: string) {
    const one = await stashFile(this.ctx, name, data);
    if (one) s.post({ k: 'attached', items: [one] });
  }

  /** Le immagini di una bozza rimessa in piedi: nello stato c'e' solo il percorso, i byte si rileggono. */
  async reattach(s: Surface, paths: string[]) {
    const items = [];
    for (const p of paths.slice(0, 20)) {
      try {
        await vscode.workspace.fs.stat(vscode.Uri.file(p));
        items.push(await readAttachment(vscode.Uri.file(p)));
      } catch {
        /* sparita (la pulizia settimanale di attach.ts): si perde, come prima */
      }
    }
    if (items.length) s.post({ k: 'attached', items, reread: true });
  }

  /**
   * "Fammi vedere cosa ho attaccato". Immagini e testo tornano indietro e si aprono
   * sopra la chat; tutto il resto lo apre il programma di sistema, e da qui non torna
   * niente perche' non c'e' niente da disegnare (vedi chat/attach.ts).
   */
  async preview(s: Surface, path: string) {
    const p = await previewFile(path);
    if (p) s.post({ k: 'preview', ...p });
  }

  /**
   * L'elenco per il menu che si apre scrivendo "@": prima i file, poi i simboli.
   *
   * L'ordine non e' arbitrario. Nove volte su dieci "@" si scrive per allegare un
   * file, e i simboli sono la risposta alla domanda che resta — "in che file sta
   * questa funzione?" — quindi stanno sotto, dove si guarda solo se sopra non c'era
   * quello che cercavi. Le due ricerche partono insieme: quella dei simboli
   * interroga il language server, e aspettarla in fila dietro al disco vorrebbe dire
   * pagare due attese per un menu che si apre mentre scrivi.
   */
  async sendFiles(q: string, s?: Surface) {
    const [files, symbols] = await Promise.all([findFiles(q), findSymbols(q)]);
    const seen = new Set(files);
    const e: Wire = {
      k: 'files',
      items: [
        ...files.map((path) => ({ path })),
        // Un simbolo il cui file e' gia' li' sopra resta: e' la riga che dice *dove*
        // dentro quel file, ed e' esattamente quello che il percorso da solo non dice.
        ...symbols.filter((x) => x.symbol && (x.line || !seen.has(x.path))),
      ],
    };
    if (s) s.post(e);
    else this.broadcast(e);
  }

  /**
   * Gli errori introdotti da questo turno, rimandati indietro perche' li sistemi.
   *
   * L'idea e' la sola cosa che un IDE puo' dare a un agente e un terminale no: le
   * sottolineature rosse esistono gia', le ha calcolate TypeScript mentre il turno
   * finiva, e chiederle non costa niente. Nel terminale la stessa risposta vuol dire
   * rilanciare una build e aspettare mezzo minuto.
   *
   * Il guinzaglio, che e' la meta' importante di questa funzione. Un giro che riparte
   * da solo puo' andare avanti per sempre, spendere, e "sistemare" cancellando —
   * quindi passa solo se sono vere tutte queste:
   *
   *   - l'hai lasciato acceso (una levetta nelle impostazioni);
   *   - il turno e' andato a buon fine: uno interrotto l'hai fermato tu, e ripartire
   *     da soli sopra un tuo stop e' esattamente il contrario di quello che hai detto;
   *   - questo turno ha scritto su qualche file — se non ha toccato niente, gli
   *     errori del progetto non sono affar suo;
   *   - non hai gia' scritto tu il messaggio dopo: quello che dici tu passa avanti;
   *   - siamo sotto i due giri (vedi FIX_ROUNDS);
   *   - e ci sono davvero errori *nuovi* in quei file: non avvisi, non errori che
   *     stavano li' da ieri (vedi newErrors).
   *
   * Finiti i giri con gli errori ancora li', non si insiste: si dice quanti sono e ci
   * si ferma, che e' un'informazione utile, mentre il quarto tentativo identico no.
   */
  private async autofix(ok: boolean) {
    if (!this.prefs.autofix || !ok) return;
    if (!this.touched.size) return;
    if (this.session?.hasQueued()) return;

    await diagnosticsSettled();
    const found = await newErrors(this.touched, this.errorsBefore);
    // Nel frattempo puo' essere cambiato il mondo: un nuovo messaggio tuo, o un altro
    // turno gia' partito. In tutti e due i casi questo giro non ha piu' senso.
    if (this.busy || this.session?.hasQueued()) return;
    if (!found.count) return;

    if (this.fixRound >= FIX_ROUNDS) {
      this.emit({ k: 'autofix', n: found.count, files: found.files, round: this.fixRound, gaveUp: true });
      return;
    }
    this.fixRound++;
    this.emit({ k: 'autofix', n: found.count, files: found.files, round: this.fixRound });
    this.session?.send(
      AUTOFIX_LEAD +
        ' They were not there before it ran, so they came from these changes.\n\n' +
        found.text +
        '\n\nFix them. Change only what is needed to clear these errors: do not delete ' +
        'code or tests to silence them, and do not start anything else. If an error is ' +
        'not really yours to fix, say so in one line and stop.',
      undefined,
      undefined,
      undefined,
      true
    );
  }

  /**
   * Gli errori di un file prima che lo strumento lo scriva: il PreToolUse arriva
   * davvero prima (anche in Yolo, anche per i sub-agent), e solo da qui si sa com'era
   * un file che nessuna scheda teneva aperto. Solo la prima scrittura del messaggio
   * conta: le successive partono da un file gia' cambiato da questo turno.
   */
  private async baseline(tool: string, input: Record<string, unknown>) {
    if (!this.prefs.autofix || !WRITERS.has(tool)) return;
    const file = writtenFile(input);
    if (!file) return;
    const key = fileKey(absolute(file));
    let p = this.errorsBefore.get(key);
    if (!p) this.errorsBefore.set(key, (p = errorBaseline(key)));
    // shortcut: un tsserver lento oltre 3 s lascia scrivere lo strumento e la
    // fotografia puo' uscire col file gia' nuovo (un errore perso, mai uno inventato).
    await Promise.race([p, new Promise((r) => setTimeout(r, 3000))]);
  }

  /** Cambia la selezione nell'editor: la chat lo fa sapere, non lo indovina. */
  pushSelection() {
    const sel = currentSelection();
    this.broadcast({ k: 'selection', file: sel?.rel ?? '', lines: sel?.lines ?? '' });
  }

  interrupt() {
    void this.session?.interrupt();
  }

  /** Il Ferma di una riga della mappa: quel solo agente (stop_task), non il turno. */
  stopAgent(id: string) {
    void this.session?.stopTask(id);
  }

  /** La trascrizione di un agente, a chi l'ha chiesta: la mappa la carica quando la apri. */
  async agentLog(id: string, s: Surface) {
    const items = this.sid ? await subagentLog(this.sid, id, currentCwd()) : [];
    s.post({ k: 'agent_log', id, items });
  }

  /**
   * Un messaggio ritirato dalla fila. Non e' un'interruzione: quello che la CLI ha
   * gia' in mano lo ferma il bottone di stop, questo toglie di mezzo solo quello che
   * non e' ancora partito.
   */
  unqueue(id: string) {
    this.session?.cancelQueued(id);
  }

  /** Le parole di un messaggio in fila, cambiate senza fargli perdere il posto. */
  editQueued(id: string, text: string) {
    this.session?.editQueued(id, text);
  }

  newSession() {
    this.resume = undefined;
    // Chiedendo una conversazione nuova, quella vecchia non va piu' riaperta al
    // prossimo avvio: il segnaposto si cancella subito, non alla prima risposta.
    // Se ne occupa `setSid('')`, dentro `clear()`.
    this.clear();
  }

  /**
   * Qual e' la conversazione di questa chat, adesso.
   *
   * Lo sanno in tre, e ognuno per un motivo suo: la pagina se lo mette da parte per
   * ritrovarla dopo un reload (vedi il wire `sid`), il progetto se lo ricorda per la
   * chat della sidebar, che una scheda propria non ce l'ha, e noi lo teniamo per
   * dirlo alle facce che si attaccano dopo.
   */
  private setSid(id: string) {
    if (this.sid === id) return;
    this.sid = id;
    if (this.primary) void this.ctx.workspaceState.update(LAST_SESSION_KEY, id || undefined);
    this.broadcast({ k: 'sid', id });
  }

  // ---- i comandi che sono azioni dell'interfaccia (vedi chat/commands.ts) ----

  /** Quello che i comandi locali hanno il permesso di toccare, e nient'altro. */
  private commandHost(): CommandHost {
    return {
      lang: this.prefs.lang,
      newSession: () => this.newSession(),
      sendHistory: () => void this.sendHistory(),
      rewind: () => void this.rewind(),
      openMemory: () => void this.openMemory(),
      exportConversation: () => void this.exportConversation(),
      addDirectory: () => void this.addDirectory(),
      closeTab: () => void vscode.commands.executeCommand('workbench.action.closeActiveEditor'),
      showHelp: () => void this.showHelp(),
      showStatus: () => void this.showStatus(),
      // Non ripassa da send(): li' verrebbe riletto come comando e non partirebbe
      // mai. Un checkpoint pero' si apre lo stesso (in `starting`) — cambia file come
      // un turno qualsiasi, e "/rewind" deve poterlo disfare.
      askEngine: (prompt) => this.ensureSession().send(prompt, undefined, prompt),
    };
  }

  /**
   * "/rewind": si sceglie un messaggio di prima e si torna li'. Il codice torna
   * com'era perche' i checkpoint l'hanno messo da parte prima di ogni modifica
   * (vedi chat/checkpoints.ts); la conversazione torna indietro riaprendola a
   * quel punto. Come nell'originale, si puo' scegliere solo il codice, solo la
   * conversazione, o tutti e due.
   */
  async rewind(id?: number) {
    const points = this.checkpoints.entries();
    if (!points.length) {
      void vscode.window.showInformationMessage(t(this.prefs.lang, 'rewind.none'));
      return;
    }
    const lang = this.prefs.lang;
    // Con un id il punto e' gia' indicato — e' la freccia accanto al messaggio, che
    // sa a quale appartiene — e il primo passo si salta. Senza, si sceglie da un
    // elenco come ha sempre fatto "/rewind".
    const pick =
      id === undefined
        ? await vscode.window.showQuickPick(
            points.map((p) => ({
              label: p.prompt.replace(/\s+/g, ' ').slice(0, 70) || '—',
              description:
                p.files > 0
                  ? t(lang, 'rewind.files', { n: String(p.files) })
                  : t(lang, 'rewind.noFiles'),
              detail: new Date(p.at).toLocaleTimeString(),
              id: p.id,
            })),
            { title: t(lang, 'rewind.pick'), matchOnDescription: true }
          )
        : // Un punto che non esiste piu' — un rewind precedente ha buttato via quelli
          // dopo, e la freccia di un messaggio rimasto sullo schermo appartiene a un
          // ramo che non c'e' — non e' un errore da urlare: e' un punto che non c'e'.
          points.some((p) => p.id === id)
          ? { id }
          : undefined;
    if (!pick) {
      if (id !== undefined) {
        void vscode.window.showInformationMessage(t(lang, 'rewind.gone'));
      }
      return;
    }

    // Le due voci sul codice compaiono solo se c'e' davvero qualcosa da rimettere,
    // esattamente come fa l'originale.
    const hasFiles = this.checkpoints.filesAt(pick.id) > 0;
    type Action = 'both' | 'code' | 'talk';
    const choices: { label: string; action: Action }[] = [
      ...(hasFiles
        ? [
            { label: t(lang, 'rewind.both'), action: 'both' as Action },
            { label: t(lang, 'rewind.code'), action: 'code' as Action },
          ]
        : []),
      { label: t(lang, 'rewind.talk'), action: 'talk' as Action },
    ];
    const what = await vscode.window.showQuickPick(choices, { title: t(lang, 'rewind.what') });
    if (!what) return;

    // Prima del ripristino, che il punto lo butta via.
    const uuid = this.checkpoints.uuidOf(pick.id);
    if (what.action === 'both' || what.action === 'code') {
      const { restored, skipped } = await this.checkpoints.restore(pick.id);
      if (skipped.length) {
        void vscode.window.showWarningMessage(
          t(lang, 'rewind.skipped', { n: String(restored), s: String(skipped.length) })
        );
      } else {
        void vscode.window.showInformationMessage(
          t(lang, 'rewind.done', { n: String(restored) })
        );
      }
    }

    if (what.action === 'both' || what.action === 'talk') {
      // La conversazione torna indietro riaprendo la sessione su un ramo nuovo, fermo
      // a prima del messaggio scelto: quella di prima resta intera.
      const mine = owned.all().find((s) => s.key === this.key);
      const point = mine?.id && uuid ? await replayUntil(mine.id, currentCwd(), uuid) : null;
      if (point && !point.at) this.newSession(); // era il primo: prima non c'era niente
      else if (point) await this.open(mine!.id, true, point.past, point.at);
      // Il messaggio nella trascrizione non c'e' (CLI vecchia): almeno il ramo nuovo.
      else if (mine?.id) await this.open(mine.id, true);
    }
  }

  /** "/memory": il CLAUDE.md del progetto, aperto come file vero. */
  private async openMemory() {
    const root = workspaceRoot();
    if (!root) {
      void vscode.window.showInformationMessage(t(this.prefs.lang, 'cmd.noProject'));
      return;
    }
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), 'CLAUDE.md');
    try {
      await vscode.workspace.fs.stat(uri);
    } catch {
      // Non c'e' ancora: si crea vuoto, com'e' piu' utile che un errore.
      await vscode.workspace.fs.writeFile(uri, new Uint8Array());
    }
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri));
  }

  /** "/export": la conversazione come testo, negli appunti. */
  private async exportConversation() {
    // Quello che si e' scritto e quello che ha risposto: i pezzi finiti, non i
    // frammenti dello streaming (quelli ridirebbero la stessa frase a pezzi).
    const lines: string[] = [];
    for (const { e } of this.history) {
      if (e.k === 'user') lines.push(`> ${e.text}`);
      else if (e.k === 'block_final' && e.kind === 'text' && e.text.trim()) lines.push(e.text);
    }
    if (!lines.length) {
      void vscode.window.showInformationMessage(t(this.prefs.lang, 'cmd.nothingToExport'));
      return;
    }
    await vscode.env.clipboard.writeText(lines.join('\n\n'));
    void vscode.window.showInformationMessage(t(this.prefs.lang, 'cmd.exported'));
  }

  /** "/add-dir": un'altra cartella a cui il motore puo' arrivare. */
  private async addDirectory() {
    const picked = await vscode.window.showOpenDialog({
      canSelectFolders: true,
      canSelectFiles: false,
      canSelectMany: false,
      openLabel: t(this.prefs.lang, 'cmd.addDir'),
    });
    if (!picked?.length) return;
    // Una cartella in piu' la vede il motore che parte dopo: si riparte da qui.
    await vscode.commands.executeCommand('vscode.openFolder', picked[0], {
      forceNewWindow: true,
    });
  }

  /** "/help": l'elenco di cosa si puo' scrivere. */
  private async showHelp() {
    openWeb('https://code.claude.com/docs/en/commands');
  }

  /** "/status" e "/cost": com'e' messa questa sessione, in breve. */
  private async showStatus() {
    const cli = findClaudeCli(cliSetting());
    const parts = [
      `${t(this.prefs.lang, 'cmd.model')}: ${this.prefs.model || '—'}`,
      `${t(this.prefs.lang, 'cmd.mode')}: ${this.mode}`,
      `CLI: ${cli ? claudeCliVersion(cli) || '?' : '—'}`,
      `${t(this.prefs.lang, 'cmd.cwd')}: ${currentCwd()}`,
    ];
    void vscode.window.showInformationMessage(parts.join('   ·   '));
  }

  // ---- cronologia --------------------------------------------------------

  async sendHistory(s?: Surface) {
    const items = await recentSessions(currentCwd());
    const e: Wire = { k: 'history', items };
    if (s) s.post(e);
    else this.broadcast(e);
  }

  /**
   * Apre una conversazione passata: prima si ridipinge com'era, poi si dice al
   * motore di riprenderla al prossimo messaggio. `fork` la lascia intatta e
   * lavora su un ramo nuovo.
   */
  async open(id: string, fork = false, past?: Wire[], at?: string) {
    // `wait`: la pagina non disegna la schermata vuota per il decimo di secondo che
    // serve a leggere la trascrizione — la conversazione arriva subito dietro.
    this.clear({ wait: true });
    const epoch = this.epoch;
    this.resume = { id, fork, at };
    // La barra di contesto lo sa subito, non al prossimo messaggio: il motore
    // parte solo quando scrivi, e fino ad allora il pannello indicherebbe ancora
    // la conversazione di prima. Un fork non ha ancora un id suo: quello arriva
    // dal motore, e la card compare allora.
    if (!fork) owned.adopt(this.key, id, currentCwd());
    // Da adesso la faccia sta su questa conversazione, e deve saperlo prima dei
    // messaggi: se il reload arriva mentre la trascrizione si sta ridisegnando, la
    // scheda ha gia' in mano l'id da riaprire. Un fork il suo id non ce l'ha ancora
    // — arriva dal motore — e fino ad allora non c'e' niente da ricordare.
    this.setSid(fork ? '' : id);
    // `past` gia' letto da chi chiama (vedi restoreSession): la trascrizione e' un
    // file solo, e riaprirlo due volte per la stessa conversazione non serve a nessuno.
    const events = past ?? (await replaySession(id, currentCwd()));
    // Due clic di fila sulla cronologia: mentre si leggeva questa, ne e' stata aperta
    // un'altra. Vince l'ultima — mescolarle vorrebbe dire due conversazioni in una.
    if (epoch !== this.epoch) return;
    this.replaying = true;
    try {
      // Gli eventi passano dalla stessa strada di quelli vivi (il piano, le card, la
      // barra di contesto), ma alla pagina no: le arriva la coda, in un colpo solo.
      for (const e of events) this.emit(e, true);
    } finally {
      this.replaying = false;
    }
    this.broadcast(this.pageWire('replay', this.history.length));
    if (this.cache) this.broadcast(this.cache); // l'orologio di una conversazione riaperta
    this.titleChanged();
  }

  /**
   * Ricaricando la finestra ("Developer: Reload Window") il processo riparte da zero:
   * la conversazione era solo in memoria e sparisce, anche se la trascrizione e'
   * ancora sul disco. Qui si riapre l'ultima di questo progetto, cosi' si torna al
   * lavoro senza ricominciare.
   *
   * Non riaccende il motore: `open` prepara il `resume`, e la CLI riprende il filo
   * al primo messaggio che scrivi. Se la trascrizione non c'e' piu' (cancellata, o
   * un altro progetto) si resta sulla schermata vuota, che e' il comportamento giusto.
   */
  restoreLast(): Promise<void> {
    if (!this.primary) return Promise.resolve();
    return this.restoreSession(this.ctx.workspaceState.get<string>(LAST_SESSION_KEY) ?? '', {
      fallback: true,
    });
  }

  /**
   * Riapre una conversazione precisa, se questa chat e' ancora vuota.
   *
   * E' la stessa strada di `restoreLast`, ma l'id lo dice chi chiama: al ritorno da un
   * reload ogni scheda ha il suo, tenuto da parte dalla pagina (vedi il wire `sid`), e
   * cosi' tornano tutte quelle che erano aperte invece della sola ultima.
   *
   * Chiede la coda perche' al reload le richieste arrivano appaiate — la scheda e il
   * segnaposto del progetto parlano della stessa conversazione — e la seconda trova la
   * chat gia' occupata e lascia stare.
   */
  restoreSession(id: string, opts?: { fallback?: boolean }): Promise<void> {
    const fallback = !!opts?.fallback;
    // Una scheda che torna dal reload parla per se': appena lo dice, il segnaposto
    // del progetto tace. Vale anche quando la scheda non aveva niente aperto: una
    // schermata nuova deve tornare nuova, non con addosso la conversazione di
    // qualcun altro.
    if (!fallback) this.claimed = true;
    // L'id si prende subito, prima ancora di leggere la trascrizione: la pagina si
    // attacca in un attimo, e `hello` le direbbe "nessuna conversazione" cancellando
    // dalla scheda l'unico appunto che sopravvive al reload. Poi, se sul disco non
    // c'e' piu' niente, si azzera qui sotto.
    if (id && !fallback && !this.history.length && !this.resume && !this.session) this.setSid(id);
    const run = async () => {
      // Il segnaposto e' arrivato secondo: si e' fatto avanti una scheda, e ha ragione lei.
      if (fallback && this.claimed) return;
      if (!id) return;
      // Occupata: qualcuno ha gia' riaperto qualcosa, o hai gia' cominciato a
      // scrivere. Riaprire adesso vorrebbe dire buttare via quello che c'e'.
      if (this.history.length || this.resume || this.session) {
        // Con un'eccezione sola: quello che c'e' l'ha rimesso il segnaposto del
        // progetto — l'ultima conversazione della finestra — e adesso arriva la
        // scheda a dire qual era davvero la sua. Roba di ripiego contro roba certa:
        // vince la scheda. Un motore acceso o una riga che hai scritto, no.
        const provisionalOnly = !fallback && this.provisional && !this.session && this.sid !== id;
        if (!provisionalOnly) return;
      }
      // Prima si guarda se c'e' davvero qualcosa da rileggere: `replaySession` non
      // protesta per una trascrizione mancante, torna vuota. Riprendendola lo stesso
      // si resterebbe agganciati a un id che non esiste piu', e il primo messaggio
      // andrebbe a vuoto. Meglio scoprirlo adesso.
      let past: Wire[] = [];
      try {
        past = await replaySession(id, currentCwd());
      } catch {
        past = [];
      }
      if (!past.length) {
        if (this.sid === id && !this.history.length && !this.session) this.setSid('');
        if (this.primary && this.ctx.workspaceState.get<string>(LAST_SESSION_KEY) === id) {
          void this.ctx.workspaceState.update(LAST_SESSION_KEY, undefined);
        }
        return;
      }
      await this.open(id, false, past);
      // `open` passa da `clear`, che azzera il flag: si rimette dopo, e solo se a
      // rimettere in piedi la conversazione e' stato il segnaposto.
      this.provisional = fallback;
    };
    this.opening = this.opening.then(run, run);
    return this.opening;
  }

  private clear(opts?: { wait?: boolean }) {
    this.provisional = false; // quello che c'era non c'e' piu': non e' piu' roba da sostituire
    this.setSid(''); // la faccia non sta piu' su niente: non c'e' piu' niente da riaprire
    this.closeAllPending('Switching conversation.');
    this.endEngine();
    this.history = [];
    this.cache = undefined;
    this.streaming.clear();
    // Un'altra versione della conversazione: le pagine chieste su quella di prima
    // non hanno piu' risposta.
    this.epoch = ++epochs;
    this.busy = false;
    this.checkpoints.clear(); // i punti di prima appartenevano alla conversazione andata
    owned.end(this.key); // la card della barra di contesto non ha piu' niente da mostrare
    tasks.clear(this.key); // le task erano di quella conversazione
    this.startMode(); // un "/permissions" cambiato nel frattempo vale da qui
    this.broadcast({ k: 'reset', tip: tips.next(), ...(opts?.wait ? { wait: true } : {}) });
    this.broadcast({ k: 'mode', value: this.mode });
    this.titleChanged();
  }

  /**
   * Da dove parte una conversazione: il `defaultMode` dei settings, se c'e'; se no
   * l'ultima che hai scelto; se no Yolo. Una scelta fatta in questa chat vale finche'
   * resta aperta.
   */
  private startMode() {
    if (this.picked) return;
    const set = defaultMode(currentCwd());
    const last = this.ctx.globalState.get<string>(MODE_KEY) ?? '';
    // `dontAsk` e `auto` la testata non li sa mostrare: si vede "default", ma alla CLI
    // non si dice niente e vale quello dei settings.
    this.mode = (MODES.has(set) ? set : set ? 'default' : MODES.has(last) ? last : 'bypassPermissions') as Mode;
    this.modeChosen = !set;
  }

  /** La finestra di contesto vera del motore acceso, per la barra (vedi context/monitor.ts). */
  get ctxWindow() {
    return this.session?.window;
  }

  /** `picked`: dalla testata. L'uscita dal plan mode dopo un piano approvato non lo e'. */
  setMode(value: Mode, picked = true) {
    // Scelta tua: vale per il resto di questa chat, e per la prossima se i settings tacciono.
    this.modeChosen = true;
    if (picked) {
      this.picked = true;
      void this.ctx.globalState.update(MODE_KEY, value);
    }
    if (this.mode === value) return;
    const was = this.mode;
    this.mode = value;
    this.broadcast({ k: 'mode', value });
    void this.session?.setPermissionMode(value).then((got) => {
      // La CLI l'ha rifiutata, o ne ha messa un'altra: il bottone torna a quella vera.
      if (got) this.cliIn = got;
      if (got !== value) {
        if (this.mode !== value) return; // nel frattempo ne hai scelta un'altra
        // `auto` e `dontAsk` la testata non li sa mostrare: si vede "default".
        this.mode = (got ? (MODES.has(got) ? got : 'default') : was) as Mode;
        this.broadcast({ k: 'mode', value: this.mode });
        if (this.mode === 'plan') this.planPending();
        return;
      }
      // Passando a yolo si approvano automaticamente i permessi in attesa:
      // l'utente ha appena detto "fa' tutto da solo". Solo se la CLI ci e' passata davvero.
      if (value === 'bypassPermissions' && this.mode === value) this.allowAllPending();
    });
    // Entrando in plan mode le schede gia' aperte passano dalla stessa regola delle
    // richieste nuove: nessuna resta li' ad aspettare una risposta che il plan mode
    // da' da solo.
    if (value === 'plan') this.planPending();
  }

  /**
   * La CLI dice in che modalita' e' (vedi engine/session.ts). Se l'ha cambiata lei —
   * Claude che entra in plan mode da solo — il bottone la segue, e con lui le regole:
   * senza, il plan mode della CLI tornerebbe a riempire la chat di schede.
   *
   * Non si richiama `setPermissionMode`: la CLI e' gia' li', sarebbe un'eco.
   */
  private cliMode(value: string) {
    this.cliIn = value;
    if (value === this.cliSaid) return;
    this.cliSaid = value;
    // `auto`, `dontAsk` o una nuova: la testata mostra "default", e il Yolo non approva
    // niente perche' `cliIn` non e' bypassPermissions.
    const shown = (MODES.has(value) ? value : 'default') as Mode;
    if (shown === this.mode) return;
    this.mode = shown;
    this.broadcast({ k: 'mode', value: this.mode });
    if (this.mode === 'plan') this.planPending();
  }

  /** Le schede aperte prima di entrare in plan mode, risolte come le risolverebbe lui. */
  private planPending() {
    for (const [id, p] of [...this.pending]) {
      if (p.kind === 'question') continue; // le domande restano tue
      if (p.kind === 'plan') {
        this.emit({ k: 'ask_done', id, ok: true, label: 'Plan ready' });
        p.settle(this.planDone(p.req));
        continue;
      }
      const r = this.planGate(p.req);
      const ok = r.behavior === 'allow';
      this.emit({ k: 'ask_done', id, ok, label: ok ? 'Allowed (plan mode)' : 'Refused (plan mode)' });
      p.settle(r);
    }
  }

  /**
   * Una richiesta di permesso in plan mode: la risposta la da' il guard, e nessuno
   * viene interpellato (vedi chat/planGuard.ts). Un rifiuto dice al modello cosa non
   * e' passato e dove metterlo: nel piano.
   */
  private planGate(req: AskRequest): PermissionResult {
    const ctx = planCtx();
    const d = planDecision(req.tool, req.input, ctx);
    if (!d.ok) {
      return {
        behavior: 'deny',
        message:
          'Plan mode in Claude Studio: nothing is changed and nobody is asked. ' +
          `${d.why}. If this step is needed, write it in the plan.`,
        decisionClassification: 'user_reject',
      };
    }
    // Se ha appena lasciato scrivere il piano, quello e' il file da mostrare alla fine.
    const file = req.input?.file_path;
    if (WRITERS.has(req.tool) && typeof file === 'string' && inPlans(file, ctx)) this.planWritten = absolute(file);
    return allow(req.input, {}, 'user_temporary');
  }

  /**
   * ExitPlanMode in plan mode: nessuna scheda «approvi il piano?». Il piano e' gia'
   * salvato; si dice dove, lo si mostra col suo nome, e il turno si ferma — lo esegui
   * tu, in una conversazione nuova, quando vuoi.
   */
  private planDone(req: AskRequest): PermissionResult {
    const file = this.planFile(req.input);
    if (!file) {
      // Niente file e niente testo: non c'e' un piano da mostrare. Il modello lo scrive
      // e riprova — e' l'unico caso in cui il turno non si ferma qui.
      return {
        behavior: 'deny',
        message: `Plan mode in Claude Studio: there is no plan file yet. Write the whole plan in ${planCtx().plansDir}, then call ExitPlanMode again.`,
        decisionClassification: 'user_reject',
      };
    }
    let plan = planText(req.input);
    if (!plan) {
      try {
        plan = fs.readFileSync(file, 'utf8');
      } catch {
        plan = '';
      }
    }
    this.emit({ k: 'plan_ready', id: req.id, name: planName(file), path: file, plan });
    // Un rifiuto e basta, senza `interrupt`. Provato con la CLI vera: con `interrupt`
    // la CLI butta via questo messaggio e scrive il suo «The user doesn't want to
    // proceed…», aggiunge un «[Request interrupted by user]» che riaprendo la
    // conversazione diventa un messaggio tuo, e chiude il turno come fallito — e senza
    // il percorso nel transcript la scheda dalla cronologia non torna piu'. A fermarsi
    // ci pensa il modello: glielo dicono questo messaggio e il prompt della sessione.
    return {
      behavior: 'deny',
      message: planSavedMessage(file),
      decisionClassification: 'user_reject',
    };
  }

  /**
   * Quale file e' il piano. In quest'ordine:
   *  1. quello che dice la CLI: nella richiesta per ExitPlanMode mette `planFilePath`;
   *  2. quello che il guard ha lasciato scrivere, o che e' passato con un Write/Edit
   *     dentro la cartella dei piani (la CLI il suo file lo scrive senza chiedere);
   *  3. il `.md` piu' recente della cartella, toccato da quando hai scritto;
   *  4. se c'e' solo il testo, lo si salva li' dentro: un piano senza file non si
   *     potrebbe eseguire in una conversazione nuova.
   */
  private planFile(input: Record<string, unknown>): string {
    const exists = (f: unknown): f is string => typeof f === 'string' && !!f && fs.existsSync(f);
    if (exists(input?.planFilePath)) return input.planFilePath;
    if (exists(this.planWritten)) return this.planWritten;
    const dir = planCtx().plansDir;
    try {
      let best = '';
      let at = 0;
      for (const f of fs.readdirSync(dir)) {
        if (!/\.md$/i.test(f)) continue;
        const full = nodePath.join(dir, f);
        const t = fs.statSync(full).mtimeMs;
        if (t >= this.turnSince - 2000 && t > at) {
          best = full;
          at = t;
        }
      }
      if (best) return best;
    } catch {
      /* la cartella non c'e' ancora: si passa al ripiego */
    }
    const text = planText(input);
    if (!text.trim()) return '';
    try {
      const title = (text.match(/^#+\s*(.+)$/m)?.[1] ?? text.split('\n')[0]).trim();
      const slug =
        title
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60)
          .replace(/-+$/, '') || 'piano';
      fs.mkdirSync(dir, { recursive: true });
      let file = nodePath.join(dir, `${slug}.md`);
      for (let n = 2; fs.existsSync(file); n++) file = nodePath.join(dir, `${slug}-${n}.md`);
      fs.writeFileSync(file, text, 'utf8');
      return file;
    } catch {
      return '';
    }
  }

  /** Approva tutti i permessi in attesa (usato dal passaggio a yolo). */
  private allowAllPending() {
    for (const [id, p] of [...this.pending]) {
      if (p.kind === 'question') continue; // le domande vanno risposte dall'utente
      this.emit({ k: 'ask_done', id, ok: true, label: 'Allowed (Yolo)' });
      p.settle(allow(p.req.input, {}, 'user_temporary'));
    }
  }

  dispose() {
    clearInterval(this.neighbourTimer);
    this.offCli();
    this.closeAllPending('Extension closed.');
    this.endEngine();
    owned.end(this.key);
    tasks.drop(this.key);
    chats.delete(this.key);
  }

  /**
   * Turns the engine off and takes its announcement out of ~/.claude/sessions.
   * The CLI writes one file per process and doesn't always get to clear it away;
   * whatever is left there becomes a card in the context panel — a conversation
   * nobody has open any more, still saying "here". We opened this one, so we're
   * the ones who know it's over.
   */
  private endEngine() {
    // Solo il file del nostro motore, se e' acceso: quello di un altro processo sulla
    // stessa conversazione (un terminale, un'altra finestra) e' vivo e non e' nostro.
    // Uno morto lo spazza via `liveSessions` da solo.
    const s = this.session;
    const id = s?.sessionId;
    s?.dispose();
    this.session = undefined;
    if (id && s?.startedAt) forgetSession(id, s.startedAt);
  }

  // ---- permessi ----------------------------------------------------------

  /**
   * La domanda arriva dal motore e si ferma qui finche' non risponde una delle due
   * facce. La promessa e' una sola anche se le facce sono due: la prima che risponde
   * chiude la partita, e l'altra vede la scheda chiudersi da sola.
   */
  private ask = (req: AskRequest): Promise<PermissionResult> => {
    const kind = askKind(req.tool);
    // I nostri strumenti passano sempre. Ci si fida di chi li serve, non del nome: un
    // server del progetto che si chiamasse "editor" non e' il nostro (`source` 'sdk' e'
    // solo quello ospitato qui; le CLI che non lo dicono ancora vanno a nome).
    if (OUR_TOOLS.test(req.tool) && (!req.mcpServer || req.mcpServer.source === 'sdk')) {
      return Promise.resolve(allow(req.input, {}, 'user_temporary'));
    }
    // In plan mode non si chiede niente a nessuno: leggere si', cambiare no, e il
    // piano finito si salva invece di passare da un «approvi?». Vale anche per le
    // richieste dei sub-agent, che arrivano da questa stessa porta. Le domande
    // (AskUserQuestion) restano: non sono permessi, sono cose che solo tu sai.
    if (this.mode === 'plan' && kind !== 'question') {
      return Promise.resolve(kind === 'plan' ? this.planDone(req) : this.planGate(req));
    }
    // In Yolo non si chiede niente: la CLI in bypass gira comunque qualche richiesta
    // (PowerShell, letture fuori cartella, login MCP), anche dei sub-agent, e qui
    // passano tutte. Restano solo le domande vere (AskUserQuestion).
    // Solo a passaggio confermato dalla CLI: mentre e' in volo la CLI potrebbe ancora
    // rifiutarlo, e si chiede come prima.
    if (this.mode === 'bypassPermissions' && this.cliIn === 'bypassPermissions' && kind !== 'question') {
      return Promise.resolve(allow(req.input, {}, 'user_temporary'));
    }
    return new Promise<PermissionResult>((resolve) => {
      let done = false;
      const settle = (r: PermissionResult) => {
        if (done) return;
        done = true;
        this.pending.delete(req.id);
        this.syncAsks();
        resolve(r);
      };
      this.pending.set(req.id, { req, kind, settle });
      this.syncAsks();

      // Se il turno viene interrotto la domanda non ha piu' senso: si toglie di
      // mezzo la scheda invece di lasciarla appesa per sempre.
      req.signal.addEventListener('abort', () => {
        if (done) return;
        this.emit({ k: 'ask_done', id: req.id, ok: false, label: 'Cancelled' });
        settle({ behavior: 'deny', message: 'Turn interrupted.', decisionClassification: 'user_reject' });
      });

      this.emit({
        k: 'ask',
        id: req.id,
        kind,
        // The display name, not the bare tool id: the card shows it, and when the
        // engine hasn't written a title of its own the page builds one around it —
        // in whichever language the interface is set to. That's why the default
        // title isn't composed here any more.
        tool: req.displayName || req.tool,
        title: req.title || '',
        // Per il piano e per le domande il corpo lo disegna la scheda: qui dentro
        // ci finirebbe solo il JSON dell'input, che non serve a nessuno.
        detail: req.description || (kind === 'tool' ? summarize(req.input) : ''),
        canAlways: kind === 'tool' && !!req.suggestions?.length,
        ...(kind === 'plan' ? { plan: planText(req.input) } : {}),
        ...(kind === 'question' ? { questions: questionsOf(req.input) } : {}),
        ...(req.agentId ? { agentId: req.agentId } : {}),
      });
    });
  };

  /**
   * Chi sta aspettando te, detto a voce alta.
   *
   * Una conversazione ferma su un permesso e' identica a una che ha finito: sta
   * li'. Il suono passa, la scheda e' dietro le altre, e quella domanda puo'
   * restare senza risposta per un'ora. L'elenco lo tiene `pending`, che e' l'unica
   * verita' — di qui esce solo una copia leggibile, per la stanza e per le card.
   *
   * Sempre da `pending`: cosi' un annullamento, un passaggio a yolo o un turno
   * interrotto lo spengono da soli, senza doversene ricordare in tre posti.
   */
  private syncAsks() {
    owned.setAsks(
      this.key,
      [...this.pending.values()].map((p) => {
        const qs = p.kind === 'question' ? questionsOf(p.req.input) : [];
        return {
          id: p.req.id,
          kind: p.kind,
          title: p.req.title || p.req.displayName || p.req.tool,
          detail: qs.length
            ? qs.map((q) => q.question).join(' · ')
            : p.req.description || (p.kind === 'tool' ? summarize(p.req.input) : ''),
        };
      })
    );
  }

  answer(id: string, choice: 'allow' | 'always' | 'deny', answers?: Record<string, string>) {
    const p = this.pending.get(id);
    if (!p) return;

    if (choice === 'deny') {
      this.emit({ k: 'ask_done', id, ok: false, label: p.kind === 'plan' ? 'Keep planning' : 'Rejected' });
      p.settle({
        behavior: 'deny',
        message:
          p.kind === 'plan'
            ? 'The plan is not approved: keep planning, do not change anything.'
            : 'Permission denied by whoever is using Claude Studio.',
        decisionClassification: 'user_reject',
      });
      return;
    }

    // Il piano approvato deve poter essere eseguito: restare in "plan" bloccherebbe
    // ogni scrittura subito dopo aver detto di si'.
    if (p.kind === 'plan') {
      this.setMode(choice === 'always' ? 'acceptEdits' : 'default', false);
      this.emit({
        k: 'ask_done',
        id,
        ok: true,
        label: choice === 'always' ? 'Approved, automatic edits' : 'Plan approved',
      });
      p.settle(allow(p.req.input, {}, 'user_temporary'));
      return;
    }

    if (p.kind === 'question') {
      this.emit({ k: 'ask_done', id, ok: true, label: labelOf(answers) });
      p.settle(allow({ ...p.req.input, answers: answers ?? {} }, {}, 'user_temporary'));
      return;
    }

    const always = choice === 'always';
    const updates: PermissionUpdate[] = always
      ? p.req.suggestions?.length
        ? p.req.suggestions
        : [
            {
              type: 'addRules',
              rules: [{ toolName: p.req.tool }],
              behavior: 'allow',
              destination: 'session',
            },
          ]
      : [];
    this.emit({ k: 'ask_done', id, ok: true, label: always ? 'Always allowed' : 'Allowed' });
    p.settle(
      allow(
        p.req.input,
        updates.length ? { updatedPermissions: updates } : {},
        always ? 'user_permanent' : 'user_temporary'
      )
    );
  }

  private closeAllPending(why: string) {
    for (const [id, p] of [...this.pending]) {
      this.pending.delete(id);
      this.broadcast({ k: 'ask_done', id, ok: false, label: 'Cancelled' });
      p.settle({ behavior: 'deny', message: why, decisionClassification: 'user_reject' });
    }
  }

  // ---- motore -----------------------------------------------------------

  private ensureSession(): Session {
    if (this.session) return this.session;

    const cli = findClaudeCli(cliSetting());
    if (!cli) {
      this.emit({
        k: 'error',
        message:
          'Cannot find the Claude Code CLI on this computer. Install it with "npm i -g @anthropic-ai/claude-code", or point to the claude command path in Settings > Claude Studio > Cli Path.',
      });
    }

    // Un motore nuovo dira' la sua modalita' da capo: quella del motore di prima non vale.
    this.cliSaid = '';
    this.cliIn = '';
    this.session = new Session({
      cwd: currentCwd(),
      cliPath: cli,
      emit: (e) => this.emit(e),
      ask: this.ask,
      // Detta solo se scelta: altrimenti la CLI parte dal `defaultMode` dei settings.
      ...(this.modeChosen ? { permissionMode: this.mode } : {}),
      model: this.prefs.model,
      effort: this.prefs.effort,
      thinking: this.prefs.thinking,
      // La memoria sta nello stesso posto del ponte con l'editor: cosi' la usano anche i
      // sub-agent, che dei server del motore ereditano tutto.
      ide: { editor: ideServer(), memoria: memoryServer({ cwd: currentCwd() }) },
      beforeTool: async (tool, input) => {
        await this.checkpoints.before(tool, input);
        await this.baseline(tool, input);
      },
      // Letta a ogni messaggio: spegnerla dalle impostazioni vale da subito.
      recall: (prompt) => {
        if (!this.prefs.memoryRecall) return null;
        const notes = recall(currentCwd(), prompt);
        if (!notes.length) return null;
        return {
          context: recallContext(notes),
          notes: notes.map((n) => ({ slug: n.slug, name: n.name, date: n.date, file: n.file })),
        };
      },
      neighbours: (selfId) => neighbourNotice(liveSessions(currentCwd()).filter((s) => s.id !== selfId)),
      ...(this.resume ? { resume: this.resume.id, fork: this.resume.fork, resumeAt: this.resume.at } : {}),
      starting: (prompt, uuid) => this.starting(prompt, uuid),
      // keepwarm si carica sempre, ma sta spento finche' non lo accendi tu (/keepwarm 2h).
      plugins: [{ type: 'local', path: nodePath.join(this.ctx.extensionPath, 'mod', 'keepwarm') }],
    });
    // La ripresa vale per l'accensione, non per sempre: se poi si azzera la
    // conversazione non deve tornare fuori quella di prima.
    this.resume = undefined;
    return this.session;
  }

  /**
   * Un evento del motore (o di una trascrizione riletta). `quiet`: va in storia e a
   * tutti quelli che ascoltano qui dentro, ma alla pagina no — e' chi chiama a
   * mandarle la pagina intera, in un colpo solo (vedi `open`).
   */
  private emit(e: Wire, quiet = false) {
    // La modalita' detta dalla CLI resta qui: alla pagina arriva, se cambia, come `mode`.
    if (e.k === 'cli_mode') {
      this.cliMode(e.value);
      return;
    }
    // L'orologio della cache arriva a pezzi: qui si fonde, e alla pagina va intero.
    if (e.k === 'cache') {
      this.cache = { ...this.cache, ...e };
      if (!quiet) this.broadcast(this.cache);
      return;
    }
    // L'elenco dei modelli lo dice la CLI: si tiene da parte, cosi' il menu non e'
    // vuoto la prossima volta che apri la chat prima di scrivere.
    if (e.k === 'models') {
      this.models = e.items;
      this.modelsFrom = e.cli ?? '';
      void this.ctx.globalState.update(MODELS_KEY, e.items);
      void this.ctx.globalState.update(MODELS_CLI_KEY, this.modelsFrom);
      this.dropStaleModel(e.items);
    }
    if (e.k === 'commands') {
      this.commands = e.items;
      void this.ctx.globalState.update(COMMANDS_KEY, e.items);
    }
    // Qual e' la conversazione in corso. Vale per tutte le chat, non solo per la
    // principale: ogni scheda si riapre da sola alla prossima finestra, e per farlo
    // deve sapere di essere questa. Un fork prende il suo id proprio qui.
    if (e.k === 'session') this.setSid(e.id);
    // La copia per la pagina e per la storia: il risultato di uno strumento, se e'
    // enorme, accorciato a quello che la card mostra. Tutto il resto, qui sotto,
    // legge l'evento intero.
    const shown = slimToolEnd(e);
    this.remember(shown);
    // La barra di contesto ascolta lo stesso filo delle facce della chat: cosi' sa
    // per certo che sessione e' e a che punto sta, senza andarselo a cercare.
    // Tutte le chat, non solo la principale: ogni scheda e' una conversazione vera
    // e i suoi token sono tuoi quanto quelli della prima.
    owned.observe(this.key, e, currentCwd());
    // Quale ha finito. Il suono e il bollino dicono che *qualcosa* e' pronto; con
    // tre schede aperte, quale sia lo scopri aprendole a una a una. Il segnalino si
    // accende su questa conversazione — sulla sua scheda e sulla sua carta — e resta
    // acceso finche' non la guardi. Se la stavi guardando non si accende affatto:
    // l'hai vista finire.
    //
    // Prima dell'avviso, non dopo: il numero sul bollino dell'icona e' quante hanno
    // finito, e questa deve essere gia' contata.
    if (e.k === 'turn_end') {
      owned.markDone(this.key, this.inFront());
      this.titleChanged();
    }
    // Le due volte in cui il lavoro si ferma e tocca a te: turno finito, o un
    // permesso da dare.
    if (e.k === 'turn_end') this.alert('done');
    if (e.k === 'ask') this.alert('ask');
    // Il nome della scheda e' la prima cosa che hai scritto: si sa da qui.
    if (e.k === 'user' || e.k === 'session') this.titleChanged();
    // L'elenco delle task del pannello. Ogni conversazione alimenta il suo, sotto la
    // propria chiave: prima poteva farlo solo la chat principale, e in una scheda
    // aperta col "+" — cioe' nel modo normale di aprire una conversazione nuova — il
    // pannello restava vuoto per sempre. Quale delle liste si vede lo decide lo store,
    // ed e' quella della conversazione che hai davanti (vedi tasks/store.ts).
    //
    // Un messaggio nuovo azzera un elenco scritto con TodoWrite: quello apparteneva al
    // prompt che l'aveva prodotto. Le task del sistema nuovo restano — se le tiene la
    // CLI per tutta la sessione, e quello che hai chiesto due messaggi fa e non e'
    // ancora stato fatto deve continuare a vedersi (vedi tasks/store.ts).
    if (e.k === 'user') tasks.newTurn(this.key);
    if (e.k === 'busy') tasks.setBusy(this.key, e.value);
    // Cosa sta facendo, adesso. E' la riga che la card mostra quando di task non ce
    // ne sono — cioe' quasi sempre, perche' le task della CLI sono i sub-agent e un
    // turno normale non ne apre nessuno. Solo il filo principale: i passi di un
    // sub-agent li racconta la sua riga nella lista.
    //
    // Con il nome dello strumento: e' il segnale dell'archivio — quando e' la memoria,
    // nell'ufficio chi sta a quella scrivania va allo scaffale dei faldoni. Non da una
    // trascrizione riletta: una ricerca di ieri non fa alzare nessuno oggi.
    if (e.k === 'tool_start' && !e.parent) {
      tasks.doing(this.key, stepLabel(e.name, e.input), this.replaying ? '' : e.name);
    }
    if (e.k === 'turn_end') tasks.doing(this.key, '');
    // I passi che Claude si segna. TodoWrite era l'unico ascoltato qui, e la CLI ha
    // smesso di averlo: adesso scrive una task per volta con TaskCreate e la muove con
    // TaskUpdate — motivo per cui questo pannello e' rimasto sul "sto capendo cosa
    // fare" per sessioni intere mentre l'elenco esisteva eccome.
    //
    // Solo quelle del filo principale: `parent` c'e' quando la chiamata viene da un
    // sub-agent, e i passi che si segna lui sono affari suoi — mescolarli a questi
    // vorrebbe dire un elenco che cresce di roba che non hai chiesto.
    if (e.k === 'tool_start' && !e.parent) {
      // Il piano che Claude si scrive. La CLI non ha piu' uno strumento per farlo, e
      // questo glielo mette l'estensione col suo server MCP (vedi engine/ide.ts):
      // stessi campi di TodoWrite, quindi stessa strada da qui in poi.
      //
      // Si legge la chiamata mentre passa, non la risposta del gestore, e il motivo e'
      // la cronologia: riaprendo una conversazione i messaggi vengono ridipinti dal
      // transcript, il gestore MCP non gira affatto, e un piano che arrivasse solo da
      // li' sparirebbe ogni volta che riapri quello a cui stavi lavorando.
      if (e.name === PLAN_TOOL) {
        const steps = (e.input as { steps?: unknown })?.steps;
        if (Array.isArray(steps)) tasks.set(this.key, steps as never);
      } else if (e.name === 'TodoWrite') {
        const todos = (e.input as { todos?: unknown })?.todos;
        if (Array.isArray(todos)) tasks.set(this.key, todos as never);
      } else if (e.name === 'TaskCreate') {
        tasks.created(this.key, e.id, e.input);
      } else if (e.name === 'TaskUpdate') {
        tasks.updated(this.key, e.input);
      } else if (e.name === 'TaskList') {
        // L'unica volta in cui la CLI dice tutte le task insieme. Quello che risponde
        // vale piu' di quello che ci siamo ricostruiti a pezzi: se per qualsiasi
        // motivo il pannello era andato fuori sincrono, e' qui che torna a posto.
        tasks.listing(this.key, e.id);
      }
    }
    // Il numero della task ("#3") non sta nella chiamata che la crea: torna indietro
    // nella risposta del tool, ed e' quello che poi le TaskUpdate useranno per dire di
    // quale stanno parlando. Nella risposta di una TaskList c'e' invece l'elenco
    // intero, ed e' quello che rimette in riga tutto il resto.
    if (e.k === 'tool_end') tasks.answered(this.key, e.id, e.text, { ok: e.ok, report: e.report, agentId: e.agentId });
    // Chi lavora per chi. Ogni chiamata Agent, da qualunque filo — anche da dentro un
    // sub-agent, ed e' proprio quella che conta: dice che il prossimo aiutante lavora
    // per lui e non per la conversazione. La `task_started` che segue porta l'id di
    // questa chiamata, e lo store li mette insieme (vedi `tree` in tasks/store.ts).
    if (e.k === 'tool_start' && (e.name === 'Agent' || e.name === 'Task')) {
      tasks.spawned(this.key, e.id, e.parent ?? null, e.input);
    }
    // Chi consulta la memoria e chi scrive a chi, da qualunque filo: nell'ufficio sono
    // il giro all'archivio e le buste fra le scrivanie. Il filo dice chi e' stato — la
    // conversazione, o l'aiutante lanciato da quella chiamata Agent — e lo store sa
    // chi e' il destinatario. Mai da una trascrizione riletta (vedi `replaying`).
    if (e.k === 'tool_start' && !this.replaying) {
      tasks.usedTool(this.key, e.parent ?? null, e.name, agentStep(e.name, e.input), e.input, e.id);
      if (MEMORY_TOOL.test(e.name)) tasks.consulting(this.key, e.id, e.parent ?? null, e.name, e.input);
      else if (e.name === 'SendMessage') tasks.messaged(this.key, e.id, e.parent ?? null, e.input);
    }
    // La sorgente viva. I tre strumenti qui sopra la CLI non ce li ha piu' — restano
    // per chi gira una versione vecchia — e le task di adesso arrivano da qui: sono
    // gli aiutanti, e vanno nel loro elenco, non in quello dei passi.
    if (e.k === 'task') {
      tasks.fromCli(this.key, e.id, {
        description: e.description,
        doing: e.doing,
        status: e.status,
        toolUseId: e.toolUseId,
        depth: e.depth,
        type: e.type,
        brief: e.brief,
        lastTool: e.lastTool,
        ms: e.ms,
        summary: e.summary,
        ambient: e.ambient,
        error: e.error,
      });
    }
    // ---- gli errori che tornano indietro da soli ----
    //
    // Il nome del file lo dice la chiamata, l'esito la risposta, e in mezzo possono
    // passarne altre tre: si tiene da parte sotto il `tool_use_id` e si riprende di
    // la'. Anche quello che scrivono i sub-agent: un errore che lasciano loro e'
    // roba di questo turno come gli altri.
    //
    // Mai da una trascrizione riletta: riaprendo una conversazione di ieri si
    // contavano fra i «toccati» i file di un turno che non c'e'.
    if (e.k === 'tool_start' && WRITERS.has(e.name) && !this.replaying) {
      const file = writtenFile(e.input);
      if (file) {
        this.writing.set(e.id, file);
        // Il file del piano, in plan mode, la CLI lo scrive senza chiedere: lo si
        // riconosce qui, mentre passa (vedi `planFile`).
        if (!e.parent && this.mode === 'plan' && inPlans(file, planCtx())) this.planWritten = absolute(file);
      }
    }
    if (e.k === 'tool_end') {
      const file = this.writing.get(e.id);
      if (file) {
        this.writing.delete(e.id);
        if (e.ok) this.touched.add(fileKey(absolute(file)));
      }
    }

    if (e.k === 'turn_end' && !this.replaying) void this.autofix(e.ok);

    if (!quiet) this.broadcast(shown);
  }

  /**
   * Un modello scelto mesi fa resta scritto nelle preferenze anche quando la CLI
   * ha smesso di offrirlo: e' cosi' che ci si ritrova a lavorare con un modello
   * vecchio senza accorgersene. Quando arriva l'elenco vero, una scelta che non
   * c'e' piu' si butta via e si torna al consigliato — che e' sempre l'ultimo.
   */
  /**
   * Le tre scelte messe in riga, in un posto solo.
   *
   * Ci passano tutte e due le strade che possono cambiarle — quella che le chiedi tu
   * (`setPrefs`) e quella che le corregge quando la CLI cambia elenco
   * (`dropStaleModel`) — perche' una regola scritta in una sola delle due si rompe
   * dall'altra: e' esattamente cosi' che un impegno rimasto appeso a un modello
   * vecchio sopravvive per mesi.
   *
   * Finche' l'elenco dei modelli non e' arrivato non si inventa niente: meglio la
   * scelta di prima che una cancellata per ignoranza.
   */
  private normalise(p: Prefs): Prefs {
    let model = p.model;
    let effort = p.effort;

    // Modello e livello si possono giudicare solo con l'elenco della CLI in mano.
    // Finche' non e' arrivato non si inventa niente: meglio la scelta di prima che
    // una cancellata per ignoranza.
    if (this.models.length) {
      const items = this.models;
      // 1. Un modello vero, sempre. '' e l'alias 'default' non sono modelli: sono
      //    due modi di dire "decidi tu", e qui non decide piu' nessun altro.
      model = p.model && items.some((m) => m.value === p.model) ? p.model : sameFamily(items, p.model);
      if (!model || model === 'default') model = pickDefaultModel(items);
      // 2. Un livello vero, sempre — tranne sui modelli che i livelli non li
      //    prendono affatto, dove l'unica risposta onesta e' "qui non c'e' niente
      //    da scegliere".
      const levels = items.find((m) => m.value === model)?.efforts ?? [];
      effort = levels.includes(p.effort) ? p.effort : '';
      if (!effort && levels.length) effort = defaultEffort(levels);
    }

    // 3. Il ragionamento, che invece non aspetta nessuno: dipende solo dal livello.
    //    Da 'xhigh' in su l'API rifiuta la richiesta se e' spento (vedi
    //    `needsThinking`), quindi alzare l'impegno lo accende — e si vede nel
    //    pannello, non e' un aggiustamento fatto di nascosto al momento di partire.
    //
    //    Sta fuori dal blocco qui sopra apposta: legato all'arrivo dell'elenco,
    //    il primo turno partiva col pensiero ancora spento a un livello che l'API
    //    non accetta, cioe' proprio il 400 che questa regola esiste per evitare.
    const thinking: Thinking = needsThinking(effort) ? 'on' : p.thinking;

    // 4. La pelle dell'ufficio: una di quelle che esistono, o la stanza di legno.
    const skin: Skin = SKINS.includes(p.skin) ? p.skin : 'classico';

    // 5. E come la si guarda: acceso o spento, niente vie di mezzo arrivate da fuori.
    const office3d = p.office3d === true;

    return model === p.model &&
      effort === p.effort &&
      thinking === p.thinking &&
      skin === p.skin &&
      office3d === p.office3d
      ? p
      : { ...p, model, effort, thinking, skin, office3d };
  }

  /**
   * Le preferenze sono una sola per tutte le conversazioni, ma ogni chat ne tiene una
   * copia: cambiate da un'altra — la lingua, il modello, la pelle dell'ufficio — questa
   * restava indietro. E nell'ufficio, che passa da una conversazione all'altra senza
   * ricaricare la pagina, `hello` rimandava la copia vecchia: la scelta appena fatta
   * tornava indietro da sola. Prima di ridirle si rileggono da dove stanno davvero, e
   * un motore acceso le prende dal turno dopo, come quando le scegli.
   */
  private syncPrefs() {
    const before = this.prefs;
    // Modello, impegno e ragionamento sono di questa conversazione: lo storage serve
    // solo da default per le chat nuove, quindi qui non li sovrascrive mai.
    const { model, effort, thinking } = before;
    const stored = {
      ...DEFAULT_PREFS,
      ...(this.ctx.globalState.get<Partial<Prefs>>(PREFS_KEY) ?? {}),
      model,
      effort,
      thinking,
    };
    const next = this.normalise(stored);
    if (JSON.stringify(next) === JSON.stringify(before)) return;
    this.prefs = next;
    if (this.session) {
      if (next.model !== before.model) void this.session.setModel(next.model);
      if (next.effort !== before.effort) void this.session.setEffort(next.effort);
      if (next.thinking !== before.thinking) void this.session.setThinking(next.thinking);
    }
  }

  /** Le impostazioni si sono aperte: e' li' che l'elenco dei modelli si guarda. */
  wantModels() {
    this.freshModels(true);
  }

  /**
   * L'elenco dei modelli deve essere quello della CLI che c'e' adesso sul disco.
   *
   * Arrivava solo col primo messaggio, e fino a li' le carte mostravano quello messo
   * da parte dalla CLI di prima: il 23/09 la CLI si e' aggiornata da sola a quella in
   * cui «opus» e' Opus 5.5, e il pannello ha continuato a dire «Opus 5» finche' non si
   * e' scritto qualcosa. Adesso un elenco di un'altra versione si toglie — meglio «in
   * attesa» che un modello sbagliato — e con `ask` quello vero si chiede subito, senza
   * nessun messaggio (vedi engine/models.ts). `ask` solo quando l'elenco serve davvero,
   * perche' chiedere vuol dire accendere la CLI per un paio di secondi.
   */
  private freshModels(ask: boolean) {
    // Un motore acceso resta la CLI con cui e' partito, anche se sul disco ce n'e' una
    // nuova: per questa chat l'elenco giusto e' il suo, e l'ha gia' detto lui.
    if (this.session?.cliVersion) return;
    const cli = findClaudeCli(cliSetting());
    if (!cli) return;
    const now = claudeCliVersion(cli);
    if (this.models.length && this.modelsFrom === now) return;
    if (this.models.length) {
      this.models = [];
      this.broadcast({ k: 'models', items: [] });
    }
    if (!ask) return;
    askModels(cli, currentCwd()).then(
      (items) => {
        // Nel frattempo la chat puo' essersi chiusa, il motore acceso o la CLI cambiata.
        if (!items.length || !chats.has(this.key) || this.session?.cliVersion) return;
        if (claudeCliVersion(cli) !== now) return;
        this.emit({ k: 'models', items, cli: now });
      },
      () => {
        /* la CLI non ha risposto: l'elenco arriva col primo messaggio, come prima */
      }
    );
  }

  /**
   * Un modello scelto mesi fa resta scritto nelle preferenze anche quando la CLI ha
   * smesso di offrirlo: e' cosi' che ci si ritrova a lavorare con un modello vecchio
   * senza accorgersene. Quando arriva l'elenco vero si rimette tutto in riga.
   */
  private dropStaleModel(items: ModelChoice[]) {
    if (!items.length) return;
    const before = this.prefs;
    const next = this.normalise(before);
    if (next === before) return;

    this.prefs = next;
    void this.ctx.globalState.update(PREFS_KEY, next);
    if (next.model !== before.model) void this.session?.setModel(next.model);
    if (next.effort !== before.effort) void this.session?.setEffort(next.effort);
    if (next.thinking !== before.thinking) void this.session?.setThinking(next.thinking);
    this.broadcast({ k: 'prefs', value: next });
  }

  private broadcast(e: Wire) {
    for (const s of this.surfaces) s.post(e);
  }

  /**
   * Chi altro lavora in questo progetto, adesso. Lo si guarda ogni dieci secondi e si
   * manda solo quando cambia: e' la stessa domanda che si fa il modello a ogni
   * messaggio (vedi `neighbours` della sessione), detta anche a te.
   */
  private neighbours: { name: string; worktree: string }[] = [];
  private neighbourTimer = setInterval(() => this.paintNeighbours(), 10_000);
  private paintNeighbours() {
    let items: { name: string; worktree: string }[] = [];
    try {
      const cwd = currentCwd();
      items = liveSessions(cwd, { worktrees: true })
        .filter((n) => n.id !== this.sid)
        .map((n) => ({
          name: n.tabName || readSessionNames()[n.id] || n.id.slice(0, 8),
          worktree: inWorktreeOf(n.cwd, cwd) ? nodePath.basename(n.cwd) : '',
        }));
    } catch {
      return; // una cartella delle sessioni illeggibile: resta quello che c'era
    }
    if (JSON.stringify(items) === JSON.stringify(this.neighbours)) return;
    this.neighbours = items;
    this.broadcast({ k: 'neighbours', items });
  }

  /**
   * La storia serve solo a ridisegnare. Quando arriva il testo definitivo di un
   * blocco si buttano via i pezzetti dello streaming: chi apre la scheda a meta'
   * conversazione non deve rivedere mille frammenti, ma il testo gia' composto.
   */
  private remember(e: Wire) {
    if (e.k === 'busy') {
      this.busy = e.value;
      return;
    }
    // Roba che si ridice per intero a chi si attacca (hello), o che non ha senso
    // ripetere: un `chime` rimesso in storia suonerebbe di nuovo ogni volta che
    // apri una seconda faccia.
    if (e.k === 'hello' || e.k === 'turn_start' || e.k === 'chime') return;
    if (e.k === 'prefs' || e.k === 'models' || e.k === 'commands') return;
    // Le pagine non si mettono in storia: sono la storia, gia' impaginata.
    if (e.k === 'replay' || e.k === 'older') return;

    // Il giro sulla storia intera solo per i blocchi che hanno davvero dei pezzetti
    // da buttare: una trascrizione riletta arriva gia' composta, e passare quattromila
    // eventi per ognuno dei suoi blocchi era lavoro per niente.
    if (e.k === 'block_final' && this.streaming.delete(e.id)) {
      this.history = this.history.filter(
        (h) => !((h.e.k === 'delta' || h.e.k === 'block_start') && h.e.id === e.id)
      );
    }
    if (e.k === 'delta' || e.k === 'block_start') this.streaming.add(e.id);
    this.history.push({ n: ++this.seq, e });
    if (this.history.length > MAX_HISTORY) this.history.splice(0, this.history.length - MAX_HISTORY);
  }
}

function cliSetting(): string {
  return vscode.workspace.getConfiguration('claudeStudio').get<string>('cliPath', '') || '';
}

const currentCwd = workspaceRoot;

/**
 * Il "si'" va sempre confezionato qui.
 * `updatedInput` non e' facoltativo: la CLI 2.1.79 rifiuta un `allow` senza, e lo
 * fa in silenzio — la scheda dice "consentito" e il tool torna fallito con un
 * ZodError dentro il risultato. Si rimanda indietro l'input com'e' arrivato.
 */
function allow(
  input: Record<string, unknown>,
  extra: { updatedPermissions?: PermissionUpdate[] },
  why: 'user_temporary' | 'user_permanent'
): PermissionResult {
  return { behavior: 'allow', updatedInput: input, ...extra, decisionClassification: why };
}

function askKind(tool: string): AskKind {
  if (tool === 'ExitPlanMode') return 'plan';
  if (tool === 'AskUserQuestion') return 'question';
  return 'tool';
}

function planText(input: Record<string, unknown>): string {
  const p = input?.plan;
  return typeof p === 'string' ? p : '';
}

/** Si tiene solo cio' che la scheda sa disegnare: il resto e' rumore da non passare. */
function questionsOf(input: Record<string, unknown>): AskQuestion[] {
  const raw = (input as any)?.questions;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((q: any) => ({
      question: String(q?.question ?? ''),
      header: String(q?.header ?? ''),
      multiSelect: !!q?.multiSelect,
      options: Array.isArray(q?.options)
        ? q.options.map((o: any) => ({
            label: String(o?.label ?? ''),
            description: typeof o?.description === 'string' ? o.description : undefined,
          }))
        : [],
    }))
    .filter((q) => q.question && q.options.length);
}

function labelOf(answers?: Record<string, string>): string {
  const v = answers ? Object.values(answers).filter(Boolean) : [];
  // The bare word goes through the page's dictionary (key `label.Answered`): the
  // extension writes these labels in English and the page says them in yours.
  return v.length ? v.join(' · ').slice(0, 80) : 'Answered';
}

function summarize(input: Record<string, unknown>): string {
  for (const k of ['command', 'file_path', 'path', 'pattern', 'query', 'url']) {
    const v = input?.[k];
    if (typeof v === 'string' && v.trim()) return v.slice(0, 400);
  }
  try {
    return JSON.stringify(input).slice(0, 400);
  } catch {
    return '';
  }
}

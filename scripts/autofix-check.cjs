// L'autofix: gli errori che l'editor gia' conosce, rimandati indietro da soli.
//
// E' l'unica cosa in tutta l'estensione che fa ripartire un turno **senza che tu
// abbia chiesto niente**, quindi e' anche l'unica che puo' spendere i tuoi soldi in
// un giro infinito. Tutto quello che si prova qui e' il guinzaglio.
//
// Due parti. La prima senza CLI: src/chat/editor.ts da solo, con un `vscode` finto,
// per le regole su cosa e' "nuovo" (lo stesso file scritto in due modi, errori
// uguali contati, TypeScript a schede chiuse, il documento che non ha ancora riletto
// il disco). La seconda col bundle vero (dist/extension.js), la CLI vera, e delle
// diagnostiche che scriviamo noi — non serve un TypeScript in funzione per provare
// la regola, serve un editor che dica "qui c'e' un errore" quando decidiamo noi.
//
//   node scripts/autofix-check.cjs              (tutto, con la CLI vera)
//   node scripts/autofix-check.cjs --offline    (solo le regole, gratis)
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const esbuild = require('esbuild');
const { uri, newRegistry, fakeWebview, makeVscode, install, memento } = require('./lib/fake-vscode.cjs');

const root = path.dirname(__dirname);
const registered = newRegistry();
const vscode = makeVscode({ workspaceRoot: root, registered });

// Come VSCode: `Uri.file('C:/x/y')` diventa `c:\x\y`. La CLI scrive l'altra forma, ed
// e' esattamente la differenza che faceva sembrare nuovi gli errori vecchi.
const winUri = (p) => {
  let q = p.replace(/\//g, '\\');
  if (/^[A-Z]:\\/.test(q)) q = q[0].toLowerCase() + q.slice(1);
  return uri(q);
};
vscode.Uri.file = winUri;

// ---- l'editor che sa degli errori, quando lo diciamo noi --------------------
//
// `errs`: percorso (nella forma di VSCode) -> messaggi. La finestra e' quella vera:
// `getDiagnostics()` senza argomento da' tutto a coppie, con un uri da' solo il suo.
const errs = new Map();
let announce = () => {};
const diag = (m) => ({
  severity: 0,
  message: typeof m === 'string' ? m : m.msg,
  source: typeof m === 'string' ? undefined : m.source,
  code: 'TS2304',
  range: { start: { line: 3, character: 2 } },
});
vscode.languages.getDiagnostics = (u) => {
  if (u) return (errs.get(u.fsPath) || []).map(diag);
  return [...errs].map(([f, list]) => [uri(f), list.map(diag)]);
};
vscode.languages.onDidChangeDiagnostics = (fn) => {
  announce = fn;
  return { dispose() {} };
};
/** Cambia quello che l'editor sa di un file, e lo dice — come farebbe TypeScript. */
function setErrors(file, ...msgs) {
  if (msgs.length) errs.set(winUri(file).fsPath, msgs);
  else errs.delete(winUri(file).fsPath);
  announce();
}

vscode.window.showWarningMessage = async (_m, _o, ...items) => items[0];
vscode.commands.executeCommand = async () => undefined;
vscode.workspace.textDocuments = [];
install(vscode);

const fails = [];
const t = (c, m) => !c && fails.push(m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function finish(okText) {
  if (fails.length) {
    console.error('FAILED:\n- ' + fails.join('\n- '));
    process.exit(1);
  }
  console.log(okText);
  process.exit(0);
}

// ---- 0. le regole, senza CLI ---------------------------------------------------
async function offline() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-autofix-'));
  const bundle = path.join(tmp, 'editor.cjs');
  esbuild.buildSync({
    entryPoints: [path.join(root, 'src', 'chat', 'editor.ts')],
    bundle: true,
    outfile: bundle,
    platform: 'node',
    format: 'cjs',
    external: ['vscode'],
    logLevel: 'warning',
  });
  const ed = require(bundle);
  const file = path.join(tmp, 'a.txt'); // C:\...: la forma in cui scrive la CLI
  fs.writeFileSync(file, 'x');
  const slashed = file.replace(/\\/g, '/');
  const snap = (f) => new Map([[ed.fileKey(f), ed.errorBaseline(ed.fileKey(f))]]);

  // a. Lo stesso file scritto in due modi: la fotografia di prima si ritrova.
  setErrors(file, 'vecchio');
  const before = snap(slashed);
  setErrors(file, 'vecchio', 'nuovo');
  let r = await ed.newErrors([file, slashed], before);
  t(r.count === 1 && /nuovo/.test(r.text), 'C:/ e c:\\ sono lo stesso file, ma l errore vecchio torna come nuovo: ' + r.text);

  // b. Un errore che c'era una volta e adesso c'e' due volte: uno e' nuovo.
  setErrors(file, 'doppio');
  const b2 = snap(file);
  setErrors(file, 'doppio', 'doppio');
  r = await ed.newErrors([file], b2);
  t(r.count === 1, 'un errore uguale a uno vecchio non e stato contato: ' + r.count);
  setErrors(file);

  // c. Un file TypeScript a schede chiuse: l'editor non ne sa niente, tsserver si'.
  //    E quelli che l'editor ha gia' da TypeScript non contano due volte.
  const tsf = path.join(tmp, 'b.ts');
  fs.writeFileSync(tsf, 'let a = b;');
  const asked = [];
  vscode.commands.executeCommand = async (id, kind) => {
    if (id !== 'typescript.tsserverRequest') return undefined;
    asked.push(kind);
    return kind === 'semanticDiagnosticsSync'
      ? { type: 'response', body: [{ start: { line: 1, offset: 9 }, text: "Cannot find name 'b'.", code: 2304, category: 'error' }] }
      : { type: 'response', body: [] };
  };
  r = await ed.newErrors([tsf], new Map());
  t(r.count === 1 && /b\.ts:1:9 Cannot find name 'b'/.test(r.text), 'TypeScript a schede chiuse non si vede: ' + r.text);
  t(asked.includes('semanticDiagnosticsSync'), 'tsserver non e stato interrogato');
  setErrors(tsf, { msg: "Cannot find name 'b'.", source: 'ts' }, { msg: 'eslint dice no', source: 'eslint' });
  r = await ed.newErrors([tsf], new Map());
  t(r.count === 2, 'TypeScript contato due volte, o ESLint perso: ' + r.count + ' ' + r.text);

  // d. Senza TypeScript (estensione spenta): restano le diagnostiche dell'editor.
  vscode.commands.executeCommand = async () => {
    throw new Error('command not found');
  };
  r = await ed.newErrors([tsf], new Map());
  t(r.count === 2, 'senza tsserver le diagnostiche dell editor si perdono: ' + r.count);
  setErrors(tsf);
  vscode.commands.executeCommand = async () => undefined;

  // e. Il documento aperto non ha ancora riletto il disco: si aspetta che lo faccia.
  let text = 'vecchio';
  vscode.workspace.textDocuments = [{ uri: winUri(file), isDirty: false, getText: () => text }];
  fs.writeFileSync(file, 'nuovo');
  setTimeout(() => (text = 'nuovo'), 500);
  const at = Date.now();
  await ed.newErrors([file], new Map());
  t(Date.now() - at >= 400, 'gli errori si chiedono sul testo di prima, senza aspettare l editor');
  vscode.workspace.textDocuments = [];

  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---- da qui la CLI vera ----------------------------------------------------------
let got;
let onMsg;
function boot() {
  const ext = require(path.join(root, 'dist', 'extension.js'));
  const ctx = {
    extensionUri: uri(root),
    extensionPath: root,
    subscriptions: [],
    globalState: memento(),
    workspaceState: memento(),
  };
  ext.activate(ctx);
  const view = { webview: fakeWebview(), visible: true, onDidChangeVisibility: () => ({ dispose() {} }), onDidDispose: () => ({ dispose() {} }) };
  registered.views.get('claudeStudio.chat').resolveWebviewView(view);
  got = view.webview.got;
  onMsg = (m) => view.webview._onMsg(m);
  return ctx;
}

/** Aspetta la fine di `n` turni, contando dall'inizio della prova. */
async function turns(n, ms = 240000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline && got.filter((m) => m.k === 'turn_end').length < n) await wait(200);
  return got.filter((m) => m.k === 'turn_end').length >= n;
}

// Un file di comodo dentro il progetto: l'autofix guarda solo i file che il turno ha
// davvero toccato, quindi ne serve uno che venga toccato per davvero.
const scratch = path.join(root, 'dist', 'autofix-scratch.txt');

(async () => {
  await offline();
  if (process.argv.includes('--offline')) finish('autofix-check ok (solo le regole, senza CLI)');

  const ctx = boot();
  onMsg({ cmd: 'ready' });
  await wait(200);

  // ---- 1. non ha toccato niente: l'autofix non si sveglia ------------------
  //
  // E' la prima cosa da provare perche' e' quella che, sbagliata, fa ripartire un
  // turno a ogni domanda che fai. Gli errori nell'editor ci sono eccome: non sono
  // suoi, e non e' affar suo.
  setErrors(path.join(root, 'src', 'extension.ts'), 'un errore che stava gia li');
  onMsg({ cmd: 'setMode', value: 'bypassPermissions' });
  onMsg({ cmd: 'send', text: 'Rispondi con la sola parola: pronto. Non usare nessuno strumento.' });
  t(await turns(1), 'il primo turno non e mai finito: CLI assente, login, o rete');
  await wait(2500); // il tempo che l'autofix impiegherebbe ad aspettare le diagnostiche
  t(
    got.filter((m) => m.k === 'autofix').length === 0,
    'l autofix e partito su un turno che non ha toccato nessun file'
  );
  setErrors(path.join(root, 'src', 'extension.ts'));

  // ---- 2. ha scritto, e da li nasce un errore ------------------------------
  //
  // Il file ha gia' un errore suo prima del turno: conta solo quello che nasce
  // dopo. La fotografia la prende il PreToolUse, prima che Write scriva, col
  // percorso nella forma della CLI (C:\) contro quella dell'editor (c:\). Appena il
  // turno finisce l'editor "scopre" un errore in piu': deve far ripartire un giro
  // con la sua card, per uno solo.
  fs.writeFileSync(scratch, 'zero\n');
  setErrors(scratch, 'un errore di ieri');
  const before = got.length;
  onMsg({
    cmd: 'send',
    text: `Usa Write per creare il file ${scratch} con dentro la sola riga "uno". Nient'altro.`,
  });
  t(await turns(2), 'il turno che scrive non e mai finito');
  // Adesso l'editor se ne accorge, come farebbe un TypeScript un attimo dopo.
  setErrors(scratch, 'un errore di ieri', "Cannot find name 'uno'");
  await wait(3000);
  const cards = got.slice(before).filter((m) => m.k === 'autofix');
  t(cards.length >= 1, 'un errore nato dentro un file appena scritto non ha fatto partire niente');
  t(cards[0] && cards[0].n === 1, 'il conto degli errori nella card e sbagliato (quello di ieri contato?): ' + (cards[0] && cards[0].n));
  t(cards[0] && cards[0].round === 1, 'il giro dichiarato non e il primo: ' + (cards[0] && cards[0].round));
  // Il messaggio dell'autofix non e' tuo: nel discorso non ci va.
  const users = got.slice(before).filter((m) => m.k === 'user');
  t(users.length === 1, 'il messaggio dell autofix e entrato nel discorso come se l avessi scritto tu: ' + users.length);

  // ---- 3. il guinzaglio: due giri e basta ----------------------------------
  //
  // L'errore resta li' qualunque cosa faccia. Senza tetto, questo e' il giro infinito.
  const beforeLoop = got.length;
  const ok = await turns(4, 300000); // due giri di correzione, al massimo
  await wait(4000);
  const loop = got.slice(beforeLoop).filter((m) => m.k === 'autofix');
  const gaveUp = loop.filter((m) => m.gaveUp);
  t(ok || loop.length > 0, 'i giri di correzione non sono mai partiti');
  t(
    loop.filter((m) => !m.gaveUp).length <= 2,
    'l autofix ha riprovato piu di due volte: ' + loop.filter((m) => !m.gaveUp).length
  );
  t(gaveUp.length >= 1, 'finiti i tentativi, non ha detto che si arrende');

  // Da qui in poi non deve piu' partire niente da solo.
  const afterGiveUp = got.length;
  await wait(4000);
  t(
    got.slice(afterGiveUp).filter((m) => m.k === 'autofix' && !m.gaveUp).length === 0,
    'dopo essersi arreso ha ricominciato lo stesso'
  );

  // ---- 4. un tuo messaggio nuovo riparte da zero; la levetta spenta lo ferma ----
  //
  // Il tetto e' per messaggio, non per conversazione: il prossimo errore nuovo
  // riparte dal primo giro. Subito dopo spegni l'autofix dalle impostazioni, e il
  // giro che sta andando, finito, non ne fa partire un altro.
  const done = got.filter((m) => m.k === 'turn_end').length;
  const before4 = got.length;
  onMsg({
    cmd: 'send',
    text: `Usa Write per riscrivere il file ${scratch} con dentro la sola riga "due". Nient'altro.`,
  });
  t(await turns(done + 1), 'il turno del quarto passo non e mai finito');
  setErrors(scratch, 'un errore di ieri', "Cannot find name 'uno'", "Cannot find name 'due'");
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline && !got.slice(before4).some((m) => m.k === 'autofix')) await wait(200);
  const fresh = got.slice(before4).filter((m) => m.k === 'autofix');
  t(fresh[0] && fresh[0].round === 1 && !fresh[0].gaveUp, 'un messaggio nuovo non ha azzerato i giri: ' + JSON.stringify(fresh[0]));
  onMsg({ cmd: 'setPrefs', value: { autofix: false } });
  setErrors(scratch, 'un errore di ieri', "Cannot find name 'uno'", "Cannot find name 'due'", 'e un altro');
  await turns(done + 2);
  await wait(4000);
  t(got.slice(before4).filter((m) => m.k === 'autofix').length === 1, 'con l autofix spento e ripartito lo stesso');

  try {
    fs.rmSync(scratch, { force: true });
  } catch {
    /* non c'era */
  }
  for (const d of ctx.subscriptions) d.dispose?.();
  finish('autofix-check ok — solo errori nuovi nei file toccati, si vede, si ferma dopo due giri, riparte a ogni tuo messaggio, e spento tace');
})();

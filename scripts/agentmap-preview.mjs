// La mappa degli agenti (webview/agentmap.js) con dati finti ma verosimili, stretta
// (barra laterale) e larga (scheda dell'editor), sopra un finto pannello di chat:
// scrive dist/agentmap-preview.html e le foto dist/agentmap-map-*.png. Serve a
// guardarla senza ricaricare VS Code; quella vera, dentro la chat, la fotografa
// ui-check.mjs (dist/preview-agentmap-*.png).
//
//   node scripts/agentmap-preview.mjs
import { chromium } from 'playwright';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const sprite = fs.readFileSync(path.join(root, 'media', 'ionicons.sprite.svg'), 'utf8');

// I colori di Dark Modern e Light Modern che la webview riceve da VS Code.
const THEMES = {
  dark: `--vscode-foreground:#cccccc;--vscode-sideBar-background:#181818;--vscode-editorWidget-background:#202020;--vscode-editorWidget-border:#313131;--vscode-focusBorder:#0078d4;`,
  light: `--vscode-foreground:#3b3b3b;--vscode-sideBar-background:#f8f8f8;--vscode-editorWidget-background:#ffffff;--vscode-editorWidget-border:#e5e5e5;--vscode-focusBorder:#005fb8;`,
};

// Minuti fa, dal momento in cui la pagina si apre.
const AGENTS = `[
  { id: 'a1', title: 'Trova dove nasce il numero dei token nel pannello consumi', type: 'Explore', model: 'sonnet',
    status: 'in_progress', since: ago(4.3),
    brief: 'Nel pannello consumi il numero dei token non torna con quello della CLI. Trova dove viene calcolato, da quale messaggio dell\\'SDK arriva e se viene sommato due volte quando la conversazione riprende. Riporta file e righe, non correggere niente.',
    steps: [
      { tool: 'Grep', what: '"tokens" in src/' },
      { tool: 'Read', what: 'src/usage/meter.ts' },
      { tool: 'Read', what: 'src/context/monitor.ts' },
      { tool: 'Glob', what: 'src/**/usage*.ts' },
      { tool: 'Read', what: 'webview/ctxpanel.js' },
      { tool: 'Grep', what: '"modelUsage" in src/engine/' },
    ] },
  { id: 'a2', title: 'Sistema il crash all\\'avvio su Windows quando git non è installato', type: 'general-purpose', model: 'opus',
    status: 'in_progress', since: ago(72), stepsTotal: 31,
    brief: 'All\\'avvio, se git manca dal PATH, l\\'estensione va in crash con ENOENT. Trova tutti i punti che lanciano git, fai in modo che manchi in silenzio e aggiungi un test.',
    steps: [
      { tool: 'Read', what: 'src/engine/session.ts' },
      { tool: 'Bash', what: 'npm test -- session' },
      { tool: 'Agent', what: 'Cerca altri punti che lanciano git' },
      { tool: 'Edit', what: 'src/engine/session.ts', plus: 12, minus: 3 },
      { tool: 'Edit', what: 'src/git/spawn.ts', plus: 4, minus: 1 },
      { tool: 'Write', what: 'test/git-missing.test.ts', plus: 38 },
      { tool: 'Bash', what: 'npm run test:unit -- git-missing' },
    ],
    transcript: [
      { text: 'Parto da session.ts: è lì che si lancia la CLI, e il crash viene dallo spawn di git per leggere il ramo.' },
      { tool: 'Read', what: 'src/engine/session.ts' },
      { tool: 'Bash', what: 'npm test -- session', out: 'FAIL test/session.test.ts\\n  ✕ starts without git on PATH (41 ms)\\n    Error: spawn git ENOENT' },
      { text: 'Confermato: spawn("git") senza gestire ENOENT. Mando un Explore a cercare gli altri punti mentre sistemo questo.' },
      { tool: 'Agent', what: 'Cerca altri punti che lanciano git' },
      { tool: 'Edit', what: 'src/engine/session.ts', plus: 12, minus: 3 },
      { tool: 'Edit', what: 'src/git/spawn.ts', plus: 4, minus: 1 },
      { tool: 'Write', what: 'test/git-missing.test.ts', plus: 38 },
      { text: 'Ora il test che simula un PATH senza git.' },
      { tool: 'Bash', what: 'npm run test:unit -- git-missing' },
    ],
    files: [
      { path: 'src/engine/session.ts', plus: 12, minus: 3 },
      { path: 'src/git/spawn.ts', plus: 4, minus: 1 },
      { path: 'test/git-missing.test.ts', plus: 38 },
    ] },
  { id: 'a3', parentId: 'a2', title: 'Cerca altri punti che lanciano git senza controllare che esista', type: 'Explore', model: 'sonnet',
    status: 'in_progress', since: ago(3.1),
    steps: [
      { tool: 'Grep', what: "spawn('git' in src/" },
      { tool: 'Grep', what: "execFile('git' in src/" },
      { tool: 'Read', what: 'src/git/status.ts' },
    ] },
  { id: 'a4', title: 'Ripulisci i build vecchi prima di fare il pacchetto', type: 'general-purpose', model: 'sonnet',
    status: 'waiting', since: ago(2.2),
    steps: [
      { tool: 'Bash', what: 'ls dist out' },
      { tool: 'Read', what: 'package.json' },
    ],
    ask: { tool: 'Bash', what: 'rm -rf dist/webview out/', why: 'Cancella file che git non traccia: non si possono recuperare.' } },
  { id: 'a5', title: 'Controlla come preview.mjs monta le pagine della webview', type: 'Explore', model: 'sonnet',
    status: 'completed', ms: 220000,
    steps: [
      { tool: 'Read', what: 'scripts/preview.mjs' },
      { tool: 'Read', what: 'webview/chat.html' },
      { tool: 'Grep', what: '"{{sprite}}" in webview/' },
    ],
    summary: 'preview.mjs legge webview/chat.html e context.html, sostituisce i segnaposto {{csp}}, {{sprite}}, {{nonce}} e quelli dei fogli ({{fooCss}} → webview/foo.css) e scrive dist/preview.html e dist/preview-context.html.\\n\\nIl finto acquireVsCodeApi è uno script iniettato al posto del meta CSP: raccoglie i messaggi in window.__sent e, solo con ?office nell\\'indirizzo, consegna cinque conversazioni finte con dei setTimeout in fila. Non c\\'è un server: le pagine si aprono da file://.\\n\\nPer una pagina nuova basta chiamare build() con il proprio html, oppure scrivere l\\'html a mano come fa questo script.' },
  { id: 'a6', title: 'Rivedi il diff del pannello consumi prima del rilascio', type: 'general-purpose', model: 'opus',
    status: 'completed', ms: 431000,
    steps: [
      { tool: 'Bash', what: 'git diff main -- src/usage webview/ctxpanel.js' },
      { tool: 'Read', what: 'src/usage/meter.ts' },
      { tool: 'Read', what: 'webview/ctxpanel.js' },
      { tool: 'Bash', what: 'npm run test:unit -- usage' },
    ],
    summary: 'Il diff regge, con due cose da sistemare prima del rilascio.\\n\\nLa prima è vera: in meter.ts il totale si azzera quando arriva un result senza modelUsage, che succede sui turni interrotti. Il pannello per un attimo mostra 0 token e poi torna su; meglio tenere l\\'ultimo valore buono.\\n\\nLa seconda è di gusto: ctxpanel.js ridisegna la barra a ogni giro anche quando il numero non cambia, e la selezione del testo salta. Basta il controllo che c\\'è già in scrivi().\\n\\nI test dell\\'unità passano tutti (41).' },
  { id: 'a7', title: 'Lancia gli E2E di Playwright sul pannello consumi', type: 'general-purpose', model: 'sonnet',
    status: 'failed', ms: 64000,
    steps: [
      { tool: 'Bash', what: 'npm run preview' },
      { tool: 'Bash', what: 'node scripts/usage-check.mjs' },
    ],
    error: 'Chromium non è installato: browserType.launch: Executable doesn\\'t exist at …/ms-playwright/chromium-1140/chrome.exe. Va lanciato «npx playwright install chromium» e poi rifatto il giro.' },
]`;

const html = `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8" />
<title>Mappa degli agenti</title>
<link rel="stylesheet" href="../webview/tokens.css" />
<link rel="stylesheet" href="../webview/agentmap.css" />
<style>
  body { padding: 12px; }
  /* Solo per la faccia C: un finto pannello di chat, col composer in fondo. */
  body.c { padding: 0; height: 100vh; overflow: hidden; }
  body.c #host { position: relative; height: 100vh; display: flex; flex-direction: column; }
  .chat { flex: 1; padding: 14px 14px 0; display: flex; flex-direction: column; gap: 10px; overflow: hidden; font-size: 13px; }
  .chat .you { align-self: flex-end; max-width: 80%; padding: 7px 11px; border-radius: 10px; background: var(--card); border: 1px solid var(--line); }
  .chat p { margin: 0; line-height: 1.55; }
  .chat .tool { font-family: var(--mono); font-size: 11.5px; opacity: .8; }
  .composer { margin: 10px; border: 1px solid var(--line); border-radius: 11px; background: var(--card); }
  .composer .field { padding: 10px 12px; min-height: 52px; opacity: .55; font-size: 13px; }
  .composer .foot { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-top: 1px solid var(--line); }
  .composer .foot .sp { flex: 1; }
  .composer .foot .fake { font-size: 11.5px; opacity: .7; }
  .toastslot { margin: 0 10px -4px; }
  /* Su <html>, come fa VS Code: tokens.css risolve --fg e --surface su :root. */
  :root { ${THEMES.dark} }
  :root.light { ${THEMES.light} }
</style>
</head>
<body class="vscode-dark">
${sprite}
<div id="host"><div id="map"></div></div>
<script src="../webview/i18n.js"></script>
<script src="../webview/agentmap.js"></script>
<script>
  const q = new URLSearchParams(location.search);
  if (q.get('theme') === 'light') {
    document.documentElement.className = 'light';
    document.body.className = 'vscode-light';
  }
  const ago = (min) => Date.now() - min * 60000;
  const agents = ${AGENTS};
  window.__acts = [];
  window.I18N.set(q.get('lang') || 'it');
  const isC = true;
  if (isC) {
    document.body.classList.add('c');
    const host = document.getElementById('host');
    const chat = document.createElement('div');
    chat.className = 'chat';
    chat.innerHTML = '<div class="you"><p>Il crash all’avvio senza git e i token che non tornano: lancia degli agenti e sistemali.</p></div>' +
      '<p>Divido il lavoro: uno cerca da dove arriva il numero dei token, uno sistema il crash, uno ripulisce i build vecchi. Ti dico quando hanno finito.</p>' +
      '<div class="tool">Agent · Trova dove nasce il numero dei token…</div><div class="tool">Agent · Sistema il crash all’avvio…</div><div class="tool">Agent · Ripulisci i build vecchi…</div>';
    host.insertBefore(chat, host.firstChild);
    host.insertAdjacentHTML('beforeend', '<div class="toastslot"></div><div class="composer"><div class="field">Scrivi a Claude…</div><div class="foot"><span class="fake">Opus</span><span class="fake">· Ask</span><span class="sp"></span></div></div>');
  }
  const finish = q.get('finish');
  window.map = AgentMap(document.getElementById('map'), {
    view: q.get('view') || 'closed',
    open: (q.get('open') || '').split(',').filter(Boolean),
    onAction: (k, id) => window.__acts.push([k, id]),
  });
  const session = { title: 'Crash senza git e token che non tornano', model: 'opus', busy: true };
  if (finish) {
    // Finisce mentre la mappa e' chiusa: prima lavora, poi no.
    map.render({ session, agents: agents.map((a) => (a.id === finish ? { ...a, status: 'in_progress', since: Date.now() - 6 * 60000 } : a)) });
  }
  map.render({ session, agents });
  if (isC) {
    document.querySelector('.composer .sp').after(map.pill);
    document.querySelector('.toastslot').append(map.toast);
  }
</script>
</body>
</html>`;
const page = path.join(dist, 'agentmap-preview.html');
fs.writeFileSync(page, html, 'utf8');
console.log('dist/agentmap-preview.html');

const url = pathToFileURL(page).href;
const SHOTS = [
  // C: la mappa aperta, una scheda, una trascrizione, uno che finisce a mappa chiusa.
  { name: 'map-340-open', w: 340, h: 760, q: 'v=map&view=map', c: true },
  { name: 'map-340-card', w: 340, h: 760, q: 'v=map&view=card:a2&open=steps:a2', c: true },
  { name: 'map-340-transcript', w: 340, h: 760, q: 'v=map&view=transcript:a2', c: true },
  { name: 'map-340-finished', w: 340, h: 760, q: 'v=map&finish=a6', c: true },
  { name: 'map-900-open', w: 900, h: 760, q: 'v=map&view=card:a2', c: true },
  { name: 'map-900-report', w: 900, h: 760, q: 'v=map&view=card:a6&open=earlier', c: true },
  { name: 'map-900-transcript', w: 900, h: 760, q: 'v=map&view=transcript:a2', c: true },
  { name: 'map-900-finished', w: 900, h: 560, q: 'v=map&finish=a6', c: true },
  { name: 'map-900-light', w: 900, h: 760, q: 'v=map&view=card:a4&theme=light', c: true },
];

const browser = await chromium.launch();
const errors = [];
for (const s of SHOTS) {
  const p = await browser.newPage({ viewport: { width: s.w, height: s.h || 700 }, deviceScaleFactor: 2 });
  p.on('pageerror', (e) => errors.push(s.name + ': ' + e));
  p.on('console', (m) => m.type() === 'error' && errors.push(s.name + ': ' + m.text()));
  await p.goto(url + '?' + s.q);
  await p.waitForTimeout(150);
  const out = path.join(dist, 'agentmap-' + s.name + '.png');
  await p.screenshot({ path: out, fullPage: !s.c });
  console.log(path.relative(root, out));
  await p.close();
}

// Le prove che non si vedono in foto: i bottoni chiamano chi deve, la tastiera gira,
// uno stato che cambia si dice a voce.
const p = await browser.newPage({ viewport: { width: 340, height: 700 } });
await p.goto(url + '?v=map&view=map');
await p.click('.am-ask-row .am-allow');
await p.focus('.am-row[data-id="a1"]');
await p.keyboard.press('ArrowDown');
const r = await p.evaluate(() => ({
  acts: window.__acts,
  focus: document.activeElement.dataset.id,
  live: document.querySelector('[aria-live]') && document.querySelector('[aria-live]').getAttribute('role'),
}));
if (JSON.stringify(r.acts) !== '[["allow","a4"]]') errors.push('allow non arriva: ' + JSON.stringify(r.acts));
if (r.focus !== 'a2') errors.push('ArrowDown non passa alla riga dopo: ' + r.focus);
if (r.live !== 'status') errors.push('manca la regione aria-live');
const said = await p.evaluate(() => {
  const ags = [{ id: 'z', title: 'Prova', status: 'in_progress', since: Date.now() }];
  map.render({ agents: ags });
  map.render({ agents: [{ ...ags[0], status: 'completed', ms: 1000 }] });
  return document.querySelector('[aria-live]').textContent;
});
if (!/Prova: finito/.test(said)) errors.push('il cambio di stato non si annuncia: ' + said);

// C: il bottone apre la mappa, la riga porta alla scheda, Esc torna indietro fino a chiudere.
const c = await browser.newPage({ viewport: { width: 340, height: 760 } });
await c.goto(url + '?v=map&finish=a6');
const pillTxt = await c.textContent('.am-pill');
if (!/aspetta te/.test(pillTxt)) errors.push('il bottone non dice chi aspetta: ' + pillTxt);
if (await c.isHidden('.am-toast')) errors.push('chi finisce a mappa chiusa non lo dice nessuno');
await c.click('.am-pill');
if (await c.isHidden('.am-sheet')) errors.push('il bottone non apre la mappa');
if (!(await c.isVisible('.am-row[data-id="a6"] .am-new'))) errors.push('il finito a mappa chiusa non e\' segnato nuovo');
await c.click('.am-row[data-id="a2"]');
if (!(await c.isVisible('.am-cardview'))) errors.push('la riga non apre la scheda');
await c.click('.am-cardview .am-btn.am-transcript');
if (!(await c.isVisible('.am-log'))) errors.push('Trascrizione non apre la trascrizione');
await c.keyboard.press('Escape');
await c.keyboard.press('Escape');
await c.keyboard.press('Escape');
const shut = await c.evaluate(() => ({ hidden: document.querySelector('.am-sheet').hidden, focus: document.activeElement.className }));
if (!shut.hidden) errors.push('Esc non richiude la mappa');
if (!/am-pill/.test(shut.focus)) errors.push('chiusa la mappa, il fuoco non torna al bottone: ' + shut.focus);
await browser.close();

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('ok');

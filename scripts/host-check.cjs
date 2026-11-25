// Tests the real bundle (dist/extension.js) outside VS Code, with a fake `vscode`
// module. It covers the riskiest piece without having to reload the editor: the
// Agent SDK is ESM packed into a CJS bundle, and that is where the CLI really
// starts. If this passes, inside VS Code the only thing that changes is who draws
// the pixels.

const path = require('node:path');
const fs = require('node:fs');
const { uri, newRegistry, fakeWebview, makeVscode, install, memento } = require('./lib/fake-vscode.cjs');

const root = path.dirname(__dirname);

// A machine whose settings already allow Bash never sees the permission asked: the
// CLI lets the command through and canUseTool is not called. That is the product
// working, not failing — so the permission round trip can only be checked where Bash
// still asks. The settings are read, never changed.
const bashRule = /^Bash(\((\*|node[\s:*][^)]*)\))?$/;
const settingsFiles = [
  path.join(require('node:os').homedir(), '.claude', 'settings.json'),
  path.join(root, '.claude', 'settings.json'),
  process.platform === 'darwin'
    ? '/Library/Application Support/ClaudeCode/managed-settings.json'
    : process.platform === 'win32'
      ? 'C:\\Program Files\\ClaudeCode\\managed-settings.json'
      : '/etc/claude-code/managed-settings.json',
];
const bashAllowedIn = settingsFiles.find((f) => {
  try {
    const allow = JSON.parse(fs.readFileSync(f, 'utf8'))?.permissions?.allow;
    return Array.isArray(allow) && allow.some((r) => bashRule.test(String(r).trim()));
  } catch {
    return false;
  }
});

// "Always allow" is not a fact about the session: the CLI writes the rule into
// .claude/settings.local.json, and from there it holds for later runs too. So the
// test starts clean and puts things back: without that, the second run would never
// see a permission asked and would pass for the wrong reason.
const localSettings = path.join(root, '.claude', 'settings.local.json');
const savedSettings = fs.existsSync(localSettings) ? fs.readFileSync(localSettings, 'utf8') : null;
try {
  fs.rmSync(localSettings, { force: true });
} catch {
  /* it was not there */
}
process.on('exit', () => {
  try {
    if (savedSettings === null) fs.rmSync(localSettings, { force: true });
    else {
      fs.mkdirSync(path.dirname(localSettings), { recursive: true });
      fs.writeFileSync(localSettings, savedSettings, 'utf8');
    }
  } catch {
    /* nothing to put back */
  }
});

// ---- the fake `vscode` -----------------------------------------------------
// The shared surface lives in lib/fake-vscode.cjs; here only what this check needs
// to see: a permission dialog that answers "Allow" (we want the tool to actually
// run), an editor that already knows about an error, and one open tab.
const registered = newRegistry();
const vscode = makeVscode({ workspaceRoot: root, registered });

const asked = [];

vscode.window.showWarningMessage = async (msg, _opts, ...items) => {
  asked.push(msg);
  return items[0]; // "Allow": here we want to see the tool actually run
};
vscode.window.tabGroups.all = [
  { tabs: [{ isActive: true, input: { uri: uri(path.join(root, 'package.json')) } }] },
];
vscode.languages.getDiagnostics = () => [
  [
    uri(path.join(root, 'src', 'extension.ts')),
    [{ severity: 0, message: 'fake error for the test', range: { start: { line: 3, character: 2 } } }],
  ],
];
// Nothing here drives the editor's own commands, and running them would recurse.
vscode.commands.executeCommand = async () => undefined;

install(vscode);

// ---- start-up --------------------------------------------------------------
const ext = require(path.join(root, 'dist', 'extension.js'));

const ctx = {
  extensionUri: uri(root),
  extensionPath: root,
  subscriptions: [],
  globalState: memento(),
  workspaceState: memento(),
};
ext.activate(ctx);

if (!registered.provider) {
  console.error('FAILED: no webview provider registered');
  process.exit(1);
}

const view = {
  webview: fakeWebview(),
  visible: true,
  onDidChangeVisibility: () => ({ dispose() {} }),
  onDidDispose: () => ({ dispose() {} }),
};
registered.provider.resolveWebviewView(view);

const got = view.webview.got;
const onMsg = (m) => view.webview._onMsg(m);

// The permission is now asked inside the chat, not with a VS Code dialog: here we
// play the part of whoever clicks "Allow".
const answered = [];
const rawPost = view.webview.postMessage;
view.webview.postMessage = async (m) => {
  const r = await rawPost(m);
  if (m && m.k === 'ask') {
    // On the first permission we click "Always allow": that way the next turn, with
    // the same command, must not ask for anything.
    const choice = answered.length === 0 ? 'always' : 'allow';
    answered.push(m);
    setTimeout(() => onMsg({ cmd: 'answer', id: m.id, choice }), 0);
  }
  return r;
};

// ---- the page: CSP, nonce, sprite, resolved paths --------------------------
const html = view.webview.html || '';
const pageFails = [];
if (!/Content-Security-Policy/.test(html)) pageFails.push('CSP missing');
if (/unsafe-inline|unsafe-eval/.test(html)) pageFails.push('permissive CSP');
if (/\{\{\w+\}\}/.test(html)) pageFails.push('placeholder not substituted: ' + (html.match(/\{\{\w+\}\}/) || [])[0]);
if (!/<symbol id="ion-send"/.test(html)) pageFails.push('Ionicons sprite not pasted in');
if (!/nonce="[A-Za-z0-9]{32}"/.test(html)) pageFails.push('nonce missing or too short');

// ---- a real turn -----------------------------------------------------------
(async () => {
  onMsg({ cmd: 'ready' });
  // The chat starts in "does everything by itself": there nobody asks for
  // permissions, and there would be nothing underneath to test. Here we want to see
  // the full round trip, so we go back to the mode that asks.
  onMsg({ cmd: 'setMode', value: 'default' });
  onMsg({
    cmd: 'send',
    text: 'Use the Read tool on package.json and then tell me the "name" field in one line. Do nothing else.',
  });

  const turns = async (n) => {
    const deadline = Date.now() + 180000;
    while (Date.now() < deadline && got.filter((m) => m.k === 'turn_end').length < n) {
      await new Promise((r) => setTimeout(r, 250));
    }
  };
  await turns(1);

  // Halfway through the conversation the tab opens: it must find the same history,
  // already composed (no streaming fragments to redraw).
  await registered.commands.get('claudeStudio.openTab')();
  const panel = registered.panels[0];
  if (panel) panel.webview._onMsg({ cmd: 'ready' });
  // Everything the tab receives from here on is live material from turn 2: the
  // replay is only this prefix.
  const replay = panel ? panel.webview.got.slice() : [];

  // Second turn: Read on a project file goes through on its own, Bash does not. It
  // is there to really see the permission round trip — request, answer, tool run.
  const bashTurn = 'Run `node -e "console.log(40+2)"` with Bash and report just the number back to me.';
  onMsg({ cmd: 'send', text: bashTurn });
  await turns(2);
  const asksAfterAlways = answered.length;

  // Third turn, same command: "Always allow" must have put the rule in the session,
  // so there should be no second request.
  onMsg({ cmd: 'send', text: bashTurn });
  await turns(3);
  const asksAfterRepeat = answered.length;

  // Fourth turn: the bridge with the editor. It lives inside this same process, so
  // it is also the proof that the MCP server survives bundling.
  onMsg({
    cmd: 'send',
    // Il nome per esteso, e quello vero: il ponte si chiama `editor_errors`. Chiedendo
    // un tool che non esiste Claude non puo' che rispondere a parole, e il test dava
    // per rotto il ponte quando era la domanda a essere sbagliata.
    text: 'Call the mcp__editor__editor_errors tool and report back the line it answers with, no comments.',
  });
  await turns(4);

  // ---- the queue: two messages, the second written while the first is running ----
  //
  // The engine has lined them up since forever, but the chat drew the second one as
  // if it had already gone out: nothing said it was waiting, and there was no way to
  // take it back. It stays out of the conversation until it really leaves — and then
  // it takes its place there like any other message.
  const qFrom = got.length;
  const since = () => got.slice(qFrom);
  // Il terzo si porta dietro un file, e le sue parole verranno cambiate mentre e' in
  // fila. E' li' che si nasconde il modo piu' facile di rompere questa faccenda: il
  // messaggio vero non e' solo quello che hai scritto — in coda ha l'elenco dei
  // percorsi allegati — e riscrivere il testo e basta staccherebbe il file senza dire
  // niente. Il nonce nel file e' l'unico modo di sapere che l'ha davvero aperto.
  const NONCE = 'zqx' + Math.random().toString(36).slice(2, 8);
  const attached = path.join(root, 'dist', 'host-check-attached.txt');
  fs.writeFileSync(attached, `the secret word is ${NONCE}\n`, 'utf8');
  onMsg({ cmd: 'send', text: 'Reply with the single word: uno.' });
  onMsg({ cmd: 'send', text: 'Reply with the single word: NEVER.' });
  onMsg({
    cmd: 'send',
    text: 'placeholder',
    files: [{ path: attached, name: 'host-check-attached.txt', size: 30 }],
  });
  // Straight away, before the CLI has had time to answer anything: the first is in
  // the conversation, the other two are waiting their turn.
  await new Promise((r) => setTimeout(r, 200));
  const queueNow = {
    user: since().filter((m) => m.k === 'user').length,
    queued: since().filter((m) => m.k === 'queued').length,
  };
  // The middle one is taken back before it ever runs. Nothing has to be interrupted:
  // it never left, which is the whole difference between this and the stop button.
  const dropped = since().find((m) => m.k === 'queued' && /NEVER/.test(m.text || ''));
  if (dropped) onMsg({ cmd: 'unqueue', id: dropped.id });
  // E il terzo cambia parole mentre aspetta, senza uscire dalla fila.
  const rewritten = since().find((m) => m.k === 'queued' && /placeholder/.test(m.text || ''));
  if (rewritten) {
    onMsg({
      cmd: 'editQueued',
      id: rewritten.id,
      text: 'Open the attached file and reply with the secret word in it, nothing else.',
    });
  }
  await turns(6);
  const queueAfter = {
    user: since().filter((m) => m.k === 'user').length,
    unqueued: since().filter((m) => m.k === 'unqueued').length,
    ran: since().some((m) => m.k === 'user' && /NEVER/.test(m.text || '')),
    // Le parole nuove sono quelle entrate nel discorso, non quelle di prima.
    echoed: since().some((m) => m.k === 'user' && /secret word/.test(m.text || '')),
    stale: since().some((m) => m.k === 'user' && /placeholder/.test(m.text || '')),
    // E il file era ancora attaccato: se la coda del messaggio fosse stata buttata
    // via con la modifica, questa parola non avrebbe modo di comparire.
    said: since().some((m) => (m.k === 'block_final' || m.k === 'delta') && String(m.text || '').includes(NONCE)),
  };
  try {
    fs.rmSync(attached, { force: true });
  } catch {
    /* lo pulira' il sistema */
  }

  const sessionId = (got.find((m) => m.k === 'session') || {}).id;

  // ---- the context bar sees the conversation we just had ----
  // This is why the chat and the bar live in the same extension: the chat opened the
  // session, so there is nothing to guess.
  const ctxProvider = registered.views.get('claudeStudio.context');
  const ctxView = {
    webview: fakeWebview(),
    visible: true,
    onDidChangeVisibility: () => ({ dispose() {} }),
    onDidDispose: () => ({ dispose() {} }),
  };
  if (ctxProvider) ctxProvider.resolveWebviewView(ctxView);
  ctxView.webview._onMsg({ cmd: 'ready' });
  await new Promise((r) => setTimeout(r, 300));
  const ctxData = [...ctxView.webview.got].reverse().find((m) => m.k === 'data')?.d;
  const mine = ctxData?.cards?.find((c) => c.own);
  // The status bar has to be captured now: further down the test resets the
  // conversation to test the history, and there it is right that it says nothing.
  const ctxStatus = registered.statusBar?.text ?? '';

  // ---- history: listing, fishing back and resuming ----
  // `from` is not a detail: without it the wait immediately finds the old messages
  // and does not wait at all.
  const waitFor = async (pred, from, ms = 20000) => {
    const deadline = Date.now() + ms;
    while (Date.now() < deadline) {
      const hit = got.slice(from).filter(pred).pop();
      if (hit) return hit;
      await new Promise((r) => setTimeout(r, 150));
    }
    return undefined;
  };
  const beforeHist = got.length;
  onMsg({ cmd: 'history' });
  const hist = await waitFor((m) => m.k === 'history', beforeHist);
  const mark = got.length;
  if (hist?.items?.length) onMsg({ cmd: 'open', id: hist.items[0].id });
  await waitFor((m) => m.k === 'user', mark);
  const afterOpen = got.slice(mark);

  const kinds = got.map((m) => m.k);
  const fails = [...pageFails];
  const t = (c, m) => !c && fails.push(m);

  t(
    queueNow.user === 1,
    'a message written while it was working entered the conversation instead of the queue: ' +
      queueNow.user + ' of them'
  );
  t(queueNow.queued === 2, 'nothing says the messages behind are waiting their turn');
  t(queueAfter.unqueued === 2, 'the queue never emptied: ' + queueAfter.unqueued);
  t(queueAfter.user === 2, 'the queued message never took its place in the conversation');
  t(!queueAfter.ran, 'a message taken back out of the queue was sent anyway');
  t(queueAfter.echoed, 'un messaggio modificato in fila e’ partito con le parole di prima');
  t(!queueAfter.stale, 'le parole di prima sono entrate lo stesso nel discorso');
  t(
    queueAfter.said,
    'modificare un messaggio in fila gli ha staccato il file che si portava dietro: ' +
      'la parola dentro il file non e’ mai comparsa'
  );

  t(!!ctxProvider, 'the context panel is not registered');
  t(!!ctxData, 'the context panel receives no data');
  t(!!mine, 'the chat conversation does not show up in the context bar');
  t(
    mine?.id === sessionId,
    'the chat card is not matched to the real session: ' + mine?.id + ' instead of ' + sessionId
  );
  t(ctxData?.focusHow === 'studio', 'the match for our own chat goes through the heuristic: ' + ctxData?.focusHow);
  t(!!mine?.focused, 'the conversation the chat opened is not the one you are in');
  t(/\d/.test(mine?.tokens || ''), 'the chat card does not report the context: ' + mine?.tokens);
  t(typeof mine?.costUsd === 'number', 'the chat card does not carry the cost as a number: ' + mine?.costUsd);
  t(
    /studio-chat/.test(ctxStatus) && /ctx \d/.test(ctxStatus),
    'the status bar does not tell the story of the chat conversation: ' + ctxStatus
  );
  t(
    !/\$\((pulse|warning|error|comment-discussion|layers|dashboard|git-branch|circle-slash)\)/.test(ctxStatus),
    'the status bar uses the native icons instead of the Ionicons: ' + ctxStatus
  );

  t(kinds.includes('hello'), 'no hello');
  t(kinds.includes('session'), 'the session never started: ' + JSON.stringify(got.slice(0, 4)));
  t(kinds.filter((k) => k === 'delta').length >= 2, 'no streaming: ' + kinds.filter((k) => k === 'delta').length + ' deltas');
  t(kinds.includes('tool_start'), 'no tool started');
  t(kinds.includes('tool_end'), 'no tool result');
  t(kinds.includes('turn_end'), 'the turn never ended');
  t(!got.some((m) => m.k === 'error'), 'errors: ' + JSON.stringify(got.filter((m) => m.k === 'error')));

  const tools = got.filter((m) => m.k === 'tool_start');
  const ends = got.filter((m) => m.k === 'tool_end');
  t(
    ends.every((e) => tools.some((s) => s.id === e.id)),
    'a result does not match any tool_use_id'
  );
  // ---- permissions: inside the chat, not in a VS Code dialog ----
  t(asked.length === 0, 'the permission went through a modal dialog: ' + asked.join(' | '));
  if (bashAllowedIn) {
    // Nothing to ask here: the command must simply have run.
    const ran = ends.find((e) => tools.some((s) => s.id === e.id && s.name === 'Bash'));
    t(!!ran && ran.ok && /42/.test(ran.text || ''), 'Bash did not run: ' + JSON.stringify(ran || null));
    console.log(`permission section skipped: Bash is pre-allowed in ${bashAllowedIn}, so the CLI never asks`);
  }
  if (!bashAllowedIn) t(answered.length > 0, 'the permission was never asked');
  const ask = answered[0] || {};
  if (!bashAllowedIn) {
    // The card needs something to put in its heading. The engine supplies a title when
    // it has one to give; when it doesn't, the page writes "Claude wants to use X"
    // around `tool` — in whatever language the interface is set to, which is why that
    // sentence is no longer composed here. Either way, one of the two has to be there.
    t(!!(ask.title || ask.tool), 'the permission request has nothing to show as a title');
    t(ask.kind === 'tool', 'unexpected request kind: ' + ask.kind);
    t(
      tools.some((s) => s.id === ask.id),
      'the permission request is not matched to any tool_use_id'
    );
    const dones = got.filter((m) => m.k === 'ask_done');
    t(
      answered.every((a) => dones.some((d) => d.id === a.id && d.ok)),
      'a request was left hanging with no outcome'
    );
    const bash = got.find((m) => m.k === 'tool_end' && m.id === ask.id);
    t(
      !!bash && bash.ok,
      'the tool did not run after consent — asked ' +
        JSON.stringify(answered.map((a) => [a.tool, a.id])) +
        ' results ' +
        JSON.stringify(ends.map((e) => [e.id, e.ok, String(e.text).slice(0, 160)]))
    );
    t(/42/.test((bash && bash.text) || ''), 'the allowed tool did not give the expected result');
    t(
      asksAfterRepeat === asksAfterAlways,
      '"Always allow" did not hold: the same command asked for permission again'
    );
  }
  // the mode travels to every face
  t(got.some((m) => m.k === 'mode'), 'the permission mode never reached the webview');

  // ---- bridge with the editor ----
  const bridge = got.find((m) => m.k === 'tool_start' && /mcp__editor__/.test(m.name || ''));
  t(!!bridge, 'the bridge with the editor was never used: no mcp__editor__* tool');
  const bridgeOut = got.find((m) => m.k === 'tool_end' && m.id === bridge?.id);
  t(
    /fake error for the test/.test(bridgeOut?.text || ''),
    'the bridge did not report the editor diagnostics: ' + (bridgeOut?.text || '').slice(0, 120)
  );
  t(
    got.some((m) => m.k === 'commands' && (m.items || []).length > 0),
    'the slash commands never reached the webview'
  );

  // ---- history ----
  t(!!hist, 'the history never arrived');
  t(
    (hist?.items || []).some((i) => i.id === sessionId),
    'the conversation we just had does not show up in the history'
  );
  t(
    (hist?.items || []).every((i) => i.summary && typeof i.when === 'number'),
    'a history entry has no title or no date'
  );
  t(afterOpen.some((m) => m.k === 'reset'), 'opening a conversation did not clear the chat');
  t(
    afterOpen.some((m) => m.k === 'user' && /Read tool on package\.json/.test(m.text || '')),
    'the conversation fished back was not repainted: ' +
      JSON.stringify(afterOpen.filter((m) => m.k === 'user').map((m) => String(m.text).slice(0, 40)))
  );
  t(
    afterOpen.some((m) => m.k === 'tool_start') && afterOpen.some((m) => m.k === 'block_final'),
    'the fished-back conversation is missing the tools or the answers'
  );

  const text = got
    .filter((m) => m.k === 'block_final' && m.kind === 'text')
    .map((m) => m.text)
    .join(' ');
  t(/claude-studio/.test(text), 'the answer does not contain the value read from the file: ' + text.slice(0, 200));

  // ---- the tab ----
  t(!!panel, 'the tab did not open');
  const pg = panel ? panel.webview.got : [];
  t(panel?.type === 'claudeStudio.panel', 'wrong tab type: ' + panel?.type);
  t(panel?.opts?.retainContextWhenHidden === true, 'the tab loses its content when you hide it');
  t(!!panel?.iconPath, 'the tab has no icon');
  // Not `replay[0]` any more: Studio opens in the office, so the strip and the "turn
  // to the office" are posted while the page is still loading, ahead of the greeting.
  t(replay.find((m) => m.k === 'hello')?.surface === 'panel', 'the tab does not recognise itself as a tab');
  t(replay.some((m) => m.k === 'view' && m.value === 'office'), 'Studio did not open in the office');
  t(replay.some((m) => m.k === 'user' && /Read tool on package\.json/.test(m.text)), 'the tab did not pick the history back up');
  t(
    replay.some((m) => m.k === 'block_final' && /claude-studio/.test(m.text || '')),
    'the tab did not pick the already-composed answer back up'
  );
  t(
    !replay.some((m) => m.k === 'delta'),
    'the tab picked the streaming fragments back up instead of the composed text — ids left: ' +
      JSON.stringify([...new Set(replay.filter((m) => m.k === 'delta').map((m) => m.id))])
  );
  const rStart = replay.filter((m) => m.k === 'tool_start');
  const rEnd = replay.filter((m) => m.k === 'tool_end');
  t(rStart.length > 0, 'the tab did not pick up any tool from the turn already gone by');
  t(
    rEnd.every((e) => rStart.some((s) => s.id === e.id)),
    'in the replay a result does not match any tool'
  );
  // and from here on the two faces see the same things
  const after = (arr) => arr.filter((m) => m.k === 'tool_start').length;
  t(after(pg) >= 1, 'the tab does not receive the new events');

  // ---- the context inside the tab ----
  // In the sidebar the context has its own panel; in a tab it does not, so the data
  // has to arrive here, otherwise the wide face is the only one that cannot see it.
  const railFrames = pg.filter((m) => m.k === 'ctx');
  t(railFrames.length > 0, 'the tab does not receive the context data');
  t(
    railFrames.some((m) => (m.d?.cards || []).some((c) => c.own)),
    'the chat conversation does not reach the column in the tab'
  );
  // One tab only: asking for it again brings it back to the front, it does not open a second one.
  t(
    registered.panels.length === 1,
    'more than one tab was opened: ' + registered.panels.length
  );

  for (const d of ctx.subscriptions) d.dispose?.();

  if (fails.length) {
    console.error('FAILED:\n- ' + fails.join('\n- '));
    process.exit(1);
  }
  console.log(
    'host-check ok — %d events, %d deltas, %d tools, %d permissions asked and granted from the chat',
    got.length,
    kinds.filter((k) => k === 'delta').length,
    tools.length,
    answered.length
  );
  process.exit(0);
})();

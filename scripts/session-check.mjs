// The engine across its rough edges: a dead CLI, a message written mid-turn, /rewind.
// node scripts/session-check.mjs          the file rules only, instant
// node scripts/session-check.mjs --live   plus real turns through the CLI (model 'sonnet')
//
// Live, one conversation goes through all three:
//   #5  a message written while a turn runs opens its checkpoint when it leaves the
//       queue, not when it is written (that split the running turn's checkpoint);
//   #2  the engine dies, the mode is changed while it is dead, and the next message
//       must land in the SAME conversation with the NEW mode;
//   #3  resuming at the point before a message forgets that message and what came
//       after, and keeps what came before.
import * as esbuild from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const load = async (rel) => {
  // Inside the project, so the bundle finds the SDK in node_modules.
  const out = path.join(root, 'node_modules', '.cache', `claude-studio-sc-${process.pid}-${path.basename(rel)}.cjs`);
  await esbuild.build({ entryPoints: [path.join(root, rel)], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'silent', external: ['@anthropic-ai/claude-agent-sdk', 'vscode'] });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(out, { force: true });
  }
};

// ---- the session files, in a fake home ----------------------------------------
const sessions = await load('src/context/sessions.ts');
const procs = await load('src/context/procs.ts');
{
  const { samePath, forgetSession, anyLiveSession } = sessions;
  assert.ok(samePath('c:\\Users\\x\\proj', 'C:\\Users\\X\\proj\\', 'win32'), 'win32: case and trailing slash are one folder');
  assert.ok(!samePath('/a/Proj', '/a/proj', 'linux'), 'posix: case matters');
  assert.ok(samePath('/a/proj/', '/a/proj', 'linux'), 'posix: trailing slash does not');

  const realHome = process.env.HOME;
  const realProfile = process.env.USERPROFILE;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-home-'));
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  try {
    const dir = path.join(home, '.claude', 'sessions');
    fs.mkdirSync(dir, { recursive: true });
    const put = (pid, startedAt) =>
      fs.writeFileSync(path.join(dir, `${pid}.json`), JSON.stringify({ pid, sessionId: 'S', startedAt, cwd: '/x' }));
    assert.equal(anyLiveSession(), false, 'no files: nothing alive');
    put(process.pid, 1000); // another process on the same conversation, started earlier
    put(process.ppid, 5000); // our engine, started after `since`
    assert.equal(anyLiveSession(), true, 'a live pid counts');
    forgetSession('S', 4000);
    assert.ok(fs.existsSync(path.join(dir, `${process.pid}.json`)), 'closing our tab deleted another process’s file');
    assert.ok(!fs.existsSync(path.join(dir, `${process.ppid}.json`)), 'our own engine’s file was left behind');
    forgetSession('S'); // you closed that card yourself: all of it goes
    assert.ok(!fs.existsSync(path.join(dir, `${process.pid}.json`)), 'an explicit close left the file');
  } finally {
    for (const [k, v] of [['HOME', realHome], ['USERPROFILE', realProfile]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(home, { recursive: true, force: true });
  }

  // Missing from the process list is "don't know", never "recycled" (Windows can't
  // read StartTime of elevated processes, and that deleted live sessions' files).
  await new Promise((r) => {
    procs.refreshProcs(r);
    setTimeout(r, 10000);
  });
  // Positive control: a file "born" in 1970 with our pid is a recycled number — so the snapshot is real.
  assert.equal(procs.recycledPid(process.pid, 1, undefined), true, 'the process snapshot is empty or wrong');
  const born = Date.now() - process.uptime() * 1000;
  assert.equal(procs.recycledPid(process.pid, born, undefined), false, 'our own process was called recycled');
  assert.equal(procs.recycledPid(2 ** 22 + 12345, 1, undefined), false, 'a pid missing from the snapshot was called recycled');
}
console.log('rules ok');

// ---- keepwarm: lo stato del mod, il comando che non apre un turno, la storia pulita ----
// Il motore finto sono i messaggi SDK dati a mano a onMessage, come li manda la CLI.
{
  const { Session, keepwarmState } = await load('src/engine/session.ts');
  const { toWire } = await load('src/chat/history.ts');
  const got = [];
  const s = new Session({ cwd: '/x', emit: (e) => got.push(e), ask: async () => ({ behavior: 'deny', message: 'no' }) });
  // 'commands' e 'models' li pubblica l'init per conto suo, in ritardo: qui non contano
  const kinds = () => got.map((e) => e.k).filter((k) => k !== 'commands' && k !== 'models');
  const STATE = { on: true, until: 9e12, warmUntil: 8e12, promptCache: { isWarm: true, expiresAt: 7e12, ttl: '1h', recacheTokens: 1234 } };
  assert.deepEqual(keepwarmState(`[keepwarm] ${JSON.stringify(STATE)}\n`), STATE, 'the state with a trailing newline does not parse');
  assert.equal(keepwarmState('[keepwarm] {broken'), undefined, 'a broken line must not throw');

  s.onMessage({ type: 'system', subtype: 'init', session_id: 'S', model: 'opus', apiKeySource: 'none', permissionMode: 'default' });
  got.length = 0;
  // un turno vero: l'orologio parte dalla risposta del filo principale
  const t0 = Date.now();
  s.onMessage({ type: 'assistant', parent_tool_use_id: null, message: { id: 'm1', model: 'claude-opus-5', content: [], usage: { input_tokens: 5, cache_read_input_tokens: 1000, cache_creation_input_tokens: 200, output_tokens: 30 } } });
  s.onMessage({ type: 'result', subtype: 'success', is_error: false, num_turns: 1, modelUsage: {} });
  const clock = got.find((e) => e.k === 'cache');
  assert.ok(kinds().includes('turn_end'), 'a real turn lost its turn_end');
  assert.ok(clock && clock.at >= t0 && clock.ttl === '1h' && clock.tokens === 1235, 'the clock after a turn: ' + JSON.stringify(clock));

  // dal canale ui_log
  got.length = 0;
  s.onMessage({ type: 'system', subtype: 'ui_log', plugin: 'keepwarm', text: `[keepwarm] ${JSON.stringify(STATE)}` });
  assert.deepEqual(got, [{ k: 'cache', kw: STATE }], 'ui_log: ' + JSON.stringify(got));

  // il comando: niente eco, niente busy; parte com'e', e il suo result non chiude un turno
  got.length = 0;
  s.running = Promise.resolve(); // il motore "acceso": non si lancia la CLI vera
  s.command('/keepwarm 2h');
  const sent = (await s.input(s.gen).next()).value;
  assert.equal(sent.message.content, '/keepwarm 2h', 'the command left changed: ' + JSON.stringify(sent));
  assert.ok(!kinds().some((k) => k === 'user' || k === 'busy' || k === 'queued'), 'the command showed up in the chat: ' + kinds());
  s.onMessage({ type: 'assistant', parent_tool_use_id: null, message: { id: 'm2', model: '<synthetic>', content: [{ type: 'text', text: `[keepwarm] ${JSON.stringify({ ...STATE, on: false, stopped: 'off' })}` }], usage: { input_tokens: 0, output_tokens: 0 } } });
  // il result come lo scrive la CLI (provato dal vivo): "keepwarm: " davanti alla risposta del mod
  s.onMessage({ type: 'result', subtype: 'success', is_error: false, num_turns: 0, result: 'keepwarm: [keepwarm] {"on":false}', modelUsage: {} });
  assert.deepEqual(kinds(), ['cache'],
 'the synthetic reply or its result reached the chat: ' + kinds());
  assert.equal(got.find((e) => e.k === 'cache').kw.stopped, 'off', 'the synthetic reply was not read as state');
  assert.equal(s.served, 'claude-opus-5', 'the synthetic reply passed itself off as the model that answers');

  // con una chiave API la cache dura 5 minuti
  s.onMessage({ type: 'system', subtype: 'init', session_id: 'S', model: 'opus', apiKeySource: 'ANTHROPIC_API_KEY' });
  got.length = 0;
  s.onMessage({ type: 'assistant', parent_tool_use_id: null, message: { id: 'm3', model: 'x', content: [], usage: { input_tokens: 1, output_tokens: 1 } } });
  s.onMessage({ type: 'result', subtype: 'success', is_error: false, num_turns: 1, modelUsage: {} });
  assert.equal(got.find((e) => e.k === 'cache')?.ttl, '5m', 'an API key must mean a 5 minute cache');
  s.dispose();

  // un /keepwarm in fila durante un turno non ferma i messaggi dietro di lui
  {
    const s2 = new Session({ cwd: '/x', emit: () => {}, ask: async () => ({ behavior: 'deny', message: 'no' }) });
    s2.running = Promise.resolve();
    s2.turning = true;
    s2.command('/keepwarm 2h');
    s2.send('dentro');
    const next = await Promise.race([s2.input(s2.gen).next(), new Promise((r) => setTimeout(() => r(null), 500))]);
    assert.equal(next?.value?.message?.content, 'dentro', 'a /keepwarm queued mid-turn held back the message behind it');
    assert.ok(s2.pending.length === 1 && s2.pending[0].cmd, 'the command did not keep waiting for the end of the turn');
    s2.dispose();
  }

  // il result del comando non arriva mai: un result vero a zero turni (/compact) chiude lo stesso il turno
  {
    const g = [];
    const s3 = new Session({ cwd: '/x', emit: (e) => g.push(e), ask: async () => ({ behavior: 'deny', message: 'no' }) });
    s3.running = Promise.resolve();
    s3.command('/keepwarm 2h');
    const it = s3.input(s3.gen);
    await it.next(); // il comando parte, il suo result lo perdiamo
    s3.send('/compact');
    await it.next();
    s3.onMessage({ type: 'result', subtype: 'success', is_error: false, num_turns: 0, result: 'Compacted.', modelUsage: {} });
    assert.ok(g.some((e) => e.k === 'turn_end'), 'a real zero-turn result was swallowed as the command’s');
    assert.equal(s3.busy, false, 'busy stayed on after /compact');
    g.length = 0;
    s3.onMessage({ type: 'result', subtype: 'success', is_error: false, num_turns: 0, result: 'keepwarm: [keepwarm] {"on":true}', modelUsage: {} });
    s3.onMessage({ type: 'result', subtype: 'success', is_error: false, num_turns: 0, result: 'keepwarm registered /keepwarm but no answer came back.', modelUsage: {} });
    assert.deepEqual(g, [], 'the late /keepwarm result closed a turn: ' + JSON.stringify(g));

    // success con is_error: l'errore la CLI l'ha gia' scritto in chat, il banner non lo ripete
    s3.onMessage({ type: 'assistant', parent_tool_use_id: null, message: { id: 'e1', model: '<synthetic>', content: [{ type: 'text', text: 'API Error: 529 overloaded' }] } });
    s3.onMessage({ type: 'result', subtype: 'success', is_error: true, num_turns: 1, result: 'API Error: 529 overloaded', modelUsage: {} });
    assert.equal(g.find((e) => e.k === 'turn_end')?.ok, false, 'the failed turn was not marked failed');
    assert.ok(!g.some((e) => e.k === 'error'), 'the error already in the chat came back as a banner');
    g.length = 0;
    s3.onMessage({ type: 'result', subtype: 'success', is_error: true, num_turns: 1, result: 'Auto mode could not check this action', modelUsage: {} });
    assert.ok(g.some((e) => e.k === 'error'), 'an error nobody showed got no banner');
    s3.dispose();
  }


  // la storia: le righe del comando e la risposta sintetica non tornano come messaggi
  const row = (type, content, model) => ({ type, uuid: type + Math.random(), session_id: 'S', parent_tool_use_id: null, message: { role: type, content, ...(model ? { model } : {}) } });
  const past = toWire([
    row('user', 'ciao'),
    row('user', '<local-command-caveat>Caveat: The messages below were generated by the user while running local commands.</local-command-caveat>'),
    row('user', '<command-name>/keepwarm</command-name>\n<command-message>keepwarm</command-message>\n<command-args>2h</command-args>'),
    row('user', [{ type: 'text', text: '<local-command-stdout>[keepwarm] {"on":true}</local-command-stdout>' }]),
    row('assistant', [{ type: 'text', text: '[keepwarm] {"on":true}' }], '<synthetic>'),
    row('assistant', [{ type: 'text', text: 'risposta' }], 'claude-opus-5'),
  ]);
  assert.deepEqual(past.map((e) => e.text), ['ciao', 'risposta'], 'the history shows keepwarm rows: ' + JSON.stringify(past));

  // Quello che la CLI scrive al posto tuo non torna come tuo messaggio; quello che hai
  // scritto tu si', anche quando somiglia (un tag in mezzo, "origin" human).
  const from = (content, origin) => ({ ...row('user', content), ...(origin ? { origin } : {}) });
  const note = '<task-notification>\n<task-id>a1</task-id>\n<status>completed</status>\n<summary>Agent "x" finished</summary>\n</task-notification>';
  const img = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } };
  const replayed = toWire([
    from(note, { kind: 'task-notification', producer: 'session-task' }),
    from(note), // una CLI vecchia, senza origin
    from('ciao dall’altra sessione', { kind: 'peer', from: 'x' }),
    from([{ type: 'text', text: '<system-reminder>\nroba\n</system-reminder>' }]),
    from('<local-command-stdout>Set model to opus</local-command-stdout>'),
    from([{ type: 'text', text: '[Request interrupted by user]' }]),
    from('The editor reports these errors in the files this turn just changed. They were not there before it ran.\n\nx.ts:1:1 boom'),
    from('scritto da me', { kind: 'human' }),
    from('spiegami <task-notification> e <system-reminder>'),
    from('<command-name>/model</command-name>\n            <command-message>model</command-message>\n            <command-args>opus</command-args>'),
    from('guarda questi\n\n<selection file="a.ts" lines="1-2">\nx\n</selection>\n\n<attachments>\n- C:\\x\\listino.pdf\n- /y/z.csv\n</attachments>\nThe files above are attached to this message: open them with your tools (Read for text, PDFs and notebooks) before answering.'),
    from([img, { type: 'text', text: 'e questa foto' }]),
    from([img]),
  ]);
  assert.deepEqual(
    replayed.map((e) => e.text),
    ['scritto da me', 'spiegami <task-notification> e <system-reminder>', '/model opus', 'guarda questi', 'e questa foto', ''],
    'the history shows CLI rows as yours, or hides yours: ' + JSON.stringify(replayed.map((e) => e.text))
  );
  assert.deepEqual(replayed[3].files, [{ path: 'C:\\x\\listino.pdf', name: 'listino.pdf' }, { path: '/y/z.csv', name: 'z.csv' }], 'the attached files did not come back as chips: ' + JSON.stringify(replayed[3]));
  assert.deepEqual(replayed[4].images, [{ mime: 'image/png', data: 'AAAA' }], 'the pasted image did not come back');
  assert.equal(replayed[5].images.length, 1, 'a message that was only an image disappeared');

  // una conversazione riaperta: l'orologio parte dall'ultima risposta del filo principale
  const { cacheOf } = await load('src/chat/history.ts');
  const tmp = path.join(os.tmpdir(), 'cs-cacheof-' + process.pid + '.jsonl');
  fs.writeFileSync(tmp, '');
  const said = (u, parent = null) => ({ ...row('assistant', [{ type: 'text', text: 'x' }]), parent_tool_use_id: parent, message: { role: 'assistant', content: [], usage: u } });
  const [c] = cacheOf([said({ input_tokens: 1, cache_read_input_tokens: 100, cache_creation_input_tokens: 10, output_tokens: 5 }), said({ input_tokens: 9 }, 'sub')], tmp);
  assert.equal(c.k, 'cache');
  assert.equal(c.tokens, 116, 'the recache size ignores sub-agents and sums the main reply: ' + c.tokens);
  assert.ok(Math.abs(c.at - fs.statSync(tmp).mtimeMs) < 1, 'the clock starts from the transcript');
  assert.deepEqual(cacheOf([], tmp), [], 'no reply, no clock');
  fs.rmSync(tmp);
}
console.log('keepwarm ok');

// ---- gli allegati su disco: la pulizia settimanale salta le foto delle bozze ----
{
  const Module = createRequire(import.meta.url)('node:module');
  const orig = Module._load;
  Module._load = function (req, ...rest) {
    return req === 'vscode' ? {} : orig.call(this, req, ...rest);
  };
  const { sweepAttachments, keepDraftFiles } = await load('src/chat/attach.ts');
  Module._load = orig;
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-att-'));
  const dir = path.join(home, 'attachments');
  fs.mkdirSync(dir);
  const old = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  const mk = (n) => {
    const f = path.join(dir, n);
    fs.writeFileSync(f, 'x');
    fs.utimesSync(f, old, old);
    return f;
  };
  const kept = mk('bozza.png');
  const gone = mk('vecchia.png');
  const store = {};
  const ctx = { globalStorageUri: { fsPath: home }, globalState: { get: (k) => store[k], update: async (k, v) => void (store[k] = v) } };
  await keepDraftFiles(ctx, 'faccia1', [kept.toUpperCase()]); // stesso file, scritto diverso (Windows)
  await sweepAttachments(ctx);
  assert.ok(fs.existsSync(kept), 'the sweep deleted a photo a draft still uses');
  assert.ok(!fs.existsSync(gone), 'the sweep kept an old photo nobody uses');
  await keepDraftFiles(ctx, 'faccia1', []); // bozza mandata o svuotata: la foto torna pulibile
  await sweepAttachments(ctx);
  assert.ok(!fs.existsSync(kept), 'a photo no draft uses any more is never swept');
  fs.rmSync(home, { recursive: true, force: true });
}
console.log('draft files ok');

// ---- la mappa degli agenti: chi chiede, il rapporto intero, perche' e' fallito, Ferma ----
{
  const { Session } = await load('src/engine/session.ts');
  const got = [];
  const asked = [];
  const s = new Session({ cwd: '/x', emit: (e) => got.push(e), ask: async (r) => (asked.push(r), { behavior: 'allow', updatedInput: {} }) });
  // canUseTool porta l'id dell'agente che chiede: e' cosi' che la mappa sa di chi e' la domanda.
  await s.canUseTool('Bash', { command: 'ls' }, { signal: new AbortController().signal, toolUseID: 'tu-b', agentID: 'a7f3', requestId: 'r1' });
  await s.canUseTool('Bash', { command: 'ls' }, { signal: new AbortController().signal, toolUseID: 'tu-c', requestId: 'r2' });
  assert.equal(asked[0].agentId, 'a7f3', 'the ask lost the id of the agent asking: ' + JSON.stringify(asked[0]));
  assert.equal(asked[1].agentId, undefined, 'an ask from the main thread was given an agent');
  // Il risultato strutturato della chiamata Agent: id e rapporto intero, senza la coda per il modello.
  s.onMessage({
    type: 'user',
    parent_tool_use_id: null,
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu-agent', content: [{ type: 'text', text: 'Short.\nagentId: a7f3 (internal)' }] }] },
    tool_use_result: { status: 'completed', agentId: 'a7f3', content: [{ type: 'text', text: 'Il rapporto intero.\n\nCon due paragrafi.' }], totalToolUseCount: 3, totalDurationMs: 9, totalTokens: 1 },
  });
  const end = got.find((e) => e.k === 'tool_end' && e.id === 'tu-agent');
  assert.equal(end && end.agentId, 'a7f3', 'the Agent result does not carry the agent id: ' + JSON.stringify(end));
  assert.equal(end && end.report, 'Il rapporto intero.\n\nCon due paragrafi.', 'the Agent result does not carry the full report: ' + JSON.stringify(end));
  // Perche' e' andata storta: dalla patch di task_updated, o dal riassunto di una fine non riuscita.
  s.onMessage({ type: 'system', subtype: 'task_updated', task_id: 'a7f3', patch: { status: 'failed', error: 'Chromium non installato' } });
  s.onMessage({ type: 'system', subtype: 'task_notification', task_id: 'a8', status: 'stopped', summary: 'Fermato da te', output_file: '' });
  s.onMessage({ type: 'system', subtype: 'task_notification', task_id: 'a9', status: 'completed', summary: 'Fatto', output_file: '' });
  const tasks = got.filter((e) => e.k === 'task');
  assert.equal(tasks[0].error, 'Chromium non installato', 'task_updated lost the error: ' + JSON.stringify(tasks[0]));
  assert.equal(tasks[1].error, 'Fermato da te', 'a stopped task does not say why: ' + JSON.stringify(tasks[1]));
  assert.equal(tasks[2].error, undefined, 'a completed task was given an error: ' + JSON.stringify(tasks[2]));
  // Ferma: la richiesta stop_task, per quel solo agente.
  const stopped = [];
  s.q = { stopTask: async (id) => stopped.push(id) };
  await s.stopTask('a7f3');
  assert.deepEqual(stopped, ['a7f3'], 'Stop did not send stop_task for that agent: ' + JSON.stringify(stopped));
  s.q = { stopTask: async () => { throw new Error('gone'); } };
  await s.stopTask('a7f3'); // un motore andato non e' un errore da mostrare
  s.q = undefined;
}
console.log('agent map ok');

// Le pelli: l'estensione salva solo quelle che conosce, quindi le tre liste devono coincidere.
{
  const { SKINS } = await load('src/engine/protocol.ts');
  const web = fs.readFileSync(path.join(root, 'webview', 'office.js'), 'utf8').match(/const PELLI = \[([^\]]*)\]/)[1].replace(/['\s]/g, '').split(',');
  const d3 = fs.readFileSync(path.join(root, 'webview3d', 'office3d.js'), 'utf8').match(/const PELLI = \{([^}]*)\}/)[1].replace(/\s/g, '').split(',');
  assert.deepEqual([...SKINS], web, 'protocol.ts SKINS e office.js PELLI non coincidono');
  assert.deepEqual([...SKINS], d3, 'protocol.ts SKINS e office3d.js PELLI non coincidono');
  console.log('skins ok');
}

if (process.argv.includes('--live')) {
  const { Session } = await load('src/engine/session.ts');
  const { claudeCli } = await load('src/engine/cli.ts');
  const { replayUntil } = await load('src/chat/history.ts');
  const { defaultMode, sessionsDir } = await load('src/context/paths.ts');
  /** #8: our engine's own file in ~/.claude/sessions must be one `forgetSession(id, since)` takes. */
  const ownFile = (x, what) => {
    const mine = fs
      .readdirSync(sessionsDir())
      .filter((f) => /^\d+\.json$/.test(f))
      .map((f) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(sessionsDir(), f), 'utf8'));
        } catch {
          return null;
        }
      })
      .filter((m) => m?.sessionId === x.sessionId && Number(m.startedAt) >= x.startedAt);
    assert.ok(mine.length, `${what}: no session file with this id started after the engine was spawned`);
  };
  const cwd = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sc-live-')));
  const cliPath = claudeCli()?.path;

  /** One Session, with a promise per "busy went off". */
  const open = (extra) => {
    const st = { starts: [], text: '', modes: [], errors: [], idle: null };
    let idle;
    const nextIdle = () => (st.idle = new Promise((r) => (idle = r)));
    nextIdle();
    let busy = false;
    const s = new Session({
      cwd,
      cliPath,
      model: 'sonnet',
      permissionMode: 'bypassPermissions',
      ask: async (r) => ({ behavior: 'allow', updatedInput: r.input }),
      starting: (prompt, uuid) => {
        st.starts.push({ prompt, uuid });
        return st.starts.length;
      },
      emit: (e) => {
        if (e.k === 'block_final' && e.kind === 'text') st.text += e.text + '\n';
        if (e.k === 'cli_mode') st.modes.push(e.value);
        if (e.k === 'error') st.errors.push(e.message);
        if (e.k === 'busy' && e.value) busy = true;
        if (e.k === 'busy' && !e.value && busy) {
          busy = false;
          const r = idle;
          nextIdle();
          r();
        }
      },
      ...extra,
    });
    return { s, st };
  };
  const within = (p, ms, what) =>
    Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('timeout: ' + what)), ms))]);
  /** Until nothing runs and nothing waits in the queue. */
  const quiet = async (x, what) => {
    do await within(x.st.idle, 180000, what);
    while (x.s.busy || x.s.pending.length);
  };

  const { s, st } = open();
  s.send('Remember the code word PELICAN. Reply only: ok');
  await quiet({ s, st }, 'first turn');
  assert.equal(st.starts.length, 1, 'the first message did not open its checkpoint');

  // #5: written while a turn runs → no checkpoint until it leaves the queue.
  s.send('Run this Bash command in the foreground and wait for it: sleep 8 && echo done. Then reply only: finished');
  await new Promise((r) => setTimeout(r, 1500));
  s.send('Reply only: second');
  assert.equal(st.starts.length, 2, 'a queued message opened its checkpoint while the turn was still running');
  await quiet({ s, st }, 'queued message');
  assert.equal(st.starts.length, 3, 'the queued message never opened its checkpoint');
  assert.equal(st.starts[2].prompt, 'Reply only: second', 'the queued message opened the wrong checkpoint');
  const sid = s.sessionId;
  assert.ok(sid, 'no session id');
  ownFile(s, 'first engine');

  // #2: the engine dies; the mode changes while it is dead; the next message.
  s.q.close();
  for (let i = 0; i < 100 && s.running; i++) await new Promise((r) => setTimeout(r, 100));
  assert.ok(!s.running, 'the engine did not stop');
  // A dead engine can't refuse: the mode is kept for the one that restarts.
  assert.equal(await s.setPermissionMode('plan'), 'plan', 'a mode set while the engine was dead was dropped');
  st.modes.length = 0;
  st.text = '';
  s.send('What was the code word? Reply with just the word.');
  await quiet({ s, st }, 'after the death');
  assert.equal(s.sessionId, sid, 'the restarted engine opened a new conversation instead of resuming');
  assert.match(st.text, /PELICAN/, 'the restarted engine forgot the conversation: ' + st.text.slice(0, 200));
  assert.equal(st.modes[0], 'plan', 'the restarted engine came back with the old mode: ' + JSON.stringify(st.modes));
  ownFile(s, 'restarted engine');
  s.dispose();

  // #3: back to before the second message (the sleep one): PELICAN stays, the sleep goes.
  const point = await replayUntil(sid, cwd, st.starts[1].uuid);
  assert.ok(point && point.at, 'the message is not in the transcript under the uuid we gave it');
  assert.ok(point.past.some((e) => e.k === 'user' && /PELICAN/.test(e.text)), 'the replay lost what came before');
  assert.ok(!point.past.some((e) => e.k === 'user' && /sleep 8/.test(e.text)), 'the replay kept the message rewound away');
  // #4 too: no mode passed, so the CLI must start from the settings' defaultMode.
  const b = open({ resume: sid, fork: true, resumeAt: point.at, permissionMode: undefined });
  b.s.send('Two questions, answer as "WORD yes|no" only: what is the code word, and did I ever ask you to run a sleep command in this conversation?');
  await quiet(b, 'rewound turn');
  ownFile(b.s, 'forked engine');
  b.s.dispose();
  assert.equal(b.st.modes[0], defaultMode(cwd) || 'default', 'with no mode passed the CLI ignored the settings');
  assert.notEqual(b.s.sessionId, sid, 'the rewind did not branch off');
  assert.match(b.st.text, /PELICAN/, 'the rewind lost what came before: ' + b.st.text);
  assert.match(b.st.text, /\bno\b/i, 'the rewind kept the message after the point: ' + b.st.text);
  assert.deepEqual([...st.errors, ...b.st.errors], [], 'errors');

  fs.rmSync(cwd, { recursive: true, force: true });
  console.log('live ok — queued checkpoint, resume after death with the new mode, rewind to a point');
}
process.exit(0);

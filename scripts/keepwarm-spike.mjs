// Spike del mod keepwarm: lo carica in una sessione SDK vera (abbonamento) e prova
// con numeri veri che /keepwarm arriva al mod senza turno del modello, che il ping
// legge la cache del thread principale e che non sporca il transcript.
// Uso:
//   node scripts/keepwarm-spike.mjs                       prove (a)-(e), haiku
//   node scripts/keepwarm-spike.mjs --model opus --small --thinking adaptive|<budget> [--first <prompt>]
//                                                         il ping su un modello che pensa, prefisso piccolo
//   node scripts/keepwarm-spike.mjs --ttl-proof           ~66 minuti: il ping rinnova davvero il TTL da 1h?
import { query } from '@anthropic-ai/claude-agent-sdk';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, dflt) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : dflt);

const MOD = path.resolve(import.meta.dirname, '..', 'mod', 'keepwarm');
const npmRoot = execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['root', '-g'], { encoding: 'utf8', shell: true }).trim();
const CLI = path.join(npmRoot, '@anthropic-ai', 'claude-code', 'bin', process.platform === 'win32' ? 'claude.exe' : 'claude');
delete process.env.ELECTRON_RUN_AS_NODE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const clock = () => `T+${((Date.now() - t0) / 60_000).toFixed(1)}m`;

// Una sessione SDK con input in streaming e il mod caricato.
function openSession(label, { model = 'haiku', small = false, thinking } = {}) {
  const queue = [];
  let wake;
  let closed = false;
  async function* input() {
    for (;;) {
      while (queue.length) yield queue.shift();
      if (closed) return;
      await new Promise((r) => (wake = r));
    }
  }
  const s = { label, id: '', seen: [] };
  const waiters = [];
  const q = query({
    prompt: input(),
    options: {
      model,
      cwd: fs.mkdtempSync(path.join(os.tmpdir(), 'keepwarm-spike-')),
      pathToClaudeCodeExecutable: CLI,
      plugins: [{ type: 'local', path: MOD }],
      tools: [],
      persistSession: true,
      // small: niente plugin/CLAUDE.md dell'utente, prefisso piccolo
      ...(small ? { settingSources: [] } : {}),
      // come Studio: adaptive di default, un numero = budget fisso (setMaxThinkingTokens)
      ...(thinking === 'adaptive' ? { thinking: { type: 'adaptive' } } : thinking ? { maxThinkingTokens: Number(thinking) } : {}),
      // niente connettori claude.ai: prefisso più piccolo, collaudo più economico
      env: { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: 'false' },
    },
  });
  (async () => {
    for await (const m of q) {
      s.seen.push(m);
      if (m.session_id) s.id = m.session_id;
      const j = JSON.stringify(m);
      if (m.type !== 'stream_event' && j.includes('[keepwarm]') && m.type === 'system') console.log(`  [${label}] << ${m.subtype} ${m.text?.slice(0, 500)}`);
      for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); }
    }
  })().catch((e) => console.error(label, 'stream error', e));
  s.send = (text) => {
    queue.push({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null, session_id: s.id });
    wake?.();
  };
  s.mark = () => s.seen.length;
  s.waitFor = (pred, ms = 120_000) =>
    new Promise((res, rej) => {
      const hit = s.seen.find(pred);
      if (hit) return res(hit);
      const w = { pred, res };
      waiters.push(w);
      setTimeout(() => { if (waiters.includes(w)) { waiters.splice(waiters.indexOf(w), 1); rej(new Error(`${label}: timeout`)); } }, ms);
    });
  s.resultAfter = (i, ms) => s.waitFor((m) => s.seen.indexOf(m) >= i && m.type === 'result', ms);
  // lo stato pubblicato dal mod: l'ultima riga "[keepwarm] {...}" vista da i in poi
  s.stateFrom = (i) => {
    for (let k = s.seen.length - 1; k >= i; k--) {
      const m = s.seen[k];
      if (m.type === 'system' && m.subtype === 'ui_log' && m.text?.startsWith('[keepwarm] ')) return JSON.parse(m.text.slice(11));
    }
  };
  // un comando del mod: manda, aspetta il result, ridà lo stato pubblicato
  s.command = async (text) => {
    const i = s.mark();
    s.send(text);
    const r = await s.resultAfter(i, 180_000).catch(() => undefined);
    await sleep(1000);
    return { r, state: s.stateFrom(i) ?? stateFromReply(s.seen.slice(i)) };
  };
  s.turn = async (text) => {
    const i = s.mark();
    s.send(text);
    return s.resultAfter(i, 300_000);
  };
  s.close = () => { closed = true; wake?.(); };
  return s;
}
// /keepwarm senza argomenti non pubblica ui_log: lo stato sta nella risposta sintetica
function stateFromReply(msgs) {
  for (const m of msgs.reverse()) {
    const hit = JSON.stringify(m).match(/\[keepwarm\] (\{.*?\})(?:\\n|")/);
    if (hit) return JSON.parse(JSON.parse(`"${hit[1]}"`));
  }
}
const cacheOf = (u) => `read ${u.cache_read_input_tokens} / creation ${u.cache_creation_input_tokens} / input ${u.input_tokens} / output ${u.output_tokens}`;

function transcriptRows(sessionId) {
  const root = path.join(os.homedir(), '.claude', 'projects');
  for (const d of fs.readdirSync(root)) {
    const f = path.join(root, d, `${sessionId}.jsonl`);
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  }
  return [];
}
const count = (rows, type) => rows.filter((r) => r.type === type).length;

// ~6k token di testo che esiste solo in questa sessione: la sua cache non la condivide nessuno
const uniqueBlob = () => Array.from({ length: 1500 }, () => randomBytes(3).toString('hex')).join(' ');

async function proofs() {
  const model = opt('--model', 'haiku');
  const s = openSession('main', { model, small: flag('--small'), thinking: opt('--thinking') });
  console.log('CLI', CLI, '\nMOD', MOD, '\nmodel', model, flag('--small') ? '(small prefix)' : '');

  // (a) il mod si carica: plugin e comando nell'init
  const i0 = s.mark();
  s.send(opt('--first', 'Reply with just: ok'));
  const init = await s.waitFor((m) => m.type === 'system' && m.subtype === 'init');
  console.log('\n(a) keepwarm in init.plugins:', init.plugins.some((p) => p.name === 'keepwarm'), '| /keepwarm listed:', init.slash_commands.includes('keepwarm'), '| model', init.model);
  const r1 = await s.resultAfter(i0, 300_000);
  console.log('turn 1:', cacheOf(r1.usage), '| thinking tokens', r1.usage.output_tokens_details?.thinking_tokens, '| cost', r1.total_cost_usd);

  // (b) /keepwarm 10m: arriva al mod, nessun turno del modello
  const before = transcriptRows(s.id);
  let i = s.mark();
  const b = await s.command('/keepwarm 10m');
  // l'output di un comando locale arriva come assistant con model "<synthetic>" e usage a zero: non è un turno
  const assistantB = s.seen.slice(i).filter((m) => m.type === 'assistant' && m.message?.model !== '<synthetic>').length;
  console.log('\n(b) num_turns', b.r?.num_turns, '| cost delta', (b.r?.total_cost_usd ?? 0) - r1.total_cost_usd, '| real assistant msgs', assistantB);
  console.log('    state:', JSON.stringify(b.state));
  assert.equal(b.state?.on, true, 'il mod non ha risposto a /keepwarm 10m');
  assert.equal(assistantB, 0, '/keepwarm ha fatto partire un turno del modello');

  // (c) ping forzato: cache_read ~ prefisso
  await sleep(5000);
  const mid = transcriptRows(s.id);
  const c = await s.command('/keepwarm ping');
  const lp = c.state?.lastPing;
  console.log('\n(c) after ping:', JSON.stringify(c.state));
  console.log('    turn-1 prefix', r1.usage.cache_read_input_tokens + r1.usage.cache_creation_input_tokens + r1.usage.input_tokens,
    '| ping', lp && cacheOf(lp), '| ping cost', (c.r?.total_cost_usd ?? 0) - (b.r?.total_cost_usd ?? 0));
  console.log('    expiresAt before', b.state?.promptCache?.expiresAt, 'after', c.state?.promptCache?.expiresAt, '| warmUntil', c.state?.warmUntil);

  // (d) il transcript non ha nuove righe user/assistant dal ping
  const afterPing = transcriptRows(s.id);
  console.log('\n(d) transcript user/assistant: before /keepwarm', count(before, 'user'), count(before, 'assistant'),
    '| before ping', count(mid, 'user'), count(mid, 'assistant'), '| after ping', count(afterPing, 'user'), count(afterPing, 'assistant'));
  console.log('    new rows during ping:', JSON.stringify(afterPing.slice(mid.length).map((r) => `${r.type}${r.subtype ? '/' + r.subtype : ''}`)));

  const off = await s.command('/keepwarm off');
  console.log('\n(off) state:', JSON.stringify(off.state));
  const carriers = [...new Set(s.seen.filter((m) => JSON.stringify(m).includes('[keepwarm]')).map((m) => `${m.type}/${m.subtype ?? ''}`))];
  console.log('(e) message types carrying [keepwarm]:', carriers.join(', '));
  s.close();
  console.log('done, session', s.id);
}

// Il ping rinnova davvero il TTL? Due sessioni con prefisso unico ciascuna:
// A: turno a T0, ping a T0+57m, turno a T0+65m. B (controllo): turno a T0, turno a T0+65m.
// Se il ping rinnova, A legge dalla cache il suo blob; B lo deve riscrivere.
async function ttlProof() {
  const A = openSession('A');
  const B = openSession('B');
  const ask = (tag) => `${tag}\n\nIgnore the following random data, it is padding:\n${uniqueBlob()}\n\nReply with just: ok`;
  const [a0, b0] = await Promise.all([A.turn(ask('session A')), B.turn(ask('session B'))]);
  console.log(clock(), 'A T0:', cacheOf(a0.usage));
  console.log(clock(), 'B T0:', cacheOf(b0.usage));
  const st = (await A.command('/keepwarm')).state;
  const ttl = st?.promptCache?.ttl;
  console.log(clock(), 'promptCache:', JSON.stringify(st?.promptCache));
  const unit = ttl === '5m' ? 5 / 60 : 1; // a 5m si scala tutto: 57m -> 4,75m, 65m -> 5,4m
  if (ttl !== '1h') console.log('!! TTL is', ttl, '- timings scaled to 5m');
  const at = (min) => sleep(Math.max(t0 + min * unit * 60_000 - Date.now(), 0));

  await at(57);
  const p = await A.command('/keepwarm ping');
  console.log(clock(), 'A ping:', p.state?.lastPing && cacheOf(p.state.lastPing), '| stopped', p.state?.stopped);

  await at(65);
  const [a1, b1] = await Promise.all([A.turn('Reply with just: ok'), B.turn('Reply with just: ok')]);
  console.log(clock(), 'A T+65 (pinged):', cacheOf(a1.usage));
  console.log(clock(), 'B T+65 (control):', cacheOf(b1.usage));
  const verdict = b1.usage.cache_read_input_tokens >= a1.usage.cache_read_input_tokens
    ? 'INCONCLUSIVE: the control read as much from cache as A'
    : a1.usage.cache_creation_input_tokens < b1.usage.cache_creation_input_tokens
      ? 'PING REFRESHED THE TTL'
      : 'NOT REFRESHED';
  console.log('VERDICT:', verdict, `(A read-B read = ${a1.usage.cache_read_input_tokens - b1.usage.cache_read_input_tokens})`);
  A.close();
  B.close();
}

await (flag('--ttl-proof') ? ttlProof() : proofs());
await sleep(3000);
process.exit(0);

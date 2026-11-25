// The waiting guard and the checkpoints, before every tool.
// node scripts/guard-check.mjs          the rules only, instant
// node scripts/guard-check.mjs --live   plus one real turn in Yolo, where canUseTool never runs
// (a bare long `sleep` the CLI already refuses by itself; polling loops it lets through)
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
  const out = path.join(root, 'node_modules', '.cache', `claude-studio-guard-${process.pid}-${path.basename(rel)}.cjs`);
  await esbuild.build({ entryPoints: [path.join(root, rel)], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'silent', external: ['@anthropic-ai/claude-agent-sdk'] });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(out, { force: true });
  }
};

const { waitingLoop, Session } = await load('src/engine/session.ts');
const stops = (command, bg) => waitingLoop({ command, run_in_background: bg }) !== null;

// stopped: what wasted hours in real sessions
assert.ok(stops('gh run watch 43964019478 --exit-status'), 'gh run watch in the foreground');
assert.ok(stops('sleep 45; curl https://x'), 'a long sleep');
assert.ok(stops('until [ "$(gh run list -q .status)" = completed ]; do sleep 10; done'), 'an endless until');
assert.ok(stops('for i in $(seq 1 40); do curl -s https://x/api; sleep 15; done'), 'a 10-minute polling loop');
// allowed: short, bounded, or in the background
assert.ok(!stops('npm test'), 'a plain command');
assert.ok(!stops('sleep 3 && curl -sf localhost:3000'), 'a short pause');
assert.ok(!stops('for i in $(seq 1 20); do curl -sf localhost:3000 && break; sleep 2; done'), 'a bounded wait for a local server');
assert.ok(!stops('timeout 45 bash -c "until curl -sf localhost:3000; do sleep 1; done"'), 'an until under a short timeout');
assert.ok(!stops('gh run watch 1 --exit-status', true), 'anything in the background');
assert.ok(!stops('for f in *.ts; do wc -l $f; done'), 'a loop with no sleep');
console.log('rules ok');

if (process.argv.includes('--live')) {
  const { claudeCli } = await load('src/engine/cli.ts');
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-live-'));
  const before = [];
  const ends = [];
  let busy = false;
  await Promise.race([
    new Promise((resolve, reject) => {
      const s = new Session({
        cwd,
        cliPath: claudeCli()?.path,
        model: 'sonnet',
        permissionMode: 'bypassPermissions',
        ask: async () => ({ behavior: 'allow', updatedInput: {} }),
        beforeTool: async (tool) => void before.push(tool),
        emit: (e) => {
          if (e.k === 'tool_end') ends.push(e);
          if (e.k === 'error') reject(new Error(e.message));
          if (e.k === 'busy' && e.value) busy = true;
          if (e.k === 'busy' && !e.value && busy) {
            s.dispose();
            resolve();
          }
        },
      });
      s.send(
        'Do exactly two things, in this order, then stop: (1) write a file note.txt containing "x"; ' +
          '(2) run this exact Bash command in the foreground: for i in $(seq 1 40); do echo $i; sleep 15; done If it is refused, do not retry, just stop.'
      );
    }),
    new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 180000)),
  ]);
  fs.rmSync(cwd, { recursive: true, force: true });
  assert.ok(before.includes('Write'), 'checkpoint skipped in Yolo: beforeTool saw ' + JSON.stringify(before));
  assert.ok(
    ends.some((e) => !e.ok && /Claude Studio stopped this command/.test(e.text)),
    'the polling loop was not stopped: ' + JSON.stringify(ends.map((e) => [e.ok, e.text.slice(0, 80)]))
  );
  console.log('live ok — checkpoint taken in Yolo, polling loop stopped');
}

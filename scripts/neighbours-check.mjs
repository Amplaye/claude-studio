// Several sessions in one folder: does a conversation learn it shares the folder?
// node scripts/neighbours-check.mjs          the wording only, instant
// node scripts/neighbours-check.mjs --live   plus one real turn through the CLI
//
// The live half sends a two-word "vai" on purpose: that is how work usually starts,
// and it is exactly the kind of message the memory recall skips. The notice must
// reach the model anyway.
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
  const out = path.join(root, 'node_modules', '.cache', `claude-studio-nb-${process.pid}-${path.basename(rel)}.cjs`);
  await esbuild.build({ entryPoints: [path.join(root, rel)], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'silent', external: ['@anthropic-ai/claude-agent-sdk', 'vscode'] });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(out, { force: true });
  }
};

const { neighbourNotice } = await load('src/context/sessions.ts');
assert.equal(neighbourNotice([]), null, 'alone: nothing to say');
assert.match(neighbourNotice([{ tabName: '' }]), /^Claude Studio: 1 other Claude session is working in this same folder right now\. /);
assert.match(neighbourNotice([{ tabName: 'fatture' }, { tabName: '' }]), /2 other Claude sessions are working .* \("fatture"\)\./);
console.log('wording ok');

if (process.argv.includes('--live')) {
  const { Session } = await load('src/engine/session.ts');
  const { claudeCli } = await load('src/engine/cli.ts');
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'nb-live-'));
  let asked = 0;
  let text = '';
  let busy = false;
  const done = new Promise((resolve, reject) => {
    const s = new Session({
      cwd,
      cliPath: claudeCli()?.path,
      model: 'sonnet',
      permissionMode: 'default',
      ask: async () => ({ behavior: 'deny', message: 'not in this check' }),
      neighbours: (self) => {
        asked++;
        assert.ok(self, 'the hook must pass this session id');
        return neighbourNotice([{ tabName: 'fatture' }]);
      },
      emit: (e) => {
        if (e.k === 'block_final' && e.kind === 'text') text += e.text;
        if (e.k === 'error') reject(new Error(e.message));
        if (e.k === 'busy' && e.value) busy = true;
        if (e.k === 'busy' && !e.value && busy) {
          s.dispose();
          resolve();
        }
      },
    });
    s.send('vai, e rispondimi solo con il nome tra virgolette della sessione che lavora qui accanto');
  });
  await Promise.race([done, new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 120000))]);
  fs.rmSync(cwd, { recursive: true, force: true });
  assert.equal(asked, 1, 'asked once per message');
  assert.match(text, /fatture/i, `the model never saw the notice: ${text.slice(0, 200)}`);
  console.log('live ok');
}

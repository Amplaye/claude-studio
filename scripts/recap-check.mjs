// The recap's tested badge and review button: a check that ran BEFORE the last edit
// proves nothing about it, one that ran after does. node scripts/recap-check.mjs
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 460, height: 600 }, colorScheme: 'dark' });
await p.goto(pathToFileURL(path.join(root, 'dist', 'preview.html')).href);
await p.waitForTimeout(500);
const post = (m) => p.evaluate((x) => window.postMessage(x, '*'), m);
const turn = async (ev) => {
  for (const e of ev) await post(e);
  await p.waitForTimeout(150);
};
const end = { k: 'turn_end', ok: true, totalUsd: 0, turnUsd: 0, durationMs: 42000, tokens: 1000, ctx: {}, models: [], model: 'claude-opus-5-5' };
const edit = (id, f) => [
  { k: 'tool_start', id, name: 'Edit', input: { file_path: f, old_string: 'a', new_string: 'b' } },
  { k: 'tool_end', id, ok: true, text: '' },
];
const bash = (id, command, ok = true) => [
  { k: 'tool_start', id, name: 'Bash', input: { command } },
  { k: 'tool_end', id, ok, text: '' },
];

await post({ k: 'user', text: 'a' });
await turn([...bash('t1', 'npm test'), ...edit('t2', '/x/a.ts'), end]);
await post({ k: 'user', text: 'b' });
await turn([...edit('t3', '/x/b.ts'), ...bash('t4', 'npx tsc --noEmit'), end]);
await post({ k: 'user', text: 'c' });
await turn([...edit('t5', '/x/c.ts'), ...bash('t6', 'node scripts/ui-check.mjs', false), end]);

// Other sessions in this project: the header chip counts them and names them.
await post({ k: 'neighbours', items: [{ name: 'fatture', worktree: '' }, { name: 'cucina', worktree: 'cucina-f12' }] });
await p.waitForTimeout(150);
const nb = await p.evaluate(() => { const c = document.getElementById('nbChip'); return { shown: !c.hidden, n: c.textContent.trim(), title: c.title }; });
await post({ k: 'neighbours', items: [] });
await p.waitForTimeout(100);
const nbGone = await p.evaluate(() => document.getElementById('nbChip').hidden);

const got = await p.evaluate(() =>
  [...document.querySelectorAll('.recap')].map(
    (r) => [...r.querySelectorAll('.recap-chip')].map((c) => c.textContent).join(' | ') + ' || review:' + !!r.querySelector('.recap-review')
  )
);
await b.close();

const fails = [];
if (!/Not tested/.test(got[0])) fails.push('a test before the last edit counted as tested: ' + got[0]);
if (!/Tested ✓/.test(got[1])) fails.push('a check after the last edit was not seen: ' + got[1]);
if (!/Checks failed/.test(got[2])) fails.push('a failed check after the last edit was not reported: ' + got[2]);
if (!got.every((r) => r.endsWith('review:true'))) fails.push('the review button is missing on a turn with edits');
if (!nb.shown || nb.n !== '2' || !/cucina-f12/.test(nb.title)) fails.push('the neighbours chip is wrong: ' + JSON.stringify(nb));
if (!nbGone) fails.push('the neighbours chip stays when nobody else is left');
if (fails.length) {
  console.error('recap-check FAILED:\n- ' + fails.join('\n- '));
  process.exit(1);
}
console.log('recap-check ok — tested only after the last edit, failures said, review button on edits, neighbours chip');

// Two rules read from what the API and the CLI say, not from names: the account
// limits of one model (Fable today) and "only the newest model of each family".
// Pure functions, bundled from the sources: no network, no CLI, no dist/.
import * as esbuild from 'esbuild';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const load = async (rel) => {
  const out = path.join(root, 'node_modules', '.cache', `claude-studio-us-${process.pid}-${path.basename(rel)}.cjs`);
  await esbuild.build({ entryPoints: [path.join(root, rel)], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'silent', external: ['@anthropic-ai/claude-agent-sdk', 'vscode'] });
  try {
    return createRequire(import.meta.url)(out);
  } finally {
    fs.rmSync(out, { force: true });
  }
};

// ---- /api/oauth/usage, as it answered on a Max account with nothing spent in 5h ----
const { parseUsage } = await load('src/context/usage.ts');
const u = parseUsage(
  {
    five_hour: null,
    seven_day: { utilization: 21, resets_at: '2099-01-01T00:00:00Z' },
    limits: [
      { kind: 'weekly_all', group: 'weekly', percent: 21, resets_at: '2099-01-01T00:00:00Z', scope: null },
      { kind: 'weekly_scoped', group: 'weekly', percent: 5, resets_at: '2099-01-02T00:00:00Z', scope: { model: { id: null, display_name: 'Fable' }, surface: null } },
      { kind: 'weekly_scoped', group: 'weekly', percent: 9, scope: { model: { id: null, display_name: 'Tomorrow' } } },
      { kind: 'weekly_scoped', percent: 3, scope: { surface: 'web' } },
    ],
  },
  'max'
);
assert.equal(u.session, null, 'five_hour null must stay null, not 0');
assert.equal(u.week, 21);
assert.equal(u.plan, 'max');
assert.deepEqual(u.scoped, [
  { name: 'Fable', pct: 5, resetAt: '2099-01-02T00:00:00Z' },
  { name: 'Tomorrow', pct: 9, resetAt: null },
]);
// The answer of before `limits` existed still reads.
assert.deepEqual(parseUsage({ five_hour: { utilization: 3, resets_at: 'x' }, seven_day: null }, null).scoped, []);
assert.equal(parseUsage({ error: { type: 'rate_limit' } }, null), null);

// ---- the model list: the newest of each family, whatever the names ----
const { latestOnly, familyOf } = await load('src/engine/models.ts');
const m = (value, resolved) => ({ value, resolved });
const list = [
  m('default', 'claude-opus-5-5'),
  m('opus', 'claude-opus-5-5'),
  m('fable', 'claude-fable-5-2'),
  m('sonnet', 'claude-sonnet-5-5'),
  m('haiku', 'claude-haiku-5-5'),
  m('claude-fable-5-1', 'claude-fable-5-1'),
  m('claude-haiku-4-5-20251001', 'claude-haiku-4-5-20251001'),
  m('claude-opus-5', 'claude-opus-5'),
  m('claude-opus-4-8', 'claude-opus-4-8'),
  m('claude-zephyr-1', 'claude-zephyr-1'),
  m('mystery', 'not-a-claude-id'),
];
assert.deepEqual(
  latestOnly(list).map((x) => x.value),
  ['default', 'opus', 'fable', 'sonnet', 'haiku', 'claude-zephyr-1', 'mystery']
);
assert.deepEqual(familyOf('claude-sonnet-4-5[1m]'), { family: 'sonnet', version: [4, 5] });
assert.deepEqual(familyOf('claude-haiku-4-5-20251001'), { family: 'haiku', version: [4, 5] });

console.log('usage-check ok — scoped weekly limits, an idle 5h window, newest model per family');

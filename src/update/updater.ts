// Staying up to date without having to think about it.
//
// There are two things that age, and they age for different reasons:
//
//  1. the `claude` CLI installed on the PC — it's the one that knows which models
//     exist, so as long as it lags behind, the extension shows last year's models,
//     however new the extension itself is;
//  2. the extension itself — but only for whoever develops it. Installed from the
//     Marketplace it is VS Code that keeps it updated, and it does it well: nothing
//     here has to touch it. Rebuilding from source happens only if you point
//     `claudeStudio.updateSourcePath` at your own checkout, and only if that folder
//     really is Claude Studio's source.
//
// This file watches both, on its own, at generous intervals: at startup and then
// every six hours. If it finds something newer it puts it right and says so; it
// doesn't ask permission, because the only thing worse than an update is having to
// remember it. It's switched off in Settings > Claude Studio > Auto Update.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFile } from 'node:child_process';
import * as vscode from 'vscode';
import { claudeCli, resetCliCache } from '../engine/cli';
import { anyLiveSession } from '../context/sessions';

/** The SDK this build brought along with it. */
declare const __CS_SDK_VERSION: string;

const CLI_PKG = '@anthropic-ai/claude-code';
const SDK_PKG = '@anthropic-ai/claude-agent-sdk';

/** How often we go back and look. Six hours: this isn't a stopwatch job. */
const EVERY_MS = 6 * 60 * 60 * 1000;
/** At startup we wait a bit: VSCode's opening has better things to do. */
const FIRST_DELAY_MS = 30_000;
const LAST_KEY = 'claudeStudio.lastUpdateCheck';
/** What a build for a newer SDK has to put back in package.json, should it be cut short. */
const RESTORE_KEY = 'claudeStudio.sdkBuildRestore';

type Mode = 'auto' | 'check' | 'off';

let out: vscode.OutputChannel | undefined;
function log(line: string) {
  out ??= vscode.window.createOutputChannel('Claude Studio — Updates');
  out.appendLine(`[${new Date().toLocaleTimeString()}] ${line}`);
}

function mode(): Mode {
  return vscode.workspace.getConfiguration('claudeStudio').get<Mode>('autoUpdate', 'auto');
}

/**
 * Where the source lives: only where you said it is. `~` counts as your home folder,
 * so the same line works on every machine you have. Nothing is taken as source unless
 * its package.json carries this extension's own name: pointing at the wrong folder by
 * mistake must not turn into git and npm being run inside somebody else's repository.
 */
export function sourceRoot(ctx: vscode.ExtensionContext): string | undefined {
  const conf = vscode.workspace
    .getConfiguration('claudeStudio')
    .get<string>('updateSourcePath', '')
    .trim();
  if (!conf) return undefined;
  const root = conf.startsWith('~') ? path.join(os.homedir(), conf.slice(1)) : conf;
  const pkg = readJson(path.join(root, 'package.json'));
  if (pkg?.name !== ctx.extension.packageJSON.name) {
    log(`${root} is not the Claude Studio source: nothing gets rebuilt from there.`);
    return undefined;
  }
  return root;
}

// ---- tools ---------------------------------------------------------------

interface RunResult {
  ok: boolean;
  out: string;
}

/** A command, and what it said. It never throws: the caller looks at `ok`. */
function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; timeout?: number; shell?: boolean } = {}
) {
  return new Promise<RunResult>((resolve) => {
    execFile(
      cmd,
      args,
      {
        cwd: opts.cwd,
        timeout: opts.timeout ?? 120_000,
        // npm and git on Windows are .cmd scripts: without a shell they don't start.
        // A binary of ours goes without: its path can contain a space, and through
        // the shell that space would split it in two.
        shell: opts.shell ?? true,
        windowsHide: true,
        maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, NO_COLOR: '1', npm_config_fund: 'false', npm_config_audit: 'false' },
      },
      (err, stdout, stderr) => {
        const text = `${stdout ?? ''}${stderr ?? ''}`.trim();
        resolve({ ok: !err, out: text });
      }
    );
  });
}

/** The latest version published on npm, or '' if the network doesn't answer. */
async function latestOnNpm(pkg: string): Promise<string> {
  const r = await run('npm', ['view', pkg, 'version'], { timeout: 30_000 });
  if (!r.ok) return '';
  return (r.out.match(/\d+\.\d+\.\d+[^\s]*/) || [''])[0];
}

/** true if `a` comes after `b`. Piece-by-piece comparison, no claims about pre-releases. */
export function newer(a: string, b: string): boolean {
  if (!a || !b) return false;
  const n = (v: string) => v.split(/[.+-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : -1));
  const x = n(a);
  const y = n(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const p = x[i] ?? 0;
    const q = y[i] ?? 0;
    if (p !== q) return p > q;
  }
  return false;
}

/**
 * The version of a build made here for a newer Agent SDK: a pre-release of the next
 * patch — `0.31.2-sdk.0.3.270` on top of a 0.31.1 source. It has to go above what is
 * installed, or VS Code takes it for the same package and leaves the old one where it
 * is; and it has to stay below the next real release, which will be called 0.31.2. A
 * plain 0.31.2 of our own used to take that number, and the real 0.31.2 then counted
 * as already installed: it never got in.
 */
export function sdkBuildVersion(source: string, sdk: string): string {
  const [major = 0, minor = 0, patch = 0] = source.split(/[.+-]/).map((x) => Number(x) || 0);
  return `${major}.${minor}.${patch + 1}-sdk.${sdk}`;
}

/** The SDK version baked into this build. */
function bundledSdk(): string {
  return typeof __CS_SDK_VERSION === 'string' ? __CS_SDK_VERSION : '';
}

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

// ---- the two pieces to keep updated --------------------------------------

/**
 * The CLI. It's the one that brings the new models and the fixes, so it's the piece
 * that must not fall behind: an extension that stays current on top of a CLI six
 * months old is a new frame around an old picture.
 *
 * It gets updated the way it was installed. Through npm, `npm i -g`; installed on
 * its own — the native installer — `claude update`, which is its own command for
 * this and knows where it put itself. Going in through npm there would leave two
 * installations quarrelling.
 */
/**
 * What updates this installation, and nothing else — no spawning here, so the
 * routing can be read (and checked) on its own:
 *
 * - through npm, the package gets reinstalled;
 * - a binary of its own — the native installer, or one you pointed us at — has
 *   `claude update`, which knows where it put itself and needs no npm at all;
 * - a `cli.js` outside npm is neither: nothing can update it from here.
 */
export function updateCommand(
  cli: { path: string; kind: string }
): { cmd: string; args: string[]; shell: boolean } | undefined {
  if (cli.kind === 'npm') {
    return { cmd: 'npm', args: ['install', '-g', `${CLI_PKG}@latest`], shell: true };
  }
  if (cli.path.endsWith('.js')) return undefined;
  return { cmd: cli.path, args: ['update'], shell: false };
}

/**
 * npm's ENOTEMPTY. An install that broke halfway leaves its own copy of the package
 * next to it, hidden — `.claude-code-XXXXXX` — and from then on every update dies
 * moving the package on top of that leftover: the same error, every six hours,
 * forever. Those leftovers are npm's own work, so they get swept away and the
 * install is tried again. What never gets touched is the package itself: deleting a
 * working CLI to repair an update is a cure worse than the illness.
 *
 * The paths come out of npm's own complaint — it prints both the package and the
 * name it failed to move it to — so there is nothing to guess about where this
 * machine keeps its globals.
 */
export function leftovers(out: string): string[] {
  if (!out.includes('ENOTEMPTY')) return [];
  const found = new Set<string>();
  for (const m of out.matchAll(/npm (?:error|ERR!)\s+(?:path|dest)\s+(.+)/g)) {
    const dir = path.dirname(m[1].trim());
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue; // not a folder we can look into: nothing to sweep here
    }
    for (const n of names) if (n.startsWith('.claude-code-')) found.add(path.join(dir, n));
  }
  return [...found];
}

async function updateCli(auto: boolean): Promise<string | undefined> {
  const cli = claudeCli();
  if (!cli) {
    // Nothing to update, and nothing to say here: the chat already says it plainly
    // the moment you try to use it, which is when it matters.
    log('Claude Code CLI not found: nothing to update.');
    return;
  }
  const how = updateCommand(cli);
  // Its own binary never asks npm anything — on that kind of machine npm may not
  // even exist: `claude update` both looks and installs.
  const own = !!how && cli.kind !== 'npm';
  if (own && auto) {
    const r = await run(how!.cmd, how!.args, { timeout: 10 * 60_000, shell: how!.shell });
    resetCliCache();
    const now = claudeCli()?.version || '';
    if (!r.ok) {
      log(`\`claude update\` failed:\n${r.out}`);
      return `Claude Code could not update on its own (you have ${cli.version || '?'}). Details in the log.`;
    }
    if (newer(now, cli.version)) {
      log(`CLI updated to ${now}.`);
      return `Claude CLI updated to ${now}: the new models are already there.`;
    }
    log(`CLI ${now || cli.version || '?'}: already the latest.`);
    return;
  }

  const latest = await latestOnNpm(CLI_PKG);
  if (!latest) {
    log("npm isn't answering: the CLI gets checked next time.");
    return;
  }
  if (!newer(latest, cli.version)) {
    log(`CLI ${cli.version || '?'}: already the latest (${latest}).`);
    return;
  }
  log(`CLI ${cli.version || '?'} -> ${latest} (installed via ${cli.kind})`);
  if (!auto) return `Claude Code CLI ${latest} available (currently ${cli.version || '?'}).`;

  // Here only the leftovers: a cli.js outside npm's reach, with no binary to call
  // and no package to reinstall. Nothing to do but say it.
  if (!how) {
    return `Claude Code ${latest} is out (you have ${cli.version || '?'}): update it the way you installed it.`;
  }

  // Windows doesn't let anyone overwrite the files of a running program: with a
  // session open, `npm i -g` fails with EBUSY halfway and can leave the CLI broken.
  if (process.platform === 'win32' && cli.kind === 'npm' && anyLiveSession()) {
    log(`CLI ${latest} is out, but Claude sessions are running: the update waits for the next check.`);
    return;
  }

  let r = await run(how.cmd, how.args, { timeout: 10 * 60_000, shell: how.shell });
  if (!r.ok) {
    // A failure of npm's own making: sweep away what it left behind and try once
    // more, or the same error comes back at every check until somebody notices.
    const junk = leftovers(r.out);
    for (const dir of junk) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
        log(`removed what an interrupted npm left behind: ${dir}`);
      } catch (e) {
        log(`${dir} won't go: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (junk.length) r = await run(how.cmd, how.args, { timeout: 10 * 60_000, shell: how.shell });
  }
  if (!r.ok) {
    // Said out loud, not just written in the log: an update that fails in silence
    // leaves you a version behind for good, and this is the version that matters.
    log(`CLI update failed:\n${r.out}`);
    return `Claude Code ${latest} could not be installed on its own (you have ${cli.version || '?'}). Details in the log.`;
  }
  resetCliCache();
  log(`CLI updated to ${latest}.`);
  return `Claude CLI updated to ${latest}: the new models are already there.`;
}

/**
 * `npm run package` with `version` in package.json for as long as the build runs, and
 * the file exactly as it was afterwards, byte for byte — unless somebody edited it
 * during the build: then their version stays. Should VS Code close in the
 * middle, `finally` never runs: so what to put back is written down first, and the
 * next check puts it back before it looks at the source (`putBack`).
 */
async function packageAs(ctx: vscode.ExtensionContext, root: string, version: string): Promise<RunResult> {
  const build = () => run('npm', ['run', 'package'], { cwd: root, timeout: 15 * 60_000 });
  const file = path.join(root, 'package.json');
  const original = fs.readFileSync(file, 'utf8');
  const pkg = JSON.parse(original) as Record<string, unknown>;
  if (pkg.version === version) return build();

  const temp = JSON.stringify({ ...pkg, version }, null, 2) + '\n';
  await ctx.globalState.update(RESTORE_KEY, { file, original, temp });
  fs.writeFileSync(file, temp, 'utf8');
  try {
    return await build();
  } finally {
    // Only if it is still what we wrote: in a fifteen-minute build you may have
    // edited it, and then yours stays (the same rule `putBack` follows).
    putBack(ctx, false);
  }
}

/**
 * A build cut short leaves its own version in package.json. That one is ours to take
 * back — but only while the file is still exactly what we wrote: if somebody has
 * touched it since, it is their work now, and it stays where it is.
 */
function putBack(ctx: vscode.ExtensionContext, cutShort = true) {
  const left = ctx.globalState.get<{ file: string; original: string; temp: string }>(RESTORE_KEY);
  if (!left) return;
  try {
    if (fs.readFileSync(left.file, 'utf8') === left.temp) {
      fs.writeFileSync(left.file, left.original, 'utf8');
      if (cutShort) log('package.json put back as it was: the last build had been cut short.');
    } else if (!cutShort) {
      log('package.json changed during the build: left as you made it.');
    }
  } catch {
    // gone or unreadable: nothing of ours left to put back
  }
  void ctx.globalState.update(RESTORE_KEY, undefined);
}

/**
 * The extension, for whoever develops it. It gets rebuilt from source when there's a
 * real reason: a `git pull` brought a higher version, or an Agent SDK newer than the
 * one baked into this build came out. Without a reason nothing gets touched:
 * recompiling for sport would mean asking you to reload the window every six hours.
 *
 * Either way the source is left exactly as git has it. It didn't use to be: the SDK
 * went into package.json and the lockfile, the version went up, and both stayed there
 * to be committed — so the next check found a source with changes in it, its own, and
 * stopped at "we wait for it to be in order". For good, on any machine where nobody
 * makes the releases that would have committed them away.
 *
 * Without a source folder there is nothing to do and nothing is wrong: the extension
 * came from the Marketplace and VS Code updates it by itself.
 */
export async function updateExtension(ctx: vscode.ExtensionContext, auto: boolean): Promise<string | undefined> {
  const root = sourceRoot(ctx);
  if (!root) {
    log('installed as it is: VS Code takes care of updating the extension.');
    return;
  }
  putBack(ctx);

  // If there's half-finished work in the source, nothing gets touched here: no pull,
  // no npm install, no rebuild. Rebuilding from a dirty source would mean shipping
  // somebody else's half-finished work onto yourself — or your own.
  const dirty = await run('git', ['status', '--porcelain'], { cwd: root, timeout: 20_000 });
  if (dirty.ok && dirty.out) {
    log('source has uncommitted changes: we wait for it to be in order.');
    return;
  }

  // If the source has a remote, that's the channel for the real updates.
  const remote = await run('git', ['remote'], { cwd: root, timeout: 20_000 });
  if (remote.ok && remote.out) {
    const pull = await run('git', ['pull', '--ff-only'], { cwd: root, timeout: 120_000 });
    log(pull.ok ? `git pull: ${pull.out.split('\n')[0] || 'ok'}` : `git pull failed: ${pull.out.split('\n')[0]}`);
  }

  const pkg = readJson(path.join(root, 'package.json'));
  const srcVersion = String(pkg?.version ?? '');
  const here = String(ctx.extension.packageJSON.version ?? '');

  let why = '';
  let sdk = '';

  if (newer(srcVersion, here)) {
    why = `version ${srcVersion} (this one runs ${here})`;
  } else {
    const latestSdk = await latestOnNpm(SDK_PKG);
    if (latestSdk && newer(latestSdk, bundledSdk())) {
      why = `Agent SDK ${latestSdk} (this one has ${bundledSdk() || '?'})`;
      sdk = latestSdk;
    }
  }

  if (!why) {
    log(`extension ${here} with SDK ${bundledSdk() || '?'}: already up to date.`);
    return;
  }
  log(`extension to rebuild: ${why}`);
  if (!auto) return `Claude Studio update available: ${why}.`;

  let version = srcVersion;
  if (sdk) {
    // --no-save: into node_modules, and nowhere else. package.json and the lockfile
    // stay as git has them.
    const inst = await run('npm', ['install', '--no-save', `${SDK_PKG}@${sdk}`], { cwd: root, timeout: 10 * 60_000 });
    if (!inst.ok) {
      log(`npm install of the SDK failed:\n${inst.out}`);
      return;
    }
    version = sdkBuildVersion(srcVersion, sdk);
  }

  const built = await packageAs(ctx, root, version);
  if (!built.ok) {
    log(`build failed:\n${built.out}`);
    return;
  }
  let vsix = path.join(root, 'claude-studio.vsix');
  if (!fs.existsSync(vsix)) {
    log(`the build did not produce ${vsix}`);
    return;
  }
  if (sdk) {
    // A build made for a newer SDK carries a version the Marketplace refuses
    // (`0.38.1-sdk.0.3.296`), and it had landed on the very file a release uploads:
    // it went to the store by mistake. It gets a name of its own.
    const local = path.join(root, 'claude-studio-local.vsix');
    fs.renameSync(vsix, local);
    vsix = local;
  }
  await vscode.commands.executeCommand('workbench.extensions.installExtension', vscode.Uri.file(vsix));
  log(`installed ${version}.`);
  return `Claude Studio updated to ${version}. Reload the window to use it.`;
}

// ---- il giro completo ----------------------------------------------------

let running = false;

export async function checkForUpdates(ctx: vscode.ExtensionContext, opts: { manual?: boolean } = {}) {
  if (running) return;
  const m = opts.manual ? (mode() === 'off' ? 'auto' : mode()) : mode();
  if (m === 'off') return;
  running = true;
  const auto = m === 'auto';
  try {
    void ctx.globalState.update(LAST_KEY, Date.now());
    log(opts.manual ? '— check requested by you —' : '— periodic check —');

    const news: string[] = [];
    const cli = await updateCli(auto);
    if (cli) news.push(cli);
    const ext = await updateExtension(ctx, auto);
    if (ext) news.push(ext);

    if (!news.length) {
      if (opts.manual) void vscode.window.showInformationMessage('Claude Studio: everything is up to date.');
      return;
    }
    const reload = news.some((n) => n.includes('Reload'));
    const choice = await vscode.window.showInformationMessage(
      news.join(' '),
      ...(reload ? ['Reload now'] : []),
      'Details'
    );
    if (choice === 'Reload now') {
      void vscode.commands.executeCommand('workbench.action.reloadWindow');
    } else if (choice === 'Details') {
      out?.show(true);
    }
  } catch (e) {
    log(`check interrupted: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    running = false;
  }
}

/**
 * Attacca il controllo periodico. Con piu' finestre di VSCode aperte il lavoro lo
 * fa una sola: le altre vedono l'orario dell'ultimo controllo e lasciano stare.
 */
export function startAutoUpdate(ctx: vscode.ExtensionContext): vscode.Disposable {
  const tick = () => {
    const last = ctx.globalState.get<number>(LAST_KEY, 0);
    if (Date.now() - last < EVERY_MS) return;
    void checkForUpdates(ctx);
  };
  const first = setTimeout(tick, FIRST_DELAY_MS);
  const every = setInterval(tick, EVERY_MS);
  return {
    dispose() {
      clearTimeout(first);
      clearInterval(every);
      out?.dispose();
    },
  };
}

// Le cinque pelli nuove dell'ufficio, viste senza registrarle nel prodotto.
//
//   node scripts/skins-nuove-preview.mjs [pelle…] [--foto] [--3d|--2d] [--secondi=20]
//
// Monta in una cartella a parte (OUT, di default ~/anteprime-ufficio/nuove) una copia
// della pagina di anteprima con le pelli nuove cucite dentro solo li': office.js con la
// lista PELLI allungata e i fogli ricolorati, il pacchetto 3D rifatto da esbuild con
// le pelli importate, e skins-nuove.css in coda. I file del repo non si toccano.
// Poi per ogni pelle gira un video in 3D e uno in 2D (MP4, ffmpeg), o con --foto due PNG.
// Prima: dist/ ci deve essere (npm run build una volta); preview.mjs lo rilancia lui.
import { chromium } from 'playwright';
import * as esbuild from 'esbuild';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Solo quelle che ci sono gia': si lavora una pelle alla volta.
const NUOVE = ['inverno', 'sakura', 'nuvole', 'fondale', 'orbita'].filter((p) => fs.existsSync(path.join(root, 'webview3d', 'skins', p + '.js')));
const args = process.argv.slice(2);
const foto = args.includes('--foto');
const solo = args.includes('--3d') ? [true] : args.includes('--2d') ? [false] : [true, false];
const secondi = Number((args.find((a) => a.startsWith('--secondi=')) || '=20').split('=')[1]);
const pelli = args.filter((a) => !a.startsWith('--'));
const scelte = pelli.length ? pelli : NUOVE;
const OUT = process.env.OUT || path.join(os.homedir(), 'anteprime-ufficio', 'nuove');
const tmp = path.join(os.tmpdir(), 'cs-skins-nuove');
fs.rmSync(tmp, { recursive: true, force: true });
fs.mkdirSync(path.join(tmp, 'webview'), { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. la pagina: quella di preview.mjs, piu' il foglio nuovo e i fogli dei mobili
execFileSync('node', [path.join(root, 'scripts', 'preview.mjs')], { stdio: 'ignore' });
let html = fs.readFileSync(path.join(root, 'dist', 'preview.html'), 'utf8');
if (!html.includes('skins-nuove.css')) html = html.replace(/(<link rel="stylesheet" href="webview\/skins\.css" \/>)/, '$1\n<link rel="stylesheet" href="webview/skins-nuove.css" />');
for (const p of NUOVE) html = html.replace(new RegExp(`\\s*data-room-${p}="[^"]*"`), '');
html = html.replace(/data-room-bali="([^"]*)"/, (m) => m + NUOVE.map((p) => ` data-room-${p}="webview/sv-room-${p}.png"`).join(''));
// Nel video c'e' solo la stanza: la colonna della chat si spegne, e l'ufficio prende tutta la scheda.
html = html.replace('</head>', '<style>body.inoffice .shell { display: none !important; }</style>\n</head>');
if (!html.includes('skins-nuove.css')) throw new Error('preview.html: non trovo il link a skins.css');
fs.writeFileSync(path.join(tmp, 'preview.html'), html);

// 2. la cartella webview: la copia dei sorgenti, con office.js che conosce le pelli nuove
for (const f of fs.readdirSync(path.join(root, 'webview'))) fs.copyFileSync(path.join(root, 'webview', f), path.join(tmp, 'webview', f));
const officeJs = path.join(tmp, 'webview', 'office.js');
let off = fs.readFileSync(officeJs, 'utf8');
// La lista PELLI, gia' registrata o no: si allunga con quelle che mancano. Se office.js non
// le passa ancora i fogli da solo (il giro su PELLI.slice(3)), glieli si aggiunge qui.
const lista = /const PELLI = \[([^\]]*)\];/;
if (!lista.test(off)) throw new Error("office.js: non trovo la lista PELLI");
off = off.replace(lista, (m, dentro) => {
  const ci = dentro.split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean);
  return `const PELLI = [${[...ci, ...NUOVE.filter((p) => !ci.includes(p))].map((p) => `'${p}'`).join(', ')}];`;
});
if (!off.includes('PELLI.slice(3)')) {
  const fogli = "if (root.dataset.roomBali) stage.style.setProperty('--sheet-bali', 'url(\"' + abs(root.dataset.roomBali) + '\")');";
  if (!off.includes(fogli)) throw new Error("office.js: non trovo dove passa i fogli delle pelli");
  off = off.replace(fogli, fogli + `\n    for (const p of ${JSON.stringify(NUOVE)}) { const u = root.dataset['room' + p[0].toUpperCase() + p.slice(1)]; if (u) stage.style.setProperty('--sheet-' + p, 'url("' + abs(u) + '")'); }`);
}
fs.writeFileSync(officeJs, off);

// 3. il 3D: office3d.js con le pelli nuove nella sua PELLI
const patch3d = {
  name: 'pelli-nuove',
  setup(b) {
    b.onLoad({ filter: /webview3d[\\/]office3d\.js$/ }, (a) => {
      let s = fs.readFileSync(a.path, 'utf8');
      const riga = /const PELLI = \{([^}]*)\};/;
      if (!riga.test(s)) throw new Error('office3d.js: non trovo la riga PELLI');
      s = s.replace(riga, (m, dentro) => {
        const ci = dentro.split(',').map((x) => x.trim()).filter(Boolean);
        const mancano = NUOVE.filter((p) => !ci.includes(p));
        return mancano.map((p) => `import ${p} from './skins/${p}.js';`).join('\n') + `\nconst PELLI = { ${[...ci, ...mancano].join(', ')} };`;
      });
      return { contents: s, loader: 'js', resolveDir: path.dirname(a.path) };
    });
  },
};
await esbuild.build({
  entryPoints: [path.join(root, 'webview3d', 'office3d.js')],
  bundle: true,
  outfile: path.join(tmp, 'webview', 'office3d.js'),
  platform: 'browser',
  target: 'es2022',
  format: 'iife',
  logLevel: 'error',
  plugins: [patch3d],
});

// 4. le riprese
const url = pathToFileURL(path.join(tmp, 'preview.html')).href + '?office';
const W = 1180;
const H = 760;
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
/** Quanto si aspetta che la gente entri, prima di cominciare a guardare. */
const ENTRATA = { true: 9, false: 6 };

async function ripresa(skin, tre) {
  const nome = `${skin}-${tre ? '3d' : '2d'}`;
  const dir = path.join(tmp, 'video-' + nome);
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, colorScheme: 'dark', ...(foto ? {} : { recordVideo: { dir, size: { width: W, height: H } } }) });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('pageerror', nome, String(e)));
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForTimeout(500);
  await page.evaluate((v) => window.postMessage({ k: 'prefs', value: v }, '*'), { skin, office3d: tre });
  const via = ENTRATA[tre] * 1000;
  await page.waitForTimeout(foto ? via + 4000 : via + secondi * 1000);
  if (foto) await page.screenshot({ path: path.join(OUT, nome + '.png') });
  const v = page.video();
  await ctx.close();
  if (foto) return console.log(path.join(OUT, nome + '.png'));
  const webm = await v.path();
  const inizio = (Date.now() - t0) / 1000 - secondi - 0.3;
  const mp4 = path.join(OUT, nome + '.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', inizio.toFixed(2), '-i', webm, '-t', String(secondi), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', mp4]);
  console.log(mp4);
}

for (const s of scelte) {
  for (const tre of solo) await ripresa(s, tre);
}
await browser.close();

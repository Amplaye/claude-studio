// Le foto dell'ufficio, in tutte e tre le pelli, in 2D e in 3D, a piu' larghezze.
// Non controlla niente: serve a guardare la pianta con gli occhi, dopo che i
// controlli sono passati.
//   node scripts/office-shots.mjs [prefisso]   (dopo npm run build && node scripts/preview.mjs)
import { chromium } from 'playwright';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = pathToFileURL(path.join(root, 'dist', 'preview.html')).href + '?office';
const pre = process.argv[2] || 'o3d';
const sola = process.argv[3]; // una pelle sola, per fare prima
const PELLI = sola ? [sola] : ['classico', 'notte', 'bali'];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });

async function foto(skin, tre, w, h, file) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: 'dark' });
  page.on('pageerror', (e) => console.log('pageerror', skin, String(e)));
  await page.goto(url);
  await page.waitForTimeout(500);
  await page.evaluate((v) => window.postMessage({ k: 'prefs', value: v }, '*'), { skin, office3d: tre });
  // Il tempo che la gente entri e si sieda.
  await page.waitForTimeout(tre ? 14000 : 9000);
  await page.screenshot({ path: path.join(process.env.OUT || path.join(root, 'dist'), file) });
  await page.close();
  console.log('dist/' + file);
}

for (const s of PELLI) {
  await foto(s, true, 1500, 940, `${pre}-${s}.png`);
  await foto(s, false, 1500, 940, `${pre}-2d-${s}.png`);
}
await foto(PELLI[PELLI.length - 1], true, 1100, 800, `${pre}-1100.png`);
await foto(PELLI[PELLI.length - 1], true, 2900, 1100, `${pre}-2900.png`);
await foto(PELLI[PELLI.length - 1], false, 2900, 1100, `${pre}-2d-2900.png`);
await browser.close();

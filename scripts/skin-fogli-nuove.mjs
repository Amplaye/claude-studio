// I materiali delle cinque pelli nuove dell'ufficio piatto: inverno, sakura, nuvole,
// fondale, orbita. E' scripts/skin-fogli.mjs rifatto per loro, e tocca solo file suoi.
//
//   node scripts/skin-fogli-nuove.mjs
//
// 1. ricolora il foglio dei mobili (webview/sv-room.png, SeasonVale) per ogni pelle,
//    scambiando i toni del legno uno per uno e ritoccando appena il resto:
//    webview/sv-room-<pelle>.png;
// 2. disegna la vetrata del muro di sopra in due strati da 64x16 — il paesaggio, che
//    in skins-nuove.css scorre piano, e i montanti, che stanno fermi — e li scrive in
//    webview/skins-nuove.css fra i segnaposto `@tessere`.
import { chromium } from 'playwright';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const webview = path.join(root, 'webview');

/* ---- 1. i fogli ricolorati ---- */

/** Il legno di SeasonVale, dal piu' chiaro al contorno, piu' l'accento arancio. Stesso ordine nelle pelli. */
const LEGNO = ['#ffccb0', '#ffa990', '#ff9148', '#e86837', '#b64335', '#8d2c44', '#2e1c2c', '#ff6b08'];
const PELLI = {
  // larice chiaro, l'accento rosso delle sedie
  inverno: { legno: ['#fff3dc', '#f7deb1', '#e8c48c', '#d9ad72', '#a97a45', '#7a5432', '#2a2320', '#c8363a'], resto: [0.98, 1.0, 1.05, 0, 2, 6] },
  // cipresso, l'accento vermiglio
  sakura: { legno: ['#fff6e2', '#fae6c4', '#edd2a4', '#e0bf8a', '#b48f58', '#7a5a34', '#2a2224', '#d9452b'], resto: [1.0, 0.98, 1.02, 4, 0, 4] },
  // mogano miele, l'accento ottone
  nuvole: { legno: ['#f6c08a', '#e8a46a', '#cc7c48', '#b8683a', '#844626', '#5a2c18', '#2a1812', '#d8a640'], resto: [1.04, 0.98, 0.94, 4, 0, 0] },
  // legno di risacca, l'accento corallo
  fondale: { legno: ['#fffaf0', '#fbf1dc', '#eedfbe', '#e2cfa8', '#b59e76', '#8a7650', '#1a2e36', '#ff7a64'], resto: [0.92, 1.02, 1.06, 0, 6, 10] },
  // bianco latte, l'accento arancio
  orbita: { legno: ['#ffffff', '#ffffff', '#f4f6f9', '#e6e9ee', '#b2bac6', '#8a93a2', '#22252e', '#f07a2a'], resto: [0.96, 0.98, 1.04, 0, 0, 6] },
};

const browser = await chromium.launch();
const tela = await browser.newPage();
const foglio = fs.readFileSync(path.join(webview, 'sv-room.png')).toString('base64');
for (const [nome, p] of Object.entries(PELLI)) {
  const png = await tela.evaluate(
    async ({ src, legno, nuovo, resto }) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height);
      const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      const mappa = new Map(legno.map((h, i) => [hex(h).join(','), hex(nuovo[i])]));
      const [kr, kg, kb, ar, ag, ab] = resto;
      for (let i = 0; i < d.data.length; i += 4) {
        if (d.data[i + 3] < 10) continue;
        const m = mappa.get(d.data[i] + ',' + d.data[i + 1] + ',' + d.data[i + 2]);
        if (m) [d.data[i], d.data[i + 1], d.data[i + 2]] = m;
        else {
          d.data[i] = Math.min(255, d.data[i] * kr + ar);
          d.data[i + 1] = Math.min(255, d.data[i + 1] * kg + ag);
          d.data[i + 2] = Math.min(255, d.data[i + 2] * kb + ab);
        }
      }
      x.putImageData(d, 0, 0);
      return c.toDataURL('image/png').split(',')[1];
    },
    { src: foglio, legno: LEGNO, nuovo: p.legno, resto: p.resto }
  );
  fs.writeFileSync(path.join(webview, 'sv-room-' + nome + '.png'), Buffer.from(png, 'base64'));
}
await browser.close();

/* ---- 2. le vetrate: due strati da 64x16 ---- */

const svg = (corpo) =>
  'url("data:image/svg+xml,' +
  encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='64' height='16' shape-rendering='crispEdges'>${corpo}</svg>`) +
  '")';
const r = (x, y, w, h, c) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='${c}'/>`;
/** Un triangolo a scalini: la cima in (x, y), largo 2*h-1 alla base, alto h. */
const picco = (x, y, h, c, ombra) => {
  let s = '';
  for (let k = 0; k < h; k++) {
    s += r(x - k, y + k, 2 * k + 1, 1, c);
    if (ombra && k > 0) s += r(x + 1, y + k, k, 1, ombra);
  }
  return s;
};
/** Fasce di cielo dall'alto: [[righe, colore]…]. */
const fasce = (lista) => {
  let s = '';
  let y = 0;
  for (const [h, c] of lista) {
    s += r(0, y, 64, h, c);
    y += h;
  }
  return s;
};
const montanti = (col, lo) => svg(r(0, 0, 2, 16, col) + r(2, 0, 1, 16, lo) + r(32, 0, 2, 16, col) + r(34, 0, 1, 16, lo));

// Le montagne d'inverno: cielo azzurro, cime bianche con l'ombra, gli abeti, la neve, i fiocchi.
let inverno = fasce([[3, '#6fa6dc'], [3, '#8fc0ea'], [4, '#bfdcf3'], [6, '#fbfdff']]);
for (const [x, y, h] of [[8, 3, 6], [24, 2, 7], [41, 4, 5], [55, 3, 6]]) inverno += picco(x, y, h, '#fbfdff', '#b9cfe6');
for (let x = 1; x < 64; x += 4) inverno += picco(x, 9 + (x % 3), 3, '#24503f') + r(x, 9 + (x % 3), 1, 1, '#fbfdff');
inverno += r(0, 13, 64, 3, '#fbfdff') + r(18, 12, 3, 2, '#8a5a36') + r(18, 11, 3, 1, '#ffffff') + r(19, 13, 1, 1, '#ffd98a');
for (const [x, y] of [[4, 1], [14, 4], [30, 6], [37, 2], [47, 7], [60, 5], [21, 9], [52, 12]]) inverno += r(x, y, 1, 1, '#ffffff');

// Kyoto: cielo rosato, colline lilla, i ciliegi, la pagoda, il fiume, l'erba.
let sakura = fasce([[4, '#b6cde6'], [3, '#d6e3f0'], [2, '#f8e4e6'], [7, '#8fae6a']]);
for (let x = 0; x < 64; x += 2) sakura += r(x, 7 - ((x * 7) % 3 === 0 ? 1 : 0), 2, 3, '#a9b0cf');
sakura += r(0, 12, 64, 3, '#7fa9c4') + r(5, 13, 3, 1, '#d6ecf6') + r(29, 12, 4, 1, '#d6ecf6') + r(50, 14, 3, 1, '#d6ecf6');
for (const [x, w] of [[2, 5], [12, 4], [22, 6], [38, 5], [47, 4], [57, 5]]) sakura += r(x, 8, w, 3, '#f2a6b8') + r(x + 1, 7, w - 2, 1, '#f7c4cf') + r(x + 1, 10, 1, 2, '#4a3436');
sakura += r(33, 4, 1, 8, '#2a2224');
for (const y of [5, 7, 9]) sakura += r(31, y, 5, 1, '#2a2224');
sakura += r(14, 11, 7, 1, '#d9452b') + r(15, 12, 1, 2, '#b8341f') + r(19, 12, 1, 2, '#b8341f');

// Sopra le nuvole al tramonto: il cielo dall'indaco all'oro, il sole, un dirigibile, il mare di nuvole.
let nuvole = fasce([[2, '#3a4482'], [2, '#7a5a9a'], [2, '#e88a6a'], [3, '#ffd08a'], [7, '#f6c0a0']]);
nuvole += r(40, 6, 5, 3, '#fff4d0') + r(41, 5, 3, 1, '#fff4d0');
for (let x = 0; x < 64; x += 3) nuvole += r(x, 8 + ((x * 5) % 3), 3, 2, '#fff0e4');
for (let x = 1; x < 64; x += 4) nuvole += r(x, 12 + ((x * 7) % 2), 4, 4, '#ffffff') + r(x, 15, 4, 1, '#f0b8a8');
nuvole += r(14, 3, 9, 2, '#c8a07a') + r(15, 2, 7, 1, '#e0bc94') + r(12, 3, 2, 2, '#7e2f2a') + r(17, 5, 3, 1, '#6a3a22');
for (const [x, y] of [[30, 3], [32, 2], [34, 3], [52, 4], [54, 3]]) nuvole += r(x, y, 1, 1, '#4a2a3a');

// La barriera: acqua dal chiaro allo scuro, la sabbia, i coralli, il banco di pesci, le bolle.
let fondale = fasce([[3, '#8fe6e6'], [4, '#3fb4cc'], [5, '#1f7fa8'], [2, '#16608a'], [2, '#e8d8aa']]);
for (const [x, w, h, c] of [[3, 3, 3, '#ff6a88'], [10, 2, 4, '#7a5ac8'], [17, 4, 2, '#e8a05a'], [27, 3, 3, '#ff8a4c'], [38, 2, 3, '#b06ad8'], [45, 4, 2, '#ff6a88'], [55, 3, 4, '#2a8a5a'], [61, 2, 2, '#e8a05a']]) fondale += r(x, 14 - h, w, h, c);
for (const [x, y] of [[22, 6], [24, 7], [26, 6], [23, 8], [25, 5], [48, 9], [50, 8]]) fondale += r(x, y, 2, 1, '#ffd84a');
for (const [x, y] of [[8, 2], [34, 4], [52, 1], [60, 6]]) fondale += r(x, y, 1, 1, '#e8ffff');

// L'orbita: il nero con le stelle, la Luna, la Terra che si curva, l'atmosfera.
let orbita = fasce([[16, '#0a0d24']]);
for (const [x, y] of [[3, 2], [11, 5], [19, 1], [27, 4], [36, 2], [45, 6], [51, 1], [58, 3], [8, 8], [40, 9]]) orbita += r(x, y, 1, 1, '#ffffff');
orbita += r(48, 2, 3, 3, '#e8e6e0') + r(50, 2, 1, 3, '#9a98a0');
for (let x = 0; x < 64; x++) {
  const y = 10 + Math.round(((x - 32) / 32) ** 2 * 3);
  orbita += r(x, y - 1, 1, 1, '#7ac8ff') + r(x, y, 1, 16 - y, '#1f5fb0');
}
for (const [x, y, w] of [[14, 12, 5], [30, 11, 7], [33, 13, 4], [50, 13, 4]]) orbita += r(x, y, w, 1, '#4f8a4a') + r(x + 1, y + 1, w - 2, 1, '#b89a5a');
orbita += r(22, 12, 4, 1, '#f4f8ff') + r(42, 12, 5, 1, '#f4f8ff');

const VISTE = {
  inverno: [inverno, montanti('#4a3224', '#2a1d16')],
  sakura: [sakura, montanti('#2a2224', '#151012')],
  nuvole: [nuvole, montanti('#d8a640', '#9a7230')],
  fondale: [fondale, montanti('#c99a3a', '#8a6424')],
  orbita: [orbita, montanti('#3a3f4a', '#22252e')],
};

const css = path.join(webview, 'skins-nuove.css');
const testo = fs.readFileSync(css, 'utf8');
const blocco =
  '/* @tessere — le scrive scripts/skin-fogli-nuove.mjs, non si toccano a mano */\n' +
  Object.entries(VISTE)
    .map(([p, [vista, mont]]) => `.of-stage[data-skin='${p}'] {\n  --vista: ${svg(vista)};\n  --montanti: ${mont};\n}\n`)
    .join('') +
  '/* @tessere-fine */';
const nuovo = testo.replace(/\/\* @tessere [\s\S]*?\/\* @tessere-fine \*\//, blocco);
if (nuovo === testo && !testo.includes(blocco)) {
  console.error('skins-nuove.css: non trovo i segnaposto @tessere');
  process.exit(1);
}
fs.writeFileSync(css, nuovo, 'utf8');
console.log('webview/sv-room-{' + Object.keys(PELLI).join(',') + '}.png, le vetrate in webview/skins-nuove.css');

/* Claude Studio — l'ufficio in 3D: i pennelli delle cinque pelli nuove.
 *
 * Non e' una pelle: sono i pezzi che inverno, sakura, nuvole, fondale e orbita si
 * passano — il pavimento a doghe, la ghiaia, la soglia, un tappeto steso sul
 * soppalco, una nuvola tonda, una fila di cose lungo il panorama. Quello che le
 * distingue (le tinte, il panorama) sta nel file di ognuna.
 */
import { rnd, TAU } from '../kit.js';

export const rett = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};

/** Assi lunghe da `y0` a `y1`, larghe `alta`, tagliate dove capita, con la fibra mossa. */
export function assi(g, R, y0, y1, alta, tinte, giunto, fibra, seme = 'assi') {
  for (let y = y0, j = 0; y < y1; y += alta, j++) {
    for (let x = -rnd(seme, 'testa', j) * 60, i = 0; x < R.W; i++) {
      const w = 40 + rnd(seme, 'doga', j, i) * 34;
      rett(g, x, y, w + 0.5, alta, tinte[Math.floor(rnd(seme, 'tinta', j, i) * tinte.length)]);
      if (fibra) {
        g.strokeStyle = fibra;
        g.lineWidth = 0.22;
        for (let k = 0; k < 3; k++) {
          const fy = y + 1.4 + k * (alta / 3.4) + rnd(seme, 'fy', j, i, k) * 0.8;
          g.beginPath();
          g.moveTo(x + 1, fy);
          g.bezierCurveTo(x + w * 0.3, fy + (rnd(seme, 'f1', j, i, k) - 0.5) * 1.6, x + w * 0.7, fy + (rnd(seme, 'f2', j, i, k) - 0.5) * 1.6, x + w - 1, fy);
          g.stroke();
        }
      }
      rett(g, x, y, 0.45, alta, giunto);
      x += w;
    }
    rett(g, 0, y, R.W, 0.5, giunto);
  }
}

/** Per ogni piastrella da `lato` delle stanze di sotto, contate dalla linea di mezzo: fn(x, y, w, h, i, j), gia' ritagliata. */
export function piastrelle(g, R, lato, fuga, fn) {
  rett(g, 0, 0, R.W, R.MEZZO, fuga);
  for (let y = 16, j = 0; y < R.MEZZO; y += lato, j++) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / lato) * lato, i = 0; x < R.W; x += lato, i++) {
      const h = Math.min(lato, R.MEZZO - y);
      g.save();
      g.beginPath();
      g.rect(x + 0.3, y + 0.3, lato - 0.6, h - 0.6);
      g.clip();
      fn(x, y, lato, h, i, j);
      g.restore();
    }
  }
}

/** La soglia della porta e la ghiaia attorno alla fontanella. */
export function soglia(g, R, vuoto, ghiaia, ghiaiaLo) {
  rett(g, R.VANO[0], 8, R.VANO[1], 8, vuoto);
  for (const q of R.ghiaia) {
    g.fillStyle = ghiaia;
    g.beginPath();
    g.arc(q.x, q.y, q.r, 0, TAU);
    g.fill();
    for (let i = 0; i < 70; i++) {
      const a = rnd('ga', i) * TAU;
      const d = Math.sqrt(rnd('gr', i)) * (q.r - 1);
      rett(g, q.x + Math.cos(a) * d - 0.4, q.y + Math.sin(a) * d - 0.4, 0.8, 0.8, ghiaiaLo);
    }
  }
}

/** Un tappeto dagli angoli tondi steso sotto le scrivanie del soppalco (P.tappeto): bordo, filo, campo, e `trama(x0, y0, x1, y1)` per il disegno. */
export function tappeto(g, P, [bordo, filo, campo], trama) {
  const t = P.tappeto;
  if (!t) return;
  for (const [m, c] of [
    [0, bordo],
    [3, filo],
    [4.5, campo],
  ]) {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(t.x0 + m, t.y0 + m, t.x1 - t.x0 - 2 * m, t.y1 - t.y0 - 2 * m, Math.max(1, 5 - m));
    g.fill();
  }
  if (trama) {
    g.save();
    g.beginPath();
    g.rect(t.x0 + 4.5, t.y0 + 4.5, t.x1 - t.x0 - 9, t.y1 - t.y0 - 9);
    g.clip();
    trama(t.x0 + 4.5, t.y0 + 4.5, t.x1 - 4.5, t.y1 - 4.5);
    g.restore();
  }
}

/** Lungo il panorama da `da` a `a` (metri), una cosa ogni `passo` piu' un caso fino a `gioco`: fn(x, i). */
export function fila(seme, da, a, passo, gioco, fn) {
  for (let x = da, i = 0; x < a; x += passo + rnd(seme, i) * gioco, i++) fn(x, i);
}

/** Una nuvola a cuscino: la base piatta e quattro bolle, l'ombra sotto. In pixel di striscia (512 x 128). */
export function nuvolaTonda(g, cx, cy, s, [luce, ombra]) {
  for (const [c, dy] of [
    [ombra, 6 * s],
    [luce, 0],
  ]) {
    g.save();
    g.beginPath();
    g.rect(0, 0, 512, cy + dy + 7 * s);
    g.clip();
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(cx - 48 * s, cy + dy - 8 * s, 94 * s, 15 * s, 7 * s);
    for (const [x, y, r] of [
      [-36, 0, 15],
      [-15, -11, 21],
      [11, -6, 18],
      [33, 1, 13],
    ]) {
      g.moveTo(cx + x * s + r * s, cy + y * s + dy);
      g.arc(cx + x * s, cy + y * s + dy, r * s, 0, TAU);
    }
    g.fill();
    g.restore();
  }
}

/** Due nuvole tonde per corsia, nella meta' alta: la striscia che il motore ripete e fa scorrere. */
export function nuvoleDue(g, w, h, i, colori) {
  g.save();
  g.scale(w / 512, h / 128);
  nuvolaTonda(g, 120 + rnd('nb', i, 0) * 40, 38 + rnd('nb', i, 1) * 12, 0.85 + rnd('nb', i, 2) * 0.25, colori);
  nuvolaTonda(g, 370 + rnd('nb', i, 3) * 50, 34 + rnd('nb', i, 4) * 16, 0.65 + rnd('nb', i, 5) * 0.3, colori);
  g.restore();
}

/** Un profilo di colline da `da` ad `a`: la cresta e' una somma di seni, sotto tutto pieno fino a `base`. */
export function cresta(c, da, a, base, y, amp, fr, ph, col) {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(da, base);
  for (let x = da; x <= a + 0.1; x += 0.1) c.lineTo(x, y + amp * (Math.sin(x * fr + ph) * 0.6 + Math.sin(x * fr * 2.3 + ph * 1.7) * 0.3 + Math.sin(x * fr * 5.1 + ph) * 0.1));
  c.lineTo(a, base);
  c.fill();
}

/* Claude Studio — l'ufficio in 3D, la pelle «Primavera a Kyoto»: i ciliegi in fiore.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * Una casa da tè diventata studio, la prima settimana di aprile: muri indaco, mobili
 * di cipresso chiaro, sedie vermiglio come le porte dei templi e il divano rosa
 * ciliegio; per terra i tatami nelle stanze di sotto e sul soppalco, le assi scure
 * di legno bruciato nel salone. Fuori dalla vetrata le colline a strati nella foschia,
 * la pagoda, il fiume col ponte rosso e i ciliegi. E si muove: i petali che volano,
 * i rami che ondeggiano, l'acqua che luccica, la barca che scende col barcaiolo che
 * spinge la pertica, gli aironi.
 */
import { rnd, TAU } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, riflessi, uccello } from './vivo.js';
import { assi, cresta, fila, nuvoleDue, rett, soglia, tappeto } from './pennelli.js';

const C = {
  slab: '#2a2a3a', vuoto: '#151520',
  wall: '#4d6390', wallHi: '#7389b6', wallLo: '#364a70', infisso: '#2a2224', ringhiera: '#2a2224',
  divano: '#e8909f', divanoLo: '#b2606f', cartello: '#c8402a', vetro: '#f3e6ec',
  // i mobili: cipresso chiaro, che sulle assi scure e sul tatami si stacca
  wood: '#e0bf8a', woodTop: '#edd2a4', woodHi: '#fae6c4', woodLo: '#b48f58', woodDk: '#2a2224',
  chair: '#d9452b', chairLo: '#8e2a1a',
  leaf: '#3a3032', leafHi: '#54464a', leafLo: '#241c1e', porta: '#3a3032', cabina: '#1a1416', pomello: '#c9a24e',
  off: '#1e1c22', bezel: '#3a3540', monLo: '#2a2630', ink: '#2a2224', tasti: '#f7f1e6',
  cream: '#f7f1e6', steel: '#a9a6ae', carta: '#fbf7ee', caffe: '#5a3520',
  mach: '#2a2224', machHi: '#4a4044', machLo: '#151012', spia: '#e8909f',
  jar: '#5e7a4a', jarHi: '#c6dca8',
  stone: '#bdb7aa', stoneLo: '#8f897c', soil: '#3a2a20', steam: '#ffffff', gravel: '#e9e4d8',
  acqua: ['#4a7a9a', '#8ab8cc', '#e0f0f4'],
  verde: ['#2e4a32', '#3e6240', '#577f4e', '#7aa060'], fiore: '#f2a6b8',
  vasi: ['#f7f1e6', '#2a2224', '#d9452b', '#4d6390', '#b48f58', '#e8909f'],
  faldoni: ['#d9452b', '#4d6390', '#e8909f', '#f7f1e6', '#5e7a4a', '#2a2224'],
  pingpong: '#3e6240', campo: '#d9452b',
};

/** Un campo di tatami da (x0, y0) a (x1, y1): stuoie da 1 x 2 a giro, coi bordi di stoffa scura. */
function tatami(g, x0, y0, x1, y1) {
  const L = 54; // una stuoia: 90 x 180 cm
  rett(g, x0, y0, x1 - x0, y1 - y0, '#55623f');
  for (let y = y0, j = 0; y < y1; y += L / 2, j++) {
    for (let x = x0 - (j % 2) * (L / 2), i = 0; x < x1; i++) {
      const lungo = (i + j) % 3 !== 2;
      const w = lungo ? L : L / 2;
      const tinta = ['#cfc98c', '#c8c282', '#d4cf95', '#c4be7e'][Math.floor(rnd('tatami', i, j) * 4)];
      rett(g, x + 0.6, y + 0.6, w - 1.2, L / 2 - 1.2, tinta);
      // la paglia: righe fitte nel verso corto
      g.fillStyle = 'rgba(120,110,50,0.14)';
      for (let k = x + 2; k < x + w - 1; k += 1.6) g.fillRect(k, y + 0.8, 0.35, L / 2 - 1.6);
      // il bordo di stoffa sui lati lunghi
      rett(g, x + 0.6, y + 0.6, w - 1.2, 1.2, '#55623f');
      rett(g, x + 0.6, y + L / 2 - 1.8, w - 1.2, 1.2, '#55623f');
      x += w;
    }
  }
}

function pavimento(g, R) {
  tatami(g, 0, 16, R.W, R.MEZZO);
  // Il salone: assi di cedro bruciato, scure, con la fiamma ancora nella fibra.
  assi(g, R, R.MEZZO, R.H, 9, ['#4a3c36', '#433630', '#524239', '#3e322d', '#4d3f37'], '#241c1a', 'rgba(255,200,160,0.06)', 'cedro');
  for (let y = R.MEZZO; y < R.H; y += 9) rett(g, 0, y + 0.6, R.W, 0.3, 'rgba(255,220,200,0.08)');
  soglia(g, R, C.vuoto, '#eae4d6', '#bdb4a2');
}

function soppalco(g, P) {
  tatami(g, P.x0, P.y0, P.x1, P.y1);
  tappeto(g, P, ['#2a2224', '#d9452b', '#f4ece0'], (x0, y0, x1, y1) => {
    // le onde della risacca, il disegno dei kimono: archi concentrici in file sfalsate
    g.strokeStyle = 'rgba(77,99,144,0.55)';
    g.lineWidth = 0.7;
    for (let y = y0, j = 0; y < y1 + 8; y += 5, j++) {
      for (let x = x0 - (j % 2) * 8; x < x1 + 8; x += 16) {
        for (const r of [7, 4.5, 2]) {
          g.beginPath();
          g.arc(x, y, r, Math.PI, TAU);
          g.stroke();
        }
      }
    }
  });
}

/* ---- Kyoto dalla vetrata ---- */
const CIELO = ['#8fb6dc', '#d6e3f0', '#f8e4e6'];
const FIORE = ['#f7c4cf', '#f2a6b8', '#fbdde3', '#e88aa0'];

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cimaV, Xv, metri } = misure(w, h, info, 3.6);

  /** Una chioma di ciliegio: tante palle rosa attorno a (x, y), che il vento sposta di `sw`. */
  const chioma = (c, x, y, r, seme, sw = 0) => {
    for (let k = 0; k < 14; k++) {
      const a = rnd(seme, 'ca', k) * TAU;
      const d = Math.sqrt(rnd(seme, 'cd', k)) * r;
      disco(c, x + Math.cos(a) * d * 1.3 + sw * (0.5 + d), y + Math.sin(a) * d * 0.7, r * (0.35 + rnd(seme, 'cr', k) * 0.25), FIORE[k % 4]);
    }
  };
  const ciliegio = (c, x, y, a, seme, sw = 0) => {
    c.strokeStyle = '#4a3436';
    c.lineCap = 'round';
    c.lineWidth = a * 0.06;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + a * 0.1, y + a * 0.4, x + sw * 0.5, y + a * 0.6);
    c.moveTo(x + a * 0.03, y + a * 0.35);
    c.quadraticCurveTo(x - a * 0.2, y + a * 0.5, x - a * 0.32 + sw, y + a * 0.62);
    c.moveTo(x + a * 0.05, y + a * 0.42);
    c.quadraticCurveTo(x + a * 0.3, y + a * 0.5, x + a * 0.4 + sw, y + a * 0.7);
    c.stroke();
    chioma(c, x + a * 0.02, y + a * 0.72, a * 0.34, seme, sw);
  };

  const dietro = (c) => {
    const cielo = c.createLinearGradient(0, Math.max(alto, 5), 0, 2);
    cielo.addColorStop(0, CIELO[0]);
    cielo.addColorStop(0.6, CIELO[1]);
    cielo.addColorStop(1, CIELO[2]);
    c.fillStyle = cielo;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    // Il sole basso del mattino, un disco pallido nella foschia.
    disco(c, 3.2, 3.05, 0.32, '#fff3ea');
    // Le colline a strati, dalla piu' lontana: si scuriscono venendo avanti.
    cresta(c, -X - 1, X + 1, 0, 2.75, 0.35, 0.45, 0.4, '#c9cbe0');
    cresta(c, -X - 1, X + 1, 0, 2.5, 0.3, 0.6, 2.1, '#a9b0cf');
    // Le macchie rosa dei ciliegi sulla collina di mezzo.
    fila('macchie', -X, X, 0.5, 0.7, (x, i) => ovale(c, x, 2.25 + rnd('my', i) * 0.25, 0.18 + rnd('mr', i) * 0.15, 0.07, i % 3 ? '#e7bcd0' : '#d7a9c3'));
    cresta(c, -X - 1, X + 1, 0, 2.15, 0.22, 0.8, 4, '#7f8fb5');
    // La pagoda a cinque tetti sulla collina, a destra della porta.
    const px = 2.2;
    for (let k = 0; k < 5; k++) {
      const y = 2.05 + k * 0.2;
      const l = 0.36 - k * 0.045;
      rett(c, px - l * 0.45, y, l * 0.9, 0.12, '#8e2a1a');
      c.fillStyle = '#2a2224';
      c.beginPath();
      c.moveTo(px - l - 0.06, y + 0.1);
      c.quadraticCurveTo(px - l * 0.5, y + 0.14, px, y + 0.2);
      c.quadraticCurveTo(px + l * 0.5, y + 0.14, px + l + 0.06, y + 0.1);
      c.lineTo(px + l * 0.8, y + 0.13);
      c.lineTo(px - l * 0.8, y + 0.13);
      c.fill();
    }
    rett(c, px - 0.012, 3.05, 0.024, 0.3, '#2a2224');
    // I tetti scuri della citta' bassa e i muri bianchi, lungo il fiume.
    fila('tetti', -X, X, 0.42, 0.3, (x, i) => {
      if (Math.abs(x - px) < 0.3) return;
      const y = 1.8 + rnd('ty', i) * 0.08;
      const l = 0.17 + rnd('tl', i) * 0.1;
      rett(c, x - l * 0.8, y, l * 1.6, 0.13, '#f1ebe0');
      c.fillStyle = '#3a3540';
      c.beginPath();
      c.moveTo(x - l - 0.03, y + 0.12);
      c.lineTo(x - l * 0.5, y + 0.26);
      c.lineTo(x + l * 0.5, y + 0.26);
      c.lineTo(x + l + 0.03, y + 0.12);
      c.fill();
    });
    // L'argine: l'erba nuova e una fila di ciliegi lontani.
    rett(c, -X - 1, 1.55, 2 * X + 2, 0.27, '#8fae6a');
    fila('argine', -X, X, 0.9, 0.8, (x, i) => {
      if (Math.abs(x - px) < 0.6) return;
      ciliegio(c, x, 1.62, 0.32 + rnd('aa', i) * 0.14, 'a' + i);
    });
  };

  const mobile = (c, t) => {
    // Il fiume: una fascia azzurra coi luccichii che scorrono verso destra.
    rett(c, -X - 1, 1.12, 2 * X + 2, 0.45, '#7fa9c4');
    rett(c, -X - 1, 1.48, 2 * X + 2, 0.08, '#9cc0d6');
    fila('luce', -X, X, 0.3, 0.4, (x, i) => {
      const xx = ((x + t * 0.12 + X) % (2 * X)) - X;
      const a = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7);
      c.globalAlpha = 0.3 + 0.6 * a;
      rett(c, xx, 1.18 + rnd('ly', i) * 0.32, 0.12 + a * 0.08, 0.012, '#f3faff');
    });
    c.globalAlpha = 1;
    // Il ponte rosso ad arco, a sinistra della porta, coi suoi piloni.
    const bx = -2.4;
    c.strokeStyle = '#d9452b';
    c.lineWidth = 0.06;
    c.beginPath();
    c.moveTo(bx - 1.1, 1.5);
    c.quadraticCurveTo(bx, 1.95, bx + 1.1, 1.5);
    c.stroke();
    c.lineWidth = 0.025;
    c.beginPath();
    c.moveTo(bx - 1.05, 1.62);
    c.quadraticCurveTo(bx, 2.05, bx + 1.05, 1.62);
    c.stroke();
    for (let k = -3; k <= 3; k++) {
      const x = bx + k * 0.3;
      const y = 1.5 + 0.45 * (1 - (k / 3.7) ** 2) * 0.5;
      rett(c, x - 0.015, 1.12, 0.03, y - 1.12 + 0.12, '#b8341f');
    }
    // La barca che scende il fiume, e il barcaiolo che spinge la pertica.
    const L = 2 * X + 2;
    const bxx = -X - 1 + ((t * 0.08 + 2) % L);
    const by = 1.28 + Math.sin(t * 1.3) * 0.008;
    c.fillStyle = '#5a3a2a';
    c.beginPath();
    c.moveTo(bxx - 0.32, by + 0.06);
    c.lineTo(bxx + 0.36, by + 0.06);
    c.lineTo(bxx + 0.26, by);
    c.lineTo(bxx - 0.26, by);
    c.fill();
    rett(c, bxx - 0.2, by + 0.06, 0.26, 0.09, '#f1ebe0');
    c.fillStyle = '#2a2224';
    c.beginPath();
    c.moveTo(bxx - 0.24, by + 0.15);
    c.lineTo(bxx - 0.07, by + 0.2);
    c.lineTo(bxx + 0.1, by + 0.15);
    c.fill();
    const sp = Math.sin(t * 1.3) * 0.05;
    rett(c, bxx + 0.22, by + 0.06, 0.05, 0.14, '#4d6390');
    disco(c, bxx + 0.245, by + 0.23, 0.035, '#e8c8a8');
    c.strokeStyle = '#4a3436';
    c.lineWidth = 0.012;
    c.beginPath();
    c.moveTo(bxx + 0.2 + sp, by - 0.08);
    c.lineTo(bxx + 0.32 - sp, by + 0.38);
    c.stroke();
    // I ciliegi davanti, ai lati, coi rami che ondeggiano.
    fila('davanti', -X - 0.5, X + 0.5, 2.3, 1.2, (x, i) => {
      if (Math.abs(x) < 3.2) return;
      ciliegio(c, x, 0.85, 1.7 + rnd('da', i) * 0.5, 'd' + i, Math.sin(t * 0.7 + x) * 0.05);
    });
    // Gli aironi bianchi che passano piano.
    for (let i = 0; i < 2; i++) {
      const L2 = 2 * X + 4;
      const x = -X - 2 + ((t * (0.18 + i * 0.05) + i * 5) % L2);
      uccello(c, x, 3.0 + i * 0.25 + Math.sin(t * 0.5 + i) * 0.05, 1.3, Math.sin(t * 3 + i * 2), '#ffffff');
    }
    // I petali: volano di sbieco col vento, girando su se stessi.
    const alt = Math.min(alto, 7) - z0;
    for (let i = 0; i < 110; i++) {
      const vicino = rnd('pv', i);
      const y = alto - ((t * (0.1 + vicino * 0.15) + rnd('py', i) * alt) % alt);
      const x = ((rnd('px', i) * 2 * X + t * (0.15 + vicino * 0.2) + Math.sin(t + i) * 0.1) % (2 * X)) - X;
      const s = 0.02 + vicino * 0.025;
      c.globalAlpha = 0.7 + vicino * 0.3;
      ovale(c, x, y, s, s * (0.4 + 0.4 * Math.abs(Math.sin(t * 2 + i))), FIORE[i % 4], t * 1.5 + i);
    }
    c.globalAlpha = 1;
    // L'erba della riva di qua, davanti al fiume.
    cresta(c, -X - 1, X + 1, 0, 1.05, 0.04, 1.2, 1, '#7a9a5a');
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(255,255,255,0.14)', (i) => (i % 4 ? Math.min(3.95, cimaV - 0.2) : Math.min(2.95, cimaV - 0.5))), true);
    grana(c, 'rgba(255,255,255,0.07)', 'rgba(90,40,60,0.04)');
  };
  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

const nuvole = (g, w, h, i) => nuvoleDue(g, w, h, i, ['#ffffff', '#f2d8e2']);

function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

export default {
  nome: 'sakura',
  C,
  schermi: {
    on: ['#8fbf8a', '#e6f4dc', '#4f7f4a'],
    working: ['#f2a6b8', '#fde6ec', '#c8607a'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // La luce morbida del mattino di primavera: ombre lilla, la chiave rosata da destra.
  luci: {
    ambiente: ['#b8b0c4', 1],
    chiave: ['#d8c8bc', 1, [0.55, 0.3, 0.75]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
  nuvole,
};

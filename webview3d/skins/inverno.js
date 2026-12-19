/* Claude Studio — l'ufficio in 3D, la pelle «Rifugio d'inverno»: la baita in quota.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * Un rifugio di design a duemila metri, il mattino dopo una nevicata: muri di calce
 * color latte, mobili di larice chiaro, sedie di lana rossa e il divano di loden,
 * per terra l'ardesia nel salone e il larice nelle stanze di sotto, sul soppalco un
 * plaid a quadri rossi e crema sotto le scrivanie. Fuori dalla vetrata le cime
 * bianche con le ombre azzurre, il bosco di abeti, il paese col campanile. E si
 * muove: nevica, la funivia sale e scende, gli sciatori fanno le curve sulla pista,
 * fumano i camini, gli abeti davanti si scrollano la neve, le gracchie girano.
 */
import { rnd, TAU, U } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, riflessi, uccello } from './vivo.js';
import { assi, cresta, fila, nuvoleDue, rett, soglia, tappeto } from './pennelli.js';

const C = {
  slab: '#5a4632', vuoto: '#2a2320',
  wall: '#f1e8d8', wallHi: '#fffaf1', wallLo: '#cdbfa8', infisso: '#4a3224', ringhiera: '#3a2a22',
  divano: '#4f6b4a', divanoLo: '#33462f', cartello: '#b8343a', vetro: '#e3f1f8',
  // i mobili: larice chiaro, che sull'ardesia si stacca
  wood: '#d9ad72', woodTop: '#e8c48c', woodHi: '#f7deb1', woodLo: '#a97a45', woodDk: '#4f6b4a',
  chair: '#c8363a', chairLo: '#7e1f25',
  leaf: '#8a6038', leafHi: '#a87a4a', leafLo: '#644425', porta: '#6a4a2e', cabina: '#2a1d16', pomello: '#c9a24e',
  off: '#262428', bezel: '#4a4448', monLo: '#2e2a2c', ink: '#2a2320', tasti: '#f6f1e8',
  cream: '#f6f1e8', steel: '#b2b6bc', carta: '#fbf8f2', caffe: '#5a3520',
  mach: '#b8343a', machHi: '#d4545a', machLo: '#7e1f25', spia: '#ffd36b',
  jar: '#3f7fa8', jarHi: '#b6dcf2',
  stone: '#c9cdd2', stoneLo: '#9aa1a9', soil: '#4a3323', steam: '#ffffff', gravel: '#e8ecf0',
  acqua: ['#3f86c0', '#7cc4ef', '#e3f4ff'],
  verde: ['#1f4a3a', '#2a6048', '#3a7a56', '#5a9a6a'], fiore: '#c8363a',
  vasi: ['#f6f1e8', '#c8363a', '#4f6b4a', '#a97a45', '#3f7fa8', '#d9ad72'],
  faldoni: ['#c8363a', '#4f6b4a', '#e8c48c', '#f6f1e8', '#3f7fa8', '#7e1f25'],
  pingpong: '#4f6b4a', campo: '#c8363a',
};

// Il salone: lastre d'ardesia grandi, a giunti sfalsati, con un filo di riflesso freddo.
// Le stanze di sotto: assi larghe di larice.
function pavimento(g, R) {
  assi(g, R, 0, R.MEZZO, 10, ['#c79560', '#bb8a56', '#cf9e69', '#b5834f'], '#7a5432', 'rgba(90,50,20,0.18)', 'larice');
  const tinte = ['#5a626d', '#535b66', '#606874', '#4d5560', '#575f6a'];
  rett(g, 0, R.MEZZO, R.W, R.H - R.MEZZO, '#3a4048');
  for (let y = R.MEZZO, j = 0; y < R.H; y += 18, j++) {
    for (let x = -(j % 2) * 18, i = 0; x < R.W; x += 36, i++) {
      g.fillStyle = tinte[Math.floor(rnd('ardesia', i, j) * tinte.length)];
      g.beginPath();
      g.roundRect(x + 0.4, y + 0.4, 35.2, 17.2, 0.8);
      g.fill();
      // la sfaldatura dell'ardesia: due righe chiare di sbieco
      g.strokeStyle = 'rgba(200,215,230,0.10)';
      g.lineWidth = 0.4;
      for (let k = 0; k < 2; k++) {
        const fy = y + 3 + rnd('sf', i, j, k) * 12;
        g.beginPath();
        g.moveTo(x + 2 + rnd('sx', i, j, k) * 10, fy);
        g.lineTo(x + 14 + rnd('sx2', i, j, k) * 18, fy + (rnd('sd', i, j, k) - 0.5) * 3);
        g.stroke();
      }
      rett(g, x + 1.2, y + 1, 33.6, 0.45, 'rgba(225,238,250,0.16)');
    }
  }
  soglia(g, R, C.vuoto, '#eef2f6', '#c9d2dc');
}

/** Il soppalco: tavole di larice e il plaid a quadri rossi e crema sotto le scrivanie. */
function soppalco(g, P) {
  assi(g, { W: P.x1 + 40 }, P.y0, P.y1, 8, ['#d4a46e', '#c99a63', '#dcae78', '#c3925c'], '#8a6038', 'rgba(90,50,20,0.15)', 'sopra');
  tappeto(g, P, ['#7e1f25', '#f6f1e8', '#e9dcc6'], (x0, y0, x1, y1) => {
    // il quadro scozzese: bande rosse larghe nei due versi, e un filo verde loden
    for (let x = x0; x < x1; x += 12) rett(g, x, y0, 5, y1 - y0, 'rgba(200,54,58,0.55)');
    for (let y = y0; y < y1; y += 12) rett(g, x0, y, x1 - x0, 5, 'rgba(200,54,58,0.55)');
    for (let x = x0 + 8.5; x < x1; x += 12) rett(g, x, y0, 0.8, y1 - y0, 'rgba(79,107,74,0.7)');
    for (let y = y0 + 8.5; y < y1; y += 12) rett(g, x0, y, x1 - x0, 0.8, 'rgba(79,107,74,0.7)');
  });
}

/* ---- le montagne dalla vetrata ----
 * In metri dal pavimento, la x dalla linea di mezzo (vivo.js, `misure`). Fermi: il
 * cielo, le cime, il bosco, il paese. Si muove il resto: la neve, la funivia, gli
 * sciatori, il fumo, gli abeti davanti, gli uccelli. */
const CIELO = ['#3f7fc8', '#8fc0ea', '#e6f2fa'];
const NEVE = '#fbfdff';
const OMBRA = '#b9cfe6';
const ABETE = ['#1c3f35', '#24503f', '#2f634b'];

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cimaV, Xv, metri } = misure(w, h, info, 3.6);

  /** Un abete a tre palchi, con la neve sui rami: `sw` lo piega appena. */
  const abete = (c, x, y, a, col, sw = 0) => {
    rett(c, x - a * 0.04, y, a * 0.08, a * 0.18, '#4a3224');
    for (let k = 0; k < 3; k++) {
      const yb = y + a * (0.15 + k * 0.25);
      const l = a * (0.34 - k * 0.09);
      const top = yb + a * 0.38;
      const dx = sw * (k + 1) * 0.02;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x - l, yb);
      c.lineTo(x + dx, top);
      c.lineTo(x + l, yb);
      c.fill();
      // la neve sul palco: una mezzaluna in cima
      c.fillStyle = NEVE;
      c.beginPath();
      c.moveTo(x - l * 0.45 + dx * 0.5, yb + a * 0.2);
      c.lineTo(x + dx, top);
      c.lineTo(x + l * 0.45 + dx * 0.5, yb + a * 0.2);
      c.quadraticCurveTo(x + dx * 0.6, yb + a * 0.27, x - l * 0.45 + dx * 0.5, yb + a * 0.2);
      c.fill();
    }
  };

  const dietro = (c) => {
    const cielo = c.createLinearGradient(0, Math.max(alto, 5), 0, 2);
    cielo.addColorStop(0, CIELO[0]);
    cielo.addColorStop(0.55, CIELO[1]);
    cielo.addColorStop(1, CIELO[2]);
    c.fillStyle = cielo;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    // Le cime: triangoli storti, la faccia in ombra azzurra a destra della cresta, le rocce scure.
    const cima = (cx, larga, alta, base, chiaro, scuro) => {
      const px = cx + larga * 0.08;
      c.fillStyle = chiaro;
      c.beginPath();
      c.moveTo(cx - larga / 2, base);
      c.lineTo(cx - larga * 0.2, base + alta * 0.62);
      c.lineTo(cx - larga * 0.08, base + alta * 0.7);
      c.lineTo(px, base + alta);
      c.lineTo(cx + larga * 0.22, base + alta * 0.58);
      c.lineTo(cx + larga / 2, base);
      c.fill();
      c.fillStyle = scuro;
      c.beginPath();
      c.moveTo(px, base + alta);
      c.lineTo(cx + larga * 0.22, base + alta * 0.58);
      c.lineTo(cx + larga / 2, base);
      c.lineTo(cx + larga * 0.05, base);
      c.lineTo(cx + larga * 0.12, base + alta * 0.45);
      c.fill();
      c.fillStyle = 'rgba(70,90,120,0.35)';
      for (let k = 0; k < 3; k++) {
        const ry = base + alta * (0.3 + k * 0.15);
        c.beginPath();
        c.moveTo(px - larga * (0.05 + k * 0.05), ry);
        c.lineTo(px - larga * (0.02 + k * 0.04), ry + alta * 0.06);
        c.lineTo(px - larga * (0.1 + k * 0.04), ry - alta * 0.02);
        c.fill();
      }
    };
    fila('cime', -X - 4, X + 4, 3.2, 2.5, (x, i) => cima(x, 3.4 + rnd('cl', i) * 2.6, 0.75 + rnd('ca', i) * 0.55, 2.1, '#eef4fa', '#c4d6ea'));
    cima(-0.4, 5.2, 1.15, 2.1, NEVE, OMBRA);
    cima(4.6, 4.2, 0.95, 2.1, NEVE, OMBRA);
    cima(-5.6, 4.6, 1.0, 2.1, NEVE, OMBRA);
    // Le spalle piu' vicine, bianche, e il bosco che le veste.
    cresta(c, -X - 1, X + 1, 0, 2.2, 0.22, 0.7, 1.2, '#e4eef7');
    fila('bosco', -X - 1, X + 1, 0.13, 0.12, (x, i) => {
      const y = 1.95 + 0.18 * Math.sin(x * 0.7 + 1.2) + rnd('by', i) * 0.12;
      if (Math.abs(x + 1.8) < 0.9) return; // la pista
      abete(c, x, y, 0.32 + rnd('ba', i) * 0.15, ABETE[i % 3]);
    });
    cresta(c, -X - 1, X + 1, 0, 1.9, 0.1, 0.9, 0.3, NEVE);
    // La pista, un nastro bianco che scende fra gli abeti a sinistra.
    c.fillStyle = NEVE;
    c.beginPath();
    c.moveTo(-2.5, 1.85);
    c.quadraticCurveTo(-1.6, 2.1, -1.4, 2.55);
    c.lineTo(-2.2, 2.55);
    c.quadraticCurveTo(-2.4, 2.1, -3.3, 1.85);
    c.fill();
    // Il paese: chalet coi tetti bianchi e il campanile, sulla neve a meta' costa.
    fila('chalet', 0.8, 4.5, 0.55, 0.4, (x, i) => {
      const y = 1.86 + rnd('chy', i) * 0.06;
      const s = 1.2 + rnd('chs', i) * 0.5;
      rett(c, x - 0.16 * s, y, 0.32 * s, 0.2 * s, i % 2 ? '#8a5a36' : '#a06a3e');
      for (let k = 0; k < 2; k++) rett(c, x - 0.1 * s + k * 0.12 * s, y + 0.07 * s, 0.06 * s, 0.06 * s, '#ffd98a');
      c.fillStyle = NEVE;
      c.beginPath();
      c.moveTo(x - 0.22 * s, y + 0.19 * s);
      c.lineTo(x, y + 0.34 * s);
      c.lineTo(x + 0.22 * s, y + 0.19 * s);
      c.fill();
    });
    rett(c, 2.6, 1.86, 0.14, 0.62, '#e8dcc6');
    rett(c, 2.62, 2.3, 0.1, 0.08, '#5a4632');
    c.fillStyle = '#b8343a';
    c.beginPath();
    c.moveTo(2.58, 2.48);
    c.lineTo(2.67, 2.72);
    c.lineTo(2.76, 2.48);
    c.fill();
  };

  const funiE = [-X - 1, 1.9];
  const funiF = [X + 1, 3.55];
  const sullaFune = (u) => [funiE[0] + (funiF[0] - funiE[0]) * u, funiE[1] + (funiF[1] - funiE[1]) * u - Math.sin(u * Math.PI) * 0.18];

  const mobile = (c, t) => {
    // Il fumo dei camini: sbuffi che salgono, crescono e svaniscono.
    for (const [cx, cy] of [
      [1.0, 2.08],
      [2.0, 2.1],
      [3.4, 2.06],
    ]) {
      for (let k = 0; k < 5; k++) {
        const u = (t * 0.18 + k / 5 + cx) % 1;
        c.globalAlpha = 0.55 * (1 - u);
        disco(c, cx + u * 0.3 + Math.sin(t + k) * 0.03, cy + u * 0.6, 0.04 + u * 0.09, '#f3f6fa');
      }
    }
    c.globalAlpha = 1;
    // Gli sciatori: tre puntini colorati che scendono la pista a serpentina.
    for (let i = 0; i < 3; i++) {
      const u = (t * 0.05 + i / 3) % 1;
      const y = 2.5 - u * 0.62;
      const x = -1.75 - u * 0.95 + Math.sin(u * 22 + i) * 0.16 * (0.4 + u);
      rett(c, x - 0.02, y, 0.04, 0.07, ['#c8363a', '#3f7fc8', '#f0b030'][i]);
      disco(c, x, y + 0.085, 0.018, '#2a2320');
      c.strokeStyle = '#2a2320';
      c.lineWidth = 0.008;
      c.beginPath();
      c.moveTo(x - 0.05, y - 0.005);
      c.lineTo(x + 0.05, y + 0.005);
      c.stroke();
    }
    // La funivia: la fune da sinistra in basso a destra in alto, e le cabine rosse che la percorrono.
    c.strokeStyle = '#3a3238';
    c.lineWidth = 0.012;
    c.beginPath();
    for (let u = 0; u <= 1.001; u += 0.02) c.lineTo(...sullaFune(u));
    c.stroke();
    for (let k = 0; k < 4; k++) {
      const u = (t * 0.012 + k / 4) % 1;
      const [fx, fy] = sullaFune(u);
      const dondola = Math.sin(t * 1.4 + k) * 0.02;
      c.strokeStyle = '#3a3238';
      c.beginPath();
      c.moveTo(fx, fy);
      c.lineTo(fx + dondola, fy - 0.12);
      c.stroke();
      c.fillStyle = '#c8363a';
      c.beginPath();
      c.roundRect(fx + dondola - 0.1, fy - 0.27, 0.2, 0.16, 0.03);
      c.fill();
      rett(c, fx + dondola - 0.075, fy - 0.17, 0.15, 0.04, '#e3f1f8');
    }
    // Gli abeti davanti, ai lati, che il vento scuote.
    fila('davanti', -X - 0.5, X + 0.5, 1.0, 0.9, (x, i) => {
      if (Math.abs(x) < 1.6) return;
      abete(c, x, 0.9 + rnd('dy', i) * 0.15, 1.3 + rnd('da', i) * 0.9, ABETE[(i + 1) % 3], Math.sin(t * 0.8 + x) * 0.6);
    });
    // Le gracchie: due che girano larghe sopra la cima.
    for (let i = 0; i < 2; i++) {
      const a = t * (0.15 + i * 0.04) + i * 2.6;
      uccello(c, -0.2 + Math.cos(a) * (1 + i * 0.5), 3.4 + Math.sin(a * 1.4) * 0.2, 0.9, Math.sin(t * 5 + i * 2), '#2a2320');
    }
    // La neve: fiocchi che scendono ondeggiando, i piu' vicini piu' grandi e piu' svelti.
    const alt = Math.min(alto, 7) - z0;
    for (let i = 0; i < 160; i++) {
      const vicino = rnd('fv', i);
      const v = 0.12 + vicino * 0.25;
      const y = alto - ((t * v + rnd('fy', i) * alt) % alt);
      const x = -X + rnd('fx', i) * 2 * X + Math.sin(t * (0.5 + vicino) + i) * 0.12 + t * 0.03 * vicino;
      const xx = ((x + X) % (2 * X)) - X;
      c.globalAlpha = 0.55 + vicino * 0.45;
      disco(c, xx, y, 0.012 + vicino * 0.026, '#ffffff');
    }
    c.globalAlpha = 1;
    // Il campo di neve davanti, in basso, con le impronte di una lepre.
    cresta(c, -X - 1, X + 1, 0, 1.12, 0.05, 1.1, 0.4, NEVE);
    fila('orme', -X, X, 0.5, 0.6, (x, i) => ovale(c, x, 0.98 + rnd('oy', i) * 0.08, 0.025, 0.012, OMBRA));
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(255,255,255,0.16)', (i) => (i % 4 ? Math.min(3.95, cimaV - 0.2) : Math.min(2.95, cimaV - 0.5))), true);
    // La brina negli angoli in basso dei vetri.
    metri(c, () => {
      for (const v of info.vetri || []) {
        const cx = v / U - Xv;
        for (const s of [-1, 1]) {
          c.fillStyle = 'rgba(255,255,255,0.35)';
          c.beginPath();
          c.ellipse(cx + s * 0.7, z0, 0.35, 0.18, 0, 0, TAU);
          c.fill();
        }
      }
    }, true);
    grana(c, 'rgba(255,255,255,0.07)', 'rgba(40,60,90,0.04)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

const nuvole = (g, w, h, i) => nuvoleDue(g, w, h, i, ['#ffffff', '#cfe0f0']);

function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

export default {
  nome: 'inverno',
  C,
  schermi: {
    on: ['#7cc4ef', '#e3f4ff', '#3f86c0'],
    working: ['#e8553f', '#ffd9cf', '#b23424'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // Luce di neve: le ombre azzurrine, la chiave bianca e fredda da sinistra, bassa d'inverno.
  luci: {
    ambiente: ['#b3bccb', 1],
    chiave: ['#d4cbbb', 1, [-0.6, 0.35, 0.65]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
  nuvole,
};

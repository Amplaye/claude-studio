/* Claude Studio — l'ufficio in 3D, la pelle «Classico»: lo studio caldo.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * Uno studio di pregio, non una baita: muri verde salvia con le cornici color crema,
 * un parquet di noce nel salone e uno di rovere a spina di pesce sul soppalco, mobili
 * di rovere miele, pelle color cuoio sulle sedie, velluto smeraldo sul divano e
 * l'ottone sui dettagli — ringhiera, pomelli. La vetrata ha i montanti di bronzo
 * scuro, e fuori c'e' la campagna nel pomeriggio: colline che sfumano nella foschia,
 * cipressi, ville coi tetti di cotto, le vigne. E si muove: gli alberi al vento, il
 * fumo dei camini, una mongolfiera, gli uccelli, una macchinina sulla strada bianca.
 */
import { rnd, TAU } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, riflessi, sole, uccello } from './vivo.js';

const C = {
  // la stanza
  slab: '#3a2418', vuoto: '#17100f',
  wall: '#a3b18f', wallHi: '#efe4cc', wallLo: '#7f8f6c', infisso: '#3f342b',
  // Il soppalco: il rovere a spina di pesce lo dipinge `soppalco`; questi restano per chi non lo sa fare. La ringhiera e' d'ottone.
  soppalco: ['#d2ab76', '#c79f6a', '#9c774a'], ringhiera: '#c9a24e',
  // Il tessuto: velluto smeraldo sul divano, cuoio sulle sedie.
  divano: '#2f6553', divanoLo: '#1f4a3c', cartello: '#2f5547', vetro: '#dcefe8',
  // i mobili: rovere miele, che sul noce del pavimento si stacca
  wood: '#c98d52', woodTop: '#dca468', woodHi: '#f0c890', woodLo: '#9c6738', woodDk: '#5a3a24',
  chair: '#a35a32', chairLo: '#5e321e',
  leaf: '#6b4429', leafHi: '#86583a', leafLo: '#4b2e1c', porta: '#5a3a24', cabina: '#241a16', pomello: '#d8b25a',
  // il computer
  off: '#22201e', bezel: '#3e3a36', monLo: '#2c2926', ink: '#2e1c2c', tasti: '#efe6d6',
  // il bar, la fontanella, le piante
  cream: '#f3ecdd', steel: '#a9a49a', carta: '#f6f1e4', caffe: '#5a3520',
  mach: '#3e4a44', machHi: '#56645c', machLo: '#2a332e', spia: '#e8b04d',
  jar: '#3f7f8c', jarHi: '#9cd0d4',
  stone: '#c9bfae', stoneLo: '#a0957f', soil: '#4a3323', steam: '#ffffff', gravel: '#e9e2d2',
  acqua: ['#3f8fa0', '#6fc0c8', '#d6f0ee'],
  verde: ['#2e5e3a', '#3c7a47', '#4f9452', '#6cae66'], fiore: '#e0889a',
  vasi: ['#d9cdb5', '#2f4f5e', '#b45a3c', '#3f6b5a', '#7a5a40', '#c9a24e'],
  faldoni: ['#8c3b2e', '#2f5d6e', '#c9a24e', '#efe6d2', '#4f6f4a', '#6b4a6e'],
  pingpong: '#2f5547', campo: '#3f7a5a',
};

// ---- il pavimento: travertino nelle due stanze di sotto, noce nel salone
const F = {
  fuga: '#b9a888', lastre: ['#ebe0cb', '#e2d5bc', '#efe6d4', '#e6dac3'], vena: 'rgba(150,128,96,0.28)', luce: 'rgba(255,255,255,0.28)',
  assi: ['#6e432a', '#7a4b2f', '#633b25', '#84532f', '#6a4029', '#734730'],
  giunto: '#3a2214', fibra: 'rgba(40,20,10,0.22)', chiaro: 'rgba(255,214,160,0.09)', riflesso: 'rgba(255,220,170,0.16)',
  gravel: '#e9e2d2', gravelLo: '#c9bfa8',
};

function pavimento(g, R) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  // Le due stanze e il corridoio: lastre di travertino da ottanta centimetri, quattro
  // tinte, una vena storta su ognuna. Contate dalla linea di mezzo: allargando la
  // stanza se ne aggiungono ai lati, e la porta resta su una fuga.
  r(0, 0, R.W, R.MEZZO, F.fuga);
  const lato = 24;
  for (let y = 16, j = 0; y < R.MEZZO; y += lato, j++) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / lato) * lato, i = 0; x < R.W; x += lato, i++) {
      const hh = Math.min(lato, R.MEZZO - y);
      g.fillStyle = F.lastre[(i & 1) + 2 * (j & 1)];
      g.beginPath();
      g.roundRect(x + 0.35, y + 0.35, lato - 0.7, hh - 0.7, 0.8);
      g.fill();
      g.strokeStyle = F.vena;
      g.lineWidth = 0.3;
      g.beginPath();
      const a = rnd('va', i, j);
      g.moveTo(x + 2, y + 4 + a * 14);
      g.bezierCurveTo(x + 8, y + rnd('vb', i, j) * hh, x + 15, y + rnd('vc', i, j) * hh, x + lato - 2, y + 3 + rnd('vd', i, j) * (hh - 6));
      g.stroke();
      r(x + 1.2, y + 1.1, lato - 2.4, 0.5, F.luce);
    }
  }
  // Il salone: noce a doghe lunghe, tagliate dove capita. Su ogni doga una tinta sua,
  // la fibra a righe lunghe e un po' mosse, un nodo ogni tanto, e la testa piu' chiara.
  for (let y = R.MEZZO, j = 0; y < R.H; y += 8, j++) {
    for (let x = -rnd('testa', j) * 40, i = 0; x < R.W; i++) {
      const w = 30 + rnd('asse', j, i) * 34;
      r(x, y, w + 0.5, 8, F.assi[Math.floor(rnd('tinta', j, i) * F.assi.length)]);
      r(x, y, w * 0.35, 8, F.chiaro);
      g.strokeStyle = F.fibra;
      g.lineWidth = 0.22;
      for (let k = 0; k < 4; k++) {
        const fy = y + 1.2 + k * 1.7 + rnd('fy', j, i, k) * 0.8;
        g.beginPath();
        g.moveTo(x + 1, fy);
        g.bezierCurveTo(x + w * 0.3, fy + (rnd('f1', j, i, k) - 0.5) * 1.6, x + w * 0.7, fy + (rnd('f2', j, i, k) - 0.5) * 1.6, x + w - 1, fy);
        g.stroke();
      }
      if (rnd('nodo', j, i) < 0.2) {
        g.fillStyle = 'rgba(40,20,10,0.3)';
        g.beginPath();
        g.ellipse(x + 6 + rnd('nx', j, i) * (w - 12), y + 2.5 + rnd('ny', j, i) * 3, 1.6, 0.7, 0, 0, TAU);
        g.fill();
      }
      r(x, y, 0.45, 8, F.giunto);
      x += w;
    }
    r(0, y, R.W, 0.5, F.giunto);
    r(0, y + 0.5, R.W, 0.35, F.riflesso);
  }
  r(R.VANO[0], 8, R.VANO[1], 8, C.vuoto);
  for (const q of R.ghiaia) {
    g.fillStyle = F.gravel;
    g.beginPath();
    g.arc(q.x, q.y, q.r, 0, TAU);
    g.fill();
    for (let i = 0; i < 70; i++) {
      const a = rnd('ga', i) * TAU;
      const d = Math.sqrt(rnd('gr', i)) * (q.r - 1);
      r(q.x + Math.cos(a) * d - 0.4, q.y + Math.sin(a) * d - 0.4, 0.8, 0.8, F.gravelLo);
    }
  }
}

/** Il soppalco: rovere a spina di pesce — colonne di listelli inclinati, una in su e una in giu'. */
function soppalco(g, P) {
  const tinte = ['#d6b07c', '#cda673', '#dcb886', '#c59c68', '#d1a974'];
  const col = 7;
  const passo = 4.2;
  g.fillStyle = '#9c774a';
  g.fillRect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);
  for (let x = P.x0 - 2 * col, i = 0; x < P.x1; x += col, i++) {
    const v = i % 2 ? 1 : -1;
    for (let y = P.y0 - 2 * col, j = 0; y < P.y1 + col; y += passo, j++) {
      g.fillStyle = tinte[Math.floor(rnd('spina', i, j) * tinte.length)];
      g.beginPath();
      g.moveTo(x + 0.25, y + 0.25);
      g.lineTo(x + col - 0.25, y + v * col + 0.25);
      g.lineTo(x + col - 0.25, y + v * col + passo - 0.25);
      g.lineTo(x + 0.25, y + passo - 0.25);
      g.fill();
      g.fillStyle = 'rgba(255,240,210,0.25)';
      g.fillRect(x + 1, y + (v > 0 ? 1.2 : 0.6) + (v * col) / 2, col - 2, 0.3);
    }
  }
}

/* ---- la campagna dalla vetrata ----
 *
 * Il muro di fondo e' una vetrata intera, e in una scheda alta sale di parecchi
 * metri: quindi la campagna non si dipinge in parti dell'altezza del muro ma in METRI
 * dal pavimento (vivo.js, `misure`). L'orizzonte sta sempre a meno di tre metri,
 * tutto quello che la vetrata guadagna in altezza e' cielo, e la x si conta dalla
 * linea di mezzo: allargando la scheda il paese si scopre ai due lati, non si rimescola.
 *
 * Fermi: il cielo e i monti nella foschia. Si muove tutto il resto, dal sole in giu'
 * (vivo.js), che le colline davanti coprono gli alberi di quelle dietro.
 */
const CIELO = ['#5d9fd3', '#a9d0e6', '#f4e2c0'];
const MURI = ['#f3e6cc', '#ead6b2', '#f7efdf', '#e3c9a0'];
const TETTI = ['#c0573a', '#a9483a', '#cc6a43', '#9a4632'];
const COLLI = [
  ['#b7c8a2', '#cbdab4'],
  ['#9db97f', '#b6cf96'],
  ['#82a564', '#9dbd7c'],
  ['#678f4f', '#82aa66'],
  ['#517a40', '#6c955a'],
];
const LONTANO = -40;

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cima, Xv, cimaV, metri } = misure(w, h, info, 3.7);
  const astro = [-0.42 * Math.min(X, 6.2), cima - Math.min(1, Math.max(0.4, (cima - 3.13) * 0.6))];
  const onda = (x, base, amp, fr, ph) => base + amp * Math.sin(x * fr + ph) + amp * 0.45 * Math.sin(x * fr * 2.3 + ph * 1.7);
  const fila = (seme, passo, gioco, fn) => {
    for (let x = LONTANO, i = 0; x < X + 1; x += passo + rnd(seme, i) * gioco, i++) if (x > -X - 1) fn(x, i);
  };

  const dietro = (c) => {
    const cielo = c.createLinearGradient(0, Math.max(alto, 5), 0, 2.4);
    cielo.addColorStop(0, CIELO[0]);
    cielo.addColorStop(0.62, CIELO[1]);
    cielo.addColorStop(1, CIELO[2]);
    c.fillStyle = cielo;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    // I monti in fondo, due file nella foschia color lavanda.
    for (const [col, base, a, f, p] of [
      ['#b9c3d8', 2.86, 0.5, 0.33, 0.4],
      ['#a7b7c9', 2.7, 0.36, 0.47, 0.8],
    ]) {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-X, 0);
      for (let x = -X; x <= X + 0.1; x += 0.1) c.lineTo(x, base + a * Math.abs(Math.sin(x * f + p)) + 0.12 * Math.sin(x * 1.9 + p));
      c.lineTo(X, 0);
      c.fill();
    }
    // La foschia sull'orizzonte.
    const fo = c.createLinearGradient(0, 3.0, 0, 2.5);
    fo.addColorStop(0, 'rgba(244,226,192,0)');
    fo.addColorStop(1, 'rgba(244,226,192,0.55)');
    c.fillStyle = fo;
    c.fillRect(-X, 2.5, 2 * X, 0.5);
  };

  const mobile = (c, t) => {
    const vento = (x, k = 1) => Math.sin(t * 1.4 + x * 1.7) * 0.6 + Math.sin(t * 2.3 + x * 0.9) * 0.4 * k;
    sole(c, astro[0], astro[1], t, ['rgba(255,240,200,0.9)', 'rgba(255,240,196,0.55)', '#fff6da']);
    // La mongolfiera: attraversa il cielo in tre minuti e mezzo, e dondola.
    const giro = 210;
    const mx = -X - 1 + (((t / giro) % 1) + 1) % 1 * (2 * X + 2);
    const my = Math.min(cima - 0.9, 3.75) + Math.sin(t * 0.5) * 0.06;
    c.strokeStyle = '#6b4a30';
    c.lineWidth = 0.008;
    for (const dx of [-0.05, 0.05]) {
      c.beginPath();
      c.moveTo(mx + dx * 1.8, my - 0.1);
      c.lineTo(mx + dx, my - 0.26);
      c.stroke();
    }
    c.fillStyle = '#8a5a34';
    c.fillRect(mx - 0.045, my - 0.33, 0.09, 0.07);
    for (const [col, sx] of [
      ['#c9503a', 1],
      ['#f3e6cc', 0.62],
      ['#c9a24e', 0.26],
    ]) ovale(c, mx, my + 0.08, 0.2 * sx, 0.24, col);
    c.fillStyle = 'rgba(80,30,20,0.18)';
    c.beginPath();
    c.ellipse(mx + 0.07, my + 0.08, 0.13, 0.24, 0, -Math.PI / 2, Math.PI / 2);
    c.fill();
    // Gli uccelli: uno stormo di cinque che attraversa piano, ognuno col suo battito.
    const sx = ((t * 0.18) % (2 * X + 4)) - X - 2;
    for (let i = 0; i < 5; i++) {
      const bx = sx - i * 0.22 - (i % 2) * 0.1;
      const by = 3.35 + (i % 2) * 0.12 - Math.abs(i - 2) * 0.06 + Math.sin(t * 0.7 + i) * 0.03;
      uccello(c, bx, by, 0.8, Math.sin(t * 7 + i * 1.3), '#4b4a58');
    }

    const albero = (x, y, r, col, hi, k) => {
      const s = vento(x) * r * 0.08 * k;
      c.fillStyle = '#6b4a2e';
      c.fillRect(x - r * 0.1, y, r * 0.2, r * 1.15);
      disco(c, x - r * 0.45 + s * 0.6, y + r * 1.25, r * 0.6, col);
      disco(c, x + r * 0.45 + s * 0.6, y + r * 1.25, r * 0.6, col);
      disco(c, x + s, y + r * 1.75, r * 0.72, col);
      disco(c, x - r * 0.22 + s, y + r * 1.98, r * 0.33, hi);
    };
    const cipresso = (x, y, a) => {
      const s = vento(x, 1.5) * a * 0.035;
      for (const [col, dx, rx, sc] of [
        ['#2b4f33', 0, 0.13, 1],
        ['#3f7445', -0.035, 0.05, 0.72],
      ]) {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(x + dx * a - rx * a, y + a * 0.25);
        c.quadraticCurveTo(x + dx * a - rx * a, y + a * sc * 0.75, x + dx * a + s, y + a * sc * 0.98 + (1 - sc) * a * 0.15);
        c.quadraticCurveTo(x + dx * a + rx * a, y + a * sc * 0.75, x + dx * a + rx * a, y + a * 0.25);
        c.quadraticCurveTo(x + dx * a, y - a * 0.02, x + dx * a - rx * a, y + a * 0.25);
        c.fill();
      }
    };
    const casa = (x, y, cw, ch, i, fumo) => {
      const th = cw * 0.4;
      c.fillStyle = MURI[i % 4];
      c.fillRect(x - cw / 2, y, cw, ch);
      c.fillStyle = 'rgba(90,60,50,0.16)';
      c.fillRect(x + cw * 0.22, y, cw * 0.28, ch);
      const cx = x + cw * 0.22;
      c.fillStyle = '#9a8c78';
      c.fillRect(cx - cw * 0.05, y + ch + th * 0.25, cw * 0.11, th * 0.72);
      if (fumo) {
        // Il fumo del camino: tre sbuffi che salgono e si sciolgono.
        for (let k = 0; k < 3; k++) {
          const f = (t * 0.25 + k / 3 + rnd('fumo', i)) % 1;
          c.globalAlpha = 0.5 * (1 - f);
          disco(c, cx + f * 0.18 + Math.sin(t + k) * 0.02, y + ch + th + f * 0.55, 0.03 + f * 0.07, '#f4f0ea');
        }
        c.globalAlpha = 1;
      }
      c.fillStyle = TETTI[i % 4];
      c.beginPath();
      c.moveTo(x - cw * 0.6, y + ch);
      c.lineTo(x, y + ch + th);
      c.lineTo(x + cw * 0.6, y + ch);
      c.fill();
      c.fillStyle = 'rgba(255,230,200,0.35)';
      c.fillRect(x - cw * 0.6, y + ch - 0.008, cw * 1.2, 0.016);
      c.fillStyle = '#5f7f8f';
      for (let f = 0; f < (cw > 0.5 ? 3 : 2); f++) c.fillRect(x - cw * 0.36 + f * cw * 0.27, y + ch * 0.48, cw * 0.12, ch * 0.28);
      c.fillStyle = '#6b4a30';
      c.fillRect(x - cw * 0.07, y, cw * 0.14, ch * 0.36);
    };
    const colle = ([col, cresta], base, amp, fr, ph) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-X, 0);
      for (let x = -X; x <= X + 0.05; x += 0.05) c.lineTo(x, onda(x, base, amp, fr, ph));
      c.lineTo(X, 0);
      c.fill();
      c.strokeStyle = cresta;
      c.lineWidth = 0.03;
      c.beginPath();
      for (let x = -X; x <= X + 0.05; x += 0.05) c.lineTo(x, onda(x, base, amp, fr, ph) - 0.016);
      c.stroke();
    };

    colle(COLLI[0], 2.6, 0.17, 0.5, 1.0);
    fila('macchia', 0.21, 0, (x, i) => {
      const r = 0.06 + 0.05 * rnd('mr', i);
      if (rnd('mc', i) < 0.55) disco(c, x + vento(x) * 0.004, onda(x, 2.6, 0.17, 0.5, 1.0) + r * 0.5, r, '#90ad78');
    });
    colle(COLLI[1], 2.3, 0.16, 0.78, 2.4);
    fila('terza', 0.5, 0.9, (x, i) => {
      const y = onda(x, 2.3, 0.16, 0.78, 2.4) - 0.05;
      if (i % 3 === 0) casa(x, y - 0.04, 0.3, 0.2, i + 1, false);
      else if (i % 3 === 1) cipresso(x, y - 0.02, 0.42 + rnd('tc', i) * 0.2);
      else albero(x, y - 0.05, 0.11 + rnd('ta', i) * 0.05, '#5d8f4c', '#7fae66', 0.5);
    });
    colle(COLLI[2], 1.95, 0.13, 0.62, 0.3);
    // Le vigne: filari pettinati sulla collina di mezzo, verde scuro sul verde.
    c.lineWidth = 0.024;
    for (let v = LONTANO + 0.4; v < X; v += 3.3) {
      if (v < -X - 2) continue;
      for (let j = 0; j < 6; j++) {
        c.strokeStyle = j % 2 ? 'rgba(70,110,50,0.55)' : 'rgba(190,215,140,0.5)';
        c.beginPath();
        for (let s = 0; s <= 1.3; s += 0.1) c.lineTo(v + s + j * 0.05, onda(v + s, 1.95, 0.13, 0.62, 0.3) - 0.09 - j * 0.06 - s * 0.05);
        c.stroke();
      }
    }
    fila('seconda', 0.75, 0.8, (x, i) => {
      const y = onda(x, 1.95, 0.13, 0.62, 0.3) - 0.07;
      if (i % 4 === 1) albero(x, y - 0.1, 0.16 + rnd('sa', i) * 0.06, '#4f8442', '#73a55e', 0.8);
      else if (i % 4 === 3) cipresso(x, y - 0.06, 0.6 + rnd('sc', i) * 0.2);
      else casa(x, y - 0.08, 0.42 + rnd('sw', i) * 0.14, 0.3 + rnd('sh', i) * 0.1, i, i % 4 === 0);
    });
    colle(COLLI[3], 1.5, 0.09, 0.5, 4.0);
    // La strada bianca sulla collina davanti, e la macchinina che ci corre sopra.
    const strada = (x) => onda(x, 1.5, 0.09, 0.5, 4.0) - 0.2 + 0.05 * Math.sin(x * 0.8);
    c.strokeStyle = '#efe3c8';
    c.lineWidth = 0.07;
    c.beginPath();
    for (let x = -X - 0.5; x <= X + 0.5; x += 0.08) c.lineTo(x, strada(x));
    c.stroke();
    const auto = (x, col, verso) => {
      const y = strada(x) - 0.02;
      const pend = Math.atan2(strada(x + 0.05) - strada(x - 0.05), 0.1);
      c.save();
      c.translate(x, y);
      c.rotate(pend);
      c.scale(verso, 1);
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(-0.11, 0.03, 0.22, 0.06, 0.025);
      c.roundRect(-0.06, 0.07, 0.11, 0.06, 0.03);
      c.fill();
      c.fillStyle = '#cfe4ee';
      c.fillRect(-0.04, 0.09, 0.07, 0.03);
      disco(c, -0.06, 0.03, 0.025, '#2e2a28');
      disco(c, 0.065, 0.03, 0.025, '#2e2a28');
      c.restore();
    };
    const L = 2 * X + 2;
    auto(-X - 1 + ((t * 0.32) % L), '#b4412f', 1);
    auto(X + 1 - ((t * 0.24 + L / 2) % L), '#e8d9b0', -1);
    fila('prima', 0.85, 0.75, (x, i) => {
      const y = onda(x, 1.5, 0.09, 0.5, 4.0) - 0.1;
      if (i % 5 === 2) albero(x, y - 0.25, 0.26 + rnd('pa', i) * 0.08, '#3c6b39', '#5c8f50', 1);
      else if (i % 5 === 4) {
        cipresso(x - 0.12, y - 0.2, 0.85);
        cipresso(x + 0.14, y - 0.22, 0.7);
      } else casa(x, y - 0.26, 0.6 + rnd('pw', i) * 0.2, 0.42 + rnd('ph', i) * 0.14, i + 2, i % 5 === 0);
    });
    colle(COLLI[4], 1.0, 0.05, 0.9, 2.0);
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(255,255,255,0.15)', (i) => (i % 4 ? Math.min(3.95, cimaV - 0.2) : Math.min(2.95, cimaV - 0.5))), true);
    grana(c, 'rgba(255,255,255,0.07)', 'rgba(70,50,40,0.045)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

/* Una striscia di cielo con le sue due nuvole: tre gobbe e mezza su una base dritta,
   e sotto la loro ombra azzurra. Il motore la ripete di fianco e la fa scorrere. */
const NUVOLA = ['#ffffff', '#cfdfec'];
function nuvole(g, w, h, i) {
  g.save();
  g.scale(w / 512, h / 128);
  const una = (cx, cy, s) => {
    for (const [c, dy] of [
      [NUVOLA[1], 6 * s],
      [NUVOLA[0], 0],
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
  };
  una(120 + rnd('nu', i, 0) * 40, 62 + rnd('nu', i, 1) * 20, 1.25 + rnd('nu', i, 2) * 0.4);
  una(370 + rnd('nu', i, 3) * 50, 52 + rnd('nu', i, 4) * 36, 0.8 + rnd('nu', i, 5) * 0.35);
  g.restore();
}

/** Dietro la stanza: non si vede mai — la stanza riempie la scheda — se non nel fotogramma in cui la scheda cambia misura. Il colore dei muri, cosi' non lampeggia. */
function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

export default {
  nome: 'classico',
  C,
  schermi: {
    on: ['#8fae7a', '#e2eccf', '#4f6f44'],
    working: ['#e8a04d', '#fbe2bd', '#b86a2a'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // Due luci, a tinte piatte. L'ambiente e' il colore di ogni ombra: un grigio caldo
  // appena rosato, che sul salvia e sul noce non sporca. La chiave, da sinistra e da
  // dietro chi guarda, ci aggiunge quello che manca per arrivare a un bianco caldo.
  luci: {
    ambiente: ['#b9aeb0', 1],
    chiave: ['#cfc4a8', 1, [-0.6, 0.3, 0.75]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
  nuvole,
  // La vetrata si muove a ogni fotogramma (vivo.js).
};

/* Claude Studio — l'ufficio in 3D, la pelle «Bali»: il resort.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * Una villa sul mare, non una gelateria: muri color sabbia calda con le cornici di
 * calce, il teak scuro a doghe larghe nel salone, cementine bianche e turchesi nelle
 * stanze di sotto, pietra chiara sul soppalco, mobili di teak miele, sedie turchese come
 * la laguna e il divano verde palma. Gli infissi sono di teak. Fuori dalla vetrata il
 * mare dei tropici nel pomeriggio, e si muove: le onde, i luccichii sulla scia del
 * sole, la risacca sulla battigia, le palme al vento, una barca a vela e una piroga
 * che passano, i gabbiani.
 */
import { G, INK, rnd, TAU, U } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, riflessi, sole, uccello } from './vivo.js';

const C = {
  // la stanza
  slab: '#7d5a2e', vuoto: '#3d2a17',
  wall: '#ebcb9c', wallHi: '#fbf2df', wallLo: '#c99f6c', infisso: '#6e4526', ringhiera: '#f7f1e4',
  divano: '#2e8a57', divanoLo: '#1d6340', cartello: '#1d7f84', vetro: '#cdf1ef',
  // i mobili: teak miele, che sui tappeti chiari e sulla pietra si stacca
  wood: '#b07440', woodTop: '#c4884e', woodHi: '#e2ae72', woodLo: '#7e4f2a', woodDk: '#1f7c7c',
  chair: '#1ba3a6', chairLo: '#0d6467',
  leaf: '#8c5a30', leafHi: '#a8703f', leafLo: '#6a4322', porta: '#7a4a26', cabina: '#3a2614', pomello: '#e2c06a',
  // il computer
  off: '#2e2620', bezel: '#5a4632', monLo: '#3d2e20', ink: '#3d2a17', tasti: '#fffaf0',
  // il bar, la fontanella, le piante
  cream: '#fffaf0', steel: '#b4b8b2', carta: '#fffaf0',
  mach: '#3f5c58', machHi: '#56766f', machLo: '#2b403d', spia: '#ff8a65',
  jar: '#22b3c4', jarHi: '#a6e4f5',
  stone: '#e3dccb', stoneLo: '#b9ae95', soil: '#5a3d24', steam: '#ffffff',
  acqua: ['#1d8f95', '#3ec7c4', '#c9fbf6'],
  verde: ['#1f6b3e', '#2c8a4c', '#3fa85a', '#6cc66a'], fiore: '#ff7a8a',
  vasi: ['#f3ecdc', '#c8693c', '#1ba3a6', '#8c5a30', '#2e8a57', '#e2c06a'],
  faldoni: ['#1ba3a6', '#ff8a65', '#e2c06a', '#fffaf0', '#2e8a57', '#c8693c'],
  pingpong: '#1d7f84', campo: '#2e8a57',
};

// ---- il pavimento: cementine nelle due stanze di sotto, teak nel salone
const F = {
  fuga: '#d9d0bf', cemento: '#f5efe2', cerchio: '#8fcfca', cerchioLo: '#5fb5b0', petalo: '#bfe3dc', cuore: '#e8b878',
  doghe: ['#8a5530', '#945c34', '#7f4e2b', '#9c643a', '#865330'], giunto: '#5a3418', fibra: 'rgba(50,25,10,0.2)', chiaro: 'rgba(255,220,170,0.1)', riflesso: 'rgba(255,230,190,0.2)',
  ghiaia: '#f3ecdc', ghiaiaLo: '#d2c5a4',
};

function pavimento(g, R) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  // Le due stanze di sotto: cementine da ottanta centimetri, contate dalla linea di
  // mezzo. Su ognuna un quarto di cerchio turchese per angolo — quattro cementine
  // fanno un cerchio intero — e in mezzo un fiore a quattro petali.
  r(0, 0, R.W, R.MEZZO, F.fuga);
  const lato = 24;
  for (let y = 16; y < R.MEZZO; y += lato) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / lato) * lato; x < R.W; x += lato) {
      const hh = Math.min(lato, R.MEZZO - y);
      g.save();
      g.beginPath();
      g.rect(x + 0.3, y + 0.3, lato - 0.6, hh - 0.6);
      g.clip();
      r(x, y, lato, hh, F.cemento);
      for (const [cx, cy] of [
        [x, y],
        [x + lato, y],
        [x, y + lato],
        [x + lato, y + lato],
      ]) {
        for (const [rr, c] of [
          [6.5, F.cerchio],
          [5.4, F.cemento],
          [3.2, F.cerchioLo],
        ]) {
          g.fillStyle = c;
          g.beginPath();
          g.arc(cx, cy, rr, 0, TAU);
          g.fill();
        }
      }
      const [mx, my] = [x + lato / 2, y + lato / 2];
      for (let k = 0; k < 4; k++) {
        g.fillStyle = F.petalo;
        g.beginPath();
        g.ellipse(mx + Math.cos((k * TAU) / 4) * 3.2, my + Math.sin((k * TAU) / 4) * 3.2, 3.2, 1.6, (k * TAU) / 4, 0, TAU);
        g.fill();
      }
      g.fillStyle = F.cuore;
      g.beginPath();
      g.arc(mx, my, 1.3, 0, TAU);
      g.fill();
      g.restore();
    }
  }
  // Il salone: teak a doghe larghe trenta centimetri e lunghe, tagliate dove capita,
  // la fibra mossa e la testa piu' chiara.
  for (let y = R.MEZZO, j = 0; y < R.H; y += 9, j++) {
    for (let x = -rnd('testa', j) * 60, i = 0; x < R.W; i++) {
      const w = 40 + rnd('doga', j, i) * 34;
      r(x, y, w + 0.5, 9, F.doghe[Math.floor(rnd('tinta', j, i) * F.doghe.length)]);
      r(x, y, w * 0.3, 9, F.chiaro);
      g.strokeStyle = F.fibra;
      g.lineWidth = 0.22;
      for (let k = 0; k < 4; k++) {
        const fy = y + 1.3 + k * 2 + rnd('fy', j, i, k) * 0.8;
        g.beginPath();
        g.moveTo(x + 1, fy);
        g.bezierCurveTo(x + w * 0.3, fy + (rnd('f1', j, i, k) - 0.5) * 1.8, x + w * 0.7, fy + (rnd('f2', j, i, k) - 0.5) * 1.8, x + w - 1, fy);
        g.stroke();
      }
      r(x, y, 0.45, 9, F.giunto);
      x += w;
    }
    r(0, y, R.W, 0.5, F.giunto);
    r(0, y + 0.5, R.W, 0.35, F.riflesso);
  }
  r(R.VANO[0], 8, R.VANO[1], 8, C.vuoto);
  for (const q of R.ghiaia) {
    g.fillStyle = F.ghiaia;
    g.beginPath();
    g.arc(q.x, q.y, q.r, 0, TAU);
    g.fill();
    for (let i = 0; i < 70; i++) {
      const a = rnd('ga', i) * TAU;
      const d = Math.sqrt(rnd('gr', i)) * (q.r - 1);
      r(q.x + Math.cos(a) * d - 0.4, q.y + Math.sin(a) * d - 0.4, 0.8, 0.8, F.ghiaiaLo);
    }
  }
}

/* ---- il mare dalla vetrata ----
 *
 * Come la campagna della stanza classica, si dipinge in METRI dal pavimento e con la
 * x contata dalla linea di mezzo (vivo.js, `misure`): l'orizzonte sta sempre a due
 * metri e mezzo, tutto quello che la vetrata guadagna in altezza e' cielo, e
 * allargando la scheda la spiaggia si scopre ai lati senza rimescolarsi.
 *
 * Fermi: il cielo, il banco di nuvole, il vulcano e le isole. Si muove il resto,
 * dal sole in giu' (vivo.js): il mare a fasce, le onde, i luccichii, le barche, la
 * risacca, le palme, i gabbiani.
 */
const CIELO = ['#2a9fd6', '#8ad6ef', '#fdf0d4'];
const MARE = ['#0e7896', '#149db2', '#34c2c0', '#7fded2'];
const SABBIA = ['#f4e3bc', '#e2c995', '#cfae78'];
const FRONDA = ['#145a36', '#1d7445', '#2a9150', '#45ad5e'];
const ORIZZONTE = 2.5;
const LONTANO = -40;

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cima, Xv, cimaV, metri } = misure(w, h, info, 3.6);
  // Il sole sta appena a sinistra della porta, sul mare aperto, dove di palme non ce
  // ne sono: il suo riflesso scende libero fino a riva.
  const astro = [-1, cima - Math.min(1, Math.max(0.4, (cima - 3.13) * 0.6))];
  const fila = (seme, passo, gioco, fn) => {
    for (let x = LONTANO, i = 0; x < X + 2; x += passo + rnd(seme, i) * gioco, i++) if (x > -X - 2) fn(x, i);
  };

  const dietro = (c) => {
    const cielo = c.createLinearGradient(0, Math.max(alto, 5), 0, ORIZZONTE);
    cielo.addColorStop(0, CIELO[0]);
    cielo.addColorStop(0.6, CIELO[1]);
    cielo.addColorStop(1, CIELO[2]);
    c.fillStyle = cielo;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    const monte = (cx, larga, alta, col) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(cx - larga / 2, ORIZZONTE);
      c.quadraticCurveTo(cx - larga * 0.16, ORIZZONTE + alta * 0.5, cx - larga * 0.04, ORIZZONTE + alta);
      c.lineTo(cx + larga * 0.03, ORIZZONTE + alta * 0.96);
      c.quadraticCurveTo(cx + larga * 0.2, ORIZZONTE + alta * 0.4, cx + larga / 2, ORIZZONTE);
      c.fill();
    };
    // Il banco di nuvole sull'orizzonte: il mare, dipinto dopo, gli taglia la base.
    fila('banco', 1.5, 2.6, (x, i) => {
      for (const [dx, r] of [
        [-0.3, 0.16],
        [0, 0.26],
        [0.32, 0.19],
        [0.6, 0.12],
      ])
        disco(c, x + dx, ORIZZONTE + 0.02, r * (0.8 + rnd('br', i) * 0.6), '#fff8ec');
    });
    // Il vulcano nella foschia, la sua spalla, le coste verdi, un filo di nuvola a mezza costa.
    monte(1.7, 5.4, 1.08, '#94bcd2');
    monte(3.1, 3.2, 0.46, '#7fb0c8');
    monte(1.2, 3.6, 0.32, '#6fa79a');
    for (const [dx, rx] of [
      [-0.5, 0.5],
      [0.15, 0.62],
      [0.8, 0.36],
    ])
      ovale(c, 1.5 + dx, ORIZZONTE + 0.52, rx, 0.075, '#fff8ec');
    // Le isole: basse, verdi, con la loro striscia di sabbia e tre palme in cima.
    fila('isole', 7.5, 4, (x, i) => {
      const cx = x + 0.9;
      const rx = 1.1 + rnd('ir', i) * 0.7;
      for (const [dx, a] of [
        [-0.45, 0.26],
        [0.1, 0.34],
        [0.5, 0.22],
      ]) {
        const px = cx + dx * rx;
        const py = ORIZZONTE + 0.2 + a;
        c.strokeStyle = '#2f6e58';
        c.lineWidth = 0.018;
        c.beginPath();
        c.moveTo(px, ORIZZONTE + 0.14);
        c.lineTo(px + 0.03, py);
        c.stroke();
        for (let k = 0; k < 5; k++) ovale(c, px + 0.03 + Math.cos(0.4 + k * 0.58) * 0.07, py + Math.sin(0.4 + k * 0.58) * 0.035, 0.075, 0.022, '#2f7f5c');
      }
      c.fillStyle = '#3f9a72';
      c.beginPath();
      c.ellipse(cx, ORIZZONTE, rx, 0.3, 0, 0, Math.PI);
      c.fill();
      c.fillStyle = '#5bb487';
      c.beginPath();
      c.ellipse(cx - rx * 0.15, ORIZZONTE + 0.1, rx * 0.5, 0.15, 0, 0, Math.PI);
      c.fill();
      c.fillStyle = SABBIA[0];
      c.fillRect(cx - rx * 0.9, ORIZZONTE - 0.01, rx * 1.8, 0.035);
    });
  };

  const mobile = (c, t) => {
    sole(c, astro[0], astro[1], t, ['rgba(255,244,206,0.95)', 'rgba(255,244,196,0.6)', '#fff8dc']);
    /** Tutto quello che sta sotto una riga che ondeggia attorno a `y`, e che scorre con `v`. */
    const sotto = (y, col, amp = 0, fr = 1, ph = 0) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-X, 0);
      for (let x = -X; x <= X + 0.05; x += 0.05) c.lineTo(x, y + amp * Math.sin(x * fr + ph) + amp * 0.4 * Math.abs(Math.sin(x * fr * 2.9 + ph)));
      c.lineTo(X, 0);
      c.fill();
    };
    // Il mare: quattro fasce che schiariscono venendo a riva, coi bordi che respirano.
    c.fillStyle = MARE[0];
    c.fillRect(-X, 0, 2 * X, ORIZZONTE);
    sotto(2.22, MARE[1], 0.012, 2.2, 0.5 + t * 0.3);
    sotto(1.95, MARE[2], 0.02, 1.7, 2 - t * 0.25);
    sotto(1.7, MARE[3], 0.026, 1.3, 4 + t * 0.35);
    // La scia del sole: luccichii che si accendono e si spengono, piu' larghi verso riva.
    for (let i = 0; i < 26; i++) {
      const k = i / 25;
      const a = 0.5 + 0.5 * Math.sin(t * (2.2 + rnd('lt', i) * 2) + i * 1.7);
      const lw = (0.06 + k * 0.22) * (0.5 + a * 0.6);
      c.fillStyle = `rgba(255,251,226,${(0.35 + 0.6 * a).toFixed(2)})`;
      c.beginPath();
      c.roundRect(astro[0] + (rnd('lx', i) - 0.5) * (0.1 + k * 0.7) - lw / 2 + Math.sin(t * 0.8 + i) * 0.03, ORIZZONTE - 0.05 - k * 0.78, lw, 0.018 + k * 0.01, 0.01);
      c.fill();
    }
    // E qualche scintilla sparsa sul resto del mare, a quattro punte.
    fila('scintille', 0.7, 1.1, (x, i) => {
      const a = Math.sin(t * 1.7 + i * 2.3);
      if (a < 0.6) return;
      const y = 1.75 + rnd('sy', i) * 0.65;
      const s = (a - 0.6) * 0.12;
      c.fillStyle = '#ffffff';
      c.beginPath();
      for (let p = 0; p < 8; p++) c.lineTo(x + Math.cos((p * TAU) / 8) * (p % 2 ? s * 0.2 : s), y + Math.sin((p * TAU) / 8) * (p % 2 ? s * 0.2 : s * 0.6));
      c.fill();
    });
    // Le onde: archetti bianchi, piu' lunghi e piu' radi venendo avanti, che scorrono e si alzano.
    c.strokeStyle = 'rgba(255,255,255,0.8)';
    for (let j = 0; j < 7; j++) {
      const k = j / 6;
      const y = 2.42 - k * 0.68;
      c.lineWidth = 0.012 + 0.014 * k;
      const dx = ((t * (0.04 + 0.05 * k)) % 3) * (j % 2 ? 1 : -1);
      fila('onde' + j, 0.5 + k * 0.5, 1.2, (x, i) => {
        const l = (0.1 + 0.2 * k) * (0.7 + rnd('ol', j, i) * 0.6);
        const su = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.9 + j);
        c.globalAlpha = 0.35 + 0.65 * su;
        c.beginPath();
        c.moveTo(x + dx, y);
        c.quadraticCurveTo(x + dx + l / 2, y + (0.01 + 0.03 * k) * (0.4 + su), x + dx + l, y);
        c.stroke();
      });
    }
    c.globalAlpha = 1;
    // La barca a vela: attraversa in quattro minuti e dondola. La vela e' color corallo.
    const L = 2 * X + 2;
    const bx = -X - 1 + ((t * 0.06 + X + 0.25) % L);
    const by = 2.27 + Math.sin(t * 1.1) * 0.008;
    c.save();
    c.translate(bx, by);
    c.rotate(Math.sin(t * 1.1) * 0.04);
    c.fillStyle = '#ff8a65';
    c.beginPath();
    c.moveTo(-0.01, 0.05);
    c.lineTo(-0.01, 0.38);
    c.lineTo(0.2, 0.05);
    c.fill();
    c.fillStyle = '#fff4e4';
    c.beginPath();
    c.moveTo(-0.03, 0.06);
    c.lineTo(-0.03, 0.3);
    c.lineTo(-0.16, 0.06);
    c.fill();
    c.fillStyle = '#fffaf0';
    c.beginPath();
    c.moveTo(-0.18, 0.05);
    c.lineTo(0.2, 0.05);
    c.lineTo(0.13, 0);
    c.lineTo(-0.12, 0);
    c.fill();
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 0.01;
    c.beginPath();
    c.moveTo(bx - 0.2, by + 0.005);
    c.lineTo(bx - 0.5, by + 0.002);
    c.stroke();
    // La piroga coi bilancieri, piu' vicina, che va dall'altra parte.
    const px = X + 1 - ((t * 0.09 + 3) % L);
    const py = 1.86 + Math.sin(t * 1.6) * 0.012;
    c.fillStyle = '#7a4a26';
    c.beginPath();
    c.moveTo(px - 0.28, py + 0.05);
    c.quadraticCurveTo(px, py - 0.03, px + 0.28, py + 0.05);
    c.lineTo(px + 0.22, py + 0.02);
    c.quadraticCurveTo(px, py - 0.06, px - 0.22, py + 0.02);
    c.fill();
    c.strokeStyle = '#5a3418';
    c.lineWidth = 0.012;
    c.beginPath();
    c.moveTo(px - 0.12, py + 0.03);
    c.lineTo(px - 0.12, py - 0.02);
    c.moveTo(px + 0.12, py + 0.03);
    c.lineTo(px + 0.12, py - 0.02);
    c.moveTo(px - 0.22, py - 0.02);
    c.lineTo(px + 0.22, py - 0.02);
    c.stroke();
    c.fillStyle = '#e34f6a';
    c.beginPath();
    c.moveTo(px - 0.02, py + 0.04);
    c.lineTo(px + 0.02, py + 0.3);
    c.lineTo(px + 0.16, py + 0.06);
    c.fill();
    // La battigia: la schiuma che sale e scende, la sabbia bagnata, quella asciutta.
    const risacca = 0.02 * Math.sin(t * 0.9);
    sotto(1.49 + risacca, '#ffffff', 0.05, 0.8, 1);
    sotto(1.44 + risacca * 0.6, SABBIA[1], 0.05, 0.8, 1);
    sotto(1.3, SABBIA[0], 0.04, 0.8, 1.3);
    fila('conchiglie', 0.6, 0.9, (x, i) => disco(c, x, 1.05 + rnd('cy', i) * 0.2, 0.012 + rnd('cr', i) * 0.01, i % 2 ? SABBIA[2] : '#fffaf0'));

    /* Una palma: il tronco che piega coi suoi anelli, nove fronde che ricadono dalla
       cima e ondeggiano, e le noci. Stanno ai lati, mai in mezzo: li' c'e' la porta.
       E non passano i tre metri e mezzo: piu' su ci sono le nuvole, che il motore
       stende DAVANTI al vetro. */
    const palma = (x, y, alta, piega, seme) => {
      const sw = Math.sin(t * 0.9 + x * 0.7) * 0.6 + Math.sin(t * 1.7 + x) * 0.4;
      const pg = piega + sw * 0.03;
      const cx = x + pg;
      const cy = y + alta;
      const su = (q) => [x + 2 * q * (1 - q) * pg * 0.1 + q * q * pg, y + 2 * q * (1 - q) * alta * 0.6 + q * q * alta];
      for (const [col, lw, dx] of [
        ['#7a4e2c', 0.13, 0],
        ['#a5713f', 0.045, -0.025],
      ]) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.beginPath();
        c.moveTo(x + dx, y);
        c.quadraticCurveTo(x + pg * 0.1 + dx, y + alta * 0.6, cx + dx, cy);
        c.stroke();
      }
      c.fillStyle = 'rgba(60,35,15,0.35)';
      for (let q = 0.08; q < 0.95; q += 0.09) c.fillRect(su(q)[0] - 0.06, su(q)[1], 0.12, 0.014);
      const Lf = 0.56 + alta * 0.18;
      for (let i = 0; i < 9; i++) {
        const a = ((-205 + i * 28.75 + (rnd(seme, 'fa', i) - 0.5) * 14 + sw * (6 + (i % 3) * 3)) * Math.PI) / 180;
        const l = Lf * (0.8 + rnd(seme, 'fl', i) * 0.35);
        const tx = cx + Math.cos(a) * l;
        const ty = cy - Math.sin(a) * l * 0.7 - l * 0.38;
        const mx = cx + Math.cos(a) * l * 0.55;
        const my = cy - Math.sin(a) * l * 0.55 + l * 0.3;
        c.fillStyle = FRONDA[i % FRONDA.length];
        c.beginPath();
        c.moveTo(cx, cy);
        c.quadraticCurveTo(mx, my, tx, ty);
        c.quadraticCurveTo(mx, my - l * 0.3, cx, cy);
        c.fill();
      }
      for (const dx of [-0.05, 0.04, 0]) disco(c, cx + dx, cy - 0.07 - Math.abs(dx) * 0.4, 0.05, '#5a3a20');
    };
    fila('palme', 1.5, 1.5, (x, i) => {
      if (Math.abs(x) < 1.5) return;
      palma(x, 0.95 + rnd('py', i) * 0.2, 1.45 + rnd('pa', i) * 0.45, (x < 0 ? 1 : -1) * (0.25 + rnd('pp', i) * 0.5) * (rnd('pv', i) < 0.25 ? -1 : 1), 'p' + i);
    });
    // I gabbiani: tre che girano larghi dalla parte del sole, battendo le ali.
    for (let i = 0; i < 3; i++) {
      const a = t * (0.12 + i * 0.03) + i * 2.1;
      uccello(c, astro[0] + 1.8 + Math.cos(a) * (0.8 + i * 0.3), astro[1] - 0.2 + Math.sin(a * 1.3) * 0.18, 1 - i * 0.15, Math.sin(t * 6 + i * 2), '#3f6075');
    }
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(255,255,255,0.15)', (i) => (i % 4 ? Math.min(3.95, cimaV - 0.2) : Math.min(2.95, cimaV - 0.5))), true);
    grana(c, 'rgba(255,255,255,0.07)', 'rgba(20,60,80,0.045)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

/* Una striscia di cielo con le sue due nuvole: quelle della stanza classica, con
   l'ombra color del mare, e nella meta' alta della striscia — cosi' la corsia piu'
   bassa passa sopra le palme e non davanti. Il motore la ripete di fianco e la fa
   scorrere. */
const NUVOLA = ['#ffffff', '#c4e6f0'];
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
  una(120 + rnd('nb', i, 0) * 40, 38 + rnd('nb', i, 1) * 12, 0.85 + rnd('nb', i, 2) * 0.25);
  una(370 + rnd('nb', i, 3) * 50, 34 + rnd('nb', i, 4) * 16, 0.65 + rnd('nb', i, 5) * 0.3);
  g.restore();
}

/** Dietro la stanza: non si vede mai, se non nel fotogramma in cui la scheda cambia misura. Il colore dei muri, cosi' non lampeggia. */
function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

/* Quello che ha solo Bali: il tappeto di rattan sotto il blocco delle scrivanie (la
   `.of-tappeto` della stanza piatta). A tratto come i mobili: l'orlo d'inchiostro,
   il bordo scuro, un filo chiaro, il campo — quattro lastre dagli angoli tondi una
   sull'altra, alte un centimetro in tutto, scritte nel lotto della stanza: non e'
   una chiamata al disegno in piu', e prende le ombre come il pavimento. Segue i
   banchi: quando la stanza cresce il tappeto cresce con loro. */
function extra(K) {
  // Due tappeti di fibra intrecciata, bordati di laguna sotto le scrivanie di sotto e
  // di verde palma sotto l'open space del soppalco (K.qui sa a che piano sta).
  tappeto(K, K.R.DESKS.slice(0, K.R.DI_SOTTO), ['#1d7f84', '#f6ead0', '#f1e5c8'], '#ddc89c');
  tappeto(K, K.R.DESKS.slice(K.R.DI_SOTTO), ['#2e8a57', '#f6ead0', '#f1e5c8'], '#ddc89c');
}

/** Il soppalco: lastre di pietra chiara da un metro, a giunti sfalsati, con un filo di luce in testa. */
function soppalco(g, P) {
  const tinte = ['#efe6d3', '#e9dfca', '#f3ebdb', '#e5d9c2'];
  g.fillStyle = '#cdbb98';
  g.fillRect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);
  for (let y = P.y0, j = 0; y < P.y1; y += 20, j++) {
    for (let x = P.x0 - (j % 2) * 15, i = 0; x < P.x1; x += 30, i++) {
      g.fillStyle = tinte[Math.floor(rnd('pietra', i, j) * tinte.length)];
      g.beginPath();
      g.roundRect(x + 0.35, y + 0.35, 29.3, 19.3, 0.8);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.fillRect(x + 1.2, y + 1.1, 27.6, 0.45);
      g.fillStyle = 'rgba(160,130,90,0.12)';
      g.beginPath();
      g.ellipse(x + 5 + rnd('px', i, j) * 20, y + 4 + rnd('py', i, j) * 12, 3 + rnd('pr', i, j) * 4, 1.5, rnd('pa', i, j) * 3, 0, TAU);
      g.fill();
    }
  }
}

function tappeto(K, D, [bordo, filo, campo], trama) {
  if (!D.length) return;
  const xs = D.map((d) => d.x);
  const bs = D.map((d) => d.b);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 18, Math.max(...xs) + 66, Math.min(...bs) - 52, Math.max(...bs) + 22];
  const q = K.qui((x0 + x1) / 2, (y0 + y1) / 2);
  const w = (x1 - x0) / U;
  const d = (y1 - y0) / U;
  /* Una lastra dagli angoli tondi, rientrata di `m` dal bordo del tappeto. Un cubo
     stirato due volte e quattro dischi, cioe' forme che ci sono gia': una lastra
     della sua misura (G.slab) sarebbe una forma nuova tenuta in memoria a ogni
     pixel di finestra tirato. */
  const lastra = (m, h, c) => {
    const [a, b, k] = [w - 2 * m, d - 2 * m, Math.max(0.03, 0.24 - m)];
    for (const [sx, sz] of [[a - 2 * k, b], [a, b - 2 * k]]) q.put(G.cube(1, 1, 1), c, 0, h / 2, 0, { filo: 0, s: [sx, h, sz] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.put(G.cyl(1, 1, 1, 16), c, sx * (a / 2 - k), h / 2, sz * (b / 2 - k), { filo: 0, s: [k, h, k] });
  };
  lastra(-0.022, 0.004, INK);
  lastra(0, 0.007, bordo);
  lastra(0.1, 0.009, filo);
  lastra(0.15, 0.011, campo);
  // L'intreccio: fili di sbieco nei due versi, ognuno lungo quanto il campo gli lascia.
  const [a, b] = [w / 2 - 0.23, d / 2 - 0.23];
  for (const verso of [-1, 1]) {
    for (let k = -a - b + 0.3; k < a + b; k += 0.6) {
      const t0 = Math.max(-b, -a - k);
      const t1 = Math.min(b, a - k);
      if (t1 - t0 < 0.2) continue;
      q.put(G.cube(1, 1, 1), trama, verso * (k + (t0 + t1) / 2), 0.006, (t0 + t1) / 2, { filo: 0, ry: -verso * (Math.PI / 4), s: [(t1 - t0) * Math.SQRT2, 0.0125, 0.03] });
    }
  }
}

export default {
  nome: 'bali',
  C,
  schermi: {
    on: ['#34c2c0', '#c9fbf6', '#16848a'],
    working: ['#ff8a65', '#ffe0cf', '#e0603c'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // Due luci, a tinte piatte, come nella stanza classica. L'ambiente e' il colore di
  // ogni ombra: un lilla del cielo, che sul teak e sulla sabbia da' un'ombra fresca. La chiave e'
  // il sole dei tropici — da sinistra come quello dipinto, e piu' alto, cosi' le
  // ombre sono corte — e ci aggiunge quello che manca per arrivare a un bianco caldo.
  luci: {
    ambiente: ['#b6b4c2', 1],
    chiave: ['#d2c79e', 1, [-0.5, 0.3, 0.9]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
  nuvole,
  extra,
};

/* Claude Studio — l'ufficio in 3D, la pelle «Stazione orbitale»: lo studio in orbita.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * Una stazione spaziale come la si immaginava negli anni Settanta: pannelli bianchi
 * imbottiti, mobili bianco latte dagli spigoli tondi, sedie arancio e il divano
 * senape; per terra la gomma grigio chiaro a bolli nelle stanze di sotto, le lastre
 * di grafite con le linee guida arancio nel salone, la lamiera forata e un tappeto
 * a cerchi sul soppalco. Dalla vetrata la Terra che si curva sotto di noi: gli
 * oceani, i continenti, le nuvole, l'aurora sul bordo, la Luna e le stelle. E si
 * muove: la Terra gira piano sotto, le nuvole vanno, l'aurora ondeggia, le stelle
 * brillano, passa un satellite coi pannelli e ogni tanto una stella cadente.
 */
import { rnd, TAU } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, riflessi } from './vivo.js';
import { fila, piastrelle, rett, soglia, tappeto } from './pennelli.js';

const ARANCIO = '#f07a2a';

const C = {
  slab: '#3a3f4a', vuoto: '#14161c',
  wall: '#e9ecf1', wallHi: '#ffffff', wallLo: '#bcc4d0', infisso: '#3a3f4a', ringhiera: ARANCIO,
  divano: '#f0b232', divanoLo: '#b07a14', cartello: ARANCIO, vetro: '#dfe8f5',
  // i mobili: bianco latte, che sulla grafite si stacca
  wood: '#e6e9ee', woodTop: '#f4f6f9', woodHi: '#ffffff', woodLo: '#b2bac6', woodDk: ARANCIO,
  chair: ARANCIO, chairLo: '#a84a12',
  leaf: '#cfd5de', leafHi: '#e6eaf0', leafLo: '#9aa3b0', porta: '#9aa3b0', cabina: '#1a1d24', pomello: ARANCIO,
  off: '#1a1d24', bezel: '#3a3f4a', monLo: '#262a32', ink: '#22252e', tasti: '#f4f6f9',
  cream: '#f4f6f9', steel: '#aab2be', carta: '#ffffff', caffe: '#4a2a18',
  mach: '#3a3f4a', machHi: '#565c6a', machLo: '#262a32', spia: ARANCIO,
  jar: '#2aa7a0', jarHi: '#b6eee8',
  stone: '#cfd5de', stoneLo: '#9aa3b0', soil: '#3a2a20', steam: '#ffffff', gravel: '#e6eaf0',
  acqua: ['#2a6fc0', '#6ab0f0', '#e0f0ff'],
  verde: ['#2a5a3a', '#3a7a4a', '#4f9a5a', '#7aba6a'], fiore: ARANCIO,
  vasi: ['#ffffff', ARANCIO, '#f0b232', '#3a3f4a', '#2aa7a0', '#e6e9ee'],
  faldoni: [ARANCIO, '#f0b232', '#2aa7a0', '#ffffff', '#3a3f4a', '#c83a3a'],
  pingpong: '#3a3f4a', campo: ARANCIO,
};

function pavimento(g, R) {
  // Le stanze di sotto: gomma grigio chiaro a bolli, in quadrotte.
  piastrelle(g, R, 24, '#a8b0bc', (x, y, w, h) => {
    rett(g, x, y, w, h, '#d4d9e0');
    for (let by = y + 3; by < y + h; by += 6) for (let bx = x + 3; bx < x + w; bx += 6) disco(g, bx, by, 1.4, '#c4cad3');
    rett(g, x + 1.2, y + 1.1, w - 2.4, 0.4, 'rgba(255,255,255,0.5)');
  });
  // Il salone: lastre di grafite da sessanta, una linea guida arancio ogni tre, e la
  // fila di luci incassate lungo le linee.
  const lato = 18;
  rett(g, 0, R.MEZZO, R.W, R.H - R.MEZZO, '#1e2128');
  for (let y = R.MEZZO, j = 0; y < R.H; y += lato, j++) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / lato) * lato, i = 0; x < R.W; x += lato, i++) {
      g.fillStyle = ['#353a45', '#313641', '#393e4a', '#2f343e'][Math.floor(rnd('grafite', i, j) * 4)];
      g.fillRect(x + 0.4, y + 0.4, lato - 0.8, lato - 0.8);
      rett(g, x + 1.2, y + 1.1, lato - 2.4, 0.35, 'rgba(255,255,255,0.08)');
    }
  }
  for (let y = R.MEZZO + lato * 2; y < R.H; y += lato * 4) {
    rett(g, 0, y - 0.6, R.W, 1.2, 'rgba(240,122,42,0.8)');
    for (let x = 4; x < R.W; x += 12) disco(g, x, y, 0.5, '#ffe0c0');
  }
  soglia(g, R, C.vuoto, '#e6eaf0', '#aab2be');
}

/** Il soppalco: lamiera forata grigio chiaro, e il tappeto a cerchi concentrici. */
function soppalco(g, P) {
  rett(g, P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0, '#c4cad3');
  for (let y = P.y0, j = 0; y < P.y1; y += 30, j++) {
    for (let x = P.x0, i = 0; x < P.x1; x += 30, i++) {
      rett(g, x + 0.4, y + 0.4, 29.2, 29.2, (i + j) % 2 ? '#d8dde4' : '#d2d7df');
      for (let by = y + 3; by < y + 29; by += 3) for (let bx = x + 3 + ((by / 3) % 2) * 1.5; bx < x + 29; bx += 3) disco(g, bx, by, 0.45, '#aab2be');
    }
  }
  tappeto(g, P, [ARANCIO, '#f4f6f9', '#f0b232'], (x0, y0, x1, y1) => {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    for (let r = Math.hypot(x1 - x0, y1 - y0) / 2, k = 0; r > 2; r -= 6, k++) {
      g.fillStyle = ['#f0b232', ARANCIO, '#f4f6f9', '#c83a3a'][k % 4];
      g.beginPath();
      g.ellipse(cx, cy, r * 1.3, r, 0, 0, TAU);
      g.fill();
    }
  });
}

/* ---- la Terra dalla vetrata ----
 * La Terra e' un cerchio enorme con il bordo all'altezza dell'orizzonte: la
 * curvatura si vede ai lati. I continenti stanno su una fascia che scorre (la
 * Terra gira), ritagliata dentro il cerchio. */
const RT = 26;
const BORDO = 2.35;

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cimaV, Xv, metri } = misure(w, h, info, 3.6);
  const CY = BORDO - RT;
  const LUNA = [3.3, 3.35];

  const dietro = (c) => {
    const spazio = c.createLinearGradient(0, Math.max(alto, 5), 0, BORDO);
    spazio.addColorStop(0, '#05060f');
    spazio.addColorStop(0.7, '#0e1230');
    spazio.addColorStop(1, '#1d2a5a');
    c.fillStyle = spazio;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    // La Via Lattea: una fascia di sbieco di polvere chiara.
    for (let i = 0; i < 300; i++) {
      const u = rnd('vl', i);
      const x = -X + u * 2 * X;
      const y = 2.6 + u * 2.2 + (rnd('vly', i) - 0.5) * 0.7;
      c.globalAlpha = 0.12 + rnd('vla', i) * 0.15;
      disco(c, x, y, 0.01 + rnd('vlr', i) * 0.02, '#c8c0ff');
    }
    c.globalAlpha = 1;
    // La Luna: il disco grigio coi mari e i crateri, mezza in ombra.
    disco(c, LUNA[0], LUNA[1], 0.32, '#e8e6e0');
    for (const [dx, dy, r] of [
      [-0.1, 0.08, 0.08],
      [0.08, -0.05, 0.06],
      [-0.04, -0.12, 0.05],
      [0.12, 0.12, 0.04],
    ])
      disco(c, LUNA[0] + dx, LUNA[1] + dy, r, '#c4c2bc');
    c.fillStyle = 'rgba(10,12,30,0.75)';
    c.beginPath();
    c.arc(LUNA[0], LUNA[1], 0.325, -Math.PI / 2, Math.PI / 2);
    c.ellipse(LUNA[0], LUNA[1], 0.12, 0.325, 0, Math.PI / 2, -Math.PI / 2, true);
    c.fill();
  };

  const mobile = (c, t) => {
    // Le stelle che brillano.
    for (let i = 0; i < 140; i++) {
      const x = -X + rnd('sx', i) * 2 * X;
      const y = BORDO + 0.2 + rnd('sy', i) * (Math.min(alto, 7) - BORDO);
      const a = 0.5 + 0.5 * Math.sin(t * (1 + rnd('sv', i) * 3) + i);
      const r = 0.008 + rnd('sr', i) * 0.018;
      c.globalAlpha = 0.4 + 0.6 * a;
      disco(c, x, y, r * (0.8 + a * 0.4), i % 7 ? '#ffffff' : '#ffd8a8');
    }
    c.globalAlpha = 1;
    // Una stella cadente ogni dodici secondi.
    const sc = (t % 12) / 1.2;
    if (sc < 1) {
      const sx = -3 + sc * 2.5;
      const sy = 4 - sc * 0.9;
      const lg = c.createLinearGradient(sx, sy, sx - 0.8, sy + 0.3);
      lg.addColorStop(0, 'rgba(255,255,255,0.9)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      c.strokeStyle = lg;
      c.lineWidth = 0.02;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx - 0.8, sy + 0.3);
      c.stroke();
    }
    // L'atmosfera: un alone azzurro attorno al bordo, piu' largo del pianeta.
    const al = c.createRadialGradient(0, CY, RT - 0.05, 0, CY, RT + 0.45);
    al.addColorStop(0, 'rgba(120,200,255,0.95)');
    al.addColorStop(0.35, 'rgba(80,150,255,0.45)');
    al.addColorStop(1, 'rgba(40,80,200,0)');
    c.fillStyle = al;
    c.fillRect(-X, z0, 2 * X, BORDO + 0.6 - z0);
    // L'aurora: un nastro verde che ondeggia appena sopra il bordo, a sinistra.
    for (let i = 0; i < 160; i++) {
      const x = -X + (i / 160) * (X * 1.1);
      const yb = BORDO - (x * x) / (2 * RT) + 0.05;
      const hh = 0.18 + 0.12 * Math.sin(x * 2 + t * 0.8) + 0.06 * Math.sin(x * 5 - t * 1.3);
      const lg = c.createLinearGradient(0, yb, 0, yb + hh);
      lg.addColorStop(0, 'rgba(90,255,170,0.55)');
      lg.addColorStop(1, 'rgba(120,120,255,0)');
      c.fillStyle = lg;
      c.fillRect(x, yb, (X * 1.1) / 160 + 0.005, hh);
    }
    // Il pianeta: l'oceano, e dentro il cerchio la fascia che scorre coi continenti e le nuvole.
    c.save();
    c.beginPath();
    c.arc(0, CY, RT, 0, TAU);
    c.clip();
    c.fillStyle = '#1f5fb0';
    c.fillRect(-X, z0, 2 * X, BORDO - z0);
    const giro = 24;
    const sposta = (t * 0.05) % giro;
    const ripeti = (fn) => {
      for (const k of [-1, 0, 1]) fn(k * giro - sposta);
    };
    ripeti((o) => {
      fila('terre', -giro / 2, giro / 2, 2, 1.6, (x, i) => {
        const cx = x + o;
        if (cx < -X - 3 || cx > X + 3) return;
        const cy = 1.2 + rnd('ty', i) * 0.8;
        for (let k = 0; k < 10; k++) {
          const dx = (rnd('tx', i, k) - 0.5) * 1.6;
          const dy = (rnd('tz', i, k) - 0.5) * 0.4;
          ovale(c, cx + dx, cy + dy, 0.3 + rnd('tr', i, k) * 0.4, 0.1 + rnd('tq', i, k) * 0.1, k % 3 ? '#4f8a4a' : '#b89a5a');
        }
      });
    });
    // Le nuvole a riccioli, che vanno un po' piu' svelte della terra.
    const nub = (t * 0.08) % giro;
    for (const k of [-1, 0, 1]) {
      fila('nubi', -giro / 2, giro / 2, 1.1, 1.2, (x, i) => {
        const cx = x + k * giro - nub;
        if (cx < -X - 2 || cx > X + 2) return;
        const cy = 1.15 + rnd('ny', i) * 1.0;
        c.globalAlpha = 0.85;
        for (let q = 0; q < 4; q++) ovale(c, cx + q * 0.18, cy + Math.sin(q + i) * 0.04, 0.22, 0.045, '#f4f8ff');
        c.globalAlpha = 1;
      });
    }
    // La notte che avanza da destra: le luci delle citta' sulla parte in ombra.
    const notte = c.createLinearGradient(X * 0.35, 0, X * 0.85, 0);
    notte.addColorStop(0, 'rgba(8,12,40,0)');
    notte.addColorStop(1, 'rgba(8,12,40,0.85)');
    c.fillStyle = notte;
    c.fillRect(-X, z0, 2 * X, BORDO - z0);
    fila('citta', X * 0.55, X, 0.12, 0.2, (x, i) => {
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i);
      disco(c, x, 1.1 + rnd('cy', i) * 1.1, 0.012, '#ffd88a');
    });
    c.globalAlpha = 1;
    c.restore();
    // Il satellite coi pannelli, che passa di traverso e gira su se stesso.
    const L = 2 * X + 4;
    const sx = -X - 2 + ((t * 0.18 + 3) % L);
    const sy = 3.0 + Math.sin(t * 0.1) * 0.2;
    c.save();
    c.translate(sx, sy);
    c.rotate(Math.sin(t * 0.3) * 0.3);
    rett(c, -0.06, -0.05, 0.12, 0.1, '#e8c060');
    for (const s of [-1, 1]) {
      rett(c, s * 0.08 + (s < 0 ? -0.26 : 0), -0.04, 0.26, 0.08, '#2a4a9a');
      for (let k = 1; k < 4; k++) rett(c, s * 0.08 + (s < 0 ? -0.26 : 0) + k * 0.065, -0.04, 0.006, 0.08, '#8aa8e8');
    }
    rett(c, -0.08, -0.004, 0.16, 0.008, '#aab2be');
    c.restore();
    // Il pannello solare della stazione, nell'angolo in alto a sinistra, con la luce che ci scorre.
    c.save();
    c.translate(-X + 1.1, BORDO + 0.95);
    c.rotate(-0.12);
    rett(c, -1.2, -0.04, 2.1, 0.08, '#aab2be');
    for (let k = 0; k < 6; k++) {
      rett(c, -1.1 + k * 0.34, 0.05, 0.3, 0.5, '#1f3a7a');
      rett(c, -1.1 + k * 0.34, -0.55, 0.3, 0.5, '#1f3a7a');
    }
    const lux = ((t * 0.3) % 3) - 1.3;
    c.globalAlpha = 0.35;
    rett(c, lux, -0.55, 0.15, 1.1, '#cfe0ff');
    c.globalAlpha = 1;
    c.restore();
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(200,220,255,0.10)', (i) => (i % 4 ? Math.min(3.95, cimaV - 0.2) : Math.min(2.95, cimaV - 0.5))), true);
    grana(c, 'rgba(255,255,255,0.05)', 'rgba(0,0,20,0.05)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

export default {
  nome: 'orbita',
  C,
  schermi: {
    on: ['#2aa7a0', '#c8f4ee', '#16706a'],
    working: [ARANCIO, '#ffe0c8', '#b8501a'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // Luce di stazione: bianca e uniforme dai pannelli, le ombre grigio azzurro.
  luci: {
    ambiente: ['#b4bac8', 1],
    chiave: ['#d0ccc4', 1, [0.3, 0.4, 0.9]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
};

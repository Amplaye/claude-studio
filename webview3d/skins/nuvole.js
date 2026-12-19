/* Claude Studio — l'ufficio in 3D, la pelle «Dirigibile»: lo studio sopra le nuvole.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * La cabina di un dirigibile a vapore, al tramonto, sopra il mare di nuvole: muri di
 * cuoio color sangue di bue con le borchie, mobili di mogano miele, sedie e divano di
 * pelle verde bottiglia, l'ottone dappertutto — ringhiera, montanti, maniglie. Per
 * terra le piastre di ferro chiodate nelle stanze di sotto, la scacchiera di marmo
 * crema e tortora nel salone, il ponte di tavole calafatate col tappeto persiano sul
 * soppalco. Fuori il cielo dall'indaco all'oro, il sole basso, le nuvole a banchi. E
 * si muove: i banchi che scorrono ognuno col suo passo, gli altri dirigibili lontani
 * con le eliche che girano, gli stormi, il fumo del camino di un battello del cielo.
 */
import { rnd, TAU, U } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, uccello } from './vivo.js';
import { assi, piastrelle, rett, soglia, tappeto } from './pennelli.js';

const OTTONE = '#d8a640';

const C = {
  slab: '#4a2a1e', vuoto: '#1e120e',
  wall: '#7e2f2a', wallHi: '#a04a3e', wallLo: '#5a1f1c', infisso: '#9a7230', ringhiera: OTTONE,
  divano: '#2f5a44', divanoLo: '#1e3c2e', cartello: '#2f5a44', vetro: '#fbe6c4',
  // i mobili: mogano miele, che sul marmo chiaro si stacca
  wood: '#b8683a', woodTop: '#cc7c48', woodHi: '#e8a46a', woodLo: '#844626', woodDk: OTTONE,
  chair: '#2f5a44', chairLo: '#1e3c2e',
  leaf: '#6a3420', leafHi: '#86462c', leafLo: '#4a2214', porta: '#9a7230', cabina: '#1e120e', pomello: OTTONE,
  off: '#221a16', bezel: '#9a7230', monLo: '#6a4e20', ink: '#2a1812', tasti: '#f4e8d0',
  cream: '#f4e8d0', steel: OTTONE, carta: '#fbf3e2', caffe: '#4a2a18',
  mach: '#9a7230', machHi: OTTONE, machLo: '#6a4e20', spia: '#ff8a3a',
  jar: '#2f5a44', jarHi: '#9cc8a8',
  stone: '#d8ccb4', stoneLo: '#aa9c80', soil: '#3a2418', steam: '#ffffff', gravel: '#ece2cc',
  acqua: ['#3f6a7a', '#7ab0b8', '#e0f0ee'],
  verde: ['#2a4a2a', '#3a6238', '#4f7a46', '#6a9a5a'], fiore: '#d84a3a',
  vasi: [OTTONE, '#2f5a44', '#7e2f2a', '#f4e8d0', '#844626', '#3a4a6a'],
  faldoni: ['#7e2f2a', '#2f5a44', OTTONE, '#f4e8d0', '#3a4a6a', '#844626'],
  pingpong: '#2f5a44', campo: '#7e2f2a',
};

function pavimento(g, R) {
  // Le stanze di sotto: piastre di ferro brunito, chiodate sui bordi.
  piastrelle(g, R, 24, '#2e2a2a', (x, y, w, h, i, j) => {
    rett(g, x, y, w, h, ['#545058', '#4e4a52', '#58545c'][(i + j) % 3]);
    rett(g, x + 1, y + 1, w - 2, 0.5, 'rgba(255,230,200,0.12)');
    for (let k = 2.5; k < w; k += 4.75) {
      disco(g, x + k, y + 2, 0.55, '#8a8288');
      disco(g, x + k, y + h - 2, 0.55, '#8a8288');
    }
  });
  // Il salone: marmo a scacchiera crema e tortora, in diagonale, coi filetti d'ottone.
  rett(g, 0, R.MEZZO, R.W, R.H - R.MEZZO, '#e6d8bc');
  g.save();
  g.beginPath();
  g.rect(0, R.MEZZO, R.W, R.H - R.MEZZO);
  g.clip();
  const lato = 18;
  g.translate(R.W / 2, R.MEZZO);
  g.rotate(Math.PI / 4);
  for (let a = -40; a < 40; a++) {
    for (let b = -40; b < 40; b++) {
      g.fillStyle = (a + b) % 2 ? '#e6d8bc' : '#bcab8c';
      g.fillRect(a * lato, b * lato, lato, lato);
      g.fillStyle = 'rgba(120,90,60,0.12)';
      g.fillRect(a * lato + 3 + rnd('v', a, b) * 8, b * lato + 2, 0.5, lato - 4);
    }
  }
  g.strokeStyle = 'rgba(216,166,64,0.6)';
  g.lineWidth = 0.4;
  for (let a = -40; a < 40; a++) {
    g.beginPath();
    g.moveTo(a * lato, -40 * lato);
    g.lineTo(a * lato, 40 * lato);
    g.moveTo(-40 * lato, a * lato);
    g.lineTo(40 * lato, a * lato);
    g.stroke();
  }
  g.restore();
  soglia(g, R, C.vuoto, '#ece2cc', '#bfae8c');
}

/** Il soppalco: il ponte di tavole calafatate, e il tappeto persiano sotto le scrivanie. */
function soppalco(g, P) {
  assi(g, { W: P.x1 + 40 }, P.y0, P.y1, 7, ['#a8784a', '#9e6f42', '#b08050', '#986a40'], '#2a1812', 'rgba(60,30,10,0.15)', 'ponte');
  tappeto(g, P, ['#2a2040', OTTONE, '#8a2a2a'], (x0, y0, x1, y1) => {
    // il medaglione in mezzo e i fiori sparsi, blu notte e crema
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    for (const [rx, c] of [
      [(x1 - x0) * 0.22, '#2a2040'],
      [(x1 - x0) * 0.18, '#f4e8d0'],
      [(x1 - x0) * 0.13, '#8a2a2a'],
      [(x1 - x0) * 0.05, OTTONE],
    ]) {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(cx - rx, cy);
      g.lineTo(cx, cy - rx * 0.45);
      g.lineTo(cx + rx, cy);
      g.lineTo(cx, cy + rx * 0.45);
      g.fill();
    }
    for (let y = y0 + 6; y < y1; y += 12) for (let x = x0 + 6 + ((y / 12) % 2) * 6; x < x1; x += 12) disco(g, x, y, 1.2, 'rgba(244,232,208,0.55)');
  });
}

/* ---- il cielo dalla vetrata ----
 * Il mare di nuvole sta sotto di noi: il suo bordo e' a due metri, sopra c'e' solo
 * cielo. I banchi sono strisce di bolle che si ripetono e scorrono, i lontani piano. */
const CIELO = ['#2e3a78', '#7a5a9a', '#e88a6a', '#ffd08a'];
const SOLE = [1.6, 1.95];

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, Xv, metri } = misure(w, h, info, 3.6);

  /** Un banco di nuvole: bolle in fila sopra `y`, tutto pieno sotto, che scorre di `dx`. */
  const banco = (c, y, r, passo, dx, luce, ombra, seme) => {
    for (const [col, dy] of [
      [ombra, -r * 0.35],
      [luce, 0],
    ]) {
      c.fillStyle = col;
      c.beginPath();
      c.rect(-X - 1, z0 - 1, 2 * X + 2, y - z0 + 1 + dy);
      for (let x = -X - 2 - (dx % passo) - passo, i = Math.floor(dx / passo); x < X + 2 + passo; x += passo, i++) {
        const k = ((i % 40) + 40) % 40;
        const rr = r * (0.6 + rnd(seme, k) * 0.7);
        c.moveTo(x + rr, y + dy);
        c.arc(x, y + dy + rr * 0.2, rr, 0, TAU);
      }
      c.fill();
    }
  };

  /** Un dirigibile: il pallone a sigaro con le costole, la gondola, l'elica che gira. */
  const dirigibile = (c, x, y, s, v, t) => {
    c.save();
    c.translate(x, y);
    c.scale(s * v, s);
    ovale(c, 0, 0, 0.6, 0.18, '#c8a07a');
    ovale(c, 0, 0.04, 0.55, 0.1, '#e0bc94');
    c.strokeStyle = 'rgba(90,50,30,0.45)';
    c.lineWidth = 0.012;
    for (const k of [-0.36, -0.12, 0.12, 0.36]) {
      c.beginPath();
      c.ellipse(k, 0, 0.03, 0.17 * Math.sqrt(1 - (k / 0.6) ** 2), 0, 0, TAU);
      c.stroke();
    }
    c.fillStyle = '#7e2f2a';
    c.beginPath();
    c.moveTo(-0.58, 0);
    c.lineTo(-0.75, 0.14);
    c.lineTo(-0.75, -0.14);
    c.fill();
    c.strokeStyle = '#5a3a20';
    c.beginPath();
    c.moveTo(-0.15, -0.17);
    c.lineTo(-0.1, -0.27);
    c.moveTo(0.15, -0.17);
    c.lineTo(0.1, -0.27);
    c.stroke();
    rett(c, -0.16, -0.32, 0.32, 0.07, '#6a3a22');
    for (let k = 0; k < 4; k++) rett(c, -0.13 + k * 0.075, -0.3, 0.035, 0.03, '#ffd88a');
    const el = Math.abs(Math.sin(t * 14)) * 0.08;
    ovale(c, -0.78, 0, 0.012, 0.02 + el, '#3a2a1a');
    c.restore();
  };

  const dietro = (c) => {
    const cielo = c.createLinearGradient(0, Math.max(alto, 5.5), 0, 2.1);
    CIELO.forEach((col, i) => cielo.addColorStop(i / 3, col));
    c.fillStyle = cielo;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    // Il sole basso col suo alone d'oro.
    const al = c.createRadialGradient(SOLE[0], SOLE[1], 0, SOLE[0], SOLE[1], 2.4);
    al.addColorStop(0, 'rgba(255,240,190,0.95)');
    al.addColorStop(1, 'rgba(255,190,120,0)');
    c.fillStyle = al;
    c.fillRect(SOLE[0] - 2.4, SOLE[1] - 2.4, 4.8, 4.8);
    disco(c, SOLE[0], SOLE[1], 0.42, '#fff4d0');
    // Le strisce di cirri accesi in alto.
    for (let i = 0; i < 9; i++) {
      const x = -X + rnd('cx', i) * 2 * X;
      const y = 2.45 + rnd('cy', i) * 1.6;
      ovale(c, x, y, 0.9 + rnd('cl', i) * 1.2, 0.035, 'rgba(255,200,170,0.6)');
    }
  };

  const mobile = (c, t) => {
    // Il banco piu' lontano, lilla, quasi fermo, con la cima di un monte che lo buca.
    banco(c, 1.62, 0.22, 0.36, t * 0.02, '#d8a0b0', '#b07a98', 'a');
    c.fillStyle = '#8a6a8a';
    c.beginPath();
    c.moveTo(-4.0, 1.5);
    c.lineTo(-3.4, 2.15);
    c.lineTo(-3.15, 2.05);
    c.lineTo(-2.6, 1.5);
    c.fill();
    c.fillStyle = '#f4e0e4';
    c.beginPath();
    c.moveTo(-3.58, 1.96);
    c.lineTo(-3.4, 2.15);
    c.lineTo(-3.15, 2.05);
    c.lineTo(-3.25, 1.94);
    c.fill();
    // I dirigibili lontani: due che vanno da parti opposte.
    const L = 2 * X + 4;
    dirigibile(c, -X - 2 + ((t * 0.05 + X + 4) % L), 2.3, 0.85, 1, t);
    dirigibile(c, X + 2 - ((t * 0.035 + X - 2) % L), 2.55, 0.6, -1, t);
    // Il battello del cielo vicino, piu' svelto, col fumo dal camino.
    const bx = -X - 2 + ((t * 0.11 + 2) % L);
    dirigibile(c, bx, 1.95, 1.3, 1, t);
    for (let k = 0; k < 6; k++) {
      const u = (t * 0.4 + k / 6) % 1;
      c.globalAlpha = 0.5 * (1 - u);
      disco(c, bx - 0.13 - u * 0.5, 1.95 + 0.2 + u * 0.25, 0.04 + u * 0.1, '#f4e8e0');
    }
    c.globalAlpha = 1;
    // Il banco di mezzo, rosa d'oro, e la scia di luce del sole sulle sue cime.
    banco(c, 1.38, 0.28, 0.45, t * 0.06, '#f6c0a0', '#d890a0', 'b');
    for (let i = 0; i < 14; i++) {
      const a = 0.5 + 0.5 * Math.sin(t * 1.5 + i * 1.3);
      c.globalAlpha = 0.25 + 0.5 * a;
      ovale(c, SOLE[0] + (rnd('lx', i) - 0.5) * 2, 1.4 + rnd('ly', i) * 0.2, 0.15 + a * 0.1, 0.02, '#fff0c8');
    }
    c.globalAlpha = 1;
    // Gli stormi che passano.
    for (let s = 0; s < 2; s++) {
      const L2 = 2 * X + 6;
      const sx = X + 3 - ((t * (0.22 + s * 0.08) + s * 6) % L2);
      for (let i = 0; i < 6; i++) uccello(c, sx + Math.abs(i - 2.5) * 0.18, 2.4 + s * 0.25 + (i - 2.5) * 0.05, 0.8, Math.sin(t * 6 + i), '#4a2a3a');
    }
    // Il banco vicino, il piu' svelto, bianco caldo.
    banco(c, 1.08, 0.36, 0.55, t * 0.13, '#fff0e4', '#f0b8a8', 'c');
  };

  const davanti = (c) => {
    // L'ottone della vetrata: i chiodi lungo ogni montante e sul davanzale, e un oblo' ogni tre vetri.
    metri(c, () => {
      const v = info.vetri || [];
      const passo = v.length > 1 ? (v[1] - v[0]) / U : 1.5;
      for (const [i, cv] of v.entries()) {
        const cx = cv / U - Xv;
        for (const s of [-1, 1]) for (let y = z0 + 0.15; y < z0 + 6; y += 0.28) disco(c, cx + (s * passo) / 2 + s * -0.07, y, 0.022, 'rgba(255,214,120,0.85)');
        for (let x = cx - passo / 2; x < cx + passo / 2; x += 0.25) disco(c, x, z0 + 0.06, 0.02, 'rgba(255,214,120,0.85)');
        if (i % 3 === 1) {
          c.strokeStyle = 'rgba(216,166,64,0.9)';
          c.lineWidth = 0.06;
          c.beginPath();
          c.arc(cx, z0 + 1.55, 0.3, 0, TAU);
          c.stroke();
          for (let k = 0; k < 8; k++) disco(c, cx + Math.cos((k * TAU) / 8) * 0.3, z0 + 1.55 + Math.sin((k * TAU) / 8) * 0.3, 0.022, '#fff0b0');
        }
      }
    }, true);
    grana(c, 'rgba(255,230,200,0.06)', 'rgba(60,20,30,0.05)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

export default {
  nome: 'nuvole',
  C,
  schermi: {
    on: ['#e8b860', '#fff0c8', '#a8782a'],
    working: ['#7ac0a0', '#e0f6e8', '#3a8a6a'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // Il sole del tramonto dalla vetrata: la chiave d'oro radente, le ombre color prugna.
  luci: {
    ambiente: ['#b8a4ac', 1],
    chiave: ['#e0c8a0', 1, [0.4, -0.5, 0.6]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
};

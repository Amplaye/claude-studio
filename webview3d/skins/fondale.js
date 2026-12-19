/* Claude Studio — l'ufficio in 3D, la pelle «Barriera corallina»: lo studio sott'acqua.
 *
 * L'interfaccia di una pelle e' scritta in cima a skins/notte.js: qui ci sono solo i
 * valori di questa.
 *
 * Un laboratorio a dieci metri sotto il mare, a mezzogiorno: muri verde vetro di
 * mare con le finiture d'ottone, mobili di legno di risacca, sedie corallo e il
 * divano giallo sole; per terra il seminato color sabbia con le conchiglie nelle
 * stanze di sotto, le lastre blu notte del salone con la rete di luce che l'acqua ci
 * disegna sopra, e sul soppalco le assi chiare col tappeto a squame. Dalla vetrata
 * la barriera: coralli a cervello, a ventaglio, a canne, le anemoni, le rocce
 * azzurre lontane. E si muove: i raggi di sole che ondeggiano, il banco di pesci, la
 * tartaruga, le meduse che pulsano, le bolle, le alghe al ritmo della corrente.
 */
import { rnd, TAU } from '../kit.js';
import { disco, grana, misure, ovale, panoramaVivo, riflessi } from './vivo.js';
import { assi, cresta, fila, piastrelle, rett, soglia, tappeto } from './pennelli.js';

const C = {
  slab: '#1d4a5e', vuoto: '#0c2430',
  wall: '#86c6bd', wallHi: '#b2e2da', wallLo: '#5e9e98', infisso: '#8a6424', ringhiera: '#c99a3a',
  divano: '#f2c14e', divanoLo: '#c0912a', cartello: '#1d6f86', vetro: '#d6f6f4',
  // i mobili: legno di risacca, chiaro, che sul blu del salone si stacca
  wood: '#e2cfa8', woodTop: '#eedfbe', woodHi: '#fbf1dc', woodLo: '#b59e76', woodDk: '#1d6f86',
  chair: '#ff7a64', chairLo: '#b84a3a',
  leaf: '#8a6424', leafHi: '#a87e36', leafLo: '#64461a', porta: '#8a6424', cabina: '#0c2430', pomello: '#e2b84a',
  off: '#14262e', bezel: '#2e4a54', monLo: '#1d343c', ink: '#1a2e36', tasti: '#f4f0e6',
  cream: '#f4f0e6', steel: '#c9a85a', carta: '#fbf8f0', caffe: '#5a3520',
  mach: '#1d6f86', machHi: '#2e8aa2', machLo: '#124a5a', spia: '#ff7a64',
  jar: '#2aa7b8', jarHi: '#b6eef4',
  stone: '#d8ccb0', stoneLo: '#ae9f80', soil: '#3a3020', steam: '#ffffff', gravel: '#efe6d0',
  acqua: ['#1d86b0', '#5ad0e0', '#d6f8fa'],
  verde: ['#1f5a4a', '#2a7a5a', '#3a9a6a', '#5aba7a'], fiore: '#ff7a64',
  vasi: ['#f4f0e6', '#ff7a64', '#1d6f86', '#f2c14e', '#86c6bd', '#c99a3a'],
  faldoni: ['#ff7a64', '#1d6f86', '#f2c14e', '#f4f0e6', '#5aba7a', '#8a4a8a'],
  pingpong: '#1d6f86', campo: '#ff7a64',
};

function pavimento(g, R) {
  // Le stanze di sotto: seminato color sabbia, con frammenti di conchiglia.
  piastrelle(g, R, 24, '#cdbf9e', (x, y, w, h, i, j) => {
    rett(g, x, y, w, h, '#e8dcbe');
    for (let k = 0; k < 14; k++) {
      g.fillStyle = ['#f8efe0', '#f2b8a8', '#c9b48e', '#a8d8d0'][Math.floor(rnd('sc', i, j, k) * 4)];
      g.beginPath();
      g.ellipse(x + 1 + rnd('sx', i, j, k) * (w - 2), y + 1 + rnd('sy', i, j, k) * (h - 2), 0.4 + rnd('sr', i, j, k) * 0.8, 0.3 + rnd('sq', i, j, k) * 0.4, rnd('so', i, j, k) * 3, 0, TAU);
      g.fill();
    }
    rett(g, x + 1.2, y + 1.1, w - 2.4, 0.4, 'rgba(255,255,255,0.35)');
  });
  // Il salone: lastre blu notte da sessanta, e sopra la rete di luce dell'acqua — le
  // caustiche, anelli storti che si toccano, chiari al centro dei fili.
  const lato = 18;
  rett(g, 0, R.MEZZO, R.W, R.H - R.MEZZO, '#173c52');
  for (let y = R.MEZZO, j = 0; y < R.H; y += lato, j++) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / lato) * lato, i = 0; x < R.W; x += lato, i++) {
      g.fillStyle = ['#21506a', '#1f4c66', '#24546e', '#1d4862'][Math.floor(rnd('blu', i, j) * 4)];
      g.fillRect(x + 0.4, y + 0.4, lato - 0.8, lato - 0.8);
    }
  }
  g.save();
  g.beginPath();
  g.rect(0, R.MEZZO, R.W, R.H - R.MEZZO);
  g.clip();
  g.lineJoin = 'round';
  for (const [col, lw] of [
    ['rgba(120,220,235,0.16)', 1.6],
    ['rgba(200,250,255,0.22)', 0.5],
  ]) {
    g.strokeStyle = col;
    g.lineWidth = lw;
    for (let y = R.MEZZO - 6, j = 0; y < R.H + 10; y += 11, j++) {
      for (let x = -6 + (j % 2) * 6.5, i = 0; x < R.W + 10; x += 13, i++) {
        g.beginPath();
        for (let k = 0; k <= 7; k++) {
          const a = (k * TAU) / 7;
          const r = 5 + rnd('cau', i, j, k % 7) * 2;
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8);
        }
        g.stroke();
      }
    }
  }
  g.restore();
  soglia(g, R, C.vuoto, '#efe6d0', '#cdbf9e');
}

function soppalco(g, P) {
  assi(g, { W: P.x1 + 40 }, P.y0, P.y1, 8, ['#e6d8b8', '#dccdaa', '#ebdfc2', '#d6c6a2'], '#a8946c', 'rgba(120,100,60,0.12)', 'risacca');
  tappeto(g, P, ['#1d6f86', '#f4f0e6', '#ff9a84'], (x0, y0, x1, y1) => {
    // le squame: file di mezzi cerchi sfalsati, un filo chiaro sul bordo
    g.strokeStyle = 'rgba(255,240,230,0.75)';
    g.lineWidth = 0.6;
    for (let y = y0, j = 0; y < y1 + 6; y += 4, j++) {
      for (let x = x0 - (j % 2) * 4; x < x1 + 6; x += 8) {
        g.beginPath();
        g.arc(x, y, 4, 0, Math.PI);
        g.stroke();
      }
    }
  });
}

/* ---- la barriera dalla vetrata ---- */
const MARE = ['#8fe6e6', '#3fb4cc', '#1f7fa8', '#16608a'];

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cimaV, Xv, metri } = misure(w, h, info, 3.6);
  const FONDO = 0.95;

  const dietro = (c) => {
    // L'acqua: chiara in alto, verso la superficie, blu fondo in basso.
    const acqua = c.createLinearGradient(0, Math.max(alto, 5), 0, FONDO);
    MARE.forEach((col, i) => acqua.addColorStop(i / 3, col));
    c.fillStyle = acqua;
    c.fillRect(-X, z0, 2 * X, alto - z0);
    // Le rocce lontane, azzurre nella foschia, a due strati.
    cresta(c, -X - 1, X + 1, 0, 1.9, 0.45, 0.45, 1.3, '#3f9ab8');
    cresta(c, -X - 1, X + 1, 0, 1.55, 0.32, 0.7, 3.1, '#2f86a8');
    // La sabbia del fondo, con le increspature.
    cresta(c, -X - 1, X + 1, 0, 1.12, 0.06, 0.9, 0.4, '#e8d8aa');
    c.strokeStyle = 'rgba(190,160,110,0.5)';
    c.lineWidth = 0.012;
    fila('ripple', -X, X, 0.25, 0.2, (x, i) => {
      c.beginPath();
      c.moveTo(x, 0.98 + rnd('ry', i) * 0.1);
      c.quadraticCurveTo(x + 0.08, 1.0 + rnd('ry', i) * 0.1, x + 0.18, 0.98 + rnd('ry', i) * 0.1);
      c.stroke();
    });
  };

  /** Un corallo a cervello: una cupola coi solchi. */
  const cervello = (c, x, y, r, col, solco) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, r, r * 0.75, 0, 0, Math.PI);
    c.fill();
    c.strokeStyle = solco;
    c.lineWidth = 0.012;
    for (let k = 1; k < 4; k++) {
      c.beginPath();
      c.ellipse(x, y, r * (k / 4), r * 0.75 * (k / 4), 0, 0.15, Math.PI - 0.15);
      c.stroke();
    }
  };
  /** Un ventaglio di gorgonia, che la corrente piega di `sw`. */
  const ventaglio = (c, x, y, r, col, sw) => {
    c.strokeStyle = col;
    c.lineWidth = 0.02;
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * (0.15 + (k / 8) * 0.7);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(a) * r * 0.5 + sw * 0.5, y + Math.sin(a) * r * 0.5, x + Math.cos(a) * r + sw, y + Math.sin(a) * r);
      c.stroke();
    }
    c.globalAlpha = 0.5;
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI * (0.15 + (k / 8) * 0.7);
      c.lineTo(x + Math.cos(a) * r + sw, y + Math.sin(a) * r);
    }
    c.fill();
    c.globalAlpha = 1;
  };
  /** Le canne di spugna: tubi tondi col bordo chiaro in cima. */
  const canne = (c, x, y, a, col, lab) => {
    for (const [dx, k] of [
      [-0.07, 0.7],
      [0, 1],
      [0.08, 0.55],
    ]) {
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(x + dx - 0.045, y, 0.09, a * k, 0.04);
      c.fill();
      ovale(c, x + dx, y + a * k, 0.035, 0.014, lab);
    }
  };
  /** Un'alga lunga, a nastro, che ondeggia con la corrente. */
  const alga = (c, x, y, a, col, t, seme) => {
    c.strokeStyle = col;
    c.lineWidth = 0.1;
    c.beginPath();
    c.moveTo(x, y);
    for (let q = 0.1; q <= 1.001; q += 0.1) c.lineTo(x + Math.sin(t * 0.9 + q * 3 + seme) * 0.12 * q, y + a * q);
    c.stroke();
    for (let q = 0.2; q < 1; q += 0.2) ovale(c, x + Math.sin(t * 0.9 + q * 3 + seme) * 0.12 * q + 0.07, y + a * q, 0.1, 0.035, col, 0.5);
  };
  /** Un pesce visto di fianco, che guarda nel verso `v`. */
  const pesce = (c, x, y, s, v, corpo, righe, coda) => {
    c.save();
    c.translate(x, y);
    c.scale(v * s, s);
    ovale(c, 0, 0, 0.1, 0.05, corpo);
    c.fillStyle = corpo;
    c.beginPath();
    c.moveTo(-0.08, 0);
    c.lineTo(-0.15, 0.045 * coda);
    c.lineTo(-0.15, -0.045 * coda);
    c.fill();
    if (righe) for (const dx of [-0.03, 0.03]) rett(c, dx - 0.008, -0.045, 0.016, 0.09, righe);
    disco(c, 0.06, 0.012, 0.01, '#14262e');
    c.restore();
  };

  const mobile = (c, t) => {
    // I raggi di sole che scendono di sbieco dalla superficie e ondeggiano.
    for (let i = 0; i < 7; i++) {
      const x = -X + ((i + 0.5) / 7) * 2 * X + Math.sin(t * 0.3 + i * 1.7) * 0.4;
      c.globalAlpha = 0.1 + 0.07 * Math.sin(t * 0.7 + i * 2.1);
      c.fillStyle = '#e8ffff';
      c.beginPath();
      c.moveTo(x - 0.25, alto);
      c.lineTo(x + 0.25, alto);
      c.lineTo(x - 0.4 + 0.6, FONDO);
      c.lineTo(x - 1.1 + 0.6, FONDO);
      c.fill();
    }
    c.globalAlpha = 1;
    // La manta, lontana, che plana nell'azzurro.
    const mL = 2 * X + 6;
    const mx = X + 3 - ((t * 0.1 + 4) % mL);
    const ala = Math.sin(t * 1.2) * 0.08;
    c.fillStyle = '#2a6a8a';
    c.beginPath();
    c.moveTo(mx - 0.2, 2.8);
    c.quadraticCurveTo(mx, 2.8 + 0.25 + ala, mx + 0.25, 2.8);
    c.quadraticCurveTo(mx, 2.8 - 0.25 - ala, mx - 0.2, 2.8);
    c.fill();
    c.strokeStyle = '#2a6a8a';
    c.lineWidth = 0.012;
    c.beginPath();
    c.moveTo(mx + 0.25, 2.8);
    c.lineTo(mx + 0.6, 2.79);
    c.stroke();
    // La barriera: coralli fermi nella pietra, ma le gorgonie e le alghe si piegano.
    fila('reef', -X - 0.5, X + 0.5, 0.5, 0.45, (x, i) => {
      const y = 1.02 + rnd('ry', i) * 0.12;
      const k = Math.floor(rnd('rk', i) * 4);
      const sw = Math.sin(t * 0.8 + x) * 0.04;
      if (k === 0) cervello(c, x, y, 0.22 + rnd('rr', i) * 0.14, i % 2 ? '#e8a05a' : '#c97ab8', 'rgba(60,30,40,0.35)');
      else if (k === 1) ventaglio(c, x, y, 0.45 + rnd('rr', i) * 0.3, i % 2 ? '#ff6a88' : '#b06ad8', sw);
      else if (k === 2) canne(c, x, y, 0.3 + rnd('rr', i) * 0.25, i % 2 ? '#7a5ac8' : '#ff8a4c', '#ffe0c0');
      else {
        // un'anemone, i tentacoli che si muovono
        for (let q = 0; q < 9; q++) {
          const a = Math.PI * (0.1 + (q / 8) * 0.8) + Math.sin(t * 1.5 + q) * 0.08;
          c.strokeStyle = '#ffb0c8';
          c.lineWidth = 0.025;
          c.beginPath();
          c.moveTo(x, y + 0.05);
          c.lineTo(x + Math.cos(a) * 0.22, y + 0.05 + Math.sin(a) * 0.22);
          c.stroke();
        }
        ovale(c, x, y + 0.03, 0.12, 0.07, '#e05a80');
      }
    });
    // La tartaruga che attraversa piano, remando con le pinne.
    const tL = 2 * X + 4;
    const tx = -X - 2 + ((t * 0.09 + X) % tL);
    const ty = 1.95 + Math.sin(t * 0.4) * 0.1;
    c.save();
    c.translate(tx, ty);
    c.scale(1.6, 1.6);
    c.translate(-tx, -ty);
    const p = Math.sin(t * 1.6);
    for (const [dx, dy, s] of [
      [0.12, 0.08, 1],
      [0.12, -0.08, -1],
      [-0.14, 0.06, 1],
      [-0.14, -0.06, -1],
    ])
      ovale(c, tx + dx, ty + dy + p * 0.03 * s, 0.1, 0.035, '#6a9a5a', s * (0.5 + p * 0.3));
    disco(c, tx + 0.26, ty + 0.01, 0.06, '#7aaa6a');
    ovale(c, tx, ty, 0.22, 0.13, '#8a6a3a');
    ovale(c, tx, ty + 0.02, 0.16, 0.08, '#a8844a');
    c.restore();
    // Il banco di pesci gialli: una nuvola che va e torna, ognuno col suo guizzo.
    const bx = Math.sin(t * 0.12) * (X - 1);
    const by = 1.75 + Math.sin(t * 0.3) * 0.15;
    const v = Math.cos(t * 0.12) > 0 ? 1 : -1;
    for (let i = 0; i < 26; i++) {
      const px = bx + (rnd('bx', i) - 0.5) * 1.4 + Math.sin(t * 2 + i) * 0.04;
      const py = by + (rnd('by', i) - 0.5) * 0.5 + Math.sin(t * 1.7 + i * 2) * 0.03;
      pesce(c, px, py, 0.8 + rnd('bs', i) * 0.4, v, '#ffd84a', null, 1 + Math.sin(t * 8 + i) * 0.3);
    }
    // Tre pesci pagliaccio sopra le anemoni, e due pesci chirurgo blu che passano.
    for (let i = 0; i < 3; i++) pesce(c, -3 + i * 2.8 + Math.sin(t * 0.8 + i) * 0.2, 1.45 + Math.sin(t * 1.1 + i) * 0.05, 1.2, Math.cos(t * 0.8 + i) > 0 ? 1 : -1, '#ff7a2a', '#ffffff', 1);
    for (let i = 0; i < 2; i++) {
      const L = 2 * X + 2;
      pesce(c, X + 1 - ((t * (0.25 + i * 0.08) + i * 4) % L), 2.2 + i * 0.3, 1.6, -1, '#3f6fd8', null, 1 + Math.sin(t * 6 + i) * 0.3);
    }
    // Le meduse che salgono pulsando.
    const alt = Math.min(alto, 6) - z0;
    for (let i = 0; i < 4; i++) {
      const y = z0 + ((t * 0.06 + i / 4 + 0.2) % 1) * alt;
      const x = -X * 0.8 + (i / 3) * 1.6 * X + Math.sin(t * 0.3 + i) * 0.3;
      const pulsa = 1 + 0.15 * Math.sin(t * 2.4 + i);
      c.globalAlpha = 0.75;
      c.fillStyle = '#f2c4f0';
      c.beginPath();
      c.ellipse(x, y, 0.13 * pulsa, 0.1 / pulsa, 0, 0, Math.PI);
      c.fill();
      c.strokeStyle = '#f2c4f0';
      c.lineWidth = 0.012;
      for (let k = -2; k <= 2; k++) {
        c.beginPath();
        c.moveTo(x + k * 0.04, y);
        c.quadraticCurveTo(x + k * 0.05 + Math.sin(t * 2 + k) * 0.04, y - 0.12, x + k * 0.04, y - 0.25);
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    // Le alghe davanti, ai lati della porta, lunghe e verdi.
    fila('alghe', -X - 0.5, X + 0.5, 0.9, 1.1, (x, i) => {
      if (Math.abs(x) < 3) return;
      alga(c, x, 0.9, 1.1 + rnd('aa', i) * 0.9, ['#2a8a5a', '#3aa06a', '#1f6f4a'][i % 3], t, i);
    });
    // Le bolle che salgono, tremolando.
    for (let i = 0; i < 40; i++) {
      const y = z0 + ((t * (0.25 + rnd('bv', i) * 0.25) + rnd('bo', i) * alt) % alt);
      const x = -X + rnd('bq', i) * 2 * X + Math.sin(t * 3 + i) * 0.03;
      const r = 0.015 + rnd('br', i) * 0.03;
      c.strokeStyle = 'rgba(230,255,255,0.8)';
      c.lineWidth = 0.008;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.stroke();
      disco(c, x + r * 0.35, y + r * 0.35, r * 0.25, 'rgba(255,255,255,0.9)');
    }
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(230,255,255,0.12)', (i) => (i % 4 ? Math.min(3.95, cimaV - 0.2) : Math.min(2.95, cimaV - 0.5))), true);
    grana(c, 'rgba(230,255,255,0.06)', 'rgba(10,50,70,0.05)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

export default {
  nome: 'fondale',
  C,
  schermi: {
    on: ['#5ad0e0', '#d6f8fa', '#1d86b0'],
    working: ['#ff9a6a', '#ffe4d4', '#d8604a'],
    luce: 0,
  },
  filo: null,
  aloni: 0,
  portaAccesa: false,
  montanti: 45,
  // La luce che scende dall'acqua: ombre verde mare, la chiave quasi a picco, appena azzurra.
  luci: {
    ambiente: ['#a4c0c4', 1],
    chiave: ['#cfd8cc', 1, [-0.2, 0.1, 1]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
};

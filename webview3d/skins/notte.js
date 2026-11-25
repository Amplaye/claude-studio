/* Claude Studio — l'ufficio in 3D, la pelle «Notte in città»: Miami di notte.
 *
 * =====================================================================
 *  L'INTERFACCIA DI UNA PELLE
 * =====================================================================
 * Una pelle e' un file solo, e dentro c'e' tutto quello che e' suo: i colori,
 * come si dipingono il pavimento e il muro di fondo, le luci, e i pochi mobili
 * che ha solo lei. La pianta, i mobili, le persone e la camera sono di tutti e
 * stanno fuori di qui (props.js, people.js, scene.js): chi ritocca una pelle
 * tocca il suo file e basta. Le tinte vengono da webview/skins.css e room.css,
 * cosi' la stanza piatta e questa dicono la stessa cosa.
 *
 *   export default {
 *     nome      'notte' | 'bali' | 'classico' — lo stesso di `data-skin` sul palco
 *               (la stanza di legno non ha l'attributo, e si chiama 'classico').
 *
 *     C         La tavolozza. I nomi sono quelli che usano i costruttori comuni e
 *               vanno dati tutti (l'elenco e' qui sotto: una voce che manca e' un
 *               mobile nero). `vasi` sono i sei vasi nell'ordine delle piante di
 *               room.js, `verde` quattro verdi dal piu' scuro, `faldoni` i dorsi.
 *               Due sono facoltative, e chi non le da' le ha color `cream`: `tasti`
 *               (la tastiera) e `pomello` (quello della porta).
 *
 *     schermi   { on: [corpo, luce, ombra], working: [corpo, luce, ombra],
 *                 luce: quanta luce fa uno schermo acceso sulla scrivania (0 = niente) }
 *               Le tre tinte sono quelle della pagina che lo schermo mostra. La luce
 *               e' una chiazza sommata sul piano, non una lampada: una lampada vera
 *               si paga a ogni pixel della stanza, e sarebbero otto.
 *
 *     filo      Il colore del filo al neon in cima ai muri, o null: allora al suo
 *               posto c'e' un cordolo di C.wallHi.
 *     aloni     0..1 — quanto si vedono i bagliori attorno a quello che fa luce.
 *               Di giorno 0: un alone al sole e' una macchia.
 *     portaAccesa  true se lo stipite della porta e' una luce (C.porta), false se
 *               e' un legno come gli altri.
 *     montanti  Ogni quante unita' un montante sulla vetrata (0 = nessuno).
 *
 *     luci      { ambiente: [colore, forza], chiave: [colore, forza, [x, y, z]],
 *                 riempi: [colore, forza] } — la chiave e' quella che fa le ombre, e
 *               [x, y, z] e' da che parte viene rispetto al centro della stanza
 *               (pianta: x a est, y verso chi guarda, z in alto). Conta la
 *               direzione, non la lunghezza. Il guscio e le postazioni sono a tinte
 *               piatte: l'ambiente e' il colore delle ombre, e ogni luce in piu' e'
 *               una fila di gradini in piu' — un riempimento a forza 0 non si accende.
 *
 *     sfondo(g, w, h)
 *               Dipinge quello che sta dietro la stanza, su una tela w x h. La
 *               stanza riempie la scheda, quindi si vede solo nel fotogramma in cui
 *               la scheda ha cambiato misura e la stanza non ancora.
 *
 *     pavimento(g, R)
 *               Dipinge il pavimento. `g` e' gia' in pixel di stanza. R = { W, H,
 *               MEZZO (la riga dove finiscono le due stanze di sopra), VANO: [x, w]
 *               la soglia della porta, ghiaia: [{ x, y, r }] attorno alla fontanella }.
 *               `H` qui e' fin dove arriva il pavimento, non la stanza: corre verso
 *               chi guarda oltre il bordo di sotto della scheda, e il salone va
 *               dipinto fin li'.
 *
 *     vetrata(g, w, h, lato, info)
 *               Dipinge un vetro, in pixel di stanza: `lato` e' 'n' per il muro di
 *               fondo — il protagonista della meta' alta: va dal davanzale fin
 *               oltre il bordo di sopra della scheda, e in una scheda alta e' alto
 *               parecchi metri — e 'w' / 'e' per i due di fianco, dove il vetro e'
 *               una fascia dal davanzale al traverso. Tornare `false` vuol dire «da
 *               questo lato niente vetro»: il muro resta pieno.
 *               Puo' tornare una funzione `(lento) => bool`: il motore la chiama a
 *               ogni fotogramma (mai con le animazioni ridotte), con `lento` se la
 *               stanza fatica, e ricarica la trama se torna true. Le tre pelli la
 *               fanno con vivo.js, che si ridipinge da sola quando tocca.
 *               `info` e' per chi vuole dipingere a misura vera invece che in parti
 *               di `h`, e si puo' ignorare: { z0: quanto sta sopra il pavimento il
 *               bordo di sotto, cima: a che altezza la scheda taglia il vetro (piu'
 *               su non si vede), vetri: [x] il centro di ogni vetro fra due
 *               montanti, da sinistra } — tutto in unita' di stanza (kit.js: U ne fa
 *               un metro).
 *
 *     nuvole(g, w, h, i)
 *               Facoltativa. Dipinge una striscia di cielo con le sue nuvole su una
 *               tela trasparente di w x h PIXEL, che si ripete di fianco: il motore
 *               ne stende qualcuna contro la vetrata di fondo, dietro i montanti,
 *               in corsie una sopra l'altra, e le fa scorrere piano — mai con le
 *               animazioni ridotte. `i` e' il numero della corsia. Chi non la da'
 *               ha il cielo che ha dipinto in `vetrata`, fermo.
 *
 *     extra(K)  Quello che ha solo questa pelle. K e' la cassetta dei costruttori,
 *               e si disegna a tratto come il resto della stanza (kit.js, «A
 *               TRATTO»): K.qui(x, y, ry, z, specchio) e' una penna piantata in un
 *               punto della pianta, che scrive in metri nella stanza ferma, e
 *               K.parte(fn) un pezzo che si muove. Poi: K.decalco(trama, x, y, w,
 *               d, z, opzioni) una cosa stesa per terra — con `somma` e' una luce
 *               che si aggiunge a quella che c'e' —, K.tela(w, h) una tela nuova,
 *               K.R la pianta (DESKS, PROPS, W, H, WH…), K.anima(fn) una funzione
 *               chiamata a ogni fotogramma con il tempo in secondi — mai con le
 *               animazioni ridotte — e K.scena la scena di three. K.Q e' il
 *               quadro: `cima` e `giu` dove la scheda taglia la vetrata e il
 *               pavimento, `lungo` e `alto` fin dove arrivano il pavimento e i due
 *               muri di fianco.
 *   }
 * =====================================================================
 *
 * Qui e' Miami negli anni Ottanta, di notte appena dopo il tramonto: il cielo che va
 * dal viola all'arancio, un sole a strisce che affonda nel mare, i grattacieli art
 * deco con i bordi al neon, le palme in controluce. Dentro, muri prugna, mobili
 * laccati petrolio, sedie e divano rosa shocking, il filo al neon magenta in cima ai
 * muri e la ringhiera ciano; per terra terrazzo nero coi frammenti colorati e
 * piastrelle lucide che riflettono il neon. Nessun nome, logo o personaggio: e'
 * uno stile, non un gioco.
 *
 * Tinte piatte e contorno a inchiostro come nelle altre due. Il buio lo fanno il
 * viola e il petrolio, non il nero: i mobili si staccano dal pavimento perche' sono
 * piu' chiari di lui. E si muove (vivo.js): le finestre che si accendono e si
 * spengono, le luci rosse in cima alle torri, i riflessi nell'acqua, il motoscafo,
 * le macchine sul lungomare, il semaforo, le palme, un aereo che passa.
 */
import { quota } from '../quota.js';
import { rnd, TAU } from '../kit.js';
import { disco, grana, misure, panoramaVivo, riflessi } from './vivo.js';

const NEON = { rosa: '#ff3fb4', ciano: '#3ff0ff', viola: '#b98cff', arancio: '#ff8a4c' };

const C = {
  // la stanza
  slab: '#140c26', vuoto: '#0a0618',
  wall: '#3d2766', wallHi: '#5c3d8f', wallLo: '#29194c', infisso: '#2a1a48',
  // Il soppalco: piastrelle petrolio lucide (`soppalco`); la ringhiera e' il neon ciano.
  soppalco: ['#174a5a', '#1b5464', '#0f3442'], ringhiera: NEON.ciano,
  // Il tessuto: rosa shocking, divano e sedie.
  divano: '#e8418f', divanoLo: '#a82a68', cartello: '#1d6f7f', vetro: '#8ff3ff',
  // i mobili: laccati petrolio
  wood: '#1f7383', woodTop: '#2a8c9c', woodHi: '#6fe0e6', woodLo: '#175866', woodDk: '#0d3540',
  chair: '#e8418f', chairLo: '#6a2358',
  leaf: '#3a2466', leafHi: '#53358a', leafLo: '#28184a', porta: '#21b8c4', cabina: '#0d0820', pomello: '#ffd36b',
  // il computer
  off: '#120c26', bezel: '#3a2a62', monLo: '#241a44', ink: '#2a1a40', tasti: '#e6d8f5',
  // il bar, la fontanella, le piante
  cream: '#f1e6f5', steel: '#a8a0c8', carta: '#e8dcf2', caffe: '#5a3520',
  mach: '#3a2a5e', machHi: '#54407e', machLo: '#241a40', spia: '#ff3fb4',
  jar: '#21b8c4', jarHi: '#9ff6ff',
  stone: '#7a68a8', stoneLo: '#58488a', soil: '#1c1236', steam: '#f0d6ff',
  acqua: ['#1d86b0', '#3ff0ff', '#c8fbff'],
  verde: ['#1f6a56', '#2a8468', '#38a07a', '#52bd8c'], fiore: '#ff3fb4',
  vasi: ['#ff9ec7', '#21b8c4', '#ffd36b', '#b98cff', '#ff8a4c', '#f1e6f5'],
  faldoni: ['#ff3fb4', '#21b8c4', '#ffd36b', '#f1e6f5', '#b98cff', '#ff8a4c'],
  pingpong: '#1d6f7f', campo: '#e8418f',
};

// ---- il pavimento: terrazzo nero nelle due stanze di sotto, piastrelle lucide nel salone
const F = {
  terrazzo: '#221836', fuga: '#140d26', schegge: ['#ff3fb4', '#3ff0ff', '#f1e6f5', '#b98cff', '#ffd36b'],
  lastre: ['#2b2048', '#251b40', '#2e2350', '#271d44'], luce: 'rgba(200,170,255,0.14)',
  ghiaia: '#4a3a78', ghiaiaHi: '#7a68b0',
};

function pavimento(g, R) {
  const r = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  // Le due stanze di sotto: terrazzo nero a lastre da ottanta centimetri, con le
  // schegge di marmo colorato sparse. Contate dalla linea di mezzo.
  r(0, 0, R.W, R.MEZZO, F.fuga);
  const lato = 24;
  for (let y = 16, j = 0; y < R.MEZZO; y += lato, j++) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / lato) * lato, i = 0; x < R.W; x += lato, i++) {
      const hh = Math.min(lato, R.MEZZO - y);
      r(x + 0.3, y + 0.3, lato - 0.6, hh - 0.6, F.terrazzo);
      for (let k = 0; k < 12; k++) {
        g.fillStyle = F.schegge[Math.floor(rnd('sc', i, j, k) * F.schegge.length)];
        g.globalAlpha = 0.25 + rnd('sa', i, j, k) * 0.3;
        g.beginPath();
        g.ellipse(x + 1 + rnd('sx', i, j, k) * (lato - 2), y + 1 + rnd('sy', i, j, k) * (hh - 2), 0.3 + rnd('sr', i, j, k) * 0.7, 0.25 + rnd('sq', i, j, k) * 0.4, rnd('so', i, j, k) * 3, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
      r(x + 1.2, y + 1.1, lato - 2.4, 0.4, F.luce);
    }
  }
  // Il salone: lastre lucide da un metro, a scacchi appena diversi, e sopra i
  // riflessi del neon — strisce lunghe rosa e ciano che si sfumano — e uno sbieco di lucido.
  r(0, R.MEZZO, R.W, R.H - R.MEZZO, F.fuga);
  const L2 = 30;
  for (let y = R.MEZZO, j = 0; y < R.H; y += L2, j++) {
    for (let x = R.W / 2 - Math.ceil(R.W / 2 / L2) * L2, i = 0; x < R.W; x += L2, i++) {
      const k = Math.round((x - R.W / 2) / L2);
      g.fillStyle = F.lastre[(k & 1) + 2 * (j & 1)];
      g.beginPath();
      g.roundRect(x + 0.35, y + 0.35, L2 - 0.7, L2 - 0.7, 0.8);
      g.fill();
      r(x + 1.2, y + 1.1, L2 - 2.4, 0.4, F.luce);
    }
  }
  for (let x = R.W / 2 - Math.ceil(R.W / 2 / 75) * 75, i = 0; x < R.W; x += 75, i++) {
    for (const [dx, col] of [
      [0, 'rgba(255,63,180,'],
      [38, 'rgba(63,240,255,'],
    ]) {
      const gr = g.createLinearGradient(0, R.MEZZO, 0, R.H);
      gr.addColorStop(0, col + '0.16)');
      gr.addColorStop(0.5, col + '0.06)');
      gr.addColorStop(1, col + '0)');
      g.fillStyle = gr;
      r(x + dx + 10, R.MEZZO, 3, R.H - R.MEZZO, gr);
      r(x + dx + 14.5, R.MEZZO, 1, R.H - R.MEZZO, gr);
    }
  }
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let x = -R.H; x < R.W; x += 120) {
    g.beginPath();
    g.moveTo(x, R.H);
    g.lineTo(x + 40, R.H);
    g.lineTo(x + 40 + (R.H - R.MEZZO) * 0.6, R.MEZZO);
    g.lineTo(x + (R.H - R.MEZZO) * 0.6, R.MEZZO);
    g.fill();
  }
  r(R.VANO[0], 8, R.VANO[1], 8, C.vuoto);
  for (const q of R.ghiaia) {
    g.fillStyle = F.ghiaia;
    g.beginPath();
    g.arc(q.x, q.y, q.r, 0, TAU);
    g.fill();
    for (let i = 0; i < 60; i++) {
      const a = rnd('ga', i) * TAU;
      const d = Math.sqrt(rnd('gr', i)) * (q.r - 1);
      r(q.x + Math.cos(a) * d - 0.4, q.y + Math.sin(a) * d - 0.4, 0.8, 0.8, F.ghiaiaHi);
    }
  }
}

/** Il soppalco: piastrelle petrolio lucide da ottanta centimetri, con un riflesso di neon ogni tanto. */
function soppalco(g, P) {
  const tinte = ['#174a5a', '#1b5464', '#164656', '#1d5868'];
  g.fillStyle = '#0c2a36';
  g.fillRect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0);
  for (let y = P.y0, j = 0; y < P.y1; y += 24, j++) {
    for (let x = P.x0, i = 0; x < P.x1; x += 24, i++) {
      g.fillStyle = tinte[(i & 1) + 2 * (j & 1)];
      g.beginPath();
      g.roundRect(x + 0.35, y + 0.35, 23.3, 23.3, 0.8);
      g.fill();
      g.fillStyle = 'rgba(160,255,255,0.12)';
      g.fillRect(x + 1.2, y + 1.1, 21.6, 0.4);
    }
  }
  for (let x = P.x0 + 20, i = 0; x < P.x1; x += 90, i++) {
    g.fillStyle = i % 2 ? 'rgba(255,63,180,0.1)' : 'rgba(63,240,255,0.1)';
    g.fillRect(x, P.y0, 3, P.y1 - P.y0);
  }
}

/* ---- la baia dalla vetrata ----
 *
 * Come la campagna della stanza classica, si dipinge in METRI dal pavimento e con la
 * x contata dalla linea di mezzo (vivo.js, `misure`): tutto quello che la vetrata
 * guadagna in altezza e' cielo, e allargando la scheda la citta' si scopre ai lati.
 *
 * Dal fondo: il cielo del dopo tramonto con le prime stelle, il sole a strisce che
 * affonda, lo skyline art deco sull'altra sponda della baia (nel punto del sole si
 * apre, che il sole si veda sul mare), l'acqua coi riflessi, il lungomare coi
 * lampioni e davanti le palme. Fermi il cielo, il sole, i palazzi e il lungomare; si
 * muove quello che sta sopra (vivo.js).
 */
const ORIZZONTE = 2.45;
const RIVA = 1.4;
const LONTANO = -40;
const LUMI = ['#ffd77a', '#ffd77a', '#ffe9b0', '#9ff6ff', '#ff9ed2'];

function vetrata(g, w, h, lato, info = {}) {
  if (lato !== 'n') return false;
  const { X, z0, alto, cima, Xv, cimaV, metri } = misure(w, h, info, 3.7);
  const sx = -0.45 * Math.min(X, 6.2);
  // Quanto cielo si vede sopra l'orizzonte: i palazzi ci stanno dentro, e non escono dal quadro.
  const cielo = Math.min(2.2, Math.max(0.8, cima - ORIZZONTE - 0.15));
  /** I palazzi, contati da LONTANO: sempre gli stessi, per lo strato fermo e per quello che si muove. */
  const palazzi = [];
  for (let x = LONTANO, i = 0; x < X + 1; i++) {
    const largo = 0.42 + rnd('pl', i) * 0.75;
    const t = rnd('tipo', i);
    const tipo = t < 0.38 ? 'torre' : t < 0.68 ? 'hotel' : 'blocco';
    const alto = cielo * (tipo === 'torre' ? 0.42 + rnd('pa', i) * 0.3 : tipo === 'hotel' ? 0.22 + rnd('pa', i) * 0.14 : 0.26 + rnd('pa', i) * 0.24);
    const neon = [NEON.rosa, NEON.ciano, NEON.viola, NEON.ciano][Math.floor(rnd('pn', i) * 4)];
    // Dove c'e' il sole lo skyline si abbassa: il sole si vede, e il suo riflesso pure.
    const vicino = Math.abs(x + largo / 2 - sx) < 1.25;
    if (x + largo > -X - 1 && !vicino) palazzi.push({ x, largo, tipo, alto: tipo === 'hotel' ? alto * 0.9 : alto, neon, i });
    x += largo + (vicino ? 0.1 : rnd('pg', i) * 0.12);
  }
  /** Le finestre di un palazzo: `fn(x, y, fw, fh, k)` per ognuna. */
  const finestre = (p, fn) => {
    const [fw, fh, px, py] = p.tipo === 'hotel' ? [0.05, 0.03, 0.09, 0.09] : [0.035, 0.05, 0.08, 0.11];
    const n = Math.max(1, Math.floor((p.largo - 0.12) / px));
    const m = p.x + p.largo / 2;
    for (let y = ORIZZONTE + 0.08, j = 0; y < ORIZZONTE + p.alto - 0.12; y += py, j++) for (let k = 0; k < n; k++) fn(m - ((n - 1) * px) / 2 - fw / 2 + k * px, y, fw, fh, j * 31 + k);
  };

  const dietro = (c) => {
    // Il cielo: notte in alto, poi viola, magenta, e l'arancio sull'orizzonte.
    const cielo = c.createLinearGradient(0, Math.max(alto, 6), 0, ORIZZONTE);
    cielo.addColorStop(0, '#0b0726');
    cielo.addColorStop(0.35, '#2a1060');
    cielo.addColorStop(0.62, '#6c1f86');
    cielo.addColorStop(0.82, '#d3367e');
    cielo.addColorStop(0.94, '#ff7a4c');
    cielo.addColorStop(1, '#ffb45e');
    c.fillStyle = cielo;
    c.fillRect(-X, ORIZZONTE, 2 * X, alto - ORIZZONTE);
    // Le prime stelle, solo dove il cielo e' gia' scuro.
    for (let i = Math.floor(-X / 0.5); i <= X / 0.5; i++) {
      for (let j = 8; j * 0.5 < alto; j++) {
        const k = rnd('stella', i, j);
        if (k > 0.45) continue;
        const y = (j + rnd('sy', i, j)) * 0.5;
        c.globalAlpha = Math.min(1, (y - 4.0) / 1.2) * (0.5 + k);
        if (c.globalAlpha > 0) disco(c, (i + rnd('sx', i, j)) * 0.5, y, 0.01 + 0.02 * k, k < 0.15 ? '#ffffff' : '#ffc8f0');
      }
    }
    c.globalAlpha = 1;
    // Il sole a strisce: il bagliore, poi il disco dal giallo al rosa, tagliato da
    // fasce che si allargano scendendo. Affonda per meta' nel mare.
    const sy = ORIZZONTE + 0.22;
    const R = 0.78;
    const al = c.createRadialGradient(sx, sy, 0, sx, sy, 2.4);
    al.addColorStop(0, 'rgba(255,140,90,0.55)');
    al.addColorStop(0.4, 'rgba(255,70,150,0.22)');
    al.addColorStop(1, 'rgba(255,70,150,0)');
    c.fillStyle = al;
    c.fillRect(sx - 2.4, ORIZZONTE, 4.8, 2.4);
    c.save();
    c.beginPath();
    c.rect(-X, ORIZZONTE, 2 * X, 3);
    for (let k = 0; k < 6; k++) {
      const y = sy + 0.36 - k * 0.12;
      c.rect(sx - R, y, 2 * R, 0.012 + k * 0.012);
    }
    c.clip('evenodd');
    const disc = c.createLinearGradient(0, sy + R, 0, sy - R * 0.3);
    disc.addColorStop(0, '#ffe76a');
    disc.addColorStop(0.5, '#ff9a4a');
    disc.addColorStop(1, '#ff3f8f');
    disco(c, sx, sy, R, disc);
    c.restore();
    // Lo skyline lontano: una fila bassa di sagome, con poche luci.
    c.fillStyle = '#3a1858';
    for (let x = LONTANO, i = 0; x < X + 1; i++) {
      const lw = 0.25 + rnd('ll', i) * 0.4;
      const lh = 0.2 + rnd('lh', i) * 0.45;
      if (x + lw > -X - 1 && Math.abs(x - sx) > 1.1) c.fillRect(x, ORIZZONTE - 0.02, lw + 0.005, lh);
      x += lw;
    }
    // I palazzi: il corpo, la faccia che prende il tramonto, il coronamento, i bordi al neon, le finestre spente.
    for (const p of palazzi) {
      const { x, largo: lw, alto: ph, tipo, neon } = p;
      const top = ORIZZONTE + ph;
      const corpo = tipo === 'hotel' ? '#2c1552' : tipo === 'torre' ? '#24124a' : '#2f1856';
      c.fillStyle = corpo;
      c.beginPath();
      if (tipo === 'hotel') c.roundRect(x, ORIZZONTE - 0.02, lw, ph + 0.02, [0, 0, 0.12, 0.12]);
      else c.rect(x, ORIZZONTE - 0.02, lw, ph + 0.02);
      c.fill();
      c.fillStyle = 'rgba(255,120,160,0.16)';
      c.fillRect(x, ORIZZONTE, lw * 0.18, ph - 0.04);
      finestre(p, (fx, fy, fw, fh) => {
        c.fillStyle = 'rgba(120,80,200,0.35)';
        c.fillRect(fx, fy, fw, fh);
      });
      c.shadowColor = neon;
      c.shadowBlur = 6;
      c.strokeStyle = neon;
      c.lineWidth = 0.016;
      if (tipo === 'torre') {
        // Il coronamento a gradoni, la guglia, e il neon sugli spigoli e sui gradini.
        const passi = 2 + (p.i % 2);
        let [a, b, y] = [x, x + lw, top];
        c.fillStyle = corpo;
        for (let s = 0; s < passi; s++) {
          const d = (b - a) * 0.16;
          const sh = 0.12 + s * 0.02;
          c.fillRect(a + d, y - 0.005, b - a - 2 * d, sh);
          c.beginPath();
          c.moveTo(a, y);
          c.lineTo(a + d, y);
          c.lineTo(a + d, y + sh);
          c.moveTo(b, y);
          c.lineTo(b - d, y);
          c.lineTo(b - d, y + sh);
          c.stroke();
          [a, b, y] = [a + d, b - d, y + sh];
        }
        const m = (a + b) / 2;
        c.fillRect(m - 0.012, y, 0.024, 0.32);
        c.beginPath();
        c.moveTo(m, y);
        c.lineTo(m, y + 0.3);
        c.stroke();
        c.beginPath();
        c.moveTo(x, ORIZZONTE + 0.02);
        c.lineTo(x, top);
        c.moveTo(x + lw, ORIZZONTE + 0.02);
        c.lineTo(x + lw, top);
        c.stroke();
        p.cima = [m, y + 0.33];
      } else if (tipo === 'hotel') {
        // L'hotel basso: gli angoli tondi, tre fasce al neon e la pinna in mezzo.
        for (let k = 1; k <= 2; k++) {
          c.beginPath();
          c.moveTo(x + 0.03, ORIZZONTE + (ph * k) / 3);
          c.lineTo(x + lw - 0.03, ORIZZONTE + (ph * k) / 3);
          c.stroke();
        }
        c.beginPath();
        c.roundRect(x, ORIZZONTE, lw, ph, [0, 0, 0.12, 0.12]);
        c.stroke();
        c.fillStyle = '#3a1d66';
        c.fillRect(x + lw / 2 - 0.04, ORIZZONTE + ph - 0.05, 0.08, 0.3);
        c.strokeStyle = p.i % 2 ? NEON.rosa : NEON.ciano;
        c.strokeRect(x + lw / 2 - 0.04, ORIZZONTE + ph - 0.05, 0.08, 0.3);
      } else {
        c.beginPath();
        c.moveTo(x, top);
        c.lineTo(x + lw, top);
        c.stroke();
      }
      c.shadowBlur = 0;
    }
    // L'acqua della baia: il cielo rovesciato e piu' scuro.
    const acqua = c.createLinearGradient(0, ORIZZONTE, 0, RIVA);
    acqua.addColorStop(0, '#7a2a7e');
    acqua.addColorStop(0.25, '#3f1766');
    acqua.addColorStop(1, '#170a33');
    c.fillStyle = acqua;
    c.fillRect(-X, RIVA, 2 * X, ORIZZONTE - RIVA - 0.02);
    // Il lungomare: il muretto, la strada, il marciapiede e i lampioni accesi.
    c.fillStyle = '#2a1648';
    c.fillRect(-X, RIVA - 0.05, 2 * X, 0.05);
    c.fillStyle = NEON.ciano;
    c.fillRect(-X, RIVA - 0.012, 2 * X, 0.01);
    c.fillStyle = '#1a0e30';
    c.fillRect(-X, z0, 2 * X, RIVA - 0.05 - z0);
    c.fillStyle = '#ffd36b';
    for (let x = Math.floor(-X); x < X; x += 0.5) c.fillRect(x, 1.18, 0.22, 0.008);
    for (let x = LONTANO + 0.6; x < X + 1; x += 2.2) {
      if (x < -X - 1) continue;
      c.fillStyle = '#2e1a50';
      c.fillRect(x - 0.012, RIVA - 0.05, 0.024, 0.5);
      c.fillRect(x - 0.012, RIVA + 0.43, 0.12, 0.018);
      const al2 = c.createRadialGradient(x + 0.1, RIVA + 0.42, 0, x + 0.1, RIVA + 0.42, 0.3);
      al2.addColorStop(0, 'rgba(255,190,120,0.55)');
      al2.addColorStop(1, 'rgba(255,190,120,0)');
      c.fillStyle = al2;
      c.fillRect(x - 0.2, RIVA + 0.12, 0.6, 0.6);
      disco(c, x + 0.1, RIVA + 0.42, 0.025, '#ffe2a8');
    }
  };

  const mobile = (c, t) => {
    // Le finestre accese: ognuna ha il suo turno, e ogni tanto si spegne o si accende.
    for (const p of palazzi) {
      finestre(p, (fx, fy, fw, fh, k) => {
        const turno = Math.floor(t / (6 + rnd('ft', p.i, k) * 14) + rnd('fo', p.i, k) * 9);
        const q = rnd('fa', p.i, k, turno);
        if (q > 0.42) return;
        c.fillStyle = LUMI[Math.floor(rnd('fc', p.i, k) * LUMI.length)];
        c.fillRect(fx, fy, fw, fh);
      });
      // La luce rossa in cima alle torri, che lampeggia.
      if (p.cima && Math.sin(t * 2.6 + p.i * 1.7) > 0.2) {
        c.fillStyle = 'rgba(255,60,80,0.35)';
        disco(c, p.cima[0], p.cima[1], 0.06, 'rgba(255,60,80,0.35)');
        disco(c, p.cima[0], p.cima[1], 0.022, '#ff4a5a');
      }
    }
    // I riflessi nell'acqua: sotto ogni palazzo una colonna di trattini del suo neon, mossa dalle onde.
    for (const p of palazzi) {
      c.fillStyle = p.neon;
      for (let y = ORIZZONTE - 0.06, k = 0; y > RIVA + 0.05; y -= 0.055, k++) {
        const f = (y - RIVA) / (ORIZZONTE - RIVA);
        c.globalAlpha = 0.12 + 0.4 * f;
        const ox = Math.sin(t * 2.2 + k * 1.3 + p.i) * 0.03;
        c.fillRect(p.x + p.largo * 0.2 + ox, y, p.largo * (0.25 + 0.3 * rnd('rw', p.i, k)), 0.012);
      }
    }
    // Il riflesso del sole: fasce arancio e rosa che si stringono verso riva e tremano.
    for (let k = 0; k < 14; k++) {
      const y = ORIZZONTE - 0.05 - k * 0.075;
      if (y < RIVA + 0.05) break;
      const lw = (0.95 - k * 0.055) * (0.85 + 0.15 * Math.sin(t * 2 + k));
      c.globalAlpha = 0.75 - k * 0.04;
      c.fillStyle = k < 5 ? '#ffb45e' : '#ff5a9a';
      c.fillRect(sx - lw + Math.sin(t * 1.4 + k * 0.8) * 0.05, y, 2 * lw, 0.018);
    }
    c.globalAlpha = 1;
    // Le onde: trattini viola chiaro che scorrono.
    c.fillStyle = 'rgba(200,150,255,0.35)';
    for (let k = 0; k < 9; k++) {
      const y = RIVA + 0.12 + k * 0.11;
      for (let x = -X + ((t * (0.05 + k * 0.01) + k * 0.7) % 1.3) - 1.3; x < X; x += 1.3) c.fillRect(x, y, 0.25 + (k % 3) * 0.1, 0.008);
    }
    // Il motoscafo: bianco, con la luce rosa sotto e la scia, che attraversa la baia.
    const L = 2 * X + 3;
    const mx = -X - 1.5 + ((t * 0.35) % L);
    const my = 1.72;
    c.fillStyle = 'rgba(255,255,255,0.55)';
    c.beginPath();
    c.moveTo(mx - 0.12, my + 0.01);
    c.lineTo(mx - 0.9, my - 0.01);
    c.lineTo(mx - 0.9, my + 0.025);
    c.fill();
    c.fillStyle = 'rgba(255,63,180,0.45)';
    c.fillRect(mx - 0.16, my - 0.025, 0.36, 0.02);
    c.fillStyle = '#f6eefc';
    c.beginPath();
    c.moveTo(mx - 0.16, my);
    c.lineTo(mx + 0.22, my);
    c.lineTo(mx + 0.13, my + 0.05);
    c.lineTo(mx - 0.16, my + 0.05);
    c.fill();
    c.fillStyle = '#3ff0ff';
    c.fillRect(mx - 0.06, my + 0.05, 0.1, 0.03);
    // L'aereo: lento, alto, con le luci che lampeggiano.
    const ax = X + 1 - ((t * 0.12) % (2 * X + 2));
    const ay = Math.min(cima - 0.5, 4.6);
    if (Math.sin(t * 5) > 0.3) disco(c, ax, ay, 0.02, '#ff4a5a');
    if (Math.sin(t * 5 + 2) > 0.5) disco(c, ax + 0.12, ay, 0.018, '#ffffff');
    // Le macchine sul lungomare: fari bianchi da una parte, luci rosse dall'altra.
    for (let k = 0; k < 7; k++) {
      const v = k % 2 ? 1 : -1;
      const x = v > 0 ? -X - 1 + ((t * (0.5 + k * 0.07) + k * 3.1) % L) : X + 1 - ((t * (0.45 + k * 0.06) + k * 2.7) % L);
      const y = v > 0 ? 1.1 : 1.22;
      const col = ['#3ff0ff', '#ff3fb4', '#f1e6f5', '#ffd36b', '#b98cff', '#ff8a4c', '#21b8c4'][k];
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(x - 0.16, y, 0.32, 0.05, 0.02);
      c.roundRect(x - 0.08, y + 0.04, 0.16, 0.04, 0.02);
      c.fill();
      c.fillStyle = '#120a24';
      c.fillRect(x - 0.06, y + 0.05, 0.12, 0.025);
      const fari = c.createLinearGradient(x + v * 0.16, 0, x + v * 0.6, 0);
      fari.addColorStop(0, 'rgba(255,245,200,0.6)');
      fari.addColorStop(1, 'rgba(255,245,200,0)');
      c.fillStyle = fari;
      c.beginPath();
      c.moveTo(x + v * 0.16, y + 0.035);
      c.lineTo(x + v * 0.6, y + 0.07);
      c.lineTo(x + v * 0.6, y);
      c.fill();
      disco(c, x - v * 0.155, y + 0.025, 0.014, '#ff3a4a');
    }
    // Il semaforo all'incrocio: verde, giallo, rosso, ognuno al suo turno.
    for (let x = LONTANO + 1.7; x < X + 1; x += 6.6) {
      if (x < -X - 1) continue;
      c.fillStyle = '#2e1a50';
      c.fillRect(x - 0.01, 1.3, 0.02, 0.36);
      c.fillRect(x - 0.035, 1.58, 0.07, 0.17);
      const fase = (t + x) % 10;
      const acceso = fase < 5 ? 2 : fase < 6.5 ? 1 : 0;
      ['#ff3a4a', '#ffc94a', '#3aff9a'].forEach((col, k) => disco(c, x, 1.72 - k * 0.05, 0.016, k === acceso ? col : '#3a2458'));
    }
    // Le palme in controluce: tronco e fronde scure, un filo rosa dove le prende il cielo.
    const palma = (x, y, alta, piega, seme) => {
      const sw = Math.sin(t * 0.8 + x * 0.7) * 0.6 + Math.sin(t * 1.5 + x) * 0.4;
      const pg = piega + sw * 0.03;
      const [cx, cy] = [x + pg, y + alta];
      c.strokeStyle = '#140820';
      c.lineWidth = 0.1;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + pg * 0.1, y + alta * 0.6, cx, cy);
      c.stroke();
      const Lf = 0.55 + alta * 0.18;
      for (let i = 0; i < 9; i++) {
        const a = ((-205 + i * 28.75 + (rnd(seme, 'fa', i) - 0.5) * 14 + sw * (6 + (i % 3) * 3)) * Math.PI) / 180;
        const l = Lf * (0.8 + rnd(seme, 'fl', i) * 0.35);
        const tx = cx + Math.cos(a) * l;
        const ty = cy - Math.sin(a) * l * 0.7 - l * 0.38;
        const mx2 = cx + Math.cos(a) * l * 0.55;
        const my2 = cy - Math.sin(a) * l * 0.55 + l * 0.3;
        c.fillStyle = '#140820';
        c.beginPath();
        c.moveTo(cx, cy);
        c.quadraticCurveTo(mx2, my2, tx, ty);
        c.quadraticCurveTo(mx2, my2 - l * 0.3, cx, cy);
        c.fill();
        c.strokeStyle = 'rgba(255,80,170,0.55)';
        c.lineWidth = 0.012;
        c.beginPath();
        c.moveTo(cx, cy);
        c.quadraticCurveTo(mx2, my2, tx, ty);
        c.stroke();
      }
    };
    for (let x = LONTANO, i = 0; x < X + 2; x += 1.6 + rnd('palme', i) * 1.6, i++) {
      if (x < -X - 2 || Math.abs(x) < 1.5) continue;
      palma(x, 0.95, 1.5 + rnd('pa', i) * 0.55, (x < 0 ? 1 : -1) * (0.2 + rnd('pp', i) * 0.45) * (rnd('pv', i) < 0.25 ? -1 : 1), 'p' + i);
    }
  };

  const davanti = (c) => {
    metri(c, () => riflessi(c, info, Xv, 'rgba(220,190,255,0.08)', (i) => Math.min(i % 4 ? 4.6 : 4.1, cimaV - 0.2)), true);
    grana(c, 'rgba(255,170,230,0.05)', 'rgba(6,2,20,0.1)');
  };

  return panoramaVivo(g, (c) => metri(c, dietro), (c, t) => metri(c, () => mobile(c, t)), davanti);
}

/* Una striscia di cielo con la sua nuvola: bassa, lunga, color prugna, col bordo di
   sotto rosa dove la prende il tramonto. Una sola per striscia, e nella meta' alta:
   cosi' la corsia piu' bassa passa sopra i tetti e non davanti. Il motore la ripete
   di fianco e la fa scorrere. */
const NUVOLA = ['#5a2a86', '#c8408f'];
function nuvole(g, w, h, i) {
  g.save();
  g.scale(w / 512, h / 128);
  const una = (cx, cy, s) => {
    for (const [c, dy] of [
      [NUVOLA[1], 4 * s],
      [NUVOLA[0], 0],
    ]) {
      g.save();
      g.beginPath();
      g.rect(0, 0, 512, cy + dy + 5 * s);
      g.clip();
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(cx - 58 * s, cy + dy - 6 * s, 114 * s, 11 * s, 5 * s);
      for (const [x, y, r] of [
        [-38, 0, 10],
        [-14, -6, 14],
        [14, -3, 12],
        [38, 1, 9],
      ]) {
        g.moveTo(cx + x * s + r * s, cy + y * s + dy);
        g.arc(cx + x * s, cy + y * s + dy, r * s, 0, TAU);
      }
      g.fill();
      g.restore();
    }
  };
  g.globalAlpha = 0.85;
  una(130 + rnd('nu', i, 0) * 250, 28 + rnd('nu', i, 1) * 16, 0.8 + rnd('nu', i, 2) * 0.4);
  g.restore();
}

/** Dietro la stanza: non si vede mai, se non nel fotogramma in cui la scheda cambia misura. Il colore dei muri, cosi' non lampeggia. */
function sfondo(g, w, h) {
  g.fillStyle = C.wallLo;
  g.fillRect(0, 0, w, h);
}

/* Quello che ha solo la notte: la pozza di luce sotto ogni scrivania, una rosa e
   una ciano. A tinte piatte — due ovali uno nell'altro, non una sfumatura — e tutte
   in una trama sola stesa sotto il blocco dei banchi. */
function extra(K) {
  // Una trama per piano: le scrivanie di sotto e quelle del soppalco.
  pozze(K, K.R.DESKS.slice(0, K.R.DI_SOTTO));
  pozze(K, K.R.DESKS.slice(K.R.DI_SOTTO));
}

function pozze(K, D) {
  if (!D.length) return;
  const x0 = Math.min(...D.map((b) => b.x)) - 30;
  const y0 = Math.min(...D.map((b) => b.b)) - 50;
  const w = Math.max(...D.map((b) => b.x)) + 78 - x0;
  const d = Math.max(...D.map((b) => b.b)) + 20 - y0;
  const PPU = Math.min(2, 2048 / w);
  const { g, tex } = K.tela(w * PPU, d * PPU);
  g.scale(PPU, PPU);
  D.forEach((b, i) => {
    g.fillStyle = i % 2 ? 'rgba(255,63,180,0.07)' : 'rgba(63,240,255,0.06)';
    for (const [rx, ry] of [
      [36, 20],
      [24, 13],
    ]) {
      g.beginPath();
      g.ellipse(b.x + 24 - x0, b.b - 14 - y0, rx, ry, 0, 0, TAU);
      g.fill();
    }
  });
  tex.needsUpdate = true;
  K.decalco(tex, x0, y0, w, d, 0.08 + quota(D[0].x, D[0].b), { somma: true });
}

export default {
  nome: 'notte',
  C,
  schermi: {
    on: ['#3ff0ff', '#c8fbff', '#1d86b0'],
    working: ['#ff3fb4', '#ffd0ee', '#b0257a'],
    luce: 40,
  },
  filo: NEON.rosa,
  // Un alone leggero attorno ai neon: e' Miami, ma un bagliore grande e' una macchia.
  aloni: 0.35,
  portaAccesa: false,
  montanti: 45,
  // Due luci, a tinte piatte. L'ambiente e' il colore di ogni ombra, ed e' lui a
  // fare la notte: un viola che lascia leggere una faccia. La chiave viene dalla
  // vetrata, dal tramonto, e ci aggiunge quello che manca per arrivare a un bianco
  // appena rosato.
  luci: {
    ambiente: ['#9a88d8', 1],
    chiave: ['#d8b8a6', 1, [0.5, 0.3, 0.8]],
    riempi: ['#ffffff', 0],
  },
  sfondo,
  pavimento,
  soppalco,
  vetrata,
  nuvole,
  extra,
};

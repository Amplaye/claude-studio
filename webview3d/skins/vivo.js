/* Claude Studio — l'ufficio in 3D: il panorama che si muove, per tutte le pelli.
 *
 * Non e' una pelle: sono gli attrezzi che le tre pelli usano per la vetrata.
 *
 * Una vetrata viva si dipinge in tre strati. `dietro` una volta sola (il cielo, i
 * monti: quello che sta fermo), `davanti` una volta sola su una tela trasparente (le
 * strisce di luce sul vetro e la grana), e `mobile(g, t)` a ogni giro, fra i due:
 * onde, palme, macchine. Un giro e' due copie di tela e quello che si muove, e
 * succede al piu' FPS volte al secondo.
 *
 * Chi la fa girare: il motore (office3d.js) chiama a ogni fotogramma la funzione che
 * `vetrata` torna, con `lento` se la stanza fatica; lei si ridipinge solo quando
 * tocca, e dice se l'ha fatto. Con le animazioni ridotte resta il primo giro, fermo.
 */
import { TAU, U, rnd } from '../kit.js';

/** Quante volte al secondo si ridipinge la vetrata: ogni giro e' tutta la trama da rimandare alla scheda grafica. */
const FPS = 12;

export function panoramaVivo(g, dietro, mobile, davanti) {
  const { width, height } = g.canvas;
  const T = g.getTransform();
  const tela = () => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  };
  dietro(g);
  const fondo = tela();
  fondo.getContext('2d').drawImage(g.canvas, 0, 0);
  const vetro = tela();
  const v = vetro.getContext('2d');
  v.setTransform(T);
  davanti(v);
  const copia = (c) => {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(c, 0, 0);
    g.restore();
  };
  const giro = (t) => {
    copia(fondo);
    g.save();
    mobile(g, t);
    g.restore();
    copia(vetro);
  };
  giro(0);
  let quando = -1;
  /** `lento`: la stanza stessa fatica (meno di nove fotogrammi al secondo), e la vetrata si ridipinge due volte al secondo. */
  const vivo = (lento) => {
    const t = performance.now() / 1000;
    if (t - quando < (lento === true ? 0.5 : 1 / FPS) - 0.004) return false;
    quando = t;
    giro(t);
    return true;
  };
  return vivo;
}

/**
 * Le misure di una vetrata in metri: `metri(c, fn)` disegna con l'origine a terra in
 * mezzo e la y in su. `pieno` e' fin dove deve arrivare la vetrata perche' il
 * paesaggio si veda tutto: se la scheda ne taglia di piu' (la camera vicina lascia
 * una striscia), il paesaggio non si taglia ma si rimpicciolisce attorno al
 * davanzale, fino a poco piu' di meta'. Allora X, alto e cima sono quelli del
 * paesaggio rimpicciolito; `Xv` e `cimaV` quelli del vetro, e `metri(c, fn, true)`
 * disegna sul vetro (le strisce di luce).
 */
export function misure(w, h, info, pieno = 0) {
  const z0 = (info.z0 || 0) / U;
  const Xv = w / U / 2;
  const altoV = z0 + h / U;
  const cimaV = info.cima ? info.cima / U : altoV - 0.5;
  const k = pieno ? Math.min(1, Math.max(0.55, (cimaV - z0) / (pieno - z0))) : 1;
  const su = (y) => z0 + (y - z0) / k;
  const metri = (c, fn, vetro) => {
    const s = vetro ? 1 : k;
    c.save();
    c.translate(w / 2, h);
    c.scale(U * s, -U * s);
    c.translate(0, -z0);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    fn(c);
    c.restore();
  };
  return { z0, X: Xv / k, alto: su(altoV), cima: su(cimaV), Xv, cimaV, metri };
}

export const disco = (c, x, y, r, col) => {
  c.fillStyle = col;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
};
export const ovale = (c, x, y, rx, ry, col, rot = 0) => {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
};

/** Le strisce di luce di sbieco su un vetro si' e uno no. `alte(i)` a che altezza. */
export function riflessi(c, info, X, col, alte) {
  c.fillStyle = col;
  (info.vetri || []).forEach((v, i) => {
    if (i % 2) return;
    const cx = v / U - X;
    const y = alte(i);
    for (const [dx, lw] of [
      [0, 0.2],
      [0.3, 0.07],
    ]) {
      c.beginPath();
      c.moveTo(cx - 0.25 + dx, y);
      c.lineTo(cx - 0.25 + dx + lw, y);
      c.lineTo(cx - 0.62 + dx + lw, y - 0.62);
      c.lineTo(cx - 0.62 + dx, y - 0.62);
      c.fill();
    }
  });
}

/** La grana della carta: puntini radi, in pixel di tela e non di stanza. */
export function grana(c, chiaro, scuro) {
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  const { width: pw, height: ph } = c.canvas;
  for (let i = 0, n = (pw * ph) / 1600; i < n; i++) {
    c.fillStyle = i % 2 ? chiaro : scuro;
    c.fillRect(rnd('gx', i) * pw, rnd('gy', i) * ph, 2 + rnd('gw', i) * 3, 2);
  }
  c.restore();
}

/** Un uccello in volo: due archi, le ali che battono con `b` (-1..1). */
export function uccello(c, x, y, s, b, col) {
  c.strokeStyle = col;
  c.lineWidth = 0.018 * s;
  const a = 0.05 * s * b;
  c.beginPath();
  c.moveTo(x - 0.1 * s, y + a);
  c.quadraticCurveTo(x - 0.05 * s, y + 0.045 * s + a * 0.6, x, y);
  c.quadraticCurveTo(x + 0.05 * s, y + 0.045 * s + a * 0.6, x + 0.1 * s, y + a);
  c.stroke();
}

/** Un sole coi raggi: il tepore, i dodici raggi che girano piano con `t`, il disco. */
export function sole(c, x, y, t, [tepore, raggi, disc]) {
  const al = c.createRadialGradient(x, y, 0, x, y, 1.6);
  al.addColorStop(0, tepore);
  al.addColorStop(1, 'rgba(255,240,190,0)');
  c.fillStyle = al;
  c.fillRect(x - 1.6, y - 1.6, 3.2, 3.2);
  c.fillStyle = raggi;
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12 + 0.12 + t * 0.05;
    const r = (i % 2 ? 0.56 : 0.78) * (1 + 0.06 * Math.sin(t * 1.3 + i));
    c.beginPath();
    c.moveTo(x + Math.cos(a - 0.085) * 0.33, y + Math.sin(a - 0.085) * 0.33);
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    c.lineTo(x + Math.cos(a + 0.085) * 0.33, y + Math.sin(a + 0.085) * 0.33);
    c.fill();
  }
  disco(c, x, y, 0.3, disc);
}

/* Claude Studio — l'ufficio in 3D: i mobili del soppalco.
 *
 * Sono i gemelli a volumi dei mobili disegnati che room.js ha aggiunto con i due
 * piani (`DISEGNATI`): il divano, il cucinino e il frigo, il ping-pong e il
 * calcetto della sala giochi; il tavolo tondo con le sue dodici sedie, la lavagna
 * e la porta a vetri (scorrevole) della sala riunioni; e il cartello. Stessa regola del resto
 * di mobili.js: una penna piantata dove sta il mobile nella pianta (K.qui, che sa
 * gia' a che piano), forme tonde, tinte piatte e il contorno a inchiostro — tutto
 * nel lotto della stanza, cosi' dodici sedie non sono dodici chiamate al disegno.
 *
 * Le misure della pianta sono l'ingombro: qui si da' solo la terza misura. In
 * metri, con la penna nel centro dell'ingombro: x a destra, z verso chi guarda.
 * Le tinte arrivano dalla pelle; quelle che una pelle non ha hanno il colore della
 * foto da cui viene la pianta.
 */
import { THREE, U, TAU } from './kit.js';
import { quota } from './quota.js';

export function arredi(K, B) {
  const { C } = K;
  const rosa = C.divano || '#e64f93';
  const rosaLo = C.divanoLo || '#c23a73';
  const bianco = C.cream;
  const ferro = C.ringhiera || C.steel;
  /** La penna nel centro dell'ingombro di `m`, girata di `ry`. */
  const centro = (m, ry = 0) => K.qui(m.x + m.w / 2, m.b - m.h / 2, ry);
  const mezzi = (m) => [m.w / U / 2, m.h / U / 2];

  /** Il divano ad angolo: lo schienale verso la vetrata, il bracciolo a sinistra, tre cuscini. Basso: il cuscino arriva all'altezza delle sedie (SEDILE_M), perche' quando la stanza e' piena ci si lavora seduti col portatile in grembo. */
  function divano(m) {
    const q = centro(m);
    const [a, b] = mezzi(m);
    q.box(a * 2, 0.11, b * 2, 0, 0.06, 0, rosaLo, { r: 0.05 });
    q.box(a * 2 - 0.08, 0.16, b * 2 - 0.36, 0.04, 0.17, 0.12, rosa, { r: 0.04 });
    q.box(a * 2, 0.6, 0.26, 0, 0.17, -b + 0.13, rosa, { r: 0.04 });
    q.box(0.24, 0.32, b * 2, -a + 0.12, 0.17, 0, rosa, { r: 0.04 });
    for (const k of [-1, 0, 1]) q.box(0.36, 0.3, 0.14, k * 0.4 + 0.1, 0.33, -b + 0.32, k ? rosa : C.cream, { r: 0.04, rx: -0.2 });
    for (const [x, z] of [[-a + 0.08, -b + 0.08], [a - 0.08, -b + 0.08], [-a + 0.08, b - 0.08], [a - 0.08, b - 0.08]]) q.cyl(0.03, 0.025, 0.06, x, 0, z, C.woodLo, { n: 8, filo: 0.005 });
  }

  /** Il cucinino: un mobile basso col piano chiaro, il bollitore e due tazze. */
  function cucinino(m) {
    const q = centro(m);
    const [a, b] = mezzi(m);
    q.box(a * 2, 0.86, b * 2, 0, 0, 0, C.wood, { r: 0.03 });
    q.slab(a * 2 + 0.04, b * 2 + 0.04, 0.04, 0, 0.86, 0, C.stone, { r: 0.02 });
    for (const x of [-a / 2, a / 2]) q.box(a - 0.06, 0.7, 0.02, x, 0.08, b, C.woodTop || C.wood, { r: 0.015, filo: 0.006 });
    q.cyl(0.07, 0.08, 0.18, -a + 0.18, 0.9, -0.05, C.bezel, { n: 12 });
    q.box(0.05, 0.03, 0.03, -a + 0.27, 1.02, -0.05, C.bezel, { r: 0.01, filo: 0.005 });
    for (const [x, c] of [[0.05, C.vasi ? C.vasi[1] : rosa], [0.22, C.jar || '#5fb7c3']]) q.cyl(0.04, 0.035, 0.09, x, 0.9, 0.05, c, { n: 10, filo: 0.006 });
  }

  /** Il frigo: alto, bianco, la riga del freezer e due maniglie. */
  function frigo(m) {
    const q = centro(m);
    const [a, b] = mezzi(m);
    q.box(a * 2, 1.75, b * 2, 0, 0, 0, bianco, { r: 0.04 });
    q.box(a * 2 - 0.02, 0.015, 0.02, 0, 1.2, b, C.steel, { filo: 0.004 });
    for (const [y, h] of [[1.3, 0.3], [0.5, 0.55]]) q.box(0.03, h, 0.04, a - 0.08, y, b + 0.02, C.steel, { r: 0.01, filo: 0.005 });
  }

  /** Il ping-pong: il piano blu col bordo e la linea bianca, la rete in mezzo, quattro gambe. */
  function pingpong(m) {
    const q = centro(m);
    const [a, b] = mezzi(m);
    const blu = C.pingpong || '#2c5d8f';
    q.slab(a * 2, b * 2, 0.04, 0, 0.72, 0, bianco, { r: 0.01, b: 0.005 });
    q.slab(a * 2 - 0.06, b * 2 - 0.06, 0.045, 0, 0.72, 0, blu, { r: 0.01, b: 0.004 });
    q.cube(a * 2 - 0.1, 0.004, 0.02, 0, 0.765, 0, bianco, { filo: 0 });
    q.box(0.02, 0.15, b * 2 + 0.08, 0, 0.765, 0, C.cream, { r: 0.005, filo: 0.005 });
    for (const [x, z] of [[-a + 0.2, -b + 0.15], [a - 0.2, -b + 0.15], [-a + 0.2, b - 0.15], [a - 0.2, b - 0.15]]) q.box(0.06, 0.72, 0.06, x, 0, z, C.bezel, { r: 0.015 });
    // Due racchette e una pallina, lasciate li'.
    for (const [x, c] of [[-a + 0.35, '#d04848'], [a - 0.4, '#2e2e2e']]) q.disc(0.08, 0.015, x, 0.765, 0.1, c, { n: 12, filo: 0.005 });
    q.sph(0.022, 0.2, 0.787, -0.12, '#ffffff', { n: 8, filo: 0.004 });
  }

  /** Il calcetto: il cassone di legno, il campo verde e le stecche di traverso con le manopole. */
  function calcetto(m) {
    const q = centro(m);
    const [a, b] = mezzi(m);
    q.box(a * 2, 0.18, b * 2, 0, 0.7, 0, C.wood, { r: 0.03 });
    q.cube(a * 2 - 0.12, 0.01, b * 2 - 0.12, 0, 0.86, 0, C.campo || '#3e8f4f', { filo: 0 });
    for (const [x, z] of [[-a + 0.1, -b + 0.1], [a - 0.1, -b + 0.1], [-a + 0.1, b - 0.1], [a - 0.1, b - 0.1]]) q.box(0.08, 0.7, 0.08, x, 0, z, C.woodLo, { r: 0.02 });
    for (let k = 0; k < 6; k++) {
      const x = -a + 0.18 + (k * (a * 2 - 0.36)) / 5;
      q.box(0.02, 0.02, b * 2 + 0.3, x, 0.92, 0, C.steel, { r: 0.008, filo: 0.004 });
      q.cyl(0.03, 0.03, 0.08, x, 0.89, b + 0.17, '#222222', { n: 8, filo: 0.004, rx: Math.PI / 2 });
      for (const z of [-0.12, 0.12]) q.box(0.04, 0.1, 0.03, x, 0.86, z, k % 2 ? '#d04848' : '#2f63b8', { r: 0.01, filo: 0.004 });
    }
  }

  /** Il tavolo tondo della sala riunioni: piano, colonna, base, e una pianta in mezzo. */
  function tavoloTondo(m) {
    const q = centro(m);
    const r = Math.min(m.w, m.h) / U / 2 + 0.12;
    q.disc(r, 0.06, 0, 0.7, 0, C.woodTop, { n: 28, b: 0.02 });
    q.cyl(0.07, 0.08, 0.7, 0, 0, 0, C.woodLo, { n: 12 });
    q.disc(0.32, 0.04, 0, 0, 0, C.woodLo, { n: 16 });
    q.cyl(0.06, 0.05, 0.1, 0, 0.76, 0, C.vasi ? C.vasi[0] : bianco, { n: 10, filo: 0.006 });
    q.sph(0.09, 0, 0.92, 0, (C.verde && C.verde[2]) || '#44b85c', { n: 8 });
  }

  /** Le dodici sedie attorno al tavolo tondo, girate verso il centro. */
  function sedieTonde(m) {
    const cx = m.x + m.w / 2;
    const cy = m.b - m.h / 2;
    const rx = m.w / 2 - 4;
    const ry = m.h / 2 - 4;
    for (let k = 0; k < 12; k++) {
      const t = (k / 12) * TAU + TAU / 24;
      const x = cx + Math.cos(t) * rx;
      const y = cy + Math.sin(t) * ry;
      // Lo schienale lontano dal tavolo: la sedia guarda il centro.
      const q = K.qui(x, y, Math.atan2(cx - x, cy - y));
      // Poche facce: sono dodici, e stanno in fondo.
      q.cyl(0.035, 0.035, 0.42, 0, 0, 0, C.chairLo || C.bezel, { n: 5, filo: 0.005 });
      q.disc(0.2, 0.06, 0, 0.42, 0, rosa, { n: 9, b: 0.02 });
      q.cube(0.36, 0.34, 0.06, 0, 0.5, -0.2, rosa, { rx: -0.12, filo: 0.008 });
    }
  }

  /** La lavagna bianca sul cavalletto: il telaio, il bianco, due righe scritte, e le gambe. */
  function lavagna(m) {
    const q = centro(m);
    const [a] = mezzi(m);
    const s = q.at(0, 0, 0, 0, -0.08);
    s.box(a * 2, 0.78, 0.05, 0, 0.9, 0, C.steel, { r: 0.015 });
    s.cube(a * 2 - 0.08, 0.7, 0.01, 0, 0.94, 0.03, '#fdfdfb', { filo: 0 });
    for (const [y, w, c] of [[1.45, 0.5, '#e96c58'], [1.3, 0.7, '#5fb7c3'], [1.15, 0.45, '#5fb7c3']]) s.cube(w, 0.02, 0.005, -a + 0.1 + w / 2, y, 0.037, c, { filo: 0 });
    s.box(a * 2 - 0.1, 0.03, 0.08, 0, 0.88, 0.04, C.steel, { filo: 0.004 });
    for (const x of [-a + 0.08, a - 0.08]) s.box(0.04, 0.9, 0.04, x, 0, 0, C.steel, { r: 0.01, filo: 0.004 });
    q.box(0.04, 0.95, 0.04, 0, 0, -0.35, C.steel, { r: 0.01, rx: 0.35, filo: 0.004 });
  }

  /* Il cartello: una tavola con la parola, appesa a due aste. La parola e' una trama
     sola per cartello, scritta come nella stanza piatta (room.js, CARTELLI). */
  const cartelli = [];
  function cartello(m) {
    const cx = m.x + m.w / 2;
    const cy = m.b - 2;
    const q = K.qui(cx, cy);
    const w = m.w / U;
    const alto = m.testo === 'svago' ? 2.05 : 1.6;
    for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) q.box(0.03, alto, 0.03, x, 0, 0, ferro, { r: 0.01, filo: 0.004 });
    q.box(w, 0.36, 0.05, 0, alto - 0.05, 0, C.cartello || '#2f6f7a', { r: 0.03 });
    const t = K.tela(256, 64);
    const parola = { svago: ['GIOCHI', 'GAMES'] }[m.testo] || ['', ''];
    const it = !window.I18N || window.I18N.lang === 'it';
    t.g.fillStyle = C.cartello || '#2f6f7a';
    t.g.fillRect(0, 0, 256, 64);
    t.g.fillStyle = '#ffffff';
    t.g.font = 'bold 40px sans-serif';
    t.g.textAlign = 'center';
    t.g.textBaseline = 'middle';
    t.g.fillText(parola[it ? 0 : 1], 128, 35);
    t.tex.needsUpdate = true;
    const piano = new THREE.Mesh(new THREE.PlaneGeometry(w * U - 2, 0.3 * U), new THREE.MeshBasicMaterial({ map: t.tex }));
    piano.position.set(cx, (alto + 0.13) * U + quota(cx, cy), cy + 0.03 * U);
    K.radice.add(piano);
    cartelli.push(piano);
  }

  // La scala e le sue ringhiere le fa il guscio (props.js, soppalco()).
  const niente = () => {};
  /* La porta a vetri della sala riunioni: chiusa, nel vano della parete. E' un'anta
     scorrevole, appena dentro la sala, col telaio sottile come quello delle pareti
     (props.js, divisori()) e lo stesso vetro chiaro che non fa ombra. Quando
     qualcuno le arriva vicino scorre lungo la parete verso la vetrata, e si
     richiude quando e' passato: lo decide lo specchio (mirror.js, stanza()), che sa
     dov'e' la gente. `m` e' il vano: largo quanto il muro, lungo quanto il passaggio. */
  function portaVetro(m) {
    const x = m.x + m.w / 2;
    const y = m.b - m.h / 2;
    const z = quota(x, y);
    const lungo = (m.h + 2) / U;
    const h = 2.12;
    const infisso = C.infisso || C.steel;
    const g = K.parte((p) => {
      for (const zz of [-lungo / 2 + 0.03, lungo / 2 - 0.03]) p.box(0.05, h, 0.05, 0, 0, zz, infisso, { r: 0.01, filo: 0.004 });
      for (const yy of [0, h - 0.05]) p.box(0.05, 0.05, lungo, 0, yy, 0, infisso, { r: 0.01, filo: 0.004 });
      // La maniglia lunga, dalla parte che scorre via per ultima.
      p.box(0.07, 0.5, 0.03, 0, 0.8, lungo / 2 - 0.14, C.steel, { r: 0.012, filo: 0.004 });
    }, false);
    const vetro = new THREE.Mesh(
      new THREE.PlaneGeometry(lungo - 0.08, h - 0.1),
      new THREE.MeshBasicMaterial({ color: C.vetro || '#cfeef6', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
    );
    vetro.rotation.y = Math.PI / 2;
    vetro.position.y = h / 2;
    vetro.renderOrder = 2;
    g.add(vetro);
    // Appena dentro la sala (lo zoccolo e i montanti stanno fino a due unita' dall'asse).
    g.position.set(x + 3.4, z, y);
    K.radice.add(g);
    if (B)
      B.portaVetro = {
        /** Il centro del vano, in pianta, e a che piano. */
        centro: [x, y],
        z,
        /** `u` da 0 (chiusa) a 1 (aperta): l'anta scorre verso la vetrata di quasi tutta la sua lunghezza. */
        apri(u) {
          this.u = u;
          g.position.z = y - u * (m.h - 3);
        },
        u: 0,
        anta: g,
      };
  }

  return { divano, cucinino, frigo, pingpong, calcetto, tavoloTondo, sedieTonde, lavagna, portaVetro, cartello, scala: niente, ringhiera: niente };
}

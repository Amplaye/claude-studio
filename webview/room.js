/* Claude Studio — la stanza.
 *
 * La pianta dell'ufficio e la vita che ci gira dentro, in un posto solo: i muri,
 * i mobili, le scrivanie, dove si puo' mettere i piedi, e il giro di chi ogni
 * tanto si alza e va a prendersi un caffe'.
 *
 * Sta qui e non dentro `office.js` perche' la usano in due: l'ufficio vero
 * dell'estensione e la pagina di prova `docs/office-sv.html`, che e' dove la
 * stanza si monta e si guarda prima di mandarla in produzione. Due copie della
 * stessa pianta si scollano al primo mobile spostato, ed e' proprio la pianta la
 * cosa che si sposta di continuo.
 *
 * Quello che resta di la' e' quello che di qua non c'entra: chi sono le persone,
 * come si chiamano, quanto contesto gli resta, cosa succede se ci clicchi sopra.
 * La stanza non lo sa e non deve saperlo — sa dove sono i muri.
 *
 * I mobili sono ritagli di SeasonVale (`interiors/All Tileset`), impacchettati
 * in un foglio solo da `scripts/sv-sheet.mjs`, che scrive anche la mappa dei
 * nomi in `sv-room.js`. Le persone no: quelle le disegna `npc.js` dal seme.
 *
 * Misure: tutto in pixel di stanza, 512x544. Un mobile non e' grande quanto la
 * sua casella — SeasonVale li disegna alti, perche' si vede anche il fianco —
 * quindi ognuno ha la sua misura vera e si appoggia per terra dal basso.
 */
window.ROOM = (() => {
  const TILE = 16;
  const COLS = 32;
  const ROWS = 34;

  /* ---- due piani ----
   *
   * La stanza e' alta due piani, come quella dell'amico che l'ha rifatta: in fondo,
   * rialzato e dietro un parapetto, il soppalco — l'open space con sei scrivanie,
   * la sala giochi a sinistra e la sala riunioni a vetri a destra; davanti, al piano
   * di sotto, l'ufficio di sempre — l'angolo coi faldoni e la bacheca, il bar col
   * suo bancone, e le otto scrivanie delle conversazioni. In mezzo una scala.
   *
   * Vista dall'alto il soppalco e' semplicemente la fascia in cima alla pianta
   * (righe 1-13), e il suo bordo (riga 14) e' un muro con un buco: la scala. Chi sta
   * sopra ha i piedi piu' in alto di dodici righe di pianta, e sta dietro a tutto il
   * piano di sotto — che e' quello che fa gia' la regola della profondita'. Quanto
   * e' alto davvero lo sa solo il 3D (webview3d/quota.js), che lo legge da
   * `SOPPALCO` e `SCALA` qui sotto.
   *
   * ---- la misura del disegno, e quella vera ----
   *
   * La pianta e' disegnata 512 per 544 e quella misura non cambia mai: e' il
   * disegno. Quella vera puo' essere piu' grande, perche' una scheda non ha quasi
   * mai le stesse proporzioni.
   *
   * Quello che si aggiunge in larghezza non va tutto in un corridoio: a una scheda
   * larga tre metri la stanza era due stanzette agli angoli e un chilometro di
   * pavimento in mezzo. Si spartisce: le stanze contro i muri di fianco restano
   * attaccate ai loro muri (ancora 0 o 1), e quello che sta in mezzo si allarga a
   * passi — le colonne delle scrivanie si aprono (vedi DESKS0), la porta e il
   * passaggio stanno a meta'. In verticale va tutto nel salone di sotto, che e'
   * la stanza senza niente contro i muri.
   */
  const W0 = COLS * TILE;
  const H0 = ROWS * TILE;
  let W = W0;
  let H = H0;
  /** Quanto le si e' aggiunto, in pixel di stanza. Sempre pari: meta' serve. */
  let GX = 0;
  let GY = 0;

  /** Il bordo del soppalco: la riga di muro fra i due piani, `y0`-`y1` in pixel di disegno. */
  const SOPPALCO0 = { y0: 224, y1: 240 };
  /** La scala: fra il fianco dell'angolo coi faldoni e la sua ringhiera, dal bordo del soppalco (in cima) a `yb` (in fondo). */
  const SCALA0 = { x0: 176, x1: 208, ya: 224, yb: 336 };

  /* Dove va a finire un punto della pianta quando la stanza cresce: `a` vale 0
     se sta col muro di sinistra (o di sopra), 1 se sta con quello di destra (o
     di sotto), 0.5 se sta in mezzo e si sposta di meta'. */
  const AX = (x, a) => x + GX * a;
  const AY = (y, a) => y + GY * a;

  /* E a quale muro sta un punto lo dice gia' dove sta. Sul soppalco: la sala giochi
     col muro di sinistra, la sala riunioni con quello di destra, l'open space in
     mezzo. Di sotto: l'angolo coi faldoni e la scala col muro di sinistra, il bar
     con quello di destra, il passaggio con la porta in mezzo. E quello che sta
     sotto la meta' del salone appartiene al muro di sotto.

     Vale per i mobili e per i punti dove si va: gli sgabelli, le mete, le
     commissioni. Non per le scrivanie, che hanno ognuna la sua ancora: vedi DESKS0. */
  const ancoraX = (x, y) =>
    y < SOPPALCO0.y1 ? (x < 160 ? 0 : x >= 384 ? 1 : 0.5) : x < 212 ? 0 : x >= 368 ? 1 : 0.5;
  const ancoraY = (y) => (y >= 440 ? 1 : 0);
  const pt = ([x, y]) => [AX(x, ancoraX(x, y)), AY(y, ancoraY(y))];

  /* La pianta come sta adesso: le tavole qui sotto finiscono in `NOME0`, che e' il
     disegno e non cambia mai, e ricalcola() ne ricava queste — le stesse cose ai
     posti che occupano davvero. Tutto il resto della stanza legge queste, e non si
     accorge di niente quando la stanza cresce. */
  let WALLS, PROPS, DISEGNATI, DESKS, SGABELLI, BACHECHE, BAR, SCAFFALI, SPORCHE;
  let METE, COMMISSIONI, DESTINAZIONI, INGRESSO, VANO, PORTA, ARCHIVIO, SCALA;
  let COPPIE, RIUNIONE, LAVAGNA, GUARDA;

  const SV = window.SV;

  const el = (tag, cls) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    return n;
  };

  /* Chi sta piu' in basso copre chi sta piu' in alto: e' l'unica regola che
     tiene in ordine dei mobili alti, e l'unica che regge mentre la gente si
     sposta. Si ordina sul bordo di sotto, non sulla riga. */
  const depth = (n, bottom) => {
    n.style.zIndex = Math.round(bottom);
    return n;
  };

  /* La lingua delle nuvolette. Le frasi di riempimento sono scritte in italiano e
     in inglese; in un'altra lingua si parla inglese. Si chiede ogni volta: la
     lingua si cambia dalle impostazioni senza rimontare la stanza. */
  const italiano = () => !window.I18N || window.I18N.lang === 'it';

  // ---------- la pianta ----------
  //
  // I muri sono bande, `{c, r, w, h}` in caselle. I vani delle porte non sono un
  // tipo a parte: sono il pezzo di muro che non c'e'.
  //
  // `ax`/`ay` dicono di quanto si sposta lo spigolo in alto a sinistra quando la
  // stanza cresce, `aw`/`ah` di quanto si allunga il muro. `k` e' che muro e': la
  // vetrata in fondo (`nord`), il bordo del soppalco (`bordo`), le pareti a vetri
  // della sala riunioni (`vetro`); senza, e' un divisorio basso.
  const MURI = [
    // Il muro di fondo e' tutto vetrata: la porta non sta piu' qui, sta sotto il
    // soppalco (vedi VANO0).
    { c: 0, r: 0, w: COLS, h: 1, aw: 1, k: 'nord' },
    { c: 0, r: ROWS - 1, w: COLS, h: 1, aw: 1, ay: 1 },
    { c: 0, r: 0, w: 1, h: ROWS, ah: 1 },
    { c: COLS - 1, r: 0, w: 1, h: ROWS, ax: 1, ah: 1 },
    // --- il soppalco: la sala giochi a sinistra, la sala riunioni a destra. Le
    //     porte sono il buco fra i due pezzi (righe 9-11): la corsia davanti alla
    //     fila di scrivanie piu' vicina alla scala ci porta dritta.
    { c: 9, r: 1, w: 1, h: 8 },
    { c: 9, r: 12, w: 1, h: 2 },
    // La sala riunioni e' una scatola di vetro: insonorizzata, si vede dentro e non
    // si sente niente. Vetro verso l'open space (con la porta), e vetro anche sul
    // lato del parapetto — una riga prima del bordo, che e' il muro fra i due piani
    // e non si tocca. In fondo c'e' gia' la vetrata, a destra il muro di fuori.
    { c: 24, r: 1, w: 1, h: 8, ax: 1, k: 'vetro' },
    { c: 24, r: 12, w: 1, h: 2, ax: 1, k: 'vetro' },
    { c: 25, r: 13, w: COLS - 26, h: 1, ax: 1, k: 'vetro' },
    // --- il bordo del soppalco, col buco della scala. La porta d'ingresso sta
    //     disegnata su questo muro, ma non e' un buco: dietro c'e' il sotto del
    //     soppalco, e chi entra compare gia' dentro (INGRESSO).
    { c: 0, r: 14, w: 11, h: 1, k: 'bordo' },
    { c: 13, r: 14, w: COLS - 13, h: 1, aw: 1, k: 'bordo' },
    // --- di sotto: il fianco dell'angolo coi faldoni, che e' anche la sponda
    //     sinistra della scala, e il suo muro verso il salone — alla stessa riga di
    //     quello del bar, con la porta (colonne 6-7) davanti al cestino: aperto
    //     sotto, l'angolo era l'unica stanza della pianta senza un muro e una porta.
    { c: 10, r: 15, w: 1, h: 7 },
    { c: 1, r: 21, w: 5, h: 1 },
    { c: 8, r: 21, w: 2, h: 1 },
    // --- il bar: la sua porta e' il buco nel muro di sinistra (righe 17-18).
    { c: 23, r: 15, w: 1, h: 2, ax: 1 },
    { c: 23, r: 19, w: 1, h: 3, ax: 1 },
    { c: 23, r: 21, w: 8, h: 1, ax: 1 },
  ];

  /* Un mobile: `s` il ritaglio, `x` il bordo sinistro e `b` il bordo di sotto,
     in pixel. Il disegno sta in piedi da li' in su, quanto e' alto lui.

     In pixel e non in caselle apposta: i mobili di SeasonVale non sono larghi un
     numero intero di caselle, e allinearli alla griglia li lasciava sbilenchi in
     mezzo alle stanze. Cosi' invece si centrano davvero. */
  const PROPS0 = [
    // --- di sotto, l'angolo coi faldoni: la bacheca sul muro, lo scaffale dei
    //     faldoni e l'armadio ai suoi fianchi, e il tavolino basso con gli
    //     sgabelli. Si siede su sgabelli e basta: la sedia di SeasonVale ha uno
    //     schienale alto che dal davanti copre mezzo tavolo.
    // Fra la bacheca e il tavolo non ci va niente: chi ci sedesse coprirebbe per
    // meta' l'unica cosa di quest'angolo che si guarda da lontano.
    { s: 'board', x: 66, b: 260 },
    { s: 'stoolRound', x: 45, b: 302 },
    { s: 'meetTable', x: 64, b: 308 },
    { s: 'stoolRound', x: 117, b: 302 },
    { s: 'stoolRound', x: 81, b: 324 },
    // Alti quaranta, contro il muro: e' davanti che la roba alta darebbe fastidio.
    { s: 'shelfFull', x: 22, b: 272 },
    { s: 'cabinet', x: 130, b: 272 },
    // Il cestino sta in `DISEGNATI`, qui sotto: nel foglio non c'e'.

    // --- il bar: la dispensa in fila sul muro, e tre sgabelli davanti al bancone ---
    // Lo scaffale in mezzo e' vuoto apposta: e' la rastrelliera delle tazze, e le
    // tazze che ci stanno sopra sono quelle che ci sono davvero.
    { s: 'shelfJars', x: 386, b: 272 },
    { s: 'shelfEmpty', x: 416, b: 272 },
    // La macchina del caffe', il lavandino e il bancone stanno in `DISEGNATI`.
    { s: 'stoolRound', x: 429, b: 324 },
    { s: 'stoolRound', x: 451, b: 324 },
    { s: 'stoolRound', x: 473, b: 324 },

    /* --- il verde ---
     *
     * Una per angolo, e sagome diverse: in una stanza dove ogni persona nasce
     * diversa dalla sua vicina, la pianta era l'unica cosa che si vedeva tre volte
     * uguale. I vasi piccoli vengono dalla casa di craftpix (`b` in sv-sheet). */
    { s: 'vasoAloe', x: 23, b: 334 },
    // Dove stava il bagno: l'angolo di sinistra del salone. Nel bar, al suo vecchio
    // posto, adesso c'e' l'ultimo sgabello del bancone.
    { s: 'vasoFiori', x: 24, b: 446 },
    { s: 'plantPurple', x: 22, b: 374 },
    { s: 'plantBlue', x: 478, b: 374 },
    { s: 'vasoFoglie', x: 22, b: 524 },
    { s: 'vasoErba', x: 478, b: 524 },
    // E sul soppalco: una accanto al frigo, una nell'angolo della sala riunioni —
    // sopra la parete di vetro che la chiude verso il parapetto.
    { s: 'vasoErba', x: 126, b: 60 },
    { s: 'plantPurple', x: 474, b: 200 },
  ];

  /* ---- i mobili che nel foglio non ci sono ----
   *
   * SeasonVale e' una fattoria medievale: il cestino, la macchina del caffe', il
   * bancone del bar, il divano e il ping-pong non ce li ha. Si disegnano, con la stessa
   * regola del computer: colori pieni a stop netti, mai una sfumatura, e la sagoma
   * prima del dettaglio. Il disegno sta in `room.css`; qui c'e' solo dove stanno e
   * quanto sono grandi, e il 3D ne fa il gemello a volumi (webview3d/arredi.js).
   *
   * `w` e `h` servono a marcarli nella griglia di dove si mettono i piedi: un mobile
   * disegnato che non blocca e' un mobile che si attraversa. `piatto` e' quello che
   * sta dentro il pavimento — la scala, il cerchio delle sedie della sala riunioni:
   * si disegna sotto tutto e non ferma nessuno. `testo` e' quello che c'e' scritto
   * sopra un cartello, ed e' una chiave: la parola la sceglie la lingua.
   */
  const DISEGNATI0 = [
    // --- di sotto ---
    // Il cestino, nell'angolo coi faldoni: senza, "buttare la carta" non ha dove andare.
    { s: 'cestino', x: 141, b: 332, w: 12, h: 15 },
    // La macchina del caffe', al bar, in fila con la dispensa e giusto sopra il
    // punto dove ci si ferma a farselo.
    { s: 'macchina', x: 447, b: 272, w: 24, h: 40 },
    // E il lavandino in fondo alla fila, dove si va a lavare la tazza.
    { s: 'lavandino', x: 476, b: 272, w: 18, h: 28 },
    /* Il bancone: dal muro di destra fin quasi alla porta, a tre caselle dalla
       dispensa. Dietro resta la corsia di chi fa il caffe' (la rastrelliera, la
       macchina e il lavandino stanno li', vedi BAR0), e ci si entra dal capo libero,
       accanto alla porta; davanti, gli sgabelli. Il barista e' chi ci passa per
       primo: fa il caffe' anche a chi arriva dopo e si siede davanti (`bancone`). */
    { s: 'bancone', x: 420, b: 304, w: 76, h: 16 },
    // La scala: trentadue di larghezza, dal bordo del soppalco fino a meta' del
    // fianco dell'angolo coi faldoni. Piatta: ci si cammina sopra, e a tenere i piedi
    // sui gradini sono il fianco a sinistra e la ringhiera a destra.
    { s: 'scala', x: 176, b: 336, w: 32, h: 112, piatto: true },
    { s: 'ringhiera', x: 208, b: 336, w: 4, h: 96 },

    // --- il soppalco, la sala giochi: il divano rosa nell'angolo, il cucinino e il
    //     frigo contro la vetrata, il ping-pong e il calcetto davanti ---
    { s: 'cartello', x: 30, b: 28, w: 52, h: 10, testo: 'svago' },
    { s: 'divano', x: 20, b: 62, w: 44, h: 30 },
    { s: 'cucinino', x: 70, b: 44, w: 32, h: 24 },
    { s: 'frigo', x: 104, b: 48, w: 18, h: 32 },
    // Otto pixel lontano dal muro: alla testa di sinistra ci deve stare chi gioca.
    { s: 'pingpong', x: 44, b: 136, w: 64, h: 34 },
    { s: 'calcetto', x: 44, b: 204, w: 48, h: 24 },

    // --- la sala riunioni: il tavolo tondo con le sue sedie, e la lavagna bianca
    //     sul cavalletto ---
    { s: 'sedieTonde', x: 414, b: 158, w: 68, h: 64, piatto: true },
    { s: 'tavoloTondo', x: 428, b: 140, w: 40, h: 30 },
    { s: 'lavagna', x: 410, b: 50, w: 36, h: 30 },
    // E la porta a vetri, chiusa nel suo vano (righe 9-11 del muro a vetri). Piatta:
    // chi entra ci passa, e nel 3D l'anta scorre via mentre passa (arredi.js).
    { s: 'portaVetro', x: 384, b: 192, w: 16, h: 48, piatto: true },
  ];

  /* Le scrivanie. Le prime otto sono quelle di sempre, due file da quattro nel
     salone di sotto. Le altre sei sono l'open space sul soppalco, tre colonne per
     due file. I due piani si riempiono insieme: chi arriva si siede dove c'e' meno
     gente (`affollato` in office.js), cosi' anche di sopra si lavora.

     Di sotto quattro scrivanie da quarantotto con corsie da trentadue: trentadue
     e' esattamente due persone di larghezza, il minimo perche' una corsia sia una
     corsia e non una fessura. E il conto torna anche per chi ci sta in piedi
     accanto: gli impiegati si mettono a quaranta pixel dai piedi del capo
     (`POSTI_STAFF` in office.js), il centro della corsia.

     Sopra il passo e' lo stesso in orizzontale, e sessanta in verticale: la
     scrivania, chi ci siede davanti, e la corsia dove si cammina. Due file e non
     tre: davanti alla fila di qua resta un corridoio largo, in linea con le porte
     delle due sale (righe 9-11) e con la cima della scala — chi sale va dritto
     dove deve andare, invece di zigzagare fra le sedie.

     `ax` e' l'ancora di ogni colonna: quando la stanza si allarga le colonne si
     aprono, invece di restare un blocco in mezzo a un pavimento vuoto. */
  const DESKS0 = [
    { x: 112, b: 420, ax: 0.2, ay: 0.5 },
    { x: 192, b: 420, ax: 0.4, ay: 0.5 },
    { x: 272, b: 420, ax: 0.6, ay: 0.5 },
    { x: 352, b: 420, ax: 0.8, ay: 0.5 },
    { x: 112, b: 490, ax: 0.2, ay: 0.5 },
    { x: 192, b: 490, ax: 0.4, ay: 0.5 },
    { x: 272, b: 490, ax: 0.6, ay: 0.5 },
    { x: 352, b: 490, ax: 0.8, ay: 0.5 },
    // Il soppalco: prima la fila davanti, la piu' vicina alla scala.
    { x: 168, b: 140, ax: 0.35, ay: 0 },
    { x: 248, b: 140, ax: 0.5, ay: 0 },
    { x: 328, b: 140, ax: 0.65, ay: 0 },
    { x: 168, b: 80, ax: 0.35, ay: 0 },
    { x: 248, b: 80, ax: 0.5, ay: 0 },
    { x: 328, b: 80, ax: 0.65, ay: 0 },
  ];
  /** Le scrivanie del piano di sotto: le prime, nell'ordine. */
  const DI_SOTTO = 8;

  const SW = SV.desk.w;
  const SH = SV.desk.h;

  /** Dove siede chi lavora alla scrivania `i`: angolo in alto a sinistra della figura. */
  const posto = (i) => ({ x: DESKS[i].x + 16, y: DESKS[i].b + 16 - 24 });

  /* ---- la porta ----
   *
   * Sta sul bordo del soppalco, a destra della scala: due ante sul muro del piano di
   * sotto, e dietro il sotto del soppalco. `INGRESSO` e' dove si mettono i piedi
   * appena dentro: da li' si entra e da li' si esce.
   *
   * Non e' la stessa `PORTA` della posta: quella e' il bordo di sotto della
   * cornice, cioe' "fuori dallo schermo, verso chi guarda", ed e' da li' che
   * volano le buste. Questa e' una porta vera, con due ante che si aprono.
   */
  const INGRESSO0 = [288, 254];
  /** Il vano: bordo sinistro e larghezza, in pixel. Due caselle, in mezzo al tratto di muro fra la scala (208) e il muro del bar (368). */
  const VANO0 = [272, 32];
  /** Quanto resta aperta dopo che qualcuno ci e' passato. */
  const PORTA_APERTA = 1600;

  let ante;
  let chiudiPorta;
  /* I nodi della stanza, tenuti da parte: quando la stanza cambia misura non si
     rifanno, si rimettono a posto. Vedi posiziona(). */
  let nodiMuro = [];
  let nodiProp = [];
  let nodiDis = [];
  /** Per terra, solo in una pelle: una pozza di luce per scrivania, e i due tappeti. */
  let luci = [];
  let tappeto;
  let tappetoAlto;
  /** Il pavimento del soppalco: un altro colore, perche' e' un altro piano. */
  let soppalco;
  let scrivanie = [];

  /**
   * Apre la porta, e la richiude da sola.
   *
   * Chi entra e chi esce la chiama e basta: ogni passaggio rimanda avanti la
   * chiusura, e una porta che resta aperta un secondo di troppo mentre entra il
   * secondo di due e' esattamente quello che fa una porta vera.
   */
  function apriPorta() {
    if (!ante) return;
    ante.classList.add('aperta');
    clearTimeout(chiudiPorta);
    chiudiPorta = setTimeout(() => ante.classList.remove('aperta'), PORTA_APERTA);
  }

  /* ---- e i posti che non sono scrivanie ----
   *
   * Sei sgabelli: tre al tavolino dell'angolo coi faldoni, tre al bancone del bar
   * (`bar`). E i tre posti del divano della sala giochi (`divano`), col portatile
   * sulle ginocchia. Servono quando anche il soppalco e' pieno: prima gli sgabelli,
   * poi il divano (vedi `scomodo` in office.js).
   *
   * `x`/`y` e' l'angolo in alto a sinistra della figura, come `posto`. Sul tavolo
   * un computer non c'e', quindi chi ci si siede se lo porta: `lap` e' dove finisce
   * il portatile e `lz` la profondita' del tavolo piu' uno. `verso` e' da che parte
   * guarda lo schermo, cioe' dove siede il suo padrone.
   */
  const SGABELLI0 = [
    { x: 80, y: 300, lap: [82, 294], lz: 309, verso: 'giu' },
    { x: 44, y: 278, lap: [66, 284], lz: 309, verso: 'sx' },
    { x: 116, y: 278, lap: [97, 284], lz: 309, verso: 'dx' },
    // Al bancone si siede tutti dalla stessa parte, davanti, col portatile sul piano.
    { x: 428, y: 300, lap: [430, 290], lz: 305, verso: 'giu', bar: true },
    { x: 450, y: 300, lap: [452, 290], lz: 305, verso: 'giu', bar: true },
    { x: 472, y: 300, lap: [474, 290], lz: 305, verso: 'giu', bar: true },
    /* Il divano: i piedi appena sotto il suo bordo (sopra e' tutto cuscino, e una
       casella di mobile non la raggiunge nessuno), il portatile in grembo, davanti
       alla figura. Tredici di passo: tre figure da sedici stanno nei quarantaquattro
       del divano solo spalla a spalla, ed e' come ci si siede su un divano. */
    { x: 21, y: 43, lap: [23, 54], lz: 76, verso: 'su', divano: true },
    { x: 34, y: 43, lap: [36, 54], lz: 76, verso: 'su', divano: true },
    { x: 47, y: 43, lap: [49, 54], lz: 76, verso: 'su', divano: true },
  ];

  /* La bacheca, e basta.
   *
   * Un foglietto e' cinque per quattro con la puntina sopra, e non ci sta scritto
   * niente: giallo da fare, azzurro in mano a qualcuno, rosso andato storto, verde
   * archiviato — quattro colori e quattro stati.
   *
   * `griglia` e' l'angolo in alto a sinistra del primo foglietto: da li' in poi
   * quattro per riga, passo otto in orizzontale e sei in verticale. `posto` e' dove
   * ci si ferma davanti. `z` e' la profondita' del mobile a cui il foglio e'
   * appeso, piu' uno.
   */
  const BACHECHE0 = {
    // Il posto sta a destra della bacheca e non davanti: davanti c'e' gia' quello
    // della commissione.
    muro: { griglia: [71, 234], posto: [112, 276], z: 261 },
  };

  /* ---- l'archivio ----
   *
   * Lo scaffale dei faldoni, contro il bordo del soppalco nell'angolo di sinistra:
   * e' la memoria del progetto fatta mobile. Questo e' il punto dove ci si ferma
   * davanti — sotto il bordo del mobile, a meta' della sua larghezza.
   */
  const ARCHIVIO0 = [36, 284];

  /* ---- il bar, e le tazze che ci girano ----
   *
   * Quattro tazze, e sono quelle: nessuno ne ha una sua. Chi va a prendersi un
   * caffe' ne prende una dalla rastrelliera, la porta alla macchina, e da li'
   * torna alla scrivania dove la tazza resta a fumare accanto al monitor. Al giro
   * dopo se la riporta al bar: sei volte su dieci la ricarica e basta, quattro la
   * lascia sporca nel lavandino. Quando le tazze finiscono, la rastrelliera e'
   * vuota davvero, e chi vuole un caffe' lava quelle che stanno nel lavandino.
   */
  const MAX_TAZZE = 4;
  const BAR0 = { rastrelliera: [430, 284], macchina: [458, 284], lavandino: [484, 284] };
  /** Dietro il bancone, di fronte allo sgabello `g`: tre pixel sotto la fila della macchina, che li' il 3D la riconoscerebbe come la macchina. */
  function dietro(g) {
    return [g.x + 8, BAR.macchina[1] + 3];
  }
  /** Dove stanno le tazze sulla rastrelliera: due per ripiano. */
  const SCAFFALI0 = [
    [420, 246],
    [429, 246],
    [420, 256],
    [429, 256],
  ];
  /** E dove stanno quelle sporche: sul bordo del lavandino, ai due lati del rubinetto, una sull'altra. */
  const SPORCHE0 = [
    [476, 250],
    [488, 250],
    [476, 246],
    [488, 246],
  ];
  /** Presa, erogazione, lavaggio, deposito, il broncio di chi non ne trova, e il faldone sfilato dallo scaffale. */
  const TEMPI = { prende: 800, fa: 2600, lava: 2400, posa: 600, broncio: 1600, faldone: 900 };
  /* E quello che si dice al bar mentre lo si fa: la ricarica, il lavaggio, la tazza
     presa dalla rastrelliera e il broncio di chi non ne trova. E il bancone: chi
     passa dietro e fa il barista, chi si siede e ordina, la tazza consegnata, il
     grazie. */
  const AL_BAR_IT = {
    barista: ['Faccio io, chi ne vuole?', 'Oggi il barista sono io', 'Giro di caffe’, chi c’e’?', 'Macchina accesa, ordinate'],
    ordina: ['Uno anche per me?', 'Me ne fai uno?', 'Corto, grazie', 'Lungo, se puoi', 'Se lo fai tu, lo prendo'],
    servo: ['Ecco il tuo', 'Servito', 'Occhio che scotta', 'Questo e’ tuo', 'Il prossimo?'],
    grazie: ['Grazie!', 'Sei un mito', 'Perfetto, grazie', 'Il migliore della giornata'],
    ricarica: ['Me ne faccio un altro', 'Il secondo. Forse il terzo', 'Questo e’ l’ultimo, giuro', 'Ancora mezza tazza', 'Ricarico e torno'],
    lava: ['La lavo e la rimetto', 'Due secondi e la lascio pulita', 'La rendo meglio di com’era', 'Le lavo io, tutte'],
    prende: ['Ne metto su uno', 'Questa sembra pulita', 'La mia era l’altra', 'Ci vuole, a quest’ora'],
    vuoto: ['Non c’e’ piu’ una tazza pulita', 'Sono sparite tutte', 'Qualcuno le tiene in ostaggio', 'Nemmeno una. Bene.'],
  };
  const AL_BAR_EN = {
    barista: ['I’ll make them. Who wants one?', 'I’m on coffee duty', 'Coffee round, anyone?', 'Machine’s on, order up'],
    ordina: ['One for me too?', 'Make me one?', 'Short, please', 'Long, if you can', 'If you’re making, I’m in'],
    servo: ['Here’s yours', 'Served', 'Careful, it’s hot', 'This one’s yours', 'Next?'],
    grazie: ['Thanks!', 'You’re a star', 'Perfect, thanks', 'Best one today'],
    ricarica: ['One more', 'The second. Maybe third', 'This is the last one, promise', 'Half a cup more', 'Refill and back'],
    lava: ['Wash it, put it back', 'Two seconds and it’s clean', 'Cleaner than I found it', 'I’ll wash them all'],
    prende: ['Putting one on', 'This one looks clean', 'Mine was the other one', 'I need it, at this hour'],
    vuoto: ['Not one clean cup left', 'They all vanished', 'Someone’s holding them hostage', 'Not even one. Great.'],
  };
  const alBar = (k) => (italiano() ? AL_BAR_IT : AL_BAR_EN)[k];

  /* Dove si va quando ci si alza. Sono punti dove si mettono i piedi, non
     tragitti: la strada per arrivarci la trova la stanza, che sa dove sono i
     mobili — scala compresa.

     Al bar ci sono due posti separati perche' due che ci vanno insieme sono una
     pausa, mentre due fermi nello stesso punto sono una persona sola disegnata
     due volte. Tutti e due dalla parte di chi beve, al capo libero del bancone:
     dietro ci si va solo per farsi il caffe' (vedi `caffe`). Sul soppalco: la sala
     riunioni (davanti al tavolo tondo), il divano della sala giochi e il ping-pong.
     Di sotto, il tavolino dell'angolo coi faldoni. */
  const METE0 = {
    caffe: [404, 300],
    spuntino: [404, 324],
    riunione: [448, 176],
    tavolino: [52, 326],
    svago: [80, 80],
    pingpong: [124, 120],
    // Il soppalco ha altre due cose da fare da soli: la vetrata e il frigo.
    finestra: [232, 28],
    frigo: [112, 58],
  };
  /* Il bar pesa piu' del resto, ed e' giusto cosi': in un ufficio vero si va piu'
     spesso a prendere un caffe' che in sala riunioni. Pesare ripetendo il nome e'
     tutto quello che serve. Il ping-pong e il calcetto si giocano in due (COPPIE):
     se non c'e' nessun altro libero si salta il turno. */
  const NOMI_METE = ['caffe', 'spuntino', 'svago', 'pingpong', 'caffe', 'riunione', 'finestra', 'spuntino', 'calcetto', 'tavolino', 'frigo'];

  /* Le cose da fare in due, un posto per parte: le due teste del ping-pong, i due
     lati lunghi del calcetto, e i due lati del tavolo tondo per due chiacchiere in
     sala riunioni. */
  const COPPIE0 = {
    pingpong: [[30, 120], [124, 120]],
    calcetto: [[68, 170], [68, 214]],
    riunione: [[412, 124], [484, 124]],
  };
  /* In piedi attorno al tavolo tondo, per le riunioni vere (office.js): il primo
     posto e' del capo, sul lato della lavagna. E la lavagna stessa, da davanti. */
  const RIUNIONE0 = [[436, 94], [460, 94], [484, 124], [460, 150], [436, 150], [412, 124]];
  const LAVAGNA0 = [428, 62];
  /* Dove guarda chi sta fermo in questi posti: il 3D lo gira da quella parte (mirror.js). */
  const TAVOLO0 = [448, 125];

  /* ---- le commissioni ----
   *
   * Le cose che in ufficio si fanno alzandosi e che non sono ne' lavoro ne'
   * caffe': annaffiare le piante, guardare cosa c'e' in dispensa, leggere la
   * bacheca, buttare la carta nel cestino.
   *
   * `posto` e' dove ci si ferma, `fx` dove va disegnato quello che si vede —
   * niente, per l'annaffiatoio, che sta addosso a chi annaffia — e `durata`
   * quanto ci si sta. `dice` e' un mucchio per lingua: la stessa commissione
   * capita a giri di distanza, e sentirsi dire due volte la stessa riga davanti
   * alla stessa pianta e' il momento in cui si capisce che e' un'animazione.
   */
  const ANNAFFIA = {
    it: [
      'Queste crescono in fretta',
      'Un goccio d’acqua e via',
      'Tocca a te, bella',
      'Questa l’avevo dimenticata',
      'Ha sete piu’ di me',
      'Meno di ieri, pero’',
      'Chi ti ha ridotta cosi’?',
      'Una foglia gialla. Vabbe’',
      'Ci vorrebbe piu’ luce',
      'Sei l’unica che ascolta',
    ],
    en: [
      'These grow fast',
      'A drop of water and done',
      'Your turn, beautiful',
      'Forgot about this one',
      'Thirstier than me',
      'Less than yesterday, though',
      'Who did this to you?',
      'A yellow leaf. Oh well',
      'Needs more light',
      'You’re the only one who listens',
    ],
  };
  const COMMISSIONI0 = [
    { k: 'annaffia', posto: [48, 370], durata: 4500, dice: ANNAFFIA },
    { k: 'annaffia', posto: [458, 364], durata: 4500, dice: ANNAFFIA },
    { k: 'annaffia', posto: [48, 520], durata: 4500, dice: ANNAFFIA },
    { k: 'annaffia', posto: [454, 520], durata: 4500, dice: ANNAFFIA },
    {
      k: 'dispensa',
      posto: [400, 284],
      fx: [390, 246],
      durata: 3200,
      dice: {
        it: ['C’e’ rimasto qualcosa?', 'Chi ha finito i biscotti?', 'Solo quelli integrali. Certo', 'Qui dentro c’e’ il vuoto', 'Mangio e non lo dico', 'Questi scadono domani'],
        en: ['Anything left?', 'Who finished the biscuits?', 'Only the wholegrain ones. Sure', 'There’s nothing in here', 'Eating, not telling', 'These expire tomorrow'],
      },
    },
    {
      k: 'bacheca',
      posto: [60, 276],
      fx: [71, 240],
      durata: 4000,
      dice: {
        it: ['Qualcosa di nuovo?', 'Questo giallo e’ mio?', 'Ce n’e’ uno di troppo', 'Chi l’ha spostato?', 'Leggo e faccio finta', 'Sempre le stesse tre cose'],
        en: ['Anything new?', 'Is this yellow one mine?', 'One too many up here', 'Who moved this?', 'Reading. Pretending', 'Always the same three things'],
      },
    },
    {
      k: 'cestino',
      posto: [126, 328],
      fx: [128, 308],
      durata: 2600,
      dice: {
        it: ['Giornata di pulizie', 'Questo non serve piu’', 'Via, che ingombra', 'Stampato per niente', 'Meta’ scrivania sgombra'],
        en: ['Cleaning day', 'Don’t need this anymore', 'Out, it’s in the way', 'Printed for nothing', 'Half a desk cleared'],
      },
    },
  ];
  const diceDi = (c) => (italiano() ? c.dice.it : c.dice.en);
  /** La prima dopo un po', poi ogni tanto: un ufficio non e' un cantiere. */
  const PRIMA_COMMISSIONE = 18000;
  const OGNI_COMMISSIONE = [14000, 32000];

  /* Quello che si dice in ufficio, e dove lo si dice.
   *
   * Il mucchio lo sceglie dove uno sta: frasi giuste dette nel posto sbagliato
   * sono il modo piu' veloce di far sembrare finto un posto. Frasi corte apposta —
   * trenta caratteri e' il tetto, ed e' una misura non un gusto — e mucchi larghi,
   * che nella stessa mezz'ora una frase ripetuta si noti appena.
   */
  const FRASI_IT = {
    bar: [
      "Vado a fare un caffe'",
      'Prendi qualcosa anche tu?',
      "Il latte e' finito. Di nuovo",
      'Chi ha preso la mia tazza?',
      'Questo sa di bruciato',
      'Ne resta per uno solo',
      'Cinque minuti e arrivo',
      'Doppio, oggi',
      'Macchiato, se c’e’ il latte',
      'Lo zucchero e’ finito ieri',
      'Questa macchina ha vita sua',
      'Aspetto che scenda',
      'Pausa breve, giuro',
      'Buono oggi. Strano',
      'Chi lava le tazze qui?',
      'Il biscotto e’ un pasto',
      'Dieci minuti e torno',
      'Serve una macchina nuova',
      'Decaffeinato dopo le cinque',
      'Tocca a te comprarlo',
      'La cialda era l’ultima',
      'Meglio di quello di ieri',
      'Chi l’ha lasciata cosi’?',
      'Bevo e torno di la’',
    ],
    // Dietro il bancone, chi fa il caffe' a tutti; e davanti, seduto, chi lo aspetta.
    barista: [
      'Ne faccio uno anche a te',
      'Chi altro vuole un caffe’?',
      'Un giro per tutti',
      'Due minuti e arriva',
      'Aspetto che scenda',
      'Questa macchina ha vita sua',
      'Il latte e’ finito. Di nuovo',
    ],
    ospite: [
      'Al bancone si sta bene',
      'Senza fretta, eh',
      'Aspetto il mio',
      'Questo sgabello gira',
      'Mani d’oro, al bancone',
      'Il bar migliore del palazzo',
    ],
    riunione: [
      'Punto veloce alle tre?',
      'Era una mail, non una call',
      'Ci aggiorniamo dopo pranzo',
      'Lo mettiamo a backlog',
      'Chi verbalizza?',
      'Giro di tavolo veloce',
      'Facciamo cinque minuti',
      'Ricapitoliamo dall’inizio',
      'Chi se ne prende carico?',
      'Lo vediamo la prossima volta',
      'Serve una decisione, oggi',
      'Sono d’accordo a meta’',
      'Mettiamolo per iscritto',
      'Manca solo l’ultimo punto',
      'Sforiamo di dieci minuti',
      'La lavagna non si cancella',
      'Chiudi la porta, grazie',
      'Tanto qui non ci sente nessuno',
      'Dal vetro ci vedono, sorridi',
      'Ci sentiamo tutti?',
      'Passo la parola',
      'Rimandiamo a lunedi’',
      'Un ultimo giro e chiudiamo',
      'Chi manda il recap?',
      'Prendo nota',
      'Torniamo al punto',
      'Va scritto sulla bacheca',
    ],
    svago: [
      'Una partita veloce?',
      'Chi perde offre il caffe’',
      'Cinque minuti di pausa',
      'Questo divano e’ pericoloso',
      'Il frigo e’ di nuovo vuoto',
      'Batti tu',
      'Undici a nove, rivincita',
      'Non dirlo al capo',
      'Pausa meritata',
      'Al calcetto sono imbattibile',
      'Chi ha preso il mio yogurt?',
      'Ancora un punto e torno',
      'Sala giochi, finalmente',
      'Il divano e’ gia’ preso?',
    ],
    scrivania: [
      'In locale funzionava',
      "La stampante s'e' inceppata",
      'Te la giro per mail',
      'Due minuti e ho finito',
      'Domani ci penso',
      'Ho la call fra dieci minuti',
      "Venerdi' non si rilascia",
      'Finite le idee, non il lavoro',
      'Riavvio e riprovo',
      'Era un punto e virgola',
      'Chi ha toccato la mia riga?',
      'Adesso gira',
      'Compila. Non chiedermi come',
      'Manca solo di provarlo',
      'Ho perso mezz’ora per niente',
      'Lo chiudo prima di pranzo',
      'Mi serve un secondo parere',
      'Terza volta che la rileggo',
      'Salvo e ne parliamo',
      'La sedia si abbassa da sola',
      'Il file era gia’ aperto',
      'Non lo tocco fino a lunedi’',
      'Ci vuole meno a rifarlo',
      'Chi ha scritto questo? Io.',
      'Mando e poi caffe’',
      'Ancora una prova e chiudo',
      'Sto aspettando la risposta',
      'Ho tutto in testa, giuro',
    ],
    // I giri di chi lavora (`capatina`) e di chi sale al soppalco.
    finestra: ['Due minuti d’aria', 'Che giornata, fuori', 'Qui si pensa meglio', 'Guarda che luce', 'Cinque minuti e torno'],
    frigo: ['Un sorso d’acqua', 'Acqua, e si riparte', 'Chi ha preso il mio yogurt?', 'Qualcosa di fresco', 'Il frigo dei sogni'],
    lavagna: ['Lo schema e’ questo', 'Me lo segno qui', 'Cosi’ torna', 'Freccia di qua, di la’', 'Ecco dov’era il buco'],
    stira: ['Ahi, la schiena', 'Sgranchirsi un attimo', 'Troppe ore seduto', 'Su le braccia, e via'],
    collega: ['Hai un minuto?', 'Guarda qui un attimo', 'Ti rubo due secondi', 'Come l’hai risolta?', 'Mi serve un parere'],
    risposta: ['Dimmi tutto', 'Certo, guarda qui', 'L’ho fatta cosi’', 'Un attimo e ci sono', 'Si’, torna'],
  };
  const FRASI_EN = {
    bar: [
      'Getting a coffee',
      'Want anything?',
      'Out of milk. Again',
      'Who took my mug?',
      'This tastes burnt',
      'Enough for one more',
      'Five minutes, then back',
      'Double, today',
      'With milk, if there is any',
      'Sugar ran out yesterday',
      'This machine has a mind of its own',
      'Waiting for it to drip',
      'Short break, promise',
      'Good today. Weird',
      'Who washes the mugs here?',
      'A biscuit counts as lunch',
      'Back in ten',
      'We need a new machine',
      'Decaf after five',
      'Your turn to buy it',
      'That was the last pod',
      'Better than yesterday’s',
      'Drink and back to it',
    ],
    barista: [
      'Making you one too',
      'Anyone else want one?',
      'A round for everyone',
      'Two minutes and it’s ready',
      'Waiting for it to drip',
      'This machine has a mind of its own',
      'Out of milk. Again',
    ],
    ospite: [
      'Nice at the counter',
      'No rush, eh',
      'Waiting for mine',
      'This stool spins',
      'Golden hands, behind there',
      'Best bar in the building',
    ],
    riunione: [
      'Quick sync at three?',
      'This could’ve been an email',
      'Let’s catch up after lunch',
      'Put it in the backlog',
      'Who’s taking notes?',
      'Quick round of the table',
      'Let’s take five minutes',
      'Recap from the top?',
      'Who owns this?',
      'Next time, then',
      'We need a decision today',
      'I half agree',
      'Let’s write it down',
      'Just the last point left',
      'Running ten minutes over',
      'The whiteboard won’t wipe',
      'Close the door, please',
      'Nobody can hear us in here',
      'They can see us. Smile',
      'Can everyone hear me?',
      'Over to you',
      'Push it to Monday',
      'One last round and done',
      'Who sends the recap?',
      'Noted',
      'Back to the point',
      'Put it on the board',
    ],
    svago: [
      'Quick game?',
      'Loser buys coffee',
      'Five-minute break',
      'This sofa is dangerous',
      'The fridge is empty again',
      'You serve',
      'Eleven–nine, rematch',
      'Don’t tell the boss',
      'Well-earned break',
      'Unbeatable at foosball',
      'Who took my yogurt?',
      'One more point and back',
      'Games room, at last',
      'Is the sofa taken?',
    ],
    scrivania: [
      'Worked on my machine',
      'The printer jammed',
      'I’ll forward it to you',
      'Two minutes and done',
      'Tomorrow’s problem',
      'Call in ten minutes',
      'No releases on Friday',
      'Out of ideas, not of work',
      'Restart and retry',
      'It was a semicolon',
      'Who touched my line?',
      'Now it runs',
      'It compiles. Don’t ask how',
      'Just needs testing',
      'Lost half an hour for nothing',
      'Closing it before lunch',
      'Need a second opinion',
      'Third time reading this',
      'Saving, then we talk',
      'This chair keeps sinking',
      'The file was already open',
      'Not touching it till Monday',
      'Faster to rewrite it',
      'Who wrote this? Me.',
      'Send, then coffee',
      'One more try and done',
      'Waiting for the answer',
      'It’s all in my head, promise',
    ],
    finestra: ['Two minutes of air', 'What a day out there', 'I think better here', 'Look at that light', 'Five minutes, then back'],
    frigo: ['A sip of water', 'Water, then back at it', 'Who took my yogurt?', 'Something cold', 'The dream fridge'],
    lavagna: ['This is the plan', 'Writing it down here', 'Now it adds up', 'Arrow here, arrow there', 'That’s where the gap was'],
    stira: ['Ouch, my back', 'Quick stretch', 'Too long in that chair', 'Arms up, and go'],
    collega: ['Got a minute?', 'Look at this a sec', 'Steal you for two secs', 'How did you solve it?', 'Need a second opinion'],
    risposta: ['Tell me', 'Sure, look here', 'I did it like this', 'One sec, I’m there', 'Yes, that works'],
  };
  /** Di cosa si parla dove: la meta dove si e' andati lo dice gia'. */
  const DOVE = {
    caffe: 'bar',
    spuntino: 'bar',
    barista: 'barista',
    ospite: 'ospite',
    riunione: 'riunione',
    tavolino: 'riunione',
    svago: 'svago',
    pingpong: 'svago',
    calcetto: 'svago',
    finestra: 'finestra',
    frigo: 'frigo',
  };
  /** Una frase del mucchio `k`, nella lingua di adesso. */
  const frase = (k) => caso((italiano() ? FRASI_IT : FRASI_EN)[k]);

  // ---------- dove si puo' mettere i piedi ----------
  //
  // Una griglia da otto pixel su tutta la stanza: la casella e' occupata se ci
  // cade dentro un muro, un mobile o una scrivania. I mobili si contano per
  // tutta la loro sagoma e non solo per la base — sono alti perche' si vede il
  // fianco, ma dietro non ci passa nessuno lo stesso: stanno tutti contro un
  // muro.
  //
  // Gli ostacoli si gonfiano di otto in orizzontale e di due in verticale prima
  // di marcare le caselle. Non e' un margine di sicurezza: e' la persona. Il
  // conto si fa sui piedi, che sono un punto solo, ma la persona e' larga
  // sedici — quindi il punto deve stare almeno a mezza persona da un mobile, o
  // mezza spalla ci entra dentro. In verticale bastano due perche' i piedi
  // stanno gia' in fondo alla figura: la testa che sfiora uno scaffale, vista
  // dall'alto, e' giusto cosi'.
  const CELLA = 8;
  const MEZZA_PERSONA = 8;
  const MEZZO_PASSO = 2;
  /* Si rifa' da capo ogni volta che la stanza cambia misura: una griglia e' la
     pianta contata in caselle, e una pianta piu' grande e' un'altra griglia. */
  let GC = 0;
  let GR = 0;
  let occupata = new Uint8Array(0);

  function blocca(x, y, w, h) {
    const x0 = x - MEZZA_PERSONA;
    const x1 = x + w + MEZZA_PERSONA;
    const y0 = y - MEZZO_PASSO;
    const y1 = y + h + MEZZO_PASSO;
    for (let r = 0; r < GR; r++) {
      const cy = r * CELLA + CELLA / 2;
      if (cy < y0 || cy > y1) continue;
      for (let c = 0; c < GC; c++) {
        const cx = c * CELLA + CELLA / 2;
        if (cx >= x0 && cx <= x1) occupata[r * GC + c] = 1;
      }
    }
  }

  /**
   * Rifa' la pianta ai posti che occupa adesso, e con lei la griglia dei passi.
   *
   * E' l'unico posto dove il disegno diventa misure vere: da qui in giu' nessuno
   * sa piu' che la stanza puo' crescere, e nessuno deve saperlo. Si chiama al
   * caricamento e a ogni cambio di misura, e non costa niente — sono una
   * quarantina di mobili e una griglia di tremila caselle.
   */
  function ricalcola() {
    W = W0 + GX;
    H = H0 + GY;

    WALLS = MURI.map((m) => ({
      x: AX(m.c * TILE, m.ax || 0),
      y: AY(m.r * TILE, m.ay || 0),
      w: m.w * TILE + GX * (m.aw || 0),
      h: m.h * TILE + GY * (m.ah || 0),
      k: m.k,
    }));
    PROPS = PROPS0.map((m) => ({ ...m, x: AX(m.x, ancoraX(m.x, m.b)), b: AY(m.b, ancoraY(m.b)) }));
    DISEGNATI = DISEGNATI0.map((m) => ({
      ...m,
      x: AX(m.x, ancoraX(m.x, m.b)),
      b: AY(m.b, ancoraY(m.b)),
    }));
    // Le scrivanie non stanno contro niente: ognuna ha la sua ancora (DESKS0).
    DESKS = DESKS0.map((d) => ({ x: AX(d.x, d.ax), b: AY(d.b, d.ay) }));
    SGABELLI = SGABELLI0.map((g) => ({
      ...g,
      x: AX(g.x, ancoraX(g.x, g.y)),
      lap: [AX(g.lap[0], ancoraX(g.lap[0], g.y)), g.lap[1]],
    }));
    BACHECHE = {
      muro: {
        griglia: pt(BACHECHE0.muro.griglia),
        posto: pt(BACHECHE0.muro.posto),
        z: BACHECHE0.muro.z,
      },
    };
    BAR = Object.fromEntries(Object.entries(BAR0).map(([k, v]) => [k, pt(v)]));
    SCAFFALI = SCAFFALI0.map(pt);
    SPORCHE = SPORCHE0.map(pt);
    METE = Object.fromEntries(Object.entries(METE0).map(([k, v]) => [k, pt(v)]));
    COPPIE = Object.fromEntries(Object.entries(COPPIE0).map(([k, v]) => [k, v.map(pt)]));
    RIUNIONE = RIUNIONE0.map(pt);
    LAVAGNA = pt(LAVAGNA0);
    // Per tipo di posto (il nome senza il numero, come lo legge mirror.js).
    GUARDA = {
      pingpong: pt([76, 119]),
      calcetto: pt([68, 192]),
      riunione: pt(TAVOLO0),
      chiacchiera: pt(TAVOLO0),
      lavagna: pt([428, 35]),
      finestra: [METE.finestra[0], 0],
      frigo: pt([113, 30]),
    };
    COMMISSIONI = COMMISSIONI0.map((c) => ({
      ...c,
      posto: pt(c.posto),
      fx: c.fx ? pt(c.fx) : c.fx,
    }));
    INGRESSO = pt(INGRESSO0);
    ARCHIVIO = pt(ARCHIVIO0);
    VANO = [AX(VANO0[0], ancoraX(VANO0[0], SOPPALCO0.y1)), VANO0[1]];
    // La scala sta col fianco dell'angolo coi faldoni, e non si muove.
    SCALA = { ...SCALA0 };
    // La porta della posta non e' quella dei piedi: e' il bordo di sotto della
    // cornice, cioe' fuori dallo schermo verso chi guarda, e sta sempre in mezzo.
    PORTA = [W / 2, H - TILE];

    /* Tutti i posti dove la stanza puo' mandare qualcuno, in un elenco solo.
       Non serve a far camminare nessuno — serve al controllo, ed e' l'unica cosa
       che tiene onesta questa pianta man mano che ci si aggiungono mobili: una
       meta finita dentro un armadio e' una persona che cammina contro un angolo
       per sempre, e a occhio non si nota finche' non tocca a lei. */
    DESTINAZIONI = {
      ...METE,
      rastrelliera: BAR.rastrelliera,
      macchina: BAR.macchina,
      lavandino: BAR.lavandino,
      porta: INGRESSO,
      bacheca: BACHECHE.muro.posto,
      archivio: ARCHIVIO,
      ...Object.fromEntries(SGABELLI.map((g, i) => ['sgabello' + i, [g.x + 8, g.y + 24]])),
      // Dietro il bancone, di fronte a ogni sgabello: dove il barista consegna la tazza.
      ...Object.fromEntries(SGABELLI.filter((g) => g.bar).map((g, i) => ['servizio' + i, dietro(g)])),
      ...Object.fromEntries(COMMISSIONI.map((c, i) => [c.k + i, c.posto])),
      ...Object.fromEntries(COPPIE.pingpong.map((p, i) => ['pingpong' + i, p])),
      ...Object.fromEntries(COPPIE.calcetto.map((p, i) => ['calcetto' + i, p])),
      ...Object.fromEntries(COPPIE.riunione.map((p, i) => ['chiacchiera' + i, p])),
      ...Object.fromEntries(RIUNIONE.map((p, i) => ['riunione' + i, p])),
      lavagna: LAVAGNA,
    };

    GC = Math.ceil(W / CELLA);
    GR = Math.ceil(H / CELLA);
    occupata = new Uint8Array(GC * GR);
    for (const w of WALLS) blocca(w.x, w.y, w.w, w.h);
    for (const m of PROPS) {
      // Gli sgabelli no. Sono l'unico mobile su cui ci si mette SOPRA invece che
      // attorno, e marcarli occupati voleva dire che il posto a sedere era una
      // casella proibita: la strada si fermava accanto e non ci arrivava nessuno.
      if (m.s === 'stoolRound') continue;
      const d = SV[m.s];
      blocca(m.x, m.b - d.h, d.w, d.h);
    }
    // I disegnati bloccano quanto sono grandi, tranne quelli piatti: la scala e il
    // cerchio delle sedie stanno dentro il pavimento, e su un pezzo di pavimento ci
    // si cammina. A fermare i piedi ci pensano i muri e i mobili veri accanto.
    for (const m of DISEGNATI) {
      if (m.piatto) continue;
      blocca(m.x, m.b - m.h, m.w, m.h);
    }
    for (const d of DESKS) blocca(d.x, d.b - SH, SW, SH);
  }

  ricalcola();

  const cella = (x, y) =>
    Math.min(GR - 1, Math.max(0, Math.floor(y / CELLA))) * GC +
    Math.min(GC - 1, Math.max(0, Math.floor(x / CELLA)));
  const centro = (n) => [(n % GC) * CELLA + CELLA / 2, ((n / GC) | 0) * CELLA + CELLA / 2];

  /** Il segmento fila dritto senza prendere niente? Si campiona ogni due pixel. */
  function dritto(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2));
    for (let i = 0; i <= n; i++) {
      if (occupata[cella(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)]) return false;
    }
    return true;
  }

  /* La strada da un punto all'altro, in punti dove mettere i piedi.

     Onda a quattro direzioni su tutte le caselle libere, poi si sceglie la piu'
     vicina alla meta' fra quelle a cui si e' arrivati: cosi' una meta' murata —
     o diventata tale spostando un mobile — porta comunque il piu' vicino
     possibile, invece di non portare da nessuna parte. Millenovecento caselle
     non si sentono.

     Il cammino grezzo e' tutto a scalini di otto pixel. Si tira la corda: si va
     avanti finche' si vede il punto in linea retta, e si tiene solo quello piu'
     lontano. Restano tre o quattro tratti lunghi, che e' come attraversa una
     stanza uno che sa dove sta andando. */
  function cammino(x0, y0, x1, y1) {
    const partenza = cella(x0, y0);
    const da = new Int32Array(GC * GR).fill(-1);
    da[partenza] = partenza;
    const coda = [partenza];
    for (let i = 0; i < coda.length; i++) {
      const n = coda[i];
      const c = n % GC;
      const r = (n / GC) | 0;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const c2 = c + dc;
        const r2 = r + dr;
        if (c2 < 0 || r2 < 0 || c2 >= GC || r2 >= GR) continue;
        const m = r2 * GC + c2;
        if (occupata[m] || da[m] >= 0) continue;
        da[m] = n;
        coda.push(m);
      }
    }
    let meglio = partenza;
    let quanto = Infinity;
    for (const n of coda) {
      const [cx, cy] = centro(n);
      const d = Math.hypot(cx - x1, cy - y1);
      if (d < quanto) {
        quanto = d;
        meglio = n;
      }
    }
    const grezzo = [];
    for (let n = meglio; n !== partenza; n = da[n]) grezzo.unshift(centro(n));
    // L'ultimo passo e' la meta' vera e non il centro della casella, quando ci
    // si arriva dritti: se no la gente si ferma sempre sul reticolo.
    const ultimo = grezzo.length ? grezzo[grezzo.length - 1] : [x0, y0];
    if (dritto(ultimo[0], ultimo[1], x1, y1)) grezzo.push([x1, y1]);

    const tirato = [];
    let qui = [x0, y0];
    let i = 0;
    while (i < grezzo.length) {
      let j = grezzo.length - 1;
      while (j > i && !dritto(qui[0], qui[1], grezzo[j][0], grezzo[j][1])) j--;
      tirato.push(grezzo[j]);
      qui = grezzo[j];
      i = j + 1;
    }
    return tirato;
  }

  // ---------- come si costruisce ----------

  /** Appoggia un ritaglio del foglio: bordo sinistro `x`, bordo di sotto `b`. */
  function prop(name, x, b, cls) {
    const d = SV[name];
    const n = el('div', cls ? 'of-prop ' + cls : 'of-prop');
    n.dataset.k = name;
    n.style.left = x + 'px';
    n.style.top = b - d.h + 'px';
    n.style.width = d.w + 'px';
    n.style.height = d.h + 'px';
    n.style.backgroundPosition = -d.x + 'px ' + -d.y + 'px';
    return depth(n, b);
  }

  /**
   * Costruisce la stanza dentro `stage`: pavimento, muri, mobili, scrivanie.
   *
   * Il foglio arriva come indirizzo e non come classe perche' nella webview e'
   * un URI che sa solo l'estensione. Da li' in poi e' foglio di stile.
   *
   * Torna le scrivanie con addosso il loro schermo, che e' l'unica cosa della
   * stanza che poi cambia: chi la usa lo accende e lo spegne.
   */
  function monta(stage, foglio) {
    palco = stage;
    stage.style.width = W + 'px';
    stage.style.height = H + 'px';
    stage.style.setProperty('--sheet-room', 'url("' + foglio + '")');
    stage.append(el('div', 'of-floor'));

    // Il pavimento del soppalco: sotto tutto, come il pavimento di sotto.
    soppalco = el('i', 'of-soppalco');
    stage.append(depth(soppalco, 1));

    nodiMuro = WALLS.map((w, i) => {
      // Che muro e' lo dice la classe: la vetrata in fondo (che nelle pelli diventa
      // vetro), il bordo del soppalco, le pareti a vetri della sala riunioni.
      const m = MURI[i];
      const n = el('div', m.k ? 'of-wall ' + m.k : 'of-wall');
      stage.append(n);
      return n;
    });
    /* Quello che sta per terra solo in una pelle: le pozze di luce sotto le
       scrivanie (la notte, quando l'unica lampada e' lo schermo) e il tappeto di
       rattan sotto il blocco dei banchi (Bali). Senza la sua pelle non si vede —
       vedi skins.css — ma c'e' sempre, cosi' cambiare pelle e' solo un attributo
       e non una stanza da rimontare. Piatti come la ghiaia: sotto tutti, e non
       fermano nessuno. */
    luci = DESKS.map(() => {
      const n = el('i', 'of-luce');
      stage.append(depth(n, 2));
      return n;
    });
    tappeto = el('i', 'of-tappeto');
    stage.append(depth(tappeto, 1));
    // E quello dell'open space, sul soppalco: un altro tappeto, chiaro.
    tappetoAlto = el('i', 'of-tappeto alto');
    stage.append(depth(tappetoAlto, 1));
    /* La porta. Due ante che si aprono verso i due stipiti, e dietro il buio di
       quello che c'e' fuori. Nel foglio non c'e' — SeasonVale e' una fattoria —
       e comunque e' l'unica parte del muro che deve muoversi, il che vuol dire
       una cosa disegnata e non un ritaglio.

       Sta sul bordo del soppalco, con la sua profondita': chi entra ha i piedi piu'
       in basso e quindi le passa davanti. */
    ante = el('div', 'of-porta');
    ante.append(el('i', 'anta sx'), el('i', 'anta dx'));
    stage.append(depth(ante, SOPPALCO0.y1));

    nodiProp = PROPS.map((m) => {
      const n = prop(m.s, m.x, m.b);
      // Chi ha dei fotogrammi li porta come tre posizioni del foglio, e a farle
      // girare ci pensa il CSS: nessun timer, e una cosa che si muove anche
      // mentre nessuno la guarda. Le coordinate le sa solo questa riga — il
      // foglio di stile non puo' sapere dove sta l'acqua dentro sv-room.png.
      if (m.anima) {
        n.classList.add('of-anima');
        m.anima.forEach((k, i) => {
          const d = SV[k];
          n.style.setProperty('--f' + (i + 1), -d.x + 'px ' + -d.y + 'px');
        });
      }
      stage.append(n);
      return n;
    });
    // I disegnati a mano. Stessa regola: si appoggiano per terra dal bordo di
    // sotto, e chi sta piu' in basso copre chi sta piu' in alto.
    nodiDis = DISEGNATI.map((m) => {
      const n = el('div', 'of-' + m.s);
      n.style.width = m.w + 'px';
      n.style.height = m.h + 'px';
      if (m.testo) n.dataset.testo = m.testo;
      stage.append(n);
      return n;
    });
    scriviCartelli();

    // Le tazze sulla rastrelliera. Vanno appena sopra lo scaffale — che sta
    // contro il muro in fondo al bar — e sotto chi ci passa davanti.
    rastrelliera = el('div', 'of-tazze');
    depth(rastrelliera, BAR0.rastrelliera[1] - 11);
    stage.append(rastrelliera);
    // E quelle sporche, sul bordo del lavandino finche' qualcuno non resta senza.
    lavello = el('div', 'of-tazze of-sporche');
    depth(lavello, BAR0.rastrelliera[1] - 11);
    stage.append(lavello);
    disegnaTazze();

    scrivanie = DESKS.map((d) => {
      const banco = prop('desk', d.x, d.b, 'of-desk');
      stage.append(banco);
      // Il computer non viene dal foglio: nel pacchetto non c'e' — e' una
      // fattoria medievale — e comunque e' l'unico mobile che deve accendersi,
      // il che vuol dire un colore che cambia e non un'immagine.
      const mon = el('div', 'of-mon');
      mon.append(el('i', 'of-screen'));
      mon.style.left = d.x + 15 + 'px';
      // Il piano della scrivania non e' la cima dello sprite: e' la riga del
      // ripiano, quattro pixel piu' sotto. E' li' che va appoggiato il piede del
      // monitor, se no sembra appeso al muro dietro.
      mon.style.top = d.b - SH + 4 - 16 + 'px';
      // Lo schermo sta SOPRA il piano, non dietro: e' l'unica cosa della stanza
      // che non segue la riga, perche' e' appoggiato sul mobile che la occupa.
      stage.append(depth(mon, d.b + 1));
      return { x: d.x, b: d.b, top: d.b - SH, mon, banco };
    });
    posiziona();
    return scrivanie;
  }

  /** Le parole sui cartelli, nella lingua di adesso. La chiave resta `svago`: e' il nome della sala dentro la pianta (METE, DOVE), la parola e' quella che si legge. */
  const CARTELLI = { svago: ['GIOCHI', 'GAMES'] };
  function scriviCartelli() {
    if (!palco) return;
    for (const n of palco.querySelectorAll('.of-cartello')) {
      const t = CARTELLI[n.dataset.testo];
      if (t) n.textContent = t[italiano() ? 0 : 1];
    }
  }
  if (window.I18N && window.I18N.onChange) window.I18N.onChange(scriviCartelli);

  /**
   * Rimette ogni cosa al posto che le tocca adesso.
   *
   * Non ricostruisce niente: i nodi sono sempre quelli, cambiano solo i numeri.
   * E' quello che lascia crescere la stanza mentre la guardi senza che la gente
   * rientri dalla porta a ogni pixel di finestra tirato.
   */
  function posiziona() {
    if (!palco) return;
    palco.style.width = W + 'px';
    palco.style.height = H + 'px';
    WALLS.forEach((w, i) => {
      const n = nodiMuro[i];
      n.style.left = w.x + 'px';
      n.style.top = w.y + 'px';
      n.style.width = w.w + 'px';
      n.style.height = w.h + 'px';
      depth(n, w.y + w.h);
    });
    PROPS.forEach((m, i) => {
      const n = nodiProp[i];
      const d = SV[m.s];
      n.style.left = m.x + 'px';
      n.style.top = m.b - d.h + 'px';
      depth(n, m.b);
    });
    DISEGNATI.forEach((m, i) => {
      const n = nodiDis[i];
      n.style.left = m.x + 'px';
      n.style.top = m.b - m.h + 'px';
      // Quello che sta dentro il pavimento non ha profondita': sta sotto tutti,
      // come il pavimento stesso. Ordinarlo sul bordo di sotto vorrebbe dire
      // vederlo passare davanti ai piedi di chi ci cammina in mezzo.
      depth(n, m.piatto ? 1 : m.b);
    });
    DESKS.forEach((d, i) => {
      const s = scrivanie[i];
      s.x = d.x;
      s.b = d.b;
      s.top = d.b - SH;
      s.banco.style.left = d.x + 'px';
      s.banco.style.top = d.b - SH + 'px';
      depth(s.banco, d.b);
      s.mon.style.left = d.x + 15 + 'px';
      s.mon.style.top = d.b - SH + 4 - 16 + 'px';
      depth(s.mon, d.b + 1);
    });
    // La luce sotto ogni scrivania e il tappeto sotto tutte: le scrivanie stanno
    // in mezzo al salone, e quando la stanza cresce si spostano con loro.
    DESKS.forEach((d, i) => {
      const l = luci[i];
      if (!l) return;
      l.style.left = d.x + SW / 2 + 'px';
      l.style.top = d.b - 20 + 'px';
    });
    // Un tappeto per piano, ognuno sotto le sue scrivanie.
    const stendi = (n, dd) => {
      if (!n || !dd.length) return;
      const x0 = Math.min(...dd.map((d) => d.x)) - 18;
      const x1 = Math.max(...dd.map((d) => d.x)) + SW + 18;
      const y0 = Math.min(...dd.map((d) => d.b)) - SH - 24;
      const y1 = Math.max(...dd.map((d) => d.b)) + 30;
      n.style.left = x0 + 'px';
      n.style.top = y0 + 'px';
      n.style.width = x1 - x0 + 'px';
      n.style.height = y1 - y0 + 'px';
    };
    stendi(tappeto, DESKS.slice(0, DI_SOTTO));
    stendi(tappetoAlto, DESKS.slice(DI_SOTTO));
    if (soppalco) {
      soppalco.style.left = TILE + 'px';
      soppalco.style.top = TILE + 'px';
      soppalco.style.width = W - 2 * TILE + 'px';
      soppalco.style.height = SOPPALCO0.y0 - TILE + 'px';
    }
    if (ante) {
      ante.style.left = VANO[0] + 'px';
      ante.style.top = SOPPALCO0.y0 + 'px';
      ante.style.width = VANO[1] + 'px';
    }
    // Le tazze stanno sulla rastrelliera, e la rastrelliera si e' spostata col bar.
    disegnaTazze();
  }

  /**
   * Cresce (o torna piccola) perche' ci stia una scheda larga `w` e alta `h`,
   * misurate in pixel di stanza. Torna true se la misura e' cambiata davvero: chi
   * chiama lo usa per rimettere a sedere la gente, che sta su coordinate sue.
   *
   * Sempre pari, perche' di quello che si aggiunge serve la meta': la porta sta in
   * mezzo al corridoio e le scrivanie in mezzo al salone, e mezzo pixel dispari
   * sposta una porta di mezzo pixel per sempre.
   */
  function cresci(w, h) {
    const gx = Math.max(0, Math.floor((w - W0) / 2) * 2);
    const gy = Math.max(0, Math.floor((h - H0) / 2) * 2);
    if (gx === GX && gy === GY) return false;
    // Le tazze posate sulle scrivanie vanno con le scrivanie, che si spostano di
    // meta' di quello che la stanza cresce. Lasciate dov'erano restano a mezz'aria
    // nella corsia, e il 3D — che le cerca sul piano — non ne vede piu' nessuna.
    if (palco)
      for (const n of palco.querySelectorAll('.of-tazza.piena')) {
        n.style.left = parseFloat(n.style.left) + (gx - GX) / 2 + 'px';
        n.style.top = parseFloat(n.style.top) + (gy - GY) / 2 + 'px';
        n.style.zIndex = parseFloat(n.style.zIndex) + (gy - GY) / 2;
      }
    GX = gx;
    GY = gy;
    ricalcola();
    posiziona();
    return true;
  }

  // ---------- come ci si veste ----------
  //
  // Le pose, e quanto ci mette un giro di ciclo. Chi lavora batte a macchina in
  // fretta, chi cammina va a tempo di passo, tutti gli altri respirano piano.
  const DURATA = { fermo: 1700, digita: 420, cammina: 560 };

  /**
   * Veste una figura con la posa che le tocca.
   *
   * Il generatore da' una striscia di fotogrammi affiancati, e il CSS la fa
   * scorrere a scatti interi: nessun timer in JavaScript, e una stanza che si
   * muove anche mentre nessuno la guarda. Se il generatore non sa fare le
   * strisce si ripiega sul disegno fermo — meglio un ufficio immobile che sei
   * scrivanie vuote.
   */
  function vesti(fig, seme, posa) {
    if (fig.dataset.posa === posa && fig.dataset.seme === seme) return;
    fig.dataset.posa = posa;
    fig.dataset.seme = seme;
    const s = window.NPC.strip && window.NPC.strip(seme, posa);
    if (s && s.frames > 1) {
      fig.style.setProperty('--npc', 'url("' + s.url + '")');
      fig.style.setProperty('--nf', s.frames);
      fig.style.setProperty('--nw', s.frames * 16 + 'px');
      fig.style.setProperty('--nd', DURATA[posa] + 'ms');
    } else {
      fig.style.setProperty('--npc', 'url("' + window.NPC.sprite(seme) + '")');
      fig.style.setProperty('--nf', 1);
      fig.style.setProperty('--nw', '16px');
    }
  }

  // ---------- e la vita ----------
  //
  // Ogni tanto uno si alza e va da qualche parte, e ci va per davvero: la strada
  // se la trova, mobile per mobile.
  //
  // Ma solo chi non ha niente da fare. Chi sta lavorando resta alla sua
  // scrivania e batte a macchina: e' l'unica regola che rende l'ufficio
  // leggibile da lontano — se si alzano tutti, il fatto che uno sia in piedi non
  // vuol piu' dire niente. E chi e' fermo da un pezzo non si alza e non parla:
  // sbiadito e in giro sarebbe una contraddizione.
  //
  // E si va in due al massimo, che a questa misura tre che si incrociano per i
  // corridoi sembrano solo confusione.

  /* Pixel al secondo. Due caselle al secondo: il bar sta in fondo alla stanza e
     dall'altra parte di due porte, e a passo di lumaca la pausa caffe' era tutta
     corridoio e mai bar. */
  const VELOCITA = 32;
  /** Due in giro insieme sono una pausa; tre che si incrociano sono confusione. */
  const MAX_FUORI = 2;
  /* E quanto si sta al proprio posto prima di potersi rialzare.

     Senza, con una conversazione sola aperta il giro qui sotto ripescava sempre
     lo stesso: usciva, tornava, e cinque secondi dopo era di nuovo in corridoio
     — cioe' un ufficio dove l'unico che c'e' non lavora mai. Il lavoro e' la
     regola e la pausa l'eccezione, e due minuti al posto sono la differenza fra
     "ogni tanto si alza" e "sta sempre in giro". */
  const RIPOSO = 120000;
  /** Ogni quanto si guarda se Claude e' ripartito, mentre uno e' al bar. */
  const ORECCHIO = 250;

  const attesa = (ms) => new Promise((r) => setTimeout(r, ms));
  const caso = (a) => a[Math.floor(Math.random() * a.length)];
  /** Chi si puo' alzare adesso: ha un posto, non sta gia' fuori, non lavora, e ci e' stato un po'. */
  const libero = (c) =>
    !c.fuori && !c.ferma && !c.lavora && !c.inDialogo && c.casa && Date.now() - (c.ultimo || 0) >= RIPOSO;
  const piedi = (chi) => [parseFloat(chi.el.style.left) + 8, parseFloat(chi.el.style.top) + 24];

  /** Il passo di chi va all'archivio: doppio. Ha una cosa da cercare e torna a lavorare. */
  const SVELTO = 2;

  function muovi(chi, fx, fy, passo = 1) {
    const x = fx - 8;
    const y = fy - 24;
    // Nessuno guarda: ci si e' gia' arrivati. Coi timer rallentati della scheda
    // nascosta i tratti si accodavano, e al ritorno sfilavano tutti insieme.
    if (document.hidden) {
      chi.el.style.transition = 'none';
      chi.el.style.left = x + 'px';
      chi.el.style.top = y + 'px';
      depth(chi.el, fy);
      return Promise.resolve();
    }
    const dx = x - parseFloat(chi.el.style.left);
    const dy = y - parseFloat(chi.el.style.top);
    const ms = (Math.hypot(dx, dy) / (VELOCITA * passo)) * 1000;
    chi.el.style.transition = 'left ' + ms + 'ms linear, top ' + ms + 'ms linear';
    chi.el.style.left = x + 'px';
    chi.el.style.top = y + 'px';
    // La profondita' cambia mentre si cammina: chi scende davanti a una
    // scrivania deve passarci davanti, chi risale deve sparirci dietro.
    depth(chi.el, fy);
    return attesa(ms);
  }

  /**
   * Ci va, tratto per tratto.
   *
   * Si ferma per due motivi: la conversazione si e' chiusa mentre lui era in
   * corridoio — e da li' in poi non c'e' piu' nessuno da muovere — oppure Claude
   * e' ripartito, e allora la pausa finisce dov'e'. Il ritorno no: quello non lo
   * ferma niente, perche' tornare a sedersi *e'* la cosa da fare.
   */
  async function vai(chi, fx, fy, ritorno) {
    for (const [x, y] of cammino(...piedi(chi), fx, fy)) {
      // Chi se ne va (office.js, `esce`/`uscita`) ha gia' un'altra strada: questa finisce qui.
      if (!chi.el.isConnected || chi.esce) return false;
      if (!ritorno && chi.lavora) return false;
      await muovi(chi, x, y);
    }
    return chi.el.isConnected;
  }

  /**
   * Porta un elemento da dov'e' a `[fx, fy]`, e basta.
   *
   * `vai` qui sopra e' per chi ha una scrivania e una conversazione dietro: si
   * ferma se Claude riparte, e sa dove tornare. Gli impiegati dei sub-agent non
   * hanno niente di tutto questo — entrano dalla porta, si mettono accanto al
   * loro capo e se ne vanno quando hanno finito — e per loro serve solo la
   * strada. Il tragitto e' quello vero: la stanza sa dove sono i mobili.
   */
  async function viaggio(el, fx, fy, passo = 1) {
    const chi = { el };
    for (const [x, y] of cammino(...piedi(chi), fx, fy)) {
      if (!el.isConnected) return false;
      await muovi(chi, x, y, passo);
    }
    return el.isConnected;
  }

  // ---------- l'archivio ----------
  //
  // Chi cerca nella memoria si alza, va allo scaffale dei faldoni a passo doppio, se
  // ne prende uno e torna: il faldone resta sulla scrivania finche' il lavoro non e'
  // finito. E' l'unica eccezione al "chi lavora resta seduto", e ha senso che lo sia:
  // andare a prendere una cosa in archivio *e'* lavoro, e da lontano si vede chi sta
  // andando a ripescare quello che si era scritto.
  //
  // Il giro lo decide chi conosce le persone (office.js): qui c'e' solo come si fa.

  /** Se lo prende in mano: sul fianco, come la tazza. */
  function prendiFaldone(chi) {
    if (chi.faldone) chi.faldone.remove();
    chi.faldone = el('i', 'of-faldone addosso');
    chi.el.append(chi.faldone);
  }

  /**
   * E lo posa dove gli si dice — `[x, y, profondita']`, di solito la sua scrivania.
   * Senza un posto (chi lavora in piedi non ha un tavolo) se lo tiene in mano.
   */
  function posaFaldone(chi, dove) {
    if (!chi.faldone || !dove || !palco || !chi.el.isConnected) return;
    chi.faldone.remove();
    chi.faldone = null;
    if (chi.faldoneFermo) chi.faldoneFermo.remove();
    const n = el('i', 'of-faldone posato');
    n.style.left = dove[0] + 'px';
    n.style.top = dove[1] + 'px';
    n.style.zIndex = dove[2];
    palco.append(n);
    chi.faldoneFermo = n;
  }

  /** Il lavoro e' finito, o chi l'aveva se ne va: il faldone torna in archivio. */
  function riponi(chi) {
    if (chi.faldone) chi.faldone.remove();
    if (chi.faldoneFermo) chi.faldoneFermo.remove();
    chi.faldone = null;
    chi.faldoneFermo = null;
  }

  /**
   * Il giro: allo scaffale, il faldone, e di nuovo a `torna` (dove si rimettono i
   * piedi). `dove` e' dove posare il faldone una volta tornati.
   *
   * Torna falso se non e' partito (era gia' in giro) o se per strada e' sparito. Chi
   * chiama decide come rivestirlo al ritorno: un capo torna alla sua posa, un aiutante
   * a battere a macchina.
   */
  async function archivio(chi, torna, dove) {
    if (chi.archivio || !chi.el.isConnected) return false;
    chi.archivio = true;
    // `fuori` e' la parola che la stanza e l'ufficio gia' conoscono per "sta
    // camminando, non spostarlo": senza, il primo ridisegno lo rimette a sedere a
    // meta' corridoio.
    const eraFuori = !!chi.fuori;
    chi.fuori = true;
    chi.el.classList.add('fuori', 'archivio');
    try {
      vesti(chi.fig, chi.seme, 'cammina');
      if (await viaggio(chi.el, ...ARCHIVIO, SVELTO)) {
        vesti(chi.fig, chi.seme, 'fermo');
        // Detto addosso all'elemento: la vista in 3D lo legge, e allunga la mano allo scaffale.
        chi.el.dataset.gesto = 'faldone';
        await attesa(TEMPI.faldone);
        delete chi.el.dataset.gesto;
        if (!chi.el.isConnected) return false;
        prendiFaldone(chi);
        vesti(chi.fig, chi.seme, 'cammina');
      }
      if (!chi.el.isConnected || !(await viaggio(chi.el, ...torna, SVELTO))) return false;
      posaFaldone(chi, dove);
      return true;
    } finally {
      chi.el.classList.remove('fuori', 'archivio');
      chi.fuori = eraFuori;
      chi.archivio = false;
    }
  }

  /** Aspetta, ma con un orecchio: se Claude riparte la pausa finisce subito. */
  async function pausa(chi, ms) {
    const fine = Date.now() + ms;
    // (A scheda nascosta la pausa finisce: nessuno la vede, e coi timer rallentati
    // durerebbe minuti — chi intanto ha finito il lavoro uscirebbe al ritorno.)
    while (Date.now() < fine && !chi.lavora && chi.el.isConnected && !document.hidden) {
      await attesa(Math.min(ORECCHIO, fine - Date.now()));
    }
  }

  /* Uno parla alla volta, e la nuvoletta dura quanto serve a leggerla: tre secondi
     scarsi per due parole, fino a cinque per una riga e mezza. Due nuvolette sulla
     stessa testa sono due rettangoli bianchi, e nessuno legge due rettangoli
     bianchi; in tutta la stanza ne stanno al massimo quattro.

     `testo` si passa quando quello che si dice dipende da chi lo dice — le
     battute che si tirano al capo, o la task che si sta facendo. Senza, si pesca
     dal mucchio del posto dove uno sta.

     `verso` e' da che parte sta chi ascolta: la nuvoletta si allunga da quella
     parte e la codina resta sulla testa di chi parla. E' quello che fa leggere due
     nuvolette di fila come una risposta, invece che come due che parlano da soli.
     `tipo` finisce in `data-tipo`: serve a chi controlla (le adulazioni col numero
     vero), non al disegno.

     Torna quanto restera' a schermo, o zero se non ha parlato. */
  const MAX_NUVOLETTE = 4;
  /** Due righe di nuvoletta: oltre i cinquanta caratteri si taglia, a parola intera. */
  const LUNGA = 50;
  function accorcia(s) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (t.length <= LUNGA) return t;
    const cut = t.slice(0, LUNGA - 1);
    const sp = cut.lastIndexOf(' ');
    return (sp > 30 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, '') + '…';
  }
  /** Una nuvoletta nuova non si appoggia su una che c'e' gia': due vicini che parlano
      insieme fanno una macchia sola. Chi risponde aspetta che l'altra sfumi. */
  function siPesta(chi) {
    const [x, y] = piedi(chi);
    for (const n of palco.querySelectorAll('.of-say')) {
      const altro = n.parentElement;
      if (!altro || altro === chi.el) continue;
      const ax = parseFloat(altro.style.left) + 8;
      const ay = parseFloat(altro.style.top) + 24;
      if (Math.abs(ax - x) < 100 && Math.abs(ay - y) < 22) return true;
    }
    return false;
  }
  function parla(chi, testo, opt = {}) {
    if (chi.dice || !chi.el.isConnected) return 0;
    if (palco && palco.querySelectorAll('.of-say').length >= MAX_NUVOLETTE) return 0;
    if (palco && siPesta(chi)) return 0;
    // Senza testo si pesca dal mucchio di dove si sta: al bar si parla di caffe',
    // in riunione di riunioni, e alla propria scrivania del proprio lavoro.
    const detto = accorcia(testo || caso((italiano() ? FRASI_IT : FRASI_EN)[DOVE[chi.meta] || 'scrivania']));
    // Vicino ai muri la nuvoletta si allunga verso il centro, qualunque cosa dica il
    // verso: tagliata dal bordo della scheda e' una frase a meta'.
    const [x] = piedi(chi);
    let verso = opt.verso;
    if (x < 64) verso = 'dx';
    else if (x > W - 64) verso = 'sx';
    // E col naso contro il muro di sopra la nuvoletta sopra la testa non ci sta —
    // due righe e il suo stacco sono ventidue pixel — e usciva dalla stanza: va sotto
    // i piedi.
    const sotto = (parseFloat(chi.el.style.top) || 0) < 22;
    const n = el('div', 'of-say' + (verso ? ' ' + verso : '') + (sotto ? ' sotto' : ''));
    n.textContent = detto;
    if (opt.tipo) n.dataset.tipo = opt.tipo;
    // Le battute della stessa scena portano lo stesso numero: da fuori (i controlli)
    // si sa chi ha risposto a chi anche quando un altro parla in mezzo.
    if (opt.scena) n.dataset.scena = String(opt.scena);
    const dura = Math.min(5200, 2400 + detto.length * 55);
    n.style.setProperty('--dura', dura + 'ms');
    chi.el.append(n);
    chi.dice = n;
    setTimeout(() => {
      n.remove();
      if (chi.dice === n) chi.dice = null;
    }, dura);
    return dura;
  }

  /* ---- le chiacchiere a due ----
   *
   * Una battuta per volta, ognuna verso chi ascolta, e la risposta parte quando la
   * domanda sta sfumando. Chi c'e' dentro e' occupato per tutta la scena: nessun
   * altro giro gli mette in bocca una frase sua a meta' discorso.
   *
   * Si ferma da sola se uno dei due se ne va, o se dopo due secondi non riesce ancora
   * a parlare (la stanza ha gia' quattro nuvolette in aria): una risposta che arriva
   * dieci secondi dopo la domanda non e' una risposta.
   *
   * Cosa si dicono lo decide chi conosce le persone (office.js e dialoghi.js); qui
   * c'e' solo il come. */
  const MAX_DIALOGHI = 2;
  let dialoghi = 0;
  /** Il numero dell'ultima scena cominciata. */
  let scene = 0;

  const versoDi = (a, b) => {
    const [xa] = piedi(a);
    const [xb] = piedi(b);
    return xb > xa + 4 ? 'dx' : xb < xa - 4 ? 'sx' : undefined;
  };

  async function dialogo(battute) {
    if (!battute || !battute.length || dialoghi >= MAX_DIALOGHI) return false;
    const chi = [...new Set(battute.map((b) => b.chi))];
    if (chi.some((c) => !c || !c.el || !c.el.isConnected || c.inDialogo)) return false;
    dialoghi++;
    const scena = ++scene;
    // Chi c'e' dentro lo porta scritto addosso per tutta la scena, non solo mentre
    // parla: la vista in 3D lo legge per girare l'uno verso l'altro anche chi ascolta.
    chi.forEach((c) => {
      c.inDialogo = true;
      c.el.dataset.scena = String(scena);
    });
    try {
      for (const b of battute) {
        let ms = 0;
        for (let k = 0; k < 10 && !ms; k++) {
          if (!b.chi.el.isConnected || (b.a && !b.a.el.isConnected)) return false;
          ms = b.chi.dice
            ? 0
            : parla(b.chi, b.testo, { verso: b.a ? versoDi(b.chi, b.a) : undefined, tipo: b.tipo, scena });
          if (!ms) await attesa(200);
        }
        if (!ms) return false;
        await attesa(ms * 0.86);
      }
      return true;
    } finally {
      chi.forEach((c) => {
        c.inDialogo = false;
        delete c.el.dataset.scena;
      });
      dialoghi--;
    }
  }

  /* ---- la visita ----
   *
   * Chi non ha niente da fare ogni tanto si alza e va alla scrivania di un collega:
   * due parole, e torna al suo posto. `dove` e' dove fermarsi — la corsia accanto
   * alla scrivania di chi va trovato — e `intanto` e' la chiacchierata, che chi
   * chiama sa scrivere e la stanza no. Come il bar: due in giro al massimo, e chi
   * lavora resta seduto (se Claude riparte a meta' strada si torna indietro). */
  const libera = (c) =>
    !c.fuori && !c.ferma && !c.lavora && !c.inDialogo && c.casa && Date.now() - (c.ultimo || 0) >= 45000;

  async function visita(chi, dove, intanto) {
    if (!chi || !libera(chi) || !dove) return false;
    if (elencoVivi().filter((c) => c.fuori).length >= MAX_FUORI) return false;
    chi.fuori = true;
    chi.meta = 'visita';
    chi.el.classList.add('fuori');
    vesti(chi.fig, chi.seme, 'cammina');
    let arrivato = false;
    try {
      if (await vai(chi, ...dove)) {
        arrivato = true;
        vesti(chi.fig, chi.seme, 'fermo');
        if (intanto) await intanto();
        await pausa(chi, 700);
        vesti(chi.fig, chi.seme, 'cammina');
      }
      if (chi.el.isConnected && chi.casa) await vai(chi, chi.casa.x + 8, chi.casa.y + 24, true);
    } finally {
      posa(chi);
      vesti(chi.fig, chi.seme, chi.posa);
      chi.el.classList.remove('fuori');
      chi.fuori = false;
      chi.meta = null;
      chi.ultimo = Date.now();
    }
    return arrivato;
  }

  /** Chi c'e' nella stanza, per chi deve contare quanti sono in giro. Lo da' `accendi`. */
  let elencoVivi = () => [];

  // ---------- il caffe' ----------

  /** Il palco, per le cose che non stanno addosso a nessuno: le tazze. */
  let palco;
  let rastrelliera;
  let lavello;
  let tazzePulite = MAX_TAZZE;
  let tazzeSporche = 0;

  function disegnaTazze() {
    if (!rastrelliera) return;
    const metti = (dove, posti, quante, classe) =>
      dove.replaceChildren(
        ...posti.slice(0, quante).map(([x, y]) => {
          const n = el('i', classe);
          n.style.left = x + 'px';
          n.style.top = y + 'px';
          return n;
        })
      );
    metti(rastrelliera, SCAFFALI, tazzePulite, 'of-tazza');
    metti(lavello, SPORCHE, tazzeSporche, 'of-tazza sporca');
  }

  /**
   * Un gesto al bar. Lo si dice addosso alla persona finche' dura: chi la guarda
   * da un'altra vista — il 3D — sa cosa sta facendo con le mani, e non solo che
   * e' ferma davanti a un mobile. `prende` una tazza dalla rastrelliera, fa il
   * `caffe`, `lava`, `posa`, e il `broncio` di chi non ne trova.
   */
  async function gesto(chi, quale, ms) {
    if (document.hidden) return;
    chi.el.dataset.gesto = quale;
    await attesa(ms);
    if (chi.el.dataset.gesto === quale) delete chi.el.dataset.gesto;
  }

  /** Quante ne ha in mano: una, di solito. Di piu' solo chi le ha appena lavate e le riporta. */
  const inMano = (chi) => (chi.tazza ? Number(chi.tazza.dataset.n) || 1 : 0);

  /** Se la prende in mano. */
  function prendi(chi) {
    chi.tazza = el('i', 'of-tazza addosso');
    chi.el.append(chi.tazza);
  }

  /** Chi sta su uno sgabello o sul divano: lavora col portatile, e un tavolo per la tazza non ce l'ha. */
  const senzaTavolo = (casa) => !!casa && SGABELLI.some((g) => g.x === casa.x && g.y === casa.y);

  /** E la posa sulla scrivania, dove resta a fumare anche mentre lui e' al bar. */
  function posa(chi) {
    // Senza una scrivania la tazza resta in mano: posata accanto a uno sgabello non
    // la conterebbe nessuno (il 3D conta solo quelle sulle scrivanie). Di solito non
    // ci arriva nemmeno: la lascia nel lavandino prima di tornare (vedi `giro`).
    if (!chi.tazza || !chi.casa || !palco || senzaTavolo(chi.casa)) return;
    chi.tazza.remove();
    chi.tazza = null;
    chi.tazzaFerma = el('i', 'of-tazza piena');
    chi.tazzaFerma.style.left = chi.casa.x + 20 + 'px';
    chi.tazzaFerma.style.top = chi.casa.y - 6 + 'px';
    chi.tazzaFerma.style.zIndex = chi.casa.y + 10;
    palco.append(chi.tazzaFerma);
  }

  /**
   * Il giro delle tazze, in coda a una pausa al bar.
   *
   * Chi ci arriva con la tazza in mano l'ha portata dalla scrivania: sei volte
   * su dieci la ricarica e basta — che e' quello che si fa davvero — e quattro
   * la lascia nel lavandino, e da li' e' uno a mani vuote come gli altri. A mani
   * vuote, tre volte su quattro se ne prende una: e se la rastrelliera e' vuota,
   * prima lava quelle del lavandino (vedi `lava`).
   *
   * ponytail: i tragitti di qui dentro non si fermano se Claude riparte. Sono
   * venti secondi al massimo, quando c'e' da lavare tutto, e una corsa interrotta
   * a meta' lascia una tazza fuori dal conto — che e' l'unico modo in cui questa
   * scena si rompe davvero.
   */
  async function caffe(chi) {
    if (chi.tazza) {
      if (Math.random() < 0.6) {
        if (await vai(chi, ...BAR.macchina, true)) {
          parla(chi, caso(alBar('ricarica')));
          await gesto(chi, 'caffe', TEMPI.fa);
        }
        return;
      }
      await nelLavandino(chi);
      if (chi.tazza || !elencoVivi().includes(chi)) return;
    }
    if (Math.random() >= 0.75) return;
    if (!(await pulita(chi))) return;
    if (await vai(chi, ...BAR.macchina, true)) {
      parla(chi, caso(alBar('prende')));
      await gesto(chi, 'caffe', TEMPI.fa);
    }
  }

  /** Lascia nel lavandino la tazza che ha in mano. */
  async function nelLavandino(chi) {
    if (!(await vai(chi, ...BAR.lavandino, true))) return;
    await gesto(chi, 'posa', TEMPI.posa);
    // Puo' non averla piu': se nel frattempo se n'e' andato, `congeda` l'ha gia' rimessa nel conto.
    if (!chi.tazza) return;
    tazzeSporche += inMano(chi);
    chi.tazza.remove();
    chi.tazza = null;
    disegnaTazze();
  }

  /**
   * Una tazza pulita in mano: dalla rastrelliera, o lavata. Torna true se ce l'ha.
   *
   * La rastrelliera vuota e' vuota davvero: e' il conto a farla vuota, e sono le
   * stesse quattro tazze che girano da mezz'ora. Che e' vuota si vede da dove si
   * sta, e si va dritti al lavandino; se no ci si va, e si guarda di nuovo una volta
   * davanti — l'ultima puo' averla presa un altro per strada.
   */
  async function pulita(chi) {
    if (tazzePulite > 0 && !(await vai(chi, ...BAR.rastrelliera, true))) return false;
    if (tazzePulite <= 0 && !(await lava(chi))) return false;
    tazzePulite--;
    disegnaTazze();
    await gesto(chi, 'prende', TEMPI.prende);
    // Se n'e' andato mentre allungava la mano, la tazza torna dov'era: in mano a
    // uno che sta uscendo dalla porta finirebbe fuori dal conto per sempre.
    if (!elencoVivi().includes(chi)) {
      tazzePulite = Math.min(MAX_TAZZE, tazzePulite + 1);
      disegnaTazze();
      return false;
    }
    prendi(chi);
    return true;
  }

  /**
   * La rastrelliera e' vuota. Se nel lavandino ce ne sono, le lava tutte, una
   * alla volta, e le rimette a posto; se non ce ne sono — sono in giro sulle
   * scrivanie — resta senza. Torna true se adesso una tazza pulita c'e'.
   */
  async function lava(chi) {
    if (tazzeSporche <= 0) {
      parla(chi, caso(alBar('vuoto')));
      await gesto(chi, 'broncio', TEMPI.broncio);
      return false;
    }
    if (!(await vai(chi, ...BAR.lavandino, true))) return false;
    parla(chi, caso(alBar('lava')));
    while (tazzeSporche > 0) {
      await gesto(chi, 'lava', TEMPI.lava);
      // In due allo stesso lavandino l'ultima la prende uno solo: l'altro ha
      // strofinato una tazza che non c'e' piu', e una tazza in piu' dal nulla e'
      // il conto che va a cinque. E chi se n'e' andato a meta' lascia quella che
      // aveva fra le mani: le altre gliele ha gia' tolte `congeda`, e uscire
      // dalla porta con le tazze in mano e' farle sparire.
      if (tazzeSporche <= 0 || !elencoVivi().includes(chi)) break;
      // Lavata, va in mano con le altre nello stesso istante in cui esce dal
      // lavandino: il conto la segue li' finche' non le posa, e le tazze sono
      // quattro anche a meta' lavaggio.
      const lavate = inMano(chi) + 1;
      if (!chi.tazza) prendi(chi);
      chi.tazza.dataset.n = lavate;
      tazzeSporche--;
      disegnaTazze();
    }
    if (!chi.tazza) return false;
    if (await vai(chi, ...BAR.rastrelliera, true)) await gesto(chi, 'posa', TEMPI.posa);
    // Tornano nel conto anche se alla rastrelliera non ci e' arrivato: una tazza
    // lavata e persa per strada e' una tazza in meno per sempre. Se invece se n'e'
    // andato del tutto, in mano non ha piu' niente: ce le ha gia' rimesse `congeda`.
    const tornano = inMano(chi);
    if (chi.tazza) chi.tazza.remove();
    chi.tazza = null;
    tazzePulite = Math.min(MAX_TAZZE, tazzePulite + tornano);
    disegnaTazze();
    return chi.el.isConnected && tazzePulite > 0;
  }


  // ---------- il bancone ----------
  //
  // Chi passa dietro il bancone per primo fa il barista: il caffe' lo fa anche agli
  // altri. Chi arriva dopo si siede su uno sgabello libero davanti, ordina e
  // aspetta; il barista gli fa il caffe' — una tazza per volta, alla macchina — e
  // gliela porta dall'altra parte del bancone. Si beve seduti, poi si torna al
  // posto. Il suo, il barista se lo fa per ultimo. Le tazze sono le stesse quattro
  // di sempre: passano di mano in mano (`passa`), mai una in piu' o in meno.

  /** Chi sta dietro il bancone a fare il caffe' a tutti, se c'e'. */
  let barista = null;
  /** Chi aspetta seduto davanti: `{ chi, g, seduto, fatto, servito }`, `g` l'indice in SGABELLI. */
  const ospiti = [];
  /** Gli sgabelli (indici in SGABELLI) dove qualcuno lavora col portatile: li assegna office.js (vedi `accendi`). */
  let lavoranoSu = () => new Set();
  /** Quanto il barista aspetta chi potrebbe arrivare, quanto resta al massimo, quanto aspetta un ospite, e quanto beve. */
  const ASPETTA = { arrivi: 7000, turno: 70000, servito: 45000, beve: [6000, 9000] };

  /** Chi lavora a uno sgabello del bancone: al bar ci va, ma non si siede davanti a se stesso. */
  const alBancone0 = (casa) => !!casa && SGABELLI.some((g) => g.bar && g.x === casa.x && g.y === casa.y);

  /** Uno sgabello del bancone libero — ne' un portatile ne' un ospite sopra — o -1. */
  function sgabelloLibero() {
    const presi = lavoranoSu();
    const ospitati = new Set(ospiti.map((o) => o.g));
    const liberi = [];
    SGABELLI.forEach((g, i) => g.bar && !presi.has(i) && !ospitati.has(i) && liberi.push(i));
    return liberi.length ? caso(liberi) : -1;
  }

  /** La tazza passa di mano, nello stesso istante: nel conto non c'e' mai un momento in cui e' di due, o di nessuno. */
  function passa(da, a) {
    if (!da.tazza || a.tazza) return false;
    a.tazza = da.tazza;
    da.tazza = null;
    a.el.append(a.tazza);
    return true;
  }

  /**
   * Al bar. Se c'e' un barista e uno sgabello libero ci si siede e si ordina; se
   * non c'e' nessuno dietro il bancone, il barista e' lui. Se il barista c'e' ma
   * gli sgabelli sono tutti presi — o chi ci va lavora proprio li' — si passa
   * dietro e ci si arrangia, come una volta.
   */
  async function alBancone(chi, meta) {
    if (barista && barista !== chi && !alBancone0(chi.casa)) {
      const g = sgabelloLibero();
      // Torna vero se il barista se n'e' andato senza servirlo: allora dietro ci va lui.
      if (g >= 0 && !(await ospite(chi, g))) return;
      if (!elencoVivi().includes(chi) || chi.lavora) return;
    }
    if (!barista) return faIlBarista(chi, meta);
    if (await vai(chi, ...METE[meta])) {
      vesti(chi.fig, chi.seme, 'fermo');
      parla(chi);
      await pausa(chi, 8000 + Math.random() * 2500);
      await caffe(chi);
    }
  }

  /** Seduto al bancone ad aspettare il suo caffe', e poi a berlo. Torna true se il barista se n'e' andato senza servirlo. */
  async function ospite(chi, g) {
    const o = { chi, g, seduto: false, fatto: false, servito: false };
    ospiti.push(o);
    const meta = chi.meta;
    chi.meta = 'ospite';
    try {
      const s = SGABELLI[g];
      if (!(await vai(chi, s.x + 8, s.y + 24))) return false;
      o.seduto = true;
      vesti(chi.fig, chi.seme, 'fermo');
      parla(chi, caso(alBar('ordina')));
      // Lo sgabello serve a qualcuno per lavorare (un posto assegnato da office.js): glielo si lascia.
      const resta = () => !chi.lavora && !document.hidden && elencoVivi().includes(chi) && !lavoranoSu().has(g);
      const fino = Date.now() + ASPETTA.servito;
      while (!o.fatto && resta() && Date.now() < fino) {
        if (!barista) return true;
        await attesa(ORECCHIO);
      }
      if (o.servito) {
        parla(chi, caso(alBar('grazie')));
        const bevuto = Date.now() + ASPETTA.beve[0] + Math.random() * (ASPETTA.beve[1] - ASPETTA.beve[0]);
        while (Date.now() < bevuto && resta()) await attesa(ORECCHIO);
      }
      return false;
    } finally {
      ospiti.splice(ospiti.indexOf(o), 1);
      chi.meta = meta;
    }
  }

  /** Dietro il bancone: serve chi si siede davanti finche' ne arrivano, e per ultimo si fa il suo. */
  async function faIlBarista(chi, meta) {
    barista = chi;
    chi.meta = 'barista';
    const vivo = () => elencoVivi().includes(chi) && !chi.lavora && !document.hidden;
    try {
      if (!(await vai(chi, ...METE[meta]))) return;
      vesti(chi.fig, chi.seme, 'fermo');
      parla(chi, caso(alBar('barista')));
      await pausa(chi, 1500);
      if (!vivo() || !(await vai(chi, ...BAR.macchina, true))) return;
      const fine = Date.now() + ASPETTA.turno;
      let calma = Date.now() + ASPETTA.arrivi;
      while (vivo() && Date.now() < fine) {
        const o = ospiti.find((x) => x.seduto && !x.fatto);
        if (o) {
          await servi(chi, o);
          calma = Date.now() + ASPETTA.arrivi;
        } else if (Date.now() > calma && !ospiti.some((x) => !x.seduto)) break;
        else await attesa(ORECCHIO);
      }
    } finally {
      if (barista === chi) barista = null;
      chi.meta = meta;
    }
    if (vivo()) await caffe(chi);
  }

  /**
   * Un caffe' per l'ospite `o`: una tazza pulita (o la sua, se se l'e' portata
   * dalla scrivania: gliela si prende da sopra il bancone), la macchina, e la tazza
   * consegnata dall'altra parte. Se intanto l'ospite se n'e' andato, quel caffe' se
   * lo beve il barista.
   */
  async function servi(b, o) {
    const qui = () => ospiti.includes(o) && elencoVivi().includes(o.chi) && !o.chi.lavora;
    const vivo = () => elencoVivi().includes(b);
    const davanti = dietro(SGABELLI[o.g]);
    try {
      // A mani libere: la sua, se se l'era portata, va nel lavandino.
      if (b.tazza) await nelLavandino(b);
      if (b.tazza || !vivo() || !qui()) return;
      if (o.chi.tazza) {
        if (!(await vai(b, ...davanti, true))) return;
        await gesto(b, 'serve', TEMPI.posa);
        if (!vivo() || !qui() || !passa(o.chi, b)) return;
      } else if (!(await pulita(b))) return;
      if (!vivo() || !(await vai(b, ...BAR.macchina, true))) return;
      await gesto(b, 'caffe', TEMPI.fa);
      if (!vivo() || !(await vai(b, ...davanti, true))) return;
      await gesto(b, 'serve', TEMPI.posa);
      if (vivo() && qui() && passa(b, o.chi)) {
        o.servito = true;
        parla(b, caso(alBar('servo')));
      }
    } finally {
      o.fatto = true;
    }
  }

  async function giro(chi, meta) {
    chi.fuori = true;
    chi.meta = meta;
    // Detto anche addosso all'elemento, non solo dentro l'oggetto: da fuori —
    // il foglio di stile, gli attrezzi del browser, i controlli — "e' in
    // corridoio" e' una cosa che si vede, e la posizione di chi cammina non
    // vuol dire niente finche' non e' tornato a sedersi.
    chi.el.classList.add('fuori');
    // Se ne ha una che la aspetta sulla scrivania se la porta dietro: al bar ci
    // si va con la propria tazza, non se ne prende un'altra ogni volta. E' la
    // riga che tiene il conto delle quattro tazze a quattro.
    if (chi.tazzaFerma && (meta === 'caffe' || meta === 'spuntino')) {
      chi.tazzaFerma.remove();
      chi.tazzaFerma = null;
      prendi(chi);
    }
    vesti(chi.fig, chi.seme, 'cammina');
    const albar = meta === 'caffe' || meta === 'spuntino';
    if (albar) await alBancone(chi, meta);
    else if (await vai(chi, ...METE[meta])) {
      vesti(chi.fig, chi.seme, 'fermo');
      parla(chi);
      await pausa(chi, 2000 + Math.random() * 2500);
      vesti(chi.fig, chi.seme, 'cammina');
    }
    // Chi lavora su uno sgabello o sul divano un tavolo per la tazza non ce l'ha: la
    // lascia nel lavandino prima di tornare, invece di portarsela al portatile.
    if (chi.tazza && senzaTavolo(chi.casa) && elencoVivi().includes(chi)) await nelLavandino(chi);
    vesti(chi.fig, chi.seme, 'cammina');
    // Si torna sempre, anche se la pausa e' finita a meta' strada: l'unico modo
    // di non tornare e' che la conversazione si sia chiusa, o che nel frattempo
    // il posto non sia piu' suo.
    if (chi.el.isConnected && chi.casa) await vai(chi, chi.casa.x + 8, chi.casa.y + 24, true);
    // E la tazza finisce sulla scrivania, dove resta a fumare anche mentre lui
    // e' da un'altra parte.
    posa(chi);
    vesti(chi.fig, chi.seme, chi.posa);
    chi.el.classList.remove('fuori');
    chi.fuori = false;
    chi.meta = null;
    chi.ultimo = Date.now();
  }

  /* Nessuno guarda: la scheda e' dietro, o l'ufficio sta dietro la chat (il palco non
     ha misura). I giri qui sotto saltano il turno invece di mandare gente in giro per
     una stanza che non si vede. In 3D il palco e' nascosto ma ha la sua misura: li'
     la gente deve continuare a muoversi, e' lei che lo specchio copia. */
  const dorme = () => document.hidden || !palco || !palco.offsetWidth;

  /** A che punto e' il giro delle mete. */
  let prossima = 0;

  /**
   * Il giro, per sempre: `elenco` viene richiamata ogni volta perche' la gente
   * va e viene — una conversazione si chiude e chi la teneva sparisce.
   *
   * Un abitante e': `{ el, fig, seme, casa: {x, y}, posa, ferma, lavora }`. Il
   * resto — `fuori`, `meta`, `dice`, `ultimo` — se lo scrive la stanza addosso.
   */
  async function vita(elenco) {
    for (;;) {
      await attesa(3000 + Math.random() * 4000);
      if (dorme()) continue;
      const tutti = elenco();
      const fuori = tutti.filter((c) => c.fuori);
      // Chi lavora resta al suo posto: si va a cazzeggiare solo quando non c'e'
      // niente da fare, come in ufficio — e non due volte di fila.
      const liberi = tutti.filter(libero);
      if (!liberi.length) continue;
      // Il bancone e' aperto: chi e' libero va a sedersi e ordinare anche se in giro
      // ce ne sono gia' due. Seduti al bancone non si incrocia nessuno, e il barista
      // che serve un bancone vuoto e' un barista che si fa il caffe' da solo.
      const ordina = liberi.filter((c) => !alBancone0(c.casa));
      if (barista && ordina.length && sgabelloLibero() >= 0 && Math.random() < 0.7) {
        const chi = ordina.reduce((a, b) => ((a.ultimo || 0) <= (b.ultimo || 0) ? a : b));
        chi.inGiro = giro(chi, 'caffe');
        continue;
      }
      if (fuori.length >= MAX_FUORI) continue;
      // Anche le mete girano, invece di uscire a caso: fra andata, sosta e
      // ritorno un giro dura mezzo minuto, quindi in una stanza guardata per un
      // minuto il caso poteva benissimo non mandare nessuno al bar — ed e' meta'
      // del motivo per cui uno si alza. Quelle gia' occupate si saltano: due
      // fermi nello stesso punto sono una persona sola disegnata due volte.
      const presi = new Set(fuori.map((c) => c.meta));
      let meta = null;
      for (let i = 0; i < NOMI_METE.length && !meta; i++) {
        const m = NOMI_METE[prossima];
        prossima = (prossima + 1) % NOMI_METE.length;
        if (!presi.has(m)) meta = m;
      }
      if (!meta) continue;
      // Tocca a chi e' tornato al posto per primo: cosi' il giro fa il giro
      // davvero, invece di ricadere sempre sugli stessi due. Non si aspetta che
      // rientri — e' proprio l'attesa che teneva l'ufficio a uno in piedi.
      // Il giro resta addosso a chi lo fa (`inGiro`): chi lo manda via — un aiutante
      // che ha finito — aspetta che sia tornato, invece di litigarsi i passi con lui.
      const chi = liberi.reduce((a, b) => ((a.ultimo || 0) <= (b.ultimo || 0) ? a : b));
      // Le cose da fare in due: ci vuole un altro libero, e nessuno gia' in giro (fanno due).
      if (COPPIE[meta]) {
        const altri = liberi.filter((c) => c !== chi);
        if (altri.length && !fuori.length) {
          const b = altri.reduce((x, y) => ((x.ultimo || 0) <= (y.ultimo || 0) ? x : y));
          chi.inGiro = b.inGiro = partita(chi, b, meta, false);
          continue;
        }
        if (!METE[meta]) continue;
      }
      chi.inGiro = giro(chi, meta);
    }
  }

  // ---------- in due: il ping-pong, il calcetto, due chiacchiere al tavolo tondo ----------
  //
  // Ognuno al suo posto (COPPIE), e si comincia quando ci sono tutti e due: uno che
  // palleggia da solo contro un tavolo vuoto e' uno che aspetta. `lavoro` e' per chi
  // ci va in pausa dal lavoro (`capatina`): non si ferma se Claude e' al lavoro.

  /** La pallina del ping-pong, che va e viene fra le due teste del tavolo (room.css). Il 3D non la copia (mirror.js). */
  function pallina(pa, pb) {
    const n = el('i', 'of-pallina');
    n.style.left = pa[0] + 8 + 'px';
    n.style.top = pa[1] - 10 + 'px';
    n.style.setProperty('--corsa', pb[0] - pa[0] - 16 + 'px');
    depth(n, pa[1] + 20);
    palco.append(n);
    return n;
  }

  /** Esce dal suo posto per un giro: lo dice addosso, come `giro`. */
  function alzati(chi, meta) {
    chi.fuori = true;
    chi.meta = meta;
    chi.el.classList.add('fuori');
    vesti(chi.fig, chi.seme, 'cammina');
  }

  /** E torna: alla sua sedia se ce l'ha ancora, la tazza sulla scrivania, e di nuovo seduto. */
  async function rientra(chi) {
    delete chi.el.dataset.gesto;
    // Chi se ne sta andando non torna a sedersi: la strada per la porta e' di office.js.
    if (chi.esce) {
      chi.meta = null;
      return;
    }
    try {
      // Chi lavora su uno sgabello la tazza la lascia nel lavandino (vedi `giro`).
      if (chi.tazza && senzaTavolo(chi.casa) && elencoVivi().includes(chi)) await nelLavandino(chi);
      vesti(chi.fig, chi.seme, 'cammina');
      if (chi.el.isConnected && chi.casa) await vai(chi, chi.casa.x + 8, chi.casa.y + 24, true);
    } finally {
      posa(chi);
      vesti(chi.fig, chi.seme, chi.posa);
      chi.el.classList.remove('fuori');
      chi.fuori = false;
      chi.meta = null;
      chi.ultimo = Date.now();
    }
  }

  async function partita(a, b, gioco, lavoro) {
    const [pa, pb] = COPPIE[gioco];
    alzati(a, gioco);
    alzati(b, gioco);
    let palla = null;
    try {
      const ok = await Promise.all([vai(a, ...pa, lavoro), vai(b, ...pb, lavoro)]);
      if (ok[0] && ok[1]) {
        // Al calcetto le mani girano le manopole: la posa di chi batte a macchina, in piedi.
        for (const c of [a, b]) {
          vesti(c.fig, c.seme, gioco === 'calcetto' ? 'digita' : 'fermo');
          if (gioco !== 'riunione') c.el.dataset.gesto = gioco;
        }
        if (gioco === 'pingpong' && palco && !document.hidden) palla = pallina(pa, pb);
        // Le due chiacchiere al tavolo le fa office.js (vede due in riunione vicini); qui si gioca.
        if (gioco !== 'riunione') parla(Math.random() < 0.5 ? a : b);
        const ms = gioco === 'riunione' ? 9000 + Math.random() * 4000 : 9000 + Math.random() * 6000;
        // Finisce prima se uno dei due se ne va, o (se erano liberi) se Claude li richiama al lavoro.
        const fine = Date.now() + ms;
        const smette = (c) => c.esce || !c.el.isConnected || (!lavoro && c.lavora);
        while (Date.now() < fine && !document.hidden && !smette(a) && !smette(b)) await attesa(ORECCHIO);
      }
    } finally {
      if (palla) palla.remove();
    }
    await Promise.all([rientra(a), rientra(b)]);
  }

  // ---------- chi lavora, ogni tanto, si alza lo stesso ----------
  //
  // Seduto otto ore a battere a macchina non ci sta nessuno, nemmeno chi ha un lavoro
  // da finire: ogni tanto ci si alza — dal collega a chiedere una cosa, alla lavagna,
  // un caffe', un bicchiere d'acqua al frigo di sopra, due minuti alla vetrata, una
  // stiracchiata — e si torna. Il resto del tempo si sta al posto: un paio di minuti
  // seduti e un quarto di minuto fuori, uno alla volta (due quando sono in tanti).
  // La scrivania resta sua mentre e' via: lo schermo
  // acceso, la targhetta, e l'anello di chi lavora gli cammina addosso.
  //
  // `RITMO` e' scritto fuori (ROOM.RITMO) solo per i controlli e il video, che non
  // possono aspettare un minuto per vedere uno alzarsi.
  const RITMO = { prima: [45000, 90000], ogni: [70000, 140000], sosta: [4000, 7000], prossima: '' };
  const tra = ([a, b]) => a + Math.random() * (b - a);
  /** Pesca da `[[peso, cosa], ...]`. */
  const pesca = (voci) => {
    let r = Math.random() * voci.reduce((n, v) => n + v[0], 0);
    return (voci.find((v) => (r -= v[0]) < 0) || voci[0])[1];
  };
  /** La scena a due di office.js (dialoghi.js), se c'e': la da' `accendi`. */
  let scena = null;

  /** Un posto libero nella corsia accanto alla scrivania di `c`, a destra o a sinistra. */
  function corsia(c, tutti) {
    const lati = [
      [c.casa.x + 8 + 40, c.casa.y + 24 - 10],
      [c.casa.x + 8 - 40, c.casa.y + 24 - 10],
    ];
    if (Math.random() < 0.5) lati.reverse();
    return lati.find(
      ([x, y]) =>
        x > 0 && x < W && !occupata[cella(x, y)] && !tutti.some((o) => o !== c && Math.hypot(piedi(o)[0] - x, piedi(o)[1] - y) < 12)
    );
  }

  /**
   * Una capatina: va a `dove`, ci resta `resta` (millisecondi, o una promessa: finche'
   * non si scioglie) e torna. A differenza del giro dei liberi non la ferma Claude che
   * lavora: ci va proprio mentre lavora. `opz.gesto` e' quello che fa li' (lo legge il
   * 3D), `opz.dice` la frase, `opz.intanto` una scena da recitare appena arrivato,
   * `opz.caffe` che la strada e' quella del caffe' (rastrelliera, macchina).
   */
  async function giretto(chi, dove, resta, opz = {}) {
    if (!chi || chi.fuori || chi.inDialogo || !chi.casa || !chi.el.isConnected) return false;
    alzati(chi, opz.meta || 'giretto');
    let arrivato = false;
    try {
      if (opz.caffe) {
        // Con la tazza che ha sulla scrivania, se ce l'ha: le tazze sono quattro.
        if (chi.tazzaFerma) {
          chi.tazzaFerma.remove();
          chi.tazzaFerma = null;
          prendi(chi);
        }
        await caffe(chi);
        arrivato = true;
      } else if (dove && (await vai(chi, dove[0], dove[1], true))) {
        arrivato = true;
        vesti(chi.fig, chi.seme, 'fermo');
        if (opz.gesto) chi.el.dataset.gesto = opz.gesto;
        if (opz.dice) parla(chi, opz.dice);
        if (opz.intanto) await opz.intanto();
        // Si resta finche' `resta` (o finche' non si deve andare via davvero).
        let sciolto = false;
        if (typeof resta !== 'number') Promise.resolve(resta).then(() => (sciolto = true));
        const fine = typeof resta === 'number' ? Date.now() + resta : Infinity;
        while (!sciolto && Date.now() < fine && !chi.esce && chi.el.isConnected && !document.hidden) await attesa(ORECCHIO);
      }
    } finally {
      await rientra(chi);
    }
    return arrivato;
  }

  /** Dove va chi lavora, stavolta. Torna la promessa del giro (o null). */
  function capatina(chi, tutti, al) {
    const sosta = tra(RITMO.sosta);
    const colleghi = tutti.filter((c) => c !== chi && c.casa && !c.fuori && !c.inDialogo && c.el.isConnected);
    const compagni = al.filter((c) => c !== chi && !c.fuori && !c.inDialogo && !c.dice);
    const voci = [[1.5, 'frigo'], [1.5, 'finestra'], [1.5, 'lavagna'], [1.2, 'stira']];
    if (colleghi.length) voci.push([3, 'collega']);
    if (!barista) voci.push([2, 'caffe']);
    // Una partita al volo, solo se nessun altro e' in giro: si alzano in due.
    if (compagni.length && !tutti.some((c) => c.fuori)) voci.push([1, 'pingpong'], [0.7, 'calcetto']);
    // `RITMO.prossima` (solo controlli e video): la prossima capatina e' quella, se si puo'.
    const voluta = RITMO.prossima && voci.find((v) => v[1] === RITMO.prossima);
    if (voluta) RITMO.prossima = '';
    const cosa = voluta ? voluta[1] : pesca(voci);
    if (cosa === 'pingpong' || cosa === 'calcetto') {
      const b = caso(compagni);
      b.sgranchito = Date.now() + tra(RITMO.ogni);
      return (b.inGiro = partita(chi, b, cosa, true));
    }
    if (cosa === 'collega') {
      // Meglio uno che lavora per lo stesso capo: e' a lui che si chiede una cosa.
      const suoi = colleghi.filter((c) => (c.capoId || c.id) === (chi.capoId || chi.id));
      const da = caso(suoi.length && Math.random() < 0.7 ? suoi : colleghi);
      const dove = corsia(da, tutti);
      if (dove) {
        return giretto(chi, dove, sosta * 0.5, {
          intanto: () =>
            (scena && scena('visita', chi, da)) ||
            dialogo([
              { chi, a: da, testo: frase('collega') },
              { chi: da, a: chi, testo: frase('risposta') },
            ]),
        });
      }
    }
    if (cosa === 'caffe') return giretto(chi, null, 0, { caffe: true, meta: 'caffe' });
    if (cosa === 'stira') {
      const dove = corsia(chi, tutti);
      if (dove) return giretto(chi, dove, sosta * 0.6, { gesto: 'stira', dice: frase('stira') });
    }
    if (cosa === 'lavagna') return giretto(chi, LAVAGNA, sosta, { gesto: 'bacheca', dice: frase('lavagna'), meta: 'lavagna' });
    if (cosa === 'frigo') return giretto(chi, METE.frigo, sosta * 0.7, { gesto: 'dispensa', dice: frase('frigo'), meta: 'frigo' });
    return giretto(chi, METE.finestra, sosta, { dice: frase('finestra'), meta: 'finestra' });
  }

  async function sgranchisci(elenco) {
    for (;;) {
      await attesa(1500 + Math.random() * 2000);
      if (dorme()) continue;
      const ora = Date.now();
      const tutti = elenco();
      const al = [];
      for (const c of tutti) {
        // Il conto riparte ogni volta che si torna al lavoro: chi si e' appena seduto non si rialza.
        if (!c.lavora || c.ferma || !c.casa) c.sgranchito = 0;
        else {
          if (!c.sgranchito) c.sgranchito = ora + tra(RITMO.prima);
          al.push(c);
        }
      }
      if (tutti.filter((c) => c.fuori && c.lavora).length >= (al.length >= 5 ? 2 : 1)) continue;
      const pronti = al.filter((c) => !c.fuori && !c.inDialogo && !c.dice && ora >= c.sgranchito);
      if (!pronti.length) continue;
      const chi = pronti.reduce((a, b) => (a.sgranchito <= b.sgranchito ? a : b));
      chi.sgranchito = ora + tra(RITMO.ogni);
      chi.inGiro = capatina(chi, tutti, al);
    }
  }

  /**
   * La riunione: `gente` attorno al tavolo tondo, il primo al posto del capo (o alla
   * lavagna, con `opz.lavagna`), finche' `finche` non si scioglie. Chi e' gia' in giro
   * resta dov'e'. La regia — chi chiamare e quando finisce — e' di office.js.
   */
  function riunione(gente, finche, opz = {}) {
    const posti = RIUNIONE.slice();
    return Promise.all(
      gente.map((c, i) => {
        const dove = i === 0 && opz.lavagna ? LAVAGNA : posti[i % posti.length];
        // Il giro resta addosso (`inGiro`): chi se ne va aspetta di essere tornato.
        return (c.inGiro = giretto(c, dove, finche, { meta: 'riunione', gesto: i === 0 && opz.lavagna ? 'bacheca' : '' }));
      })
    );
  }

  // ---------- le commissioni ----------
  //
  // Un giro a parte da quello del bar, e piu' lento: due volte al minuto scarse,
  // e nemmeno sempre. Sono le cose che fanno sembrare abitato un ufficio proprio
  // perche' non succedono spesso — una che annaffia le piante ogni dieci secondi
  // non e' un ufficio, e' un giardino.

  /** Le commissioni gia' prese: una persona per posto, o sono due che mimano. */
  const prese = new Map();

  /** Quello che si vede: le gocce addosso a chi annaffia, il resto sul mobile. */
  function effetto(chi, c) {
    // Chi non ha niente da far vedere sul mobile non lascia niente: ci si sta e basta.
    if (!c.fx && c.k !== 'annaffia') return null;
    if (c.k === 'annaffia') {
      const n = el('i', 'of-annaffia');
      n.append(el('i'), el('i'), el('i'));
      chi.el.append(n);
      return n;
    }
    const n = el('i', 'of-fx ' + c.k);
    n.style.left = c.fx[0] + 'px';
    n.style.top = c.fx[1] + 'px';
    depth(n, c.fx[1] + 40);
    palco.append(n);
    return n;
  }

  async function commissione(chi, i) {
    const c = COMMISSIONI[i];
    prese.set(i, chi);
    chi.fuori = true;
    chi.meta = 'commissione';
    chi.el.classList.add('fuori');
    vesti(chi.fig, chi.seme, 'cammina');
    let fx = null;
    if (await vai(chi, ...c.posto)) {
      vesti(chi.fig, chi.seme, 'fermo');
      parla(chi, caso(diceDi(c)));
      fx = effetto(chi, c);
      // Quale commissione sta facendo, detto addosso all'elemento finche' la fa: e' il
      // gesto che la vista in 3D gli fa fare (annaffia, dispensa, bacheca, cestino).
      chi.el.dataset.gesto = c.k;
      await pausa(chi, c.durata);
      delete chi.el.dataset.gesto;
      vesti(chi.fig, chi.seme, 'cammina');
    }
    if (fx) fx.remove();
    prese.delete(i);
    if (chi.el.isConnected && chi.casa) await vai(chi, chi.casa.x + 8, chi.casa.y + 24, true);
    posa(chi);
    vesti(chi.fig, chi.seme, chi.posa);
    chi.el.classList.remove('fuori');
    chi.fuori = false;
    chi.meta = null;
    chi.ultimo = Date.now();
  }

  async function commissioni(elenco) {
    await attesa(PRIMA_COMMISSIONE);
    for (;;) {
      // Due terzi delle volte, e non sempre: un turno saltato e' quello che
      // rende il turno dopo una cosa che succede invece che un orario.
      if (!dorme() && Math.random() < 0.65) {
        const liberi = elenco().filter(libero);
        const posti = COMMISSIONI.map((_, i) => i).filter((i) => !prese.has(i));
        if (liberi.length && posti.length) {
          const chi = caso(liberi);
          chi.inGiro = commissione(chi, caso(posti));
        }
      }
      await attesa(OGNI_COMMISSIONE[0] + Math.random() * (OGNI_COMMISSIONE[1] - OGNI_COMMISSIONE[0]));
    }
  }

  /** Le frasi di riempimento vanno per conto loro: si parla anche da seduti — ma
      non mentre si lavora, che e' il punto di tutto il resto. Piu' rade di prima:
      adesso la gente si parla davvero (office.js), e una frase sparata a caso fra
      due battute di una conversazione la interrompe. */
  async function chiacchiere(elenco) {
    for (;;) {
      await attesa(7000 + Math.random() * 7000);
      if (dialoghi || dorme()) continue;
      const vivi = elenco().filter((c) => !c.ferma && !c.lavora && !c.dice && !c.inDialogo);
      if (vivi.length) parla(caso(vivi));
    }
  }

  // ---------- la posta ----------
  //
  // Una busta che vola dalla porta a una scrivania quando parte un turno, e
  // dalla scrivania alla porta quando il turno finisce. E le buste del lavoro
  // passato di mano: il compito che va dalla scrivania di chi lo da' alla bacheca,
  // l'esito che torna indietro, i messaggi fra aiutanti (vedi office.js).
  //
  // Non e' un vezzo: uno schermo acceso e uno che si spegne dicono *com'e'
  // adesso*, e stando dall'altra parte della stanza il momento in cui cambia si
  // perde. La busta dice il momento — e da lontano, prima ancora di leggere un
  // nome, si vede se la stanza sta ricevendo o consegnando.
  //
  // La porta e' il muro in fondo in mezzo: e' da li' che entri tu, ed e' l'unico
  // punto della pianta che non e' di nessuno.
  //
  // Vola per conto suo. Gli estremi si fissano alla partenza — chi la manda puo'
  // benissimo alzarsi e andare al bar mentre lei e' ancora in aria, e una busta
  // che insegue una persona e' una busta che sbanda. L'arco lo fa `offset-path`:
  // una curva di due punti e un'animazione sola, invece di un timer che ridipinge
  // un elemento sessanta volte al secondo per un secondo e mezzo.
  /** Quante ne stanno in aria insieme, di qualunque genere. Oltre, sono coriandoli. */
  const MAX_BUSTE = 8;

  /**
   * Manda una busta da un punto a un altro.
   *
   * Due firme. Quella di sempre, `posta(stage, x, y, verso)`, vola fra la porta e
   * `[x, y]`: `verso` e' `'giu'` quando la risposta esce e `'su'` quando il turno
   * entra. Quella nuova, `posta(stage, [x0, y0], [x1, y1], genere)`, vola fra due
   * punti qualsiasi — una scrivania e la bacheca, due scrivanie — e `genere` e' la
   * classe che le da' il colore: `compito`, `esito` (con `ko` se e' andata male),
   * `lettera`. Il tetto e' uno solo per tutte: otto buste in aria sono gia' tante.
   */
  function posta(stage, a, b, c) {
    if (typeof a === 'number') {
      const [px, py] = PORTA;
      return c === 'su' ? posta(stage, [px, py], [a, b], 'su') : posta(stage, [a, b], [px, py], 'giu');
    }
    // Si contano quelle che ci sono, invece di tenere il conto: la stanza si
    // rimonta da capo quando la scheda si riapre, e un contatore sopravvissuto a
    // un rimontaggio e' un contatore che dice otto per sempre.
    if (!a || !b || stage.querySelectorAll('.of-mail').length >= MAX_BUSTE) return;
    const [x0, y0] = a;
    const [x1, y1] = b;
    const n = el('div', 'of-mail ' + c);
    // Il punto di controllo sta in mezzo e trentotto pixel piu' in alto: e'
    // quello che fa la campata. Piatta, una busta sembra trascinata per terra.
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2 - 38;
    n.style.offsetPath = `path("M ${x0} ${y0} Q ${cx} ${cy} ${x1} ${y1}")`;
    // La durata viene dalla distanza, non dall'orologio: una busta che attraversa
    // tutta la stanza nello stesso tempo di una che va alla scrivania accanto e'
    // una che vola e una che scatta.
    const ms = Math.min(2000, Math.max(800, (Math.hypot(x1 - x0, y1 - y0) / 230) * 1000));
    n.style.animationDuration = ms + 'ms';
    n.addEventListener('animationend', () => n.remove());
    stage.append(n);
  }

  /* Quello che di qui esce e che cambia con la misura esce come funzione e non
     come valore: un oggetto costruito una volta si porta dietro la pianta com'era
     al caricamento, e chi lo legge dopo che la stanza e' cresciuta legge numeri
     di una stanza che non esiste piu'. */
  return {
    TILE,
    COLS,
    ROWS,
    /** La misura del disegno: quella che non cambia mai. */
    W0,
    H0,
    get W() {
      return W;
    },
    get H() {
      return H;
    },
    SV,
    get PROPS() {
      return PROPS;
    },
    get DISEGNATI() {
      return DISEGNATI;
    },
    get DESKS() {
      return DESKS;
    },
    /** I muri e il vano della porta, come stanno adesso: li legge la vista in 3D. */
    get WALLS() {
      return WALLS;
    },
    get VANO() {
      return VANO;
    },
    get SGABELLI() {
      return SGABELLI;
    },
    get INGRESSO() {
      return INGRESSO;
    },
    apriPorta,
    get METE() {
      return METE;
    },
    get DESTINAZIONI() {
      return DESTINAZIONI;
    },
    get BACHECHE() {
      return BACHECHE;
    },
    get PORTA() {
      return PORTA;
    },
    get ARCHIVIO() {
      return ARCHIVIO;
    },
    /** I due piani: il bordo del soppalco e la scala, per chi deve sapere quanto e' alto un punto (il 3D). */
    SOPPALCO: SOPPALCO0,
    get SCALA() {
      return SCALA;
    },
    /** Quante scrivanie stanno di sotto: le prime. Le altre sono sul soppalco. */
    DI_SOTTO,
    /** Dove comincia il salone di sotto, sotto l'angolo coi faldoni e il bar: per chi dipinge il pavimento. */
    MEZZO: 352,
    archivio,
    riponi,
    SW,
    SH,
    posto,
    cresci,
    monta,
    posta,
    parla,
    viaggio,
    vesti,
    /**
     * Se ne va per sempre: la conversazione si e' chiusa.
     *
     * Serve per una cosa sola, ed e' il conto delle tazze. Chi sparisce con una
     * tazza in mano — o lasciandone una sulla scrivania — se la porta via dal
     * conto, e dopo qualche giro la rastrelliera e' vuota per sempre senza che
     * nessuno abbia bevuto niente. Qui la tazza torna a posto.
     *
     * Se torna quando il conto e' gia' pieno, il conto era gia' sbagliato prima:
     * si dice, e si tappa lo stesso. Un ufficio con cinque tazze su quattro e'
     * meno grave di uno che si ferma a discuterne.
     */
    congeda(chi) {
      // Il faldone non ha un conto da tenere: torna in archivio e basta.
      riponi(chi);
      if (!chi.tazza && !chi.tazzaFerma) return;
      const sue = inMano(chi) + (chi.tazzaFerma ? 1 : 0);
      if (chi.tazza) chi.tazza.remove();
      if (chi.tazzaFerma) chi.tazzaFerma.remove();
      chi.tazza = null;
      chi.tazzaFerma = null;
      if (tazzePulite + tazzeSporche + sue > MAX_TAZZE) console.warn('[ufficio] tazza di troppo: il conto e\' andato alla deriva');
      tazzePulite = Math.min(MAX_TAZZE - tazzeSporche, tazzePulite + sue);
      disegnaTazze();
    },
    cammino,
    get occupata() {
      return occupata;
    },
    cella,
    /** Si accende una volta: da li' in poi la stanza vive da sola. */
    accendi(elenco, sgabelliPresi, recita) {
      elencoVivi = elenco;
      if (sgabelliPresi) lavoranoSu = sgabelliPresi;
      if (recita) scena = recita;
      // La scheda si nasconde: chi sta facendo un tratto ci arriva adesso, invece di
      // finirlo al ritorno (i tratti dopo li salta `muovi`).
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden || !palco) return;
        for (const n of palco.querySelectorAll('.of-guy')) n.style.transition = 'none';
      });
      vita(elenco);
      chiacchiere(elenco);
      commissioni(elenco);
      sgranchisci(elenco);
    },
    dialogo,
    visita,
    giretto,
    riunione,
    RITMO,
    get RIUNIONE() {
      return RIUNIONE;
    },
    get COPPIE() {
      return COPPIE;
    },
    get GUARDA() {
      return GUARDA;
    },
    /** Due chiacchiere in corso al massimo: chi ne vuole cominciare una guarda qui. */
    get dialoghi() {
      return dialoghi;
    },
  };
})();

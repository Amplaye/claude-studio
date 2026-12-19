// L'ufficio: la pianta, con una persona per conversazione aperta.
//
// Non ha piu' una pagina sua — e' l'altra faccia della scheda della chat, e il
// bottone nella testata la gira. Quindi il primo controllo e' proprio quello:
// che il bottone porti di la' e che di la' ci sia il bottone per tornare.
//
// Il resto e' quello che a occhio non si nota finche' non da' fastidio:
//  - una persona per conversazione, ognuna alla sua scrivania e nessuna sopra
//    un'altra (due persone nello stesso punto sono una persona, e l'ufficio ha
//    appena smesso di dire quante conversazioni hai aperte);
//  - il posto e' suo: non cambia scrivania a ogni giro, e le persone si
//    RIDIPINGONO invece di essere rifatte — se no la camminata verso la
//    scrivania libera non parte mai;
//  - chi se ne va libera la scrivania, e quella scrivania si puo' riprendere;
//  - il monitor acceso e' sulla scrivania di chi sta lavorando, e su nessun'altra;
//  - cliccare una persona porta davvero alla sua conversazione;
//  - piu' conversazioni che scrivanie: chi avanza si siede col portatile, prima
//    agli sgabelli e poi sul divano; in piedi solo quando e' tutto pieno, e
//    comunque dentro i muri;
//  - i mobili e la gente sono sprite che devono essere arrivati davvero: un
//    foglio non caricato lascia una stanza di rettangoli invisibili, e da fuori
//    sembra solo un ufficio vuoto;
//  - e nei mobili non ci si passa dentro, e ogni posto dove la stanza puo'
//    mandare qualcuno deve essere raggiungibile davvero — le mete, il bar, la
//    bacheca, le commissioni. Una meta finita dentro un armadio e' una persona
//    che cammina contro un angolo per sempre, e a occhio non si nota finche' non
//    tocca a lei. La stanza tiene una griglia di dove
//    si possono mettere i piedi, e nessuno deve mai trovarsi su una casella
//    occupata: ne' da seduto, ne' in piedi in fondo al salone;
//  - la posta: una busta per turno che comincia e una per turno che finisce,
//    nessuna al primo giro (se no aprire la scheda e' una raffica di buste), e
//    tutte se ne vanno da sole quando sono atterrate;
//  - i capi e i loro impiegati: ogni conversazione e' un capo, i sub-agent che
//    apre sono i suoi, e finche' c'e' un posto libero si siedono — prima le
//    scrivanie, poi i sei sgabelli (il tavolino e il bancone) e il divano, col portatile
//    davanti perche' sui tavoli un computer non c'e' — otto posti
//    e due conversazioni vuol dire sei scrivanie vuote, e un ufficio con
//    sei posti liberi e tre persone in piedi nella corsia non e' un ufficio
//    pieno, e' un ufficio in attesa. Uno per scrivania, e lo schermo davanti
//    acceso;
//  - la bacheca: un foglietto per cosa da fare, e il colore dice quale. Quello
//    che conta e' che il foglio sia UNO — quello che sta camminando in mano a
//    qualcuno non deve stare anche appeso al muro, se no la bacheca conta due
//    volte lo stesso lavoro. E che cliccandola esca quello che ci sta scritto:
//    tutti i passi, capo per capo, e un modo di richiuderla;
//  - l'aura del capo: chi ce l'ha a due passi ogni tanto gli tira una battuta, e
//    il numero dentro la battuta e' vero — viene dal quadro delle task di quel
//    capo li'. Un numero sbagliato in bocca a qualcuno e' peggio di nessun numero;
//  - e le tazze: sono quattro e restano quattro, comunque girino fra la
//    rastrelliera, le mani e le scrivanie. Una tazza persa non si vede finche'
//    non sono finite tutte, e a quel punto e' finito il caffe' in un ufficio
//    dove nessuno ha bevuto niente.
import { chromium } from 'playwright';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = pathToFileURL(path.join(root, 'dist', 'preview.html')).href;

/** Le scrivanie della pianta: room.js ne mette una per posto, sempre le stesse. */
/** Le scrivanie: otto di sotto e sei sul soppalco (vedi DESKS0 in room.js). */
const DESKS = 14;
/** Quelle di sotto, che si riempiono prima. */
const DI_SOTTO = 8;

const card = (over = {}) => ({
  id: 'aaaa',
  shortId: 'aaaaaaaa',
  name: 'Una conversazione',
  own: true,
  tabName: 'Studio',
  preview: '',
  pct: 18,
  tokens: '182.0k',
  costUsd: 0.4,
  lastClock: '09:41',
  lastAgo: 'just now',
  busy: false,
  done: false,
  recent: false,
  focused: false,
  ...over,
});

const data = (cards) => ({
  project: 'claude-studio',
  limit: '1M',
  focusHow: 'studio',
  usage: { session: 34, week: 71 },
  usageWait: '…',
  usageAgeSec: 12,
  usageStale: false,
  sessionReset: 'in 2h 15m',
  weekReset: 'in 3d 4h',
  cards,
  branch: 'main',
  dirty: false,
  totalCostUsd: 1.2,
});

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 940 }, colorScheme: 'dark' });
const fails = [];
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
// Un foglio di sprite che non arriva non fa protestare nessuno: lascia le stanze
// piene di rettangoli invisibili, e da fuori sembra solo un ufficio vuoto.
page.on('requestfailed', (r) => errors.push('non caricato: ' + r.url()));
await page.goto(url);
// Chi lavora ogni tanto si alza (ROOM.RITMO): qui sotto quasi tutti i controlli
// leggono chi siede dove in un istante preciso, e una capatina capitata in quel
// momento sarebbe un falso rosso. Le capatine si spengono, e le si guarda apposta
// in «tutto l'ufficio si usa», piu' giu'.
await page.evaluate(() => Object.assign(window.ROOM.RITMO, { prima: [1e9, 1e9] }));

const t = (cond, msg) => !cond && fails.push(msg);
const post = (m) => page.evaluate((x) => window.postMessage(x, '*'), m);
const ctx = (d) => post({ k: 'ctx', d });
const tasks = (d) => post({ k: 'tasks', d });
const lastSent = () => page.evaluate(() => (window.__sent || []).at(-1));
const sent = (cmd) => page.evaluate((c) => (window.__sent || []).some((m) => m.cmd === c), cmd);
const inOffice = () => page.evaluate(() => document.body.classList.contains('inoffice'));
// In ufficio si entra dalla porta e ci si arriva a piedi, uno alla volta: chi
// guarda la stanza duecento millisecondi dopo aver aperto quattro conversazioni
// vede quattro persone impilate sulla soglia, non quattro alle loro scrivanie.
// Quindi si aspetta che siano entrate — e che se ne siano andate, che e' la
// stessa cosa all'incontrario.
const fermi = async () => {
  // Un respiro prima di guardare: il messaggio arriva alla pagina e il ridisegno
  // parte dopo, e chi controlla subito trova la stanza di un attimo fa — cioe'
  // nessuno ancora sulla soglia, e se ne va convinto che sia tutto a posto.
  await page.waitForTimeout(300);
  // Quaranta secondi e non piu' ventiquattro: la stanza ha due piani ed e' piu'
  // grande, la porta e' una sola, e con ventitre conversazioni l'ultima entra tardi.
  // E un minuto: con venticinque conversazioni gli ultimi salgono fino al divano del soppalco.
  for (let i = 0; i < 150; i++) {
    const q = await page.evaluate(
      () => document.querySelectorAll('.of-guy.soglia, .of-guy.in-arrivo, .of-guy.via').length
    );
    if (!q) return;
    await page.waitForTimeout(400);
  }
  fails.push("c'e' ancora qualcuno sulla porta dopo quaranta secondi");
};
/** Chi c'e' davvero: chi sta uscendo e' ancora disegnato, ma non e' piu' di casa. */
const QUI = '.of-guy:not(.via)';
/**
 * Clicca una persona nella stanza: la fila in cima non c'e' piu', e la scheda di chi
 * lavora si apre da li'. `nome` e' il nome della conversazione, o il lavoro di un
 * aiutante. Il clic e' quello del suo bottone, chiamato da dentro la pagina: vale
 * anche per chi sta ancora camminando (Playwright aspetterebbe che si fermi).
 */
const clicca = (nome) =>
  page.evaluate((s) => {
    const n = [...document.querySelectorAll('.of-guy:not(.via)')].find((x) =>
      x.classList.contains('of-staff') ? (x.title || '').endsWith('· ' + s) : (x.getAttribute('aria-label') || '').startsWith(s + ' ')
    );
    // Il fuoco come lo prende un clic vero: e' da li' che Esc chiude la scheda.
    if (n) n.focus();
    if (n) n.click();
    return !!n;
  }, nome);

// La scheda si annuncia come scheda: e' quello che tira fuori il bottone
// dell'ufficio, che nella barra laterale non c'e'.
await post({ k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface: 'panel' });
await page.waitForTimeout(150);

// ---- il bottone chiede la scheda dell'ufficio, e di la' si torna indietro ----
t(!(await inOffice()), 'la scheda parte dall\'ufficio invece che dalla chat');
t(!(await page.locator('#btnOffice').isHidden()), "in una scheda il bottone dell'ufficio non c'e'");
// Il bottone non gira piu' questa scheda. Girarla voleva dire mettere la chat
// accanto alla pianta, e la chat si prendeva la larghezza che le serviva: la
// stanza si rimpiccioliva per far posto alla conversazione. L'ufficio ha una
// scheda sua, con dentro la sua chat, e il bottone la chiede all'estensione.
await page.click('#btnOffice');
await page.waitForTimeout(200);
t(!(await inOffice()), "il bottone gira questa scheda invece di chiedere quella dell'ufficio");
t(await sent('openOffice'), "il bottone non chiede la scheda dell'ufficio");
// E quella scheda nasce gia' girata: gliela gira l'host appena e' in piedi.
await post({ k: 'view', value: 'office' });
await page.waitForTimeout(200);
t(await inOffice(), "la scheda dell'ufficio non nasce sulla pianta");
t(
  await page.locator('.top .of-back').isVisible(),
  "dall'ufficio non si vede il bottone per tornare alla chat"
);
// La chat non sparisce: sta accanto alla pianta, ed e' il punto — l'ufficio e'
// un posto dove si lavora, non un quadro da guardare.
t(await page.locator('.shell').isVisible(), "dall'ufficio la chat non si vede: non ci si puo' lavorare");
t(await page.locator('#input').isVisible(), "dall'ufficio non si puo' scrivere a Claude");
t(!(await page.locator('.rail').isVisible()), "la colonna del contesto ripete a parole quello che la stanza dice a figure");
// Il guaio da cui e' nata la scheda a parte: la colonna della chat non scendeva
// sotto la larghezza del suo contenuto — una testata piena di bottoni — e se la
// prendeva tutta alla pianta, che restava una striscia. La stanza e' la parte
// grande, se no non e' una stanza.
const split = await page.evaluate(() => ({
  office: document.querySelector('.office').getBoundingClientRect().width,
  shell: document.querySelector('.shell').getBoundingClientRect().width,
}));
t(
  split.office > split.shell,
  'la chat si prende piu\' spazio della pianta: ' +
    Math.round(split.shell) +
    ' contro ' +
    Math.round(split.office)
);
// ---- e la stanza riempie la scheda, e poi resta quella ----
//
// La pianta e' un disegno di 384 per 320 e una scheda non ha quasi mai quelle
// proporzioni: quello che avanzava avanzava nero, due bande ai lati o sopra e
// sotto. Adesso la stanza cresce — pavimento in piu' nel corridoio e in fondo al
// salone, e i muri di fuori che si spostano — quindi alla prima misura di bande
// non ne deve restare piu' di due pixel, che sono l'arrotondamento.
//
// Ma cresce una volta sola. Aprire la barra laterale di VS Code stringe la scheda,
// e rifare la pianta a ogni misura voleva dire scrivanie che scivolano e gente che
// si alza: dopo, la stanza ci sta dentro intera, centrata, e quello che avanza e'
// dipinto col muro della pelle — non un buco nero.
const pianta = () =>
  page.evaluate(() => {
    const wrap = document.querySelector('.of-wrap');
    const stage = document.querySelector('.of-stage');
    const a = wrap.getBoundingClientRect();
    const st = stage.getBoundingClientRect();
    return {
      x: Math.round((a.width - st.width) / 2),
      y: Math.round((a.height - st.height) / 2),
      w: window.ROOM.W,
      h: window.ROOM.H,
      w0: window.ROOM.W0,
      h0: window.ROOM.H0,
      fondo: getComputedStyle(wrap).backgroundColor,
      muro: (() => {
        const c = document.createElement('i');
        c.style.color = getComputedStyle(stage).getPropertyValue('--wall');
        document.body.append(c);
        const v = getComputedStyle(c).color;
        c.remove();
        return v;
      })(),
    };
  });
const bande = [];
const prima = await pianta();
if (prima.x > 2 || prima.y > 2) bande.push('alla prima misura avanza buio, ' + prima.x + ' per lato e ' + prima.y + ' sopra e sotto');
if (prima.w < prima.w0 || prima.h < prima.h0) bande.push('la stanza si e’ rimpicciolita sotto il disegno');
// E deve essere cresciuta davvero in almeno un verso: la scheda non ha le proporzioni del disegno.
if (prima.w === prima.w0 && prima.h === prima.h0) bande.push('la stanza non e’ cresciuta di un pixel');
// Due misure apposta, una larga e una alta: le bande vengono ai lati o sopra e sotto.
for (const [vw, vh] of [
  [1900, 1000],
  [1200, 980],
]) {
  await page.setViewportSize({ width: vw, height: vh });
  await page.waitForTimeout(220);
  const m = await pianta();
  if (m.w !== prima.w || m.h !== prima.h) bande.push(vw + 'x' + vh + ': la stanza si e’ rifatta, da ' + prima.w + 'x' + prima.h + ' a ' + m.w + 'x' + m.h);
  if (m.x < -1 || m.y < -1) bande.push(vw + 'x' + vh + ': la stanza esce dalla scheda (' + m.x + ', ' + m.y + ')');
  if (Math.min(m.x, m.y) > 2) bande.push(vw + 'x' + vh + ': la stanza non tocca nessun bordo (' + m.x + ', ' + m.y + ')');
  if (m.fondo !== m.muro) bande.push(vw + 'x' + vh + ': attorno alla stanza avanza ' + m.fondo + ' invece del muro ' + m.muro);
}
await page.setViewportSize({ width: 1500, height: 940 });
await page.waitForTimeout(220);
t(!bande.length, 'la stanza non riempie la scheda come deve: ' + bande.join(' | '));

// ---- e la testata della chat, adesso che e' una colonna stretta ----
//
// Con l'ufficio aperto la scheda e' larga ma la colonna della chat no: sta fra
// 340 e 520 pixel, la stessa misura della barra laterale. La scaletta del "si fa
// da parte" in chat.css era scritta per la barra laterale e si riconosceva da
// `body:not(.wide)`, quindi qui non scattava: la pillola dell'attivita' — l'unica
// cosa della riga che puo' stringersi — si stringeva fino all'orologio, mentre
// l'interruttore delle modalita' teneva tutte e tre le parole. Qui si guarda che
// la riga stia dentro a ogni larghezza e che la pillola dica ancora qualcosa.
//
// E che non ripeta l'ufficio: dentro l'ufficio il bottone dell'ufficio non serve,
// e quello del contesto accende una colonna che qui e' spenta per scelta.
t(
  await page.locator('.top .brand').isHidden(),
  "la testata ripete il nome della scheda accanto a quello dell'ufficio"
);
for (const b of ['#btnOffice', '#btnCtx', '#btnTab']) {
  t(
    await page.locator('.top ' + b).isHidden(),
    "la testata ripete un comando che l'ufficio ha gia': " + b
  );
}
// Con la striscia delle conversazioni sotto, come sta sempre nell'ufficio: e'
// lei a portare il "+" che apre la prossima, e finche' c'e' quello della testata
// e' lo stesso bottone due volte. Va messa prima di misurare la riga, se no si
// misura una testata che nell'ufficio non esiste.
await post({ k: 'tabs', items: [{ key: 'a', name: 'Una conversazione', active: true }] });
await page.waitForTimeout(120);
t(
  await page.locator('.top #btnNew').isHidden(),
  'la testata ripete il "+" della striscia delle conversazioni'
);
t(
  await page.locator('.sesstabs .sesstab-add').isVisible(),
  'la striscia delle conversazioni ha perso il suo "+"'
);
// E senza striscia il "+" della testata torna: e' l'unico modo, col mouse, di
// aprire una conversazione in un ufficio che non ne ha nemmeno una.
await post({ k: 'tabs', items: [] });
await page.waitForTimeout(120);
t(
  await page.locator('.top #btnNew').isVisible(),
  "l'ufficio vuoto non ha nessun modo di aprire una conversazione"
);
await post({ k: 'tabs', items: [{ key: 'a', name: 'Una conversazione', active: true }] });
await page.waitForTimeout(120);

await post({ k: 'busy', value: true });
// E le impostazioni restano al loro posto mentre lavora. Sparivano: la fila si
// stringeva e pagava con quel bottone, ma nell'ufficio le conversazioni si
// vedono una accanto all'altra, e un comando che c'e' su quella ferma e non su
// quella che lavora non si legge come una fila stretta — si legge come un
// guasto. Chi l'ha visto ha chiesto di aggiustare "il bottone rotto".
t(
  await page.locator('.top #btnCfg').isVisible(),
  'il bottone delle impostazioni sparisce mentre la conversazione lavora'
);
const strette = [];
for (const w of [1100, 1300, 1500, 1800]) {
  await page.setViewportSize({ width: w, height: 940 });
  await page.waitForTimeout(160);
  const r = await page.evaluate(() => {
    const top = document.querySelector('.top');
    const pill = document.getElementById('activity');
    const time = document.getElementById('actTime');
    return {
      overflow: top.scrollWidth - top.clientWidth,
      pill: Math.round(pill.getBoundingClientRect().width),
      clock: Math.round(time.getBoundingClientRect().width),
    };
  });
  if (r.overflow > 1) strette.push(w + 'px: la testata sborda di ' + r.overflow);
  if (r.pill < 110) strette.push(w + "px: la pillola si e' ridotta a " + r.pill + "px");
  if (r.clock < 20) strette.push(w + "px: l'orologio e' stato schiacciato via");
}
await page.setViewportSize({ width: 1500, height: 940 });
await post({ k: 'busy', value: false });
await page.waitForTimeout(160);
t(!strette.length, "la testata della chat non ci sta accanto all'ufficio: " + strette.join(' | '));

await page.click('.top .of-back');
await page.waitForTimeout(200);
t(!(await inOffice()), "dall'ufficio non si torna alla chat");
t(await page.locator('.shell').isVisible(), 'tornati dalla chat, la chat non c\'e\'');
// E il comando da fuori ("Claude Studio: L'ufficio") apre la scheda gia' girata.
await post({ k: 'view', value: 'office' });
await page.waitForTimeout(200);
t(await inOffice(), "il comando dell'ufficio non gira la scheda");

// ---- la pianta c'e' anche da vuota ----
await ctx(data([]));
await page.waitForTimeout(150);
const plan = await page.evaluate(() => ({
  desks: document.querySelectorAll('.of-desk').length,
  mons: document.querySelectorAll('.of-mon').length,
  props: document.querySelectorAll('.office .of-prop').length,
  people: document.querySelectorAll('.of-guy').length,
  emptyShown: !document.querySelector('.of-nobody').hidden,
  sheet: getComputedStyle(document.querySelector('.office .of-prop')).backgroundImage,
}));
// Una scrivania e' un ritaglio solo: i mobili di SeasonVale non stanno dentro
// una casella, hanno la loro misura vera.
t(plan.desks === DESKS, 'le scrivanie sono ' + plan.desks + ', non ' + DESKS);
t(plan.mons === DESKS, 'i monitor sono ' + plan.mons + ', le scrivanie ' + DESKS);
// La soglia serve a dire "la stanza non e' spoglia", non a contare i mobili uno
// per uno: le scrivanie contano, i muri e il pavimento no.
t(plan.props > 20, 'la stanza e\' spoglia: solo ' + plan.props + ' mobili');
t(/url\(/.test(plan.sheet), 'i mobili non hanno il foglio di sprite: ' + plan.sheet);

// ---- i due piani, e la scala ----
//
// Il soppalco sta in fondo, e ci si sale solo dalla scala: dal piano di sotto al
// soppalco la strada deve passare sui gradini (fra il fianco dell'angolo coi faldoni
// e la ringhiera), non attraverso il bordo. Si guarda la strada da una scrivania di
// sotto a una di sopra: ogni tratto che scavalca il bordo lo fa dentro la scala.
const piani = await page.evaluate(() => {
  const S = ROOM.SCALA;
  const { y0, y1 } = ROOM.SOPPALCO;
  const a = ROOM.posto(0);
  const b = ROOM.posto(ROOM.DI_SOTTO);
  let qui = [a.x + 8, a.y + 24];
  const via = ROOM.cammino(qui[0], qui[1], b.x + 8, b.y + 24);
  let fuori = 0;
  for (const t of via) {
    for (let k = 0; k <= 20; k++) {
      const x = qui[0] + ((t[0] - qui[0]) * k) / 20;
      const y = qui[1] + ((t[1] - qui[1]) * k) / 20;
      if (y >= y0 && y <= y1 && (x < S.x0 || x > S.x1)) fuori++;
    }
    qui = t;
  }
  return {
    scala: !!document.querySelector('.of-scala'),
    arriva: Math.hypot(qui[0] - b.x - 8, qui[1] - b.y - 24) < 1,
    fuori,
  };
});
t(piani.scala, "la scala del soppalco non c'e'");
t(piani.arriva, 'dal piano di sotto non si arriva alle scrivanie del soppalco');
t(!piani.fuori, 'la strada per il soppalco scavalca il bordo fuori dalla scala');
t(!plan.people, "c'e' gente in ufficio senza nemmeno una conversazione aperta");
t(plan.emptyShown, "l'ufficio vuoto non dice che e' vuoto");

// ---- e da ogni scrivania si arriva a ogni meta' senza passare nei mobili ----
//
// Qui non si guarda la gente che cammina: si guarda la strada. Il conto e'
// immediato e non dipende da chi si alza in quel momento, quindi becca il
// mobile spostato di traverso anche se in quel minuto nessuno ci passava.
// Due modi di sbagliare: non arrivarci — e allora la strada finisce dove ha
// potuto invece che sulla meta' — o arrivarci attraversando un tavolo.
//
// E si guarda due volte: alla misura che ha adesso e a quella del disegno.
// La stanza cresce allargando le corsie fra le scrivanie e i passaggi, quindi in
// una scheda larga ci si passa comunque: e' alla misura minima che un mobile messo
// in una corsia (o sulla scala, larga due persone) puo' sigillare un pezzo di
// stanza, e senza questo secondo giro romperebbe l'ufficio solo a chi tiene la
// scheda stretta.
const strade = (minima) =>
  page.evaluate((min) => {
    const prima = [ROOM.W, ROOM.H];
    if (min) ROOM.cresci(ROOM.W0, ROOM.H0);
    const guai = [];
    for (const [nome, [gx, gy]] of Object.entries(ROOM.DESTINAZIONI)) {
      for (let i = 0; i < ROOM.DESKS.length; i++) {
        const casa = ROOM.posto(i);
        let qui = [casa.x + 8, casa.y + 24];
        const via = ROOM.cammino(qui[0], qui[1], gx, gy);
        let sporco = 0;
        for (const t of via) {
          const n = Math.max(1, Math.ceil(Math.hypot(t[0] - qui[0], t[1] - qui[1]) / 2));
          for (let k = 0; k <= n; k++) {
            const x = qui[0] + ((t[0] - qui[0]) * k) / n;
            const y = qui[1] + ((t[1] - qui[1]) * k) / n;
            if (ROOM.occupata[ROOM.cella(x, y)]) sporco++;
          }
          qui = t;
        }
        if (sporco) guai.push(nome + ' dalla scrivania ' + i + ': passa dentro un mobile');
        else if (Math.hypot(qui[0] - gx, qui[1] - gy) > 1)
          guai.push(nome + ' dalla scrivania ' + i + ': si ferma prima');
      }
    }
    // Si rimette com'era prima di uscire: qui dentro la stanza si e' rimpicciolita
    // per davvero, e una stanza lasciata piccola sfalsa tutti i controlli dopo.
    if (min) ROOM.cresci(prima[0], prima[1]);
    return guai;
  }, minima);
const larga = await strade(false);
t(!larga.length, 'la strada non porta dove deve: ' + larga.join(' | '));
const stretta = await strade(true);
t(!stretta.length, 'col disegno alla misura minima la strada non porta dove deve: ' + stretta.join(' | '));

// ---- quattro conversazioni, quattro persone ----
const four = [
  card({ id: 'a', name: 'Sta lavorando', busy: true, recent: true, focused: true, pct: 40 }),
  card({ id: 'b', name: 'Ha finito', own: false, done: true, recent: true, pct: 66 }),
  card({ id: 'c', name: 'Di recente', recent: true, pct: 12 }),
  card({ id: 'd', name: 'Ferma da un pezzo', pct: 7 }),
];
await ctx(data(four));
// La porta si apre davvero. E' l'unica parte del muro che si muove, e se
// restasse chiusa mentre entrano quattro persone sarebbero quattro che
// attraversano il legno. Mezzo secondo: la prima e' gia' sulla soglia, e la
// porta resta aperta un secondo e mezzo dopo ogni passaggio.
await page.waitForTimeout(500);
t(
  (await page.locator('.of-porta.aperta').count()) > 0,
  'la porta non si apre quando entra qualcuno'
);
await fermi();
await page.evaluate(() => document.querySelectorAll('.of-guy').forEach((p) => (p.dataset.stamp = 'first')));

const room = await page.evaluate(() => {
  const ps = [...document.querySelectorAll('.of-guy')];
  const rect = (n) => n.getBoundingClientRect();
  const floor = rect(document.querySelector('.of-floor'));
  let gap = Infinity;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      const a = rect(ps[i]);
      const b = rect(ps[j]);
      gap = Math.min(gap, Math.hypot(a.left - b.left, a.top - b.top));
    }
  return {
    n: ps.length,
    gap,
    out: ps.filter((p) => {
      const r = rect(p);
      return r.left < floor.left || r.right > floor.right || r.top < floor.top || r.bottom > floor.bottom;
    }).length,
    // Ogni persona e' disegnata dal generatore, e il seme e' il suo id: quattro
    // conversazioni devono dare quattro facce, non quattro volte la stessa.
    facce: ps.map((p) => getComputedStyle(p.querySelector('.of-body')).backgroundImage),
    busy: document.querySelectorAll('.of-guy.busy').length,
    done: document.querySelectorAll('.of-guy.done').length,
    focused: document.querySelectorAll('.of-guy.focused').length,
    working: document.querySelectorAll('.of-mon.working').length,
    // La targhetta non sta piu' dentro la persona: sta sulla scrivania, e ci
    // resta anche quando chi ci lavora e' andato al bar.
    names: [...document.querySelectorAll('.of-plate .of-name')].map((n) => n.textContent),
    // Nessuno dentro un mobile: la posizione si legge dal rettangolo disegnato,
    // perche' durante una camminata style.left e' gia' l'arrivo.
    dentro: ps.filter((p) => {
      const s = p.getBoundingClientRect();
      const k = s.width / 16;
      const fx = (s.left - floor.left) / k + 8;
      const fy = (s.top - floor.top) / k + 24;
      return ROOM.occupata[ROOM.cella(fx, fy)];
    }).length,
    labels: ps.map((p) => p.getAttribute('aria-label')),
    emptyShown: !document.querySelector('.of-nobody').hidden,
  };
});

t(room.n === 4, 'le persone sono ' + room.n + ', le conversazioni quattro');
t(room.gap > 30, 'due persone quasi sovrapposte: ' + Math.round(room.gap) + 'px fra loro');
t(!room.out, room.out + ' persone finiscono fuori dai muri');
t(
  room.facce.every((f) => f.startsWith('url("data:image/png')),
  'una persona non ha la faccia del generatore: ' + room.facce.map((f) => f.slice(0, 24)).join(' | ')
);
// Il generatore esiste proprio per questo: prima erano otto scrivanie con otto
// volte lo stesso omino, e da lontano l'ufficio non diceva piu' niente.
t(new Set(room.facce).size === room.facce.length, 'due conversazioni hanno la stessa faccia');

// ---- e l'ufficio non sta mai fermo ----
//
// La stanza deve muoversi anche quando non la stai usando: chi lavora batte a
// macchina, tutti gli altri respirano. Non basta guardare che il CSS ci sia —
// una striscia da un fotogramma solo, o un'animazione che non parte, danno
// esattamente lo stesso foglio di stile e una stanza imbalsamata. Quindi si
// guarda il disegno: quanti fotogrammi ha la striscia, e se la posizione di
// sfondo cambia davvero da sola.
const anim = await page.evaluate(() => {
  const n = document.querySelector('.of-guy .of-body');
  const c = getComputedStyle(n);
  return { fotogrammi: Number(c.getPropertyValue('--nf')), animazione: c.animationName };
});
t(anim.fotogrammi > 1, "la striscia di chi lavora ha un fotogramma solo: l'ufficio e' imbalsamato");
t(anim.animazione !== 'none', "nessuna animazione sulla figura: l'ufficio e' imbalsamato");

// Si campiona fitto e si contano i valori distinti. Due letture sole non
// bastano: con `steps(2)` su un ciclo lungo cascano spesso nella stessa meta',
// e sembrerebbe fermo mentre invece sta girando.
const sfondi = new Set();
for (let i = 0; i < 14; i++) {
  sfondi.add(
    await page.evaluate(() => getComputedStyle(document.querySelector('.of-guy .of-body')).backgroundPositionX)
  );
  await page.waitForTimeout(120);
}
t(sfondi.size > 1, 'la figura non cambia mai fotogramma: ' + [...sfondi].join(' '));
t(room.busy === 1, 'chi sta lavorando sono ' + room.busy + ', dovrebbe essere una');
t(room.done === 1, 'la spunta verde sta su ' + room.done + ' persone, ne vuole una');
t(room.focused === 1, 'il faretto sta su ' + room.focused + ' persone, ne vuole una');
// Il monitor acceso e' la cosa che si vede da lontano: sulla scrivania sbagliata
// dice una bugia sul chi sta lavorando.
t(room.working === 1, room.working + ' monitor accesi, ne lavora una sola');
t(!room.dentro, room.dentro + ' persone stanno dentro un mobile');
t(
  room.names.join('|') === 'Sta lavorando|Ha finito|Di recente|Ferma da un pezzo',
  "le targhette non dicono di chi e' la scrivania: " + room.names.join(' | ')
);
t(
  room.labels.every((l) => / — /.test(l || '')),
  "una persona non dice a voce chi e' e come sta: " + room.labels.join(' | ')
);
t(!room.emptyShown, "l'ufficio dice di essere vuoto con quattro persone dentro");

// ---- si ridipingono, e il posto resta il loro ----
//
// Chi e' in corridoio non ha una posizione da confrontare: la sua cambia da sola
// a ogni tratto, e nel mezzo di una prova di due minuti prima o poi qualcuno al
// bar c'e'. Quindi si guarda dov'e' chi e' seduto, e in piu' la mappa dei posti,
// che sono gli schermi accesi: quella non dipende da chi in quel momento e' in
// piedi, e se qualcuno cambiasse davvero scrivania cambierebbe anche lei.
const posti = () =>
  page.evaluate(() => ({
    spots: [...document.querySelectorAll('.of-guy')].map((p) =>
      p.classList.contains('fuori') ? 'fuori' : p.style.left + ',' + p.style.top
    ),
    banchi: [...document.querySelectorAll('.of-mon')].map((m) => (m.classList.contains('on') ? 1 : 0)).join(''),
  }));
/** Uguali se ogni persona seduta sta dov'era: chi cammina non si conta. */
const stessiPosti = (a, b) =>
  a.banchi === b.banchi &&
  a.spots.length === b.spots.length &&
  a.spots.every((s, i) => s === 'fuori' || b.spots[i] === 'fuori' || s === b.spots[i]);

const before = await posti();
await ctx(data(four.map((c) => card({ ...c, busy: false, pct: (c.pct + 5) % 100 }))));
await page.waitForTimeout(200);
const after = await posti();
const stamps = await page.evaluate(
  () => [...document.querySelectorAll('.of-guy')].filter((p) => p.dataset.stamp === 'first').length
);
const working = await page.evaluate(() => document.querySelectorAll('.of-mon.working').length);
t(stamps === 4, 'le persone vengono rifatte a ogni giro invece che ridipinte: ' + stamps);
t(stessiPosti(before, after), 'qualcuno ha cambiato scrivania senza motivo');
t(!working, 'un monitor resta acceso dopo che ha smesso di lavorare');

// ---- cliccare una persona apre la sua scheda, e da li' si va alla conversazione ----
// La fila delle pedine in cima non c'e' piu': la scheda si apre dalla stanza. Il clic
// non porta via dall'ufficio — prima si legge cosa sta facendo, poi, se si vuole, il
// bottone della scheda porta alla chat.
await page.locator('.of-guy').first().click();
await page.waitForTimeout(200);
const apertaA = await page.evaluate(() => ({
  aperta: !document.querySelector('.of-scheda').hidden,
  nome: document.querySelector('.of-scheda-nome').textContent,
  bottone: !document.querySelector('.of-scheda-apri').hidden,
}));
t(apertaA.aperta && apertaA.bottone, 'cliccare una persona nella stanza non apre la sua scheda: ' + JSON.stringify(apertaA));
await page.locator('.of-scheda-apri').click();
const go = await lastSent();
t(go?.cmd === 'focus' && go.id === 'a', "il bottone della scheda non porta di la': " + JSON.stringify(go));
await page.keyboard.press('Escape');
await page.waitForTimeout(150);

// ---- chi se ne va libera la scrivania ----
//
// La mappa degli schermi accesi dice quali posti sono occupati. Se ne esce una e
// ne entra un'altra la mappa deve restare identica: vuol dire che la nuova si e'
// seduta dove sedeva quella andata via, invece di lasciare il buco e prendersi
// una scrivania in fondo. Si guarda la mappa e non la posizione delle persone
// perche' chi in quel momento e' al bar sta camminando, e la sua posizione
// cambia da sola.
const banchiPrima = (await posti()).banchi;
await ctx(data([four[0], four[2], four[3], card({ id: 'e', name: 'Appena arrivata', recent: true })]));
await fermi();
const reseat = await page.evaluate((q) => ({
  n: document.querySelectorAll(q).length,
  names: [...document.querySelectorAll('.of-name')].map((n) => n.textContent),
}), QUI);
t(reseat.n === 4, 'dopo il cambio le persone sono ' + reseat.n);
t(!reseat.names.includes("Ha finito"), "chi ha chiuso la conversazione e' rimasto seduto");
t(
  (await posti()).banchi === banchiPrima,
  "la scrivania di chi se n'e' andato resta vuota per sempre"
);

// ---- piu' conversazioni che scrivanie ----
//
// Finite le scrivanie, un capo si siede col portatile come un aiutante: prima gli
// sgabelli del bancone, poi quelli del tavolino, poi il divano della sala giochi.
// In piedi, in fila in fondo al salone, solo quando e' pieno anche il divano. Qui
// ne avanzano due. Tutti al lavoro (`busy`): chi lavora non si alza, e i posti si
// leggono dalla posizione.
const SEDILI = await page.evaluate(() => window.ROOM.SGABELLI.length);
const DIVANO = await page.evaluate(() => window.ROOM.SGABELLI.filter((g) => g.divano).length);
t(DIVANO >= 2, 'sul divano ci sono ' + DIVANO + ' posti: ne servono almeno due');
const TANTI = DESKS + SEDILI + 2;
await ctx(data(Array.from({ length: TANTI }, (_, i) => card({ id: 'x' + i, name: 'Conversazione ' + i, busy: true }))));
await fermi();
const full = await page.evaluate((q) => {
  const R = window.ROOM;
  const floor = document.querySelector('.of-floor').getBoundingClientRect();
  const ps = [...document.querySelectorAll(q)];
  const posti = [...R.DESKS.map((_, i) => R.posto(i)), ...R.SGABELLI].map((c) => [c.x + 8, c.y + 24]);
  return {
    n: ps.length,
    out: ps.filter((p) => {
      const r = p.getBoundingClientRect();
      return r.left < floor.left || r.right > floor.right;
    }).length,
    // -1: in piedi, fuori da ogni posto a sedere.
    idx: ps.map((p) => posti.findIndex(([x, y]) => Math.hypot(x - parseFloat(p.style.left) - 8, y - parseFloat(p.style.top) - 24) <= 2)),
    divano: R.SGABELLI.map((g, i) => (g.divano ? R.DESKS.length + i : -1)).filter((i) => i >= 0),
    portatili: document.querySelectorAll('.of-portatili .of-portatile').length,
  };
}, QUI);
t(full.n === TANTI, 'con ' + TANTI + ' conversazioni le persone sono ' + full.n);
t(!full.out, full.out + ' persone in piedi finiscono fuori dal muro');
const sedute = full.idx.filter((i) => i >= 0);
t(full.idx.length - sedute.length === 2, 'con tutti i posti pieni restano in piedi ' + (full.idx.length - sedute.length) + ' capi invece di 2: ' + full.idx.join(', '));
t(new Set(sedute).size === sedute.length, 'due capi sullo stesso posto: ' + full.idx.join(', '));
t(full.divano.every((i) => sedute.includes(i)), 'il divano non si e’ riempito prima di lasciare qualcuno in piedi: ' + full.idx.join(', '));
t(full.portatili === SEDILI, 'i portatili aperti sono ' + full.portatili + ' invece di ' + SEDILI + ' (uno per sgabello e posto sul divano)');

// ---- e chi lavora, lavora ----
//
// La regola che tiene in piedi tutto il resto: al bar ci si va quando non c'e'
// niente da fare, non mentre Claude sta macinando. Si guarda il comportamento e
// non il codice, perche' e' un giro di attese: la pausa fra un giro e l'altro va
// da tre secondi a sette, quindi in nove ne passa almeno uno — se qualcuno
// doveva alzarsi, in nove secondi si e' alzato.
//
// Le due meta' vanno insieme. Da sola, "nessuno si e' mosso" la passerebbe anche
// un ufficio morto, e un ufficio morto e' il modo piu' facile di far lavorare
// tutti.
const seduti = () =>
  page.evaluate((q) => [...document.querySelectorAll(q)].map((p) => p.style.left + ',' + p.style.top), QUI);
const cinque = (over) =>
  Array.from({ length: 5 }, (_, i) => card({ id: 'w' + i, name: 'Conversazione ' + i, recent: true, ...over }));

await ctx(data(cinque()));
await fermi();
const fermiA = await seduti();
await page.waitForTimeout(9000);
const dopoA = await seduti();
t(
  dopoA.some((p, i) => p !== fermiA[i]),
  "in nove secondi non si e' alzato nessuno: l'ufficio non vive piu'"
);

// Si svuota prima di rifare: chi era in corridoio sparisce con la sua
// conversazione, e le cinque nuove nascono tutte sedute al posto loro.
await ctx(data([]));
await fermi();
await ctx(data(cinque({ busy: true })));
await fermi();
const fermiB = await seduti();
await page.waitForTimeout(9000);
const dopoB = await seduti();
t(
  dopoB.join(' ') === fermiB.join(' '),
  'qualcuno lascia la scrivania mentre sta lavorando: ' +
    dopoB.filter((p, i) => p !== fermiB[i]).length +
    ' su ' +
    dopoB.length
);

// ---- la posta ----
//
// Una busta per ogni turno che comincia e per ogni turno che finisce, e nessuna
// al primo giro: le conversazioni gia' avviate arrivano tutte insieme all'apertura
// della scheda, e sarebbero cinque buste in faccia per niente. Il conto e' un
// buco facile da rifare — basta segnare "gia' visto" solo quando qualcosa cambia,
// e chi nasce fermo la sua prima busta non la manda mai.
// Solo le buste di turno: quelle del lavoro passato di mano hanno la loro classe e
// il loro conto, piu' giu'.
const buste = () => page.locator('.of-mail.su, .of-mail.giu').count();

await ctx(data([]));
await page.waitForTimeout(1400);
await ctx(data(cinque({ busy: true })));
await page.waitForTimeout(200);
t((await buste()) === 0, "all'apertura partono le buste delle conversazioni gia' avviate");

// Cinque che si fermano: cinque buste verso la porta.
await ctx(data(cinque({ busy: false, done: true })));
await page.waitForTimeout(200);
t((await buste()) === 5, 'i turni finiti non mandano una busta a testa: ' + (await buste()) + ' su 5');

// E cinque che ripartono, dopo che le prime sono atterrate.
await page.waitForTimeout(2400);
await ctx(data(cinque({ busy: true })));
await page.waitForTimeout(200);
t((await buste()) === 5, 'i turni che ripartono non mandano una busta a testa: ' + (await buste()) + ' su 5');

// E le buste si tolgono di mezzo da sole: una stanza che ne accumula una per
// turno diventa, dopo mezz'ora, una nuvola di rettangoli.
await page.waitForTimeout(2400);
t((await buste()) === 0, 'le buste restano appese in aria: ' + (await buste()));

// ---- i capi e i loro impiegati ----
//
// Una conversazione e' un capo, e i sub-agent che apre sono i suoi impiegati. Due
// conversazioni sono due capi, ognuno coi suoi: e' la gerarchia vera, non una
// inventata per fare scena. Gli impiegati entrano dalla porta, si mettono nella
// corsia accanto al capo che li ha chiamati, e riescono dalla porta quando hanno
// finito — e' l'unica cosa che fa vedere che un sub-agent e' finito invece che
// sparito.
//
// Qui si guarda quello che a occhio non si nota finche' non da' fastidio: che
// arrivino, che siano quelli giusti (solo quelli in corso), che stiano vicini al
// loro capo e non a un altro, e che se ne vadano davvero.
const staff = () => page.locator('.of-staff:not(.via)').count();
/** Un passo del piano. */
const T = (id, content, status) => ({ id, content, status });
/**
 * Un aiutante: un sub-agent, che viaggia in `agents` e non piu' fra i passi. Erano la
 * stessa lista, e un passo del piano in corso diventava una persona finta.
 */
const A = (id, title, status, over = {}) => ({ id, title, status, parentId: null, depth: 1, ...over });
/**
 * I passi di capo-a: uno in corso — che fa entrare chi lo porta, finche' la
 * conversazione lavora — e gli altri.
 */
const pianoA = [
  T('p0', 'Scrivere il piano', 'in_progress'),
  T('3', 'Poi', 'pending'),
  T('4', 'Dopo', 'pending'),
  T('5', 'Andata male', 'failed'),
  T('6', 'Fatta', 'completed'),
  T('7', 'Fatta anche questa', 'completed'),
];

await ctx(data([]));
await page.waitForTimeout(300);
await ctx(
  data([
    card({ id: 'capo-a', name: 'Prima conversazione', busy: true }),
    card({ id: 'capo-b', name: 'Seconda conversazione', busy: true }),
  ])
);
await fermi();
await tasks({
  'capo-a': {
    items: pianoA,
    agents: [A('t1', 'Leggere', 'in_progress'), A('t2', 'Cercare', 'in_progress')],
    done: 3,
    total: 6,
    active: 0,
    busy: true,
  },
  'capo-b': { items: [], agents: [A('t9', 'Impaginare', 'in_progress')], done: 0, total: 0, active: -1, busy: true },
});
// L'orecchio per l'aura del capo si mette adesso, prima ancora che arrivino:
// chi tira una battuta poi sta zitto venticinque secondi, e mettendolo dopo
// tutti i controlli qui sotto si finiva ad ascoltare proprio il silenzio di chi
// aveva gia' parlato. Le nuvolette durano tre secondi e mezzo: guardare la
// stanza alla fine di un'attesa vuol dire vedere solo chi parla in quell'istante,
// quindi si raccolgono mentre compaiono.
await page.evaluate(() => {
  window.__dette = [];
  // Tutte le nuvolette della stanza, con chi le dice e verso chi: servono all'aura
  // del capo (le adulazioni col numero) e alle chiacchiere a due.
  window.__tutte = [];
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (!n.classList || !n.classList.contains('of-say')) continue;
        const chi = n.parentElement;
        window.__tutte.push({
          testo: n.textContent,
          tipo: n.dataset.tipo || '',
          scena: n.dataset.scena || '',
          chi: chi.title || chi.getAttribute('aria-label') || '',
          at: Date.now(),
        });
        if (chi.classList.contains('of-staff')) window.__dette.push({ testo: n.textContent, tipo: n.dataset.tipo || '' });
      }
    }
  }).observe(document.querySelector('.of-crowd'), { childList: true, subtree: true });
});

// Il tempo di attraversare la stanza: entrano dalla porta, non compaiono al
// posto — e adesso il posto e' una scrivania in fondo al salone, che dalla
// bacheca della sala riunioni e' mezza stanza in diagonale. Sono quattro: i tre
// aiutanti e chi porta il passo in corso di capo-a.
await page.waitForTimeout(26000);  // la stanza a due piani e' piu' grande: la strada e' piu' lunga
t((await staff()) === 4, 'gli impiegati arrivati sono ' + (await staff()) + ' invece di 4 (tre aiutanti e il passo in corso)');
t(
  (await page.locator('.of-staff.of-passo:not(.via)').count()) === 1,
  'chi porta il passo in corso non e’ entrato: ' + (await page.locator('.of-staff.of-passo').count())
);

// E si siedono: due conversazioni prendono due scrivanie, le altre sei
// restano libere, e i tre impiegati se ne prendono una a testa. Il posto si
// legge dalla posizione e non da un contatore: -1 vuol dire "in piedi in mezzo
// alla stanza", che con sei scrivanie vuote non deve succedere.
// (La porta sta in mezzo al muro fra la scala e il bar, e dalla bacheca dei faldoni
// alle scrivanie l'ultimo dei quattro ci mette qualche secondo in piu': lo si aspetta.)
const staffAlBanco = () =>
  page.evaluate(() => {
    const posti = ROOM.DESKS.map((_, i) => ROOM.posto(i)).map((c) => [c.x + 8, c.y + 24]);
    return [...document.querySelectorAll('.of-staff')].map((s) => {
      const x = parseFloat(s.style.left) + 8;
      const y = parseFloat(s.style.top) + 24;
      return posti.findIndex(([px, py]) => Math.hypot(px - x, py - y) <= 2);
    });
  });
let banchi = await staffAlBanco();
for (let i = 0; i < 25 && !banchi.every((b) => b >= 0); i++) {
  await page.waitForTimeout(400);
  banchi = await staffAlBanco();
}
t(
  banchi.every((i) => i >= 0),
  "un impiegato e' rimasto in piedi con le scrivanie libere: " + banchi.join(', ')
);
t(
  new Set(banchi).size === banchi.length,
  "due impiegati sulla stessa scrivania: " + banchi.join(', ')
);
// E lo schermo davanti e' acceso. I monitor stanno nello stesso ordine delle
// scrivanie: li mette `monta`, uno per posto, sempre gli stessi.
const spenti = await page.evaluate((idx) => {
  const mons = [...document.querySelectorAll('.of-mon')];
  return idx.filter((i) => i >= 0 && !mons[i].classList.contains('working')).length;
}, banchi);
t(!spenti, spenti + ' scrivanie con qualcuno seduto e lo schermo spento');

// Dentro i muri, come tutti gli altri.
const fuoriStaff = await page.evaluate(() => {
  const r = document.querySelector('.of-floor').getBoundingClientRect();
  return [...document.querySelectorAll('.of-staff')].filter((s) => {
    const b = s.getBoundingClientRect();
    return b.left < r.left || b.right > r.right || b.top < r.top || b.bottom > r.bottom;
  }).length;
});
t(!fuoriStaff, 'ci sono ' + fuoriStaff + ' impiegati fuori dai muri');

// ---- la bacheca ----
//
// Un foglietto per ogni cosa da fare, e il colore dice quale: giallo da fare,
// rosso andato storto, verde archiviato, azzurro in mano a chi la sta facendo.
//
// La cosa che conta e' che il foglio sia UNO: quello che sta camminando per la
// stanza in mano a qualcuno non deve stare anche appeso al muro, se no la
// bacheca conta due volte lo stesso lavoro. E' l'unica ragione per cui il
// registro e quello che si vede possono divergere, ed e' anche il motivo per cui
// qui non serve tenerli in pari: il foglio sta dove sta chi lo porta.
const fogli = async () => ({
  muro: await page.locator('.of-bacheche .of-note').count(),
  fare: await page.locator('.of-bacheche .of-note.fare').count(),
  storte: await page.locator('.of-bacheche .of-note.storta').count(),
  fatte: await page.locator('.of-bacheche .of-note.fatta').count(),
  mano: await page.locator('.of-guy > .of-note').count(),
});
const f = await fogli();
t(f.fare === 2, 'i foglietti da fare sono ' + f.fare + ' invece di 2');
t(f.storte === 1, 'i foglietti andati storti sono ' + f.storte + ' invece di 1');
t(f.fatte === 2, 'i foglietti fatti sono ' + f.fatte + ' invece di 2');
t(f.mano === 4, 'i foglietti in mano sono ' + f.mano + ' invece di 4');
t(
  f.muro === f.fare + f.storte + f.fatte,
  'sulla bacheca c’e’ un foglietto che non e’ di nessuno stato: ' + f.muro
);

// ---- e la bacheca si apre ----
//
// Sul muro un foglietto e' cinque pixel per quattro: dice il suo colore e basta.
// Cliccandola esce quello che c'e' scritto sopra, cioe' il piano di ogni
// conversazione aperta — la stessa lista di passi che la chat mette nelle card del
// contesto. Tre cose da guardare, e sono le tre che si rompono in silenzio: che le
// righe ci siano tutte, che ognuna dica di chi e', e che il foglio si chiuda. Un
// pannello che si apre sopra la stanza e non si chiude si e' appena mangiato
// l'ufficio.
await page.locator('.of-kanban').click();
await page.waitForTimeout(300);
const foglio = await page.evaluate(() => ({
  aperto: !document.querySelector('.of-sheet').hidden,
  nomi: [...document.querySelectorAll('.of-sheet-who:not(.of-tree) .of-sheet-name')].map((n) => n.textContent),
  righe: document.querySelectorAll('.of-sheet .tk-row').length,
  // Gli aiutanti non stanno fra i passi: hanno la sezione loro, una scheda per squadra.
  crewNeiPassi: document.querySelectorAll('.of-sheet .tk-agent').length,
  albero: !!document.querySelector('.of-sheet .of-tree'),
  alberoTitolo: document.querySelector('.of-sheet .of-tree .of-sheet-name')?.textContent || '',
  capi: [...document.querySelectorAll('.of-sheet .of-squadra-nome')].map((n) => n.textContent),
  aiutanti: [...document.querySelectorAll('.of-sheet .of-albero:not(.chiuso) .of-nodo-titolo')].map((n) => n.textContent),
  // Le facce sono quelle della stanza: ognuna ha la sua striscia.
  facce: [...document.querySelectorAll('.of-sheet .of-squadra .of-facciola .of-body')].filter((b) => b.style.getPropertyValue('--npc')).length,
  conti: [...document.querySelectorAll('.of-sheet .of-squadra')].map((s) => [...s.querySelectorAll('.of-pastiglia')].map((p) => p.textContent).join('+')),
}));
t(foglio.aperto, 'la bacheca non si apre a cliccarla');
t(
  foglio.nomi.join(' | ') === 'Prima conversazione',
  "il foglio non dice di chi sono i passi: " + foglio.nomi.join(' | ')
);
t(foglio.righe === 6, 'le righe sul foglio sono ' + foglio.righe + ' invece di 6');
t(!foglio.crewNeiPassi, 'gli aiutanti sono finiti fra i passi del piano: ' + foglio.crewNeiPassi);
t(foglio.albero && foglio.alberoTitolo === 'Who works for whom', "il foglio non ha la sezione «chi lavora per chi»: " + foglio.alberoTitolo);
// Prima la squadra con piu' gente al lavoro: capo-a ne ha due, capo-b uno.
t(
  foglio.capi.join(' | ') === 'Prima conversazione | Seconda conversazione' &&
    foglio.aiutanti.join(' | ') === 'Leggere | Cercare | Impaginare',
  "l'albero non dice chi lavora per chi: " + foglio.capi.join(' | ') + ' — ' + foglio.aiutanti.join(' | ')
);
t(foglio.facce === 5, 'le schede della squadra non hanno le facce della stanza: ' + foglio.facce + ' invece di 5');
t(
  foglio.conti.join(' | ') === '2 at work | 1 at work',
  'le pastiglie delle squadre non contano chi lavora: ' + foglio.conti.join(' | ')
);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
t(
  await page.evaluate(() => document.querySelector('.of-sheet').hidden),
  'la bacheca non si chiude con Esc'
);

// ---- l'aura del capo ----
//
// Chi lavora per qualcuno, se quel qualcuno ce l'ha a due passi, ogni tanto gli
// tira una battuta — e il numero dentro la battuta e' vero, viene dal quadro
// delle task di quel capo li'. Con tre impiegati fermi al loro posto e una
// possibilita' su due ogni secondo e mezzo, in dieci secondi qualcuno parla:
// se non parla nessuno, l'aura non gira affatto.
//
// Il conto dei fatti di capo-a e' tre, e la battuta col numero puo' dire solo
// quello: un numero sbagliato in bocca a qualcuno e' peggio di nessun numero.
// L'orecchio e' gia' aperto da quando sono entrati: qui si aspetta solo che ci
// sia stato il tempo di dire qualcosa.
await page.waitForTimeout(10000);
const dette = await page.evaluate(() => window.__dette);
t(dette.length > 0, 'nessuno ha aperto bocca in dieci secondi: l’aura del capo non gira');
// Il numero conta nelle adulazioni (`data-tipo="adula"`): le altre battute ne dicono
// di veri anche loro — il passo 1 di 6, un orario — e non sono il conto dei fatti.
const adulazioni = dette.filter((d) => d.tipo === 'adula').map((d) => d.testo);
t(
  adulazioni.every((s) => !/\d/.test(s) || s.includes('3')),
  'una battuta dice un numero che non e’ quello vero: ' + adulazioni.join(' | ')
);

// ---- e si parlano ----
//
// Due che stanno vicini si dicono qualcosa: una battuta e la sua risposta, una per
// uno. Qui i capi lavorano e hanno gli aiutanti accanto, e in trenta secondi (dieci
// gia' passati) almeno una scena a due deve esserci stata: due nuvolette della stessa
// scena (`data-scena`), di due persone diverse — anche se in mezzo ha parlato qualcun
// altro. E nessuna deve avere un buco non riempito.
await page.waitForTimeout(20000);
const tutte = await page.evaluate(() => window.__tutte);
const perScena = new Map();
for (const n of tutte) {
  if (!n.scena) continue;
  if (!perScena.has(n.scena)) perScena.set(n.scena, new Set());
  perScena.get(n.scena).add(n.chi);
}
const scambi = [...perScena.values()].filter((chi) => chi.size >= 2);
t(scambi.length > 0, 'in trenta secondi nessuno ha risposto a nessuno: ' + tutte.map((n) => n.testo).join(' | '));
const buchi = tutte.filter((n) => /[{}]|undefined|NaN|null/.test(n.testo));
t(!buchi.length, 'una nuvoletta ha un buco non riempito: ' + buchi.map((n) => n.testo).join(' | '));
const lunghe = tutte.filter((n) => n.testo.length > 50);
t(!lunghe.length, 'una nuvoletta passa le due righe: ' + lunghe.map((n) => n.testo).join(' | '));

// ---- chi porta il passo ----
//
// Si clicca e dice di chi e' il piano e a che punto: il passo 1 di 6.
const passo = page.locator('.of-staff.of-passo:not(.via)').first();
if (await passo.count()) {
  await passo.click();
  await page.waitForTimeout(200);
  const sp = await page.evaluate(() => ({
    nome: document.querySelector('.of-scheda-nome').textContent,
    ruolo: document.querySelector('.of-scheda-ruolo').textContent,
    compito: document.querySelector('.of-scheda-compito').textContent,
  }));
  t(sp.nome === 'Scrivere il piano', 'la scheda di chi porta il passo non dice il passo: ' + sp.nome);
  t(/Plan step · works for Prima conversazione/.test(sp.ruolo), 'la scheda del passo non dice di chi e’ il piano: ' + sp.ruolo);
  t(sp.compito === 'Step 1 of 6', 'la scheda del passo non dice a che punto: ' + sp.compito);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

// E chi ha finito se ne va: per la porta, e ci mette il tempo di arrivarci. Uno bene
// e uno male, perche' la bacheca li deve riappendere tutti e due — verde e rosso.
await tasks({
  'capo-a': {
    items: pianoA,
    agents: [A('t1', 'Leggere', 'completed'), A('t2', 'Cercare', 'failed')],
    done: 3,
    total: 6,
    active: 0,
    busy: false,
  },
  'capo-b': { items: [], agents: [A('t9', 'Impaginare', 'in_progress')], done: 0, total: 0, active: -1, busy: true },
});
// Ventidue secondi e non undici: chi se ne va riappende il foglio alla bacheca,
// e la bacheca sta nella stanza in cima, dall'altra parte dell'unica porta. Da
// una scrivania in fondo a sinistra sono trecentosettanta pixel di strada.
await page.waitForTimeout(32000);  // la stanza a due piani e' piu' grande: la strada e' piu' lunga
t((await staff()) === 1, 'chi ha finito non se n’e’ andato: restano ' + (await staff()) + ' invece di 1');
// E la scrivania di chi se n'e' andato si spegne. Qui e' arrivato solo il quadro
// delle task, che viaggia per conto suo: se lo schermo si spegnesse soltanto nel
// giro dei consumi, resterebbe acceso davanti a una scrivania vuota fino al
// prossimo aggiornamento. Tre: i due capi e l'unico impiegato rimasto.
const accesi = await page.evaluate(() => document.querySelectorAll('.of-mon.on').length);
t(accesi === 3, 'gli schermi accesi sono ' + accesi + ' invece di 3 — due capi e un impiegato');
// E il foglio che portavano e' finito dov'e' andato a finire: uno verde e uno rosso
// in piu' sulla bacheca, e nessuno rimasto in mano a un fantasma.
const g = await fogli();
t(g.fatte === 3, 'i foglietti fatti sulla bacheca sono ' + g.fatte + ' invece di 3');
t(g.storte === 2, 'i foglietti andati storti sulla bacheca sono ' + g.storte + ' invece di 2');
t(g.mano === 1, 'restano ' + g.mano + ' foglietti in mano invece di 1');

// ---- e quando le scrivanie finiscono: gli sgabelli ----
//
// Due schede aperte con quattro sub-agent per una sono dieci persone, e le
// scrivanie sono otto. Prima gli ultimi restavano in piedi nelle corsie a
// battere a macchina sul vuoto, che e' il modo peggiore di dire "non c'e' piu'
// posto": un ufficio dove qualcuno mima e' un ufficio rotto, e si nota da
// lontano prima ancora di capire cosa si sta guardando.
//
// I posti in piu' sono i sei sgabelli attorno ai due tavoli — i lati lunghi e i
// capotavola — e chi ci si siede si porta il portatile, perche' sui tavoli un
// computer non c'e' e non deve esserci. Qui se ne riempiono due: due capi si
// prendono due scrivanie, gli otto impiegati le sei che restano e poi due
// sgabelli. Gli altri quattro sono il margine, e servono quando le
// conversazioni aperte sono di piu'.
//
// Tre cose da guardare, e sono le tre che si rompono in silenzio: che nessuno
// resti in piedi, che il posto a sedere non caschi dentro un mobile (se no la
// strada si ferma accanto e non ci arriva nessuno), e che i portatili siano
// tanti quanti gli sgabelli occupati.
const otto = (p) =>
  [1, 2, 3, 4].map((n) =>
    A(p + n, 'Cosa ' + p + n, 'in_progress', {
      type: 'Explore',
      brief: 'Conta i file .ts sotto src e dimmi quanti sono, senza toccare niente',
      doing: 'Running find src',
      since: Date.now() - 65000,
    })
  );
await tasks({
  'capo-a': { items: [], agents: otto('a'), done: 0, total: 0, active: -1, busy: true },
  'capo-b': { items: [], agents: otto('b'), done: 0, total: 0, active: -1, busy: true },
});
// Piu' dei sedici di prima: adesso sono otto ad attraversare la stanza, e gli
// ultimi partono dalla bacheca solo dopo aver staccato il loro foglietto.
await page.waitForTimeout(34000);  // la stanza a due piani e' piu' grande: la strada e' piu' lunga
t((await staff()) === 8, 'gli impiegati arrivati sono ' + (await staff()) + ' invece di 8');

const dove = await page.evaluate(() => {
  const posti = [...ROOM.DESKS.map((_, i) => ROOM.posto(i)), ...ROOM.SGABELLI].map((c) => [
    c.x + 8,
    c.y + 24,
  ]);
  return {
    scrivanie: ROOM.DESKS.length,
    // -1 vuol dire "in piedi in mezzo alla stanza": con otto posti liberi e otto
    // persone non deve succedere a nessuno.
    posti: [...document.querySelectorAll('.of-staff')].map((s) => {
      const x = parseFloat(s.style.left) + 8;
      const y = parseFloat(s.style.top) + 24;
      return posti.findIndex(([px, py]) => Math.hypot(px - x, py - y) <= 2);
    }),
    // E il posto a sedere e' pavimento vero. Uno sgabello e' l'unico mobile su
    // cui ci si mette sopra invece che attorno: se torna a contare come
    // ostacolo, la strada si ferma accanto e chi ci va resta in piedi di fianco
    // per sempre — e a occhio sembra solo uno fermo lì.
    dentro: ROOM.SGABELLI.filter((g) => ROOM.occupata[ROOM.cella(g.x + 8, g.y + 24)]).length,
  };
});
t(
  dove.posti.every((i) => i >= 0),
  "un impiegato e' rimasto in piedi con gli sgabelli liberi: " + dove.posti.join(', ')
);
t(
  new Set(dove.posti).size === dove.posti.length,
  'due impiegati sullo stesso posto: ' + dove.posti.join(', ')
);
// Dieci persone in tutto — due capi e otto impiegati — e le scrivanie sono
// DESKS: quelli che avanzano finiscono sugli sgabelli. Il numero si ricava,
// non si scrive: aggiungere una scrivania non deve voler dire ricordarsi di
// venire a cambiare un 2 qui sotto.
const restano = Math.max(0, 10 - DESKS);
// Con quattordici scrivanie i dieci stanno tutti alla scrivania, e i due piani si
// riempiono insieme (`affollato` in office.js): ce ne sono sia di sotto sia di sopra.
const sopra = dove.posti.filter((i) => i >= DI_SOTTO && i < dove.scrivanie).length;
const sotto = dove.posti.filter((i) => i >= 0 && i < DI_SOTTO).length;
t(sopra >= 2 && sotto >= 2, 'gli impiegati non si dividono fra i due piani: ' + sotto + ' di sotto e ' + sopra + ' di sopra');
const suSgabello = dove.posti.filter((i) => i >= dove.scrivanie).length;
t(
  suSgabello === restano,
  'gli impiegati finiti sugli sgabelli sono ' + suSgabello + ' invece di ' + restano
);
t(!dove.dentro, dove.dentro + ' sgabelli hanno il posto a sedere dentro un mobile');

const portatili = await page.locator('.of-portatili .of-portatile').count();
t(
  portatili === restano,
  'i portatili aperti sui tavoli sono ' + portatili + ' invece di ' + restano
);

// ---- e la fascia in cima dice dove sei e quanto ne resta ----
//
// La fila delle pedine in cima non c'e' piu': chi c'e' lo dice la stanza, e
// cliccando una persona li' esce cosa sta facendo adesso. Al suo posto resta un
// vuoto che si allarga. I consumi sono l'unica cosa della fascia che non si puo'
// tagliare, perche' una barra tagliata mostra una percentuale che non e' quella vera.
const fascia = await page.evaluate(() => {
  const uso = document.querySelector('.of-uso').getBoundingClientRect();
  const bar = document.querySelector('.of-bar').getBoundingClientRect();
  return {
    nome: document.querySelector('.of-lab').textContent.trim(),
    // E il nome si vede davvero, a ogni larghezza: e' l'unica cosa che dice in che scheda sei.
    nomeVisto: document.querySelector('.of-lab-t').getBoundingClientRect().width > 20,
    // La fila delle pedine non c'e' piu': al suo posto un vuoto che si allarga.
    pedine: document.querySelectorAll('.of-bar .of-chi, .of-bar .of-gente').length,
    spazio: !!document.querySelector('.of-bar .of-spazio'),
    usoLargo: Math.round(uso.width),
    // Le celle dei consumi hanno la larghezza del loro testo (la fascia nuova): non
    // devono esserne tagliate.
    tagliate: [...document.querySelectorAll('.of-uso .of-cell:not([hidden])')].filter((c) => c.scrollWidth > c.clientWidth + 1).length,
    // Le barre riempite davvero, e non due scatole vuote.
    fill: [...document.querySelectorAll('.of-uso .of-cell-fill')].map((f) => f.style.width),
    usoADestra: Math.round(bar.right - uso.right),
  };
});
t(fascia.nome === 'The office', 'la fascia non dice come si chiama il posto: ' + fascia.nome);
t(fascia.nomeVisto, 'il nome del posto nella fascia c’e’ ma non si vede');
t(!fascia.pedine, 'nella fascia in cima ci sono ancora ' + fascia.pedine + ' pedine');
t(fascia.spazio, 'nella fascia manca il vuoto dove stava la fila');
t(fascia.usoLargo >= 200 && !fascia.tagliate, 'i consumi sono stati schiacciati a ' + fascia.usoLargo + 'px (' + fascia.tagliate + ' celle tagliate)');
t(
  fascia.fill.join(' ') === '34% 71%',
  'le barre dei consumi non dicono la percentuale: ' + fascia.fill.join(' ')
);
t(fascia.usoADestra <= 16, 'i consumi non sono contro il bordo destro');

// E cliccando un aiutante nella stanza esce cosa sta facendo, adesso: per un
// sub-agent e' l'unica domanda che abbia una risposta.
t(await clicca('Cosa a1'), 'nella stanza non trovo l’aiutante «Cosa a1» da cliccare');
await page.waitForTimeout(200);
const scheda = () =>
  page.evaluate(() => ({
    aperta: !document.querySelector('.of-scheda').hidden,
    nome: document.querySelector('.of-scheda-nome').textContent,
    ruolo: document.querySelector('.of-scheda-ruolo').textContent,
    compito: document.querySelector('.of-scheda-compito').textContent,
    cosa: document.querySelector('.of-scheda-cosa').textContent,
    extra: document.querySelector('.of-scheda-extra').textContent,
  }));
const detta = await scheda();
t(detta.aperta, 'cliccando un aiutante nella stanza non esce niente');
t(/Cosa a1/.test(detta.nome), 'la scheda non dice chi e’: ' + detta.nome);
// Il tipo e per chi lavora; il compito ricevuto; cosa sta facendo adesso; da quanto.
t(/Explore/.test(detta.ruolo) && /Helper of Prima conversazione/.test(detta.ruolo), 'la scheda non dice che tipo e’ e per chi lavora: ' + detta.ruolo);
t(/Conta i file/.test(detta.compito), 'la scheda non dice il compito ricevuto: ' + detta.compito);
// Detto a parole, non col verbo crudo della CLI («Running find src»).
t(/Runs a command: find src/.test(detta.cosa), 'la scheda non dice cosa sta facendo adesso: ' + detta.cosa);
t(/^At work for \d+m \d\ds$/.test(detta.extra), 'la scheda non dice da quanto lavora: ' + detta.extra);
// E l'orologio e' vivo: fermo al momento in cui l'hai aperta direbbe un'ora che non e' piu' quella.
await page.waitForTimeout(2100);
const dopo = await scheda();
t(dopo.extra !== detta.extra, 'l’orologio della scheda e’ fermo: ' + detta.extra + ' → ' + dopo.extra);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
t(
  await page.evaluate(() => document.querySelector('.of-scheda').hidden),
  'la scheda di chi si sta guardando non si chiude con Esc'
);

// E si chiudono quando ci si alza, non quando si e' usciti: un portatile acceso
// su un tavolo vuoto e' peggio di nessun portatile. Qui non si aspetta che
// arrivino alla bacheca — basta che si siano alzati.
await tasks({
  'capo-a': { items: [], agents: otto('a'), done: 0, total: 0, active: -1, busy: true },
  'capo-b': {
    items: [],
    agents: [1, 2, 3, 4].map((n) => A('b' + n, 'Cosa b' + n, 'completed')),
    done: 0,
    total: 0,
    active: -1,
    busy: false,
  },
});
await page.waitForTimeout(1500);
const rimasti = await page.locator('.of-portatile').count();
t(!rimasti, rimasti + ' portatili rimasti aperti su un tavolo dove non c’e’ piu’ nessuno');

// ---- chi lavora per chi ----
//
// Chi lavora per chi lo dice la scheda, aperta cliccando la persona nella stanza.
// Qui A ha due aiutanti, e il primo ne ha lanciato un terzo: la scheda del terzo
// dice che lavora per il primo. A ha anche un passo del piano in corso, e l'ultima
// conversazione non ha la scrivania.
await ctx(data([]));
await tasks({});
await fermi();
const tanti = [
  card({ id: 'albero-a', name: 'Conversazione A', busy: true }),
  ...Array.from({ length: DESKS - 1 }, (_, i) => card({ id: 'riempi' + i, name: 'Riempitivo ' + i, recent: true })),
  card({ id: 'sgabello', name: 'Capo allo sgabello', busy: true }),
];
await ctx(data(tanti));
await tasks({
  'albero-a': {
    items: [T('pa', 'Un passo del piano', 'in_progress')],
    agents: [
      A('a1', 'Aiutante uno', 'in_progress', { toolUseId: 'tu-a1', type: 'general-purpose', since: Date.now() - 3000 }),
      A('a11', 'Aiutante dell’aiutante', 'in_progress', { parentId: 'a1', depth: 2, type: 'Explore', since: Date.now() - 2000 }),
      A('a2', 'Aiutante due', 'in_progress', { toolUseId: 'tu-a2', type: 'Explore', since: Date.now() - 1000 }),
    ],
    done: 0,
    total: 1,
    active: 0,
    busy: true,
  },
  'sgabello': { items: [], agents: [A('z1', 'Aiuto di chi sta allo sgabello', 'in_progress')], done: 0, total: 0, active: -1, busy: true },
});
await page.waitForTimeout(400);
// La fila in cima non c'e' piu': chi lavora per chi lo dice la scheda, aperta dalla
// stanza. L'aiutante dell'aiutante e' appena entrato dalla porta, e si clicca anche
// mentre cammina.
t(await clicca('Aiutante dell’aiutante'), 'nella stanza non trovo l’aiutante dell’aiutante da cliccare');
await page.waitForTimeout(200);
const nipote = await scheda();
t(/Helper of Aiutante uno/.test(nipote.ruolo), 'la scheda dell’aiutante di un aiutante non dice per chi lavora: ' + nipote.ruolo);
await page.keyboard.press('Escape');
// E la conversazione dice cosa sta facendo il suo filo, e quanti ne ha al lavoro.
await tasks({
  'albero-a': {
    items: [T('pa', 'Un passo del piano', 'in_progress')],
    agents: [
      A('a1', 'Aiutante uno', 'in_progress'),
      A('a11', 'Aiutante dell’aiutante', 'in_progress', { parentId: 'a1', depth: 2 }),
      A('a2', 'Aiutante due', 'in_progress'),
    ],
    done: 0,
    total: 1,
    active: 0,
    busy: true,
    doing: 'Read package.json',
  },
  'sgabello': { items: [], agents: [A('z1', 'Aiuto di chi sta allo sgabello', 'in_progress')], done: 0, total: 0, active: -1, busy: true },
});
await page.waitForTimeout(200);
t(await clicca('Conversazione A'), 'nella stanza non trovo «Conversazione A» da cliccare');
await page.waitForTimeout(200);
const capoA = await scheda();
t(/Reads package\.json/.test(capoA.cosa) && /3 helpers at work/.test(capoA.extra), 'la scheda della conversazione non dice cosa fa e quanti ne ha al lavoro: ' + capoA.cosa + ' / ' + capoA.extra);
await page.keyboard.press('Escape');
// Nella stanza: tre aiutanti di A, chi porta il suo passo del piano, e l'aiuto del
// capo senza scrivania — che non sta piu' in piedi: si e' seduto a uno sgabello del
// bancone col portatile, e attorno a un posto a sedere i suoi ci si mettono. Trenta
// secondi: alla porta si entra uno alla volta, e prima di loro passano quindici capi.
await page.waitForTimeout(30000);  // la stanza a due piani e' piu' grande: la strada e' piu' lunga
t((await staff()) === 5, 'nella stanza gli aiutanti sono ' + (await staff()) + ' invece di 5 (tre, il passo e l’aiuto del capo allo sgabello)');
const capoSgabello = await page.evaluate(() => {
  const R = window.ROOM;
  const n = [...document.querySelectorAll('.of-guy:not(.of-staff)')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Capo allo sgabello '));
  if (!n) return null;
  const g = R.SGABELLI.find((g) => Math.abs(g.x - parseFloat(n.style.left)) <= 2 && Math.abs(g.y - parseFloat(n.style.top)) <= 2);
  const lap = g && [...document.querySelectorAll('.of-portatili .of-portatile')].some((p) => parseFloat(p.style.left) === g.lap[0] && parseFloat(p.style.top) === g.lap[1]);
  return { bar: !!(g && g.bar), lap: !!lap };
});
t(capoSgabello && capoSgabello.bar && capoSgabello.lap, 'il capo senza scrivania non e’ seduto a uno sgabello del bancone col portatile: ' + JSON.stringify(capoSgabello));
// E l'aiutante dell'aiutante si siede vicino a chi l'ha lanciato, non al capo. (Uno e
// due sono partiti insieme: prima fanno il kickoff in sala riunioni, poi si siedono.)
const trovaVicini = () => page.evaluate(() => {
  const p = (s) => {
    const n = [...document.querySelectorAll('.of-staff')].find((x) => x.title.includes(s));
    return n ? [parseFloat(n.style.left), parseFloat(n.style.top)] : null;
  };
  return { padre: p('Aiutante uno'), figlio: p('Aiutante dell’aiutante'), fratello: p('Aiutante due') };
});
let vicini = await trovaVicini();
const lontani = (v) => !v.padre || !v.figlio || Math.hypot(v.padre[0] - v.figlio[0], v.padre[1] - v.figlio[1]) > 120;
for (let i = 0; i < 200 && lontani(vicini); i++) {
  await page.waitForTimeout(400);
  vicini = await trovaVicini();
}
t(
  vicini.padre && vicini.figlio && vicini.fratello,
  'non trovo i tre aiutanti nella stanza: ' + JSON.stringify(vicini)
);
if (vicini.padre && vicini.figlio) {
  const d = Math.hypot(vicini.padre[0] - vicini.figlio[0], vicini.padre[1] - vicini.figlio[1]);
  t(d <= 120, 'l’aiutante dell’aiutante si e’ seduto lontano da chi l’ha lanciato: ' + Math.round(d) + 'px');
}

// E quando il passo e' fatto, chi lo portava lo riappende verde e se ne va: il foglio
// verde in piu' sulla bacheca e' il suo.
const verdiPrima = await page.locator('.of-bacheche .of-note.fatta').count();
await tasks({
  'albero-a': {
    items: [T('pa', 'Un passo del piano', 'completed')],
    agents: [
      A('a1', 'Aiutante uno', 'in_progress'),
      A('a11', 'Aiutante dell’aiutante', 'in_progress', { parentId: 'a1', depth: 2 }),
      A('a2', 'Aiutante due', 'in_progress'),
    ],
    done: 1,
    total: 1,
    active: -1,
    busy: true,
  },
  'sgabello': { items: [], agents: [A('z1', 'Aiuto di chi sta allo sgabello', 'in_progress')], done: 0, total: 0, active: -1, busy: true },
});
let passoUscito = false;
for (let i = 0; i < 75 && !passoUscito; i++) {
  await page.waitForTimeout(400);
  passoUscito = !(await page.locator('.of-staff.of-passo').count());
}
t(passoUscito, 'chi portava il passo non se n’e’ andato a passo fatto');
const verdiDopo = await page.locator('.of-bacheche .of-note.fatta').count();
t(verdiDopo === verdiPrima + 1, 'il passo fatto non e’ tornato verde sulla bacheca: ' + verdiPrima + ' → ' + verdiDopo);

// ---- le buste del lavoro passato di mano ----
//
// Il compito vola dalla scrivania di chi lo da' alla bacheca quando nasce un aiutante
// — solo per chi nasce adesso, o aprendo l'ufficio partirebbero tutte insieme.
// L'esito torna indietro quando l'aiutante ha finito davvero, verde o rosso, e NON
// quando se ne va perche' il suo capo ha chiuso la conversazione. I messaggi fra
// aiutanti volano da una scrivania all'altra (chi non e' nella stanza riceve dalla
// porta), e quattro fra la stessa coppia in due minuti fanno un rimpallo.
//
// Una busta dura un secondo e mezzo: si raccolgono mentre partono, con da dove e per
// dove, invece di sperare di guardare la stanza nell'istante giusto.
await ctx(data([]));
await tasks({});
await fermi();
await page.evaluate(() => {
  window.__buste = [];
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (!n.classList || !n.classList.contains('of-mail')) continue;
        const p = (n.style.offsetPath.match(/-?\d+(\.\d+)?/g) || []).map(Number);
        window.__buste.push({ cls: [...n.classList], da: p.slice(0, 2), a: p.slice(4, 6) });
      }
    }
  }).observe(document.querySelector('.of-stage'), { childList: true });
});
/** Le buste partite con tutte queste classi. */
const partite = (...cls) =>
  page.evaluate((c) => window.__buste.filter((b) => c.every((k) => b.cls.includes(k))), cls);
/*
 * Una persona della stanza, per nome: un capo si riconosce da come comincia la sua
 * etichetta, un aiutante da come finisce il suo titolo ("Capo · lavoro") — che
 * contiene anche il nome del capo, e cercarlo e basta li confonderebbe.
 */
await page.evaluate(() => {
  window.__trova = (nome) =>
    [...document.querySelectorAll('.of-guy')].find((x) =>
      x.classList.contains('of-staff')
        ? (x.title || '').endsWith('· ' + nome)
        : (x.getAttribute('aria-label') || '').startsWith(nome + ' ')
    );
});
/** Dove sta qualcuno, all'altezza delle mani: e' li' che parte e arriva una busta. */
const mani = (nome) =>
  page.evaluate((s) => {
    const n = window.__trova(s);
    return n ? [parseFloat(n.style.left) + 8, parseFloat(n.style.top) + 12] : null;
  }, nome);
const vicino = (p, q, r = 3) => !!p && !!q && Math.hypot(p[0] - q[0], p[1] - q[1]) <= r;
/** Gli aiutanti seduti, cioe' arrivati al loro posto (scrivania o sgabello). */
const sedutiStaff = (n) =>
  page.evaluate((n) => {
    const posti = [...ROOM.DESKS.map((_, i) => ROOM.posto(i)), ...ROOM.SGABELLI].map((c) => [c.x + 8, c.y + 24]);
    const s = [...document.querySelectorAll('.of-staff:not(.via)')];
    return (
      s.length === n &&
      s.every((e) => {
        const x = parseFloat(e.style.left) + 8;
        const y = parseFloat(e.style.top) + 24;
        return posti.some(([px, py]) => Math.hypot(px - x, py - y) <= 2) && !e.classList.contains('archivio');
      })
    );
  }, n);
const aspetta = async (cond, ms) => {
  for (let i = 0; i < ms / 400; i++) {
    if (await cond()) return true;
    await page.waitForTimeout(400);
  }
  return false;
};

await ctx(
  data([
    card({ id: 'posta-a', name: 'Chi da il lavoro', busy: true }),
    card({ id: 'posta-b', name: 'Chi se ne andra', busy: true }),
  ])
);
await fermi();
const cinqueFa = Date.now() - 60000;
const turnoA = (agents, over = {}) => ({ items: [], agents, done: 0, total: 0, active: -1, busy: true, ...over });
await tasks({
  'posta-a': turnoA([
    A('pa1', 'Nato adesso', 'in_progress', { since: Date.now() }),
    A('pa2', 'Gia al lavoro', 'in_progress', { since: cinqueFa }),
  ]),
  'posta-b': turnoA([A('pb1', 'Del capo che se ne va', 'in_progress', { since: Date.now() })]),
});
await page.waitForTimeout(300);
const compiti = await partite('compito');
t(compiti.length === 2, 'le buste del compito sono ' + compiti.length + ' invece di 2 — una per chi nasce adesso, nessuna per chi lavorava gia’');
const bacheca = await page.evaluate(() => [ROOM.BACHECHE.muro.griglia[0] + 14, ROOM.BACHECHE.muro.griglia[1] + 8]);
const scrivaniaCapo = await mani('Chi da il lavoro');
t(
  compiti.every((b) => vicino(b.a, bacheca)) && compiti.some((b) => vicino(b.da, scrivaniaCapo)),
  'la busta del compito non va dalla scrivania di chi lo da’ alla bacheca: ' + JSON.stringify({ compiti, bacheca, scrivaniaCapo })
);
t(await aspetta(() => sedutiStaff(3), 30000), 'gli aiutanti nati per la posta non si sono seduti');

// pa1 finisce bene, pa2 male; pb1 sta ancora lavorando quando il suo capo chiude.
await tasks({
  'posta-a': turnoA([A('pa1', 'Nato adesso', 'completed'), A('pa2', 'Gia al lavoro', 'failed')]),
  'posta-b': turnoA([A('pb1', 'Del capo che se ne va', 'in_progress')]),
});
await ctx(data([card({ id: 'posta-a', name: 'Chi da il lavoro', busy: true })]));
t(
  await aspetta(async () => (await page.locator('.of-staff').count()) === 0, 40000),
  'chi ha finito (o ha perso il capo) non se n’e’ andato'
);
const esiti = await partite('esito');
const storti = await partite('esito', 'ko');
t(esiti.length === 2, 'le buste dell’esito sono ' + esiti.length + ' invece di 2 — una per chi ha finito, nessuna per chi ha perso il capo');
t(storti.length === 1, 'la busta di chi e’ andato male non e’ rossa: ' + storti.length);
t(
  esiti.every((b) => vicino(b.da, bacheca) && vicino(b.a, scrivaniaCapo)),
  'l’esito non torna dalla bacheca alla scrivania di chi aveva dato il lavoro: ' + JSON.stringify({ esiti, scrivaniaCapo })
);

// I messaggi. Due aiutanti seduti, e tre lettere: una dall'uno all'altro, una vecchia
// (non deve volare: e' arrivata quando non guardavi) e una a qualcuno che qui non c'e'.
const m12 = (over = {}) =>
  turnoA(
    [
      A('m1', 'Chi scrive', 'in_progress', { since: cinqueFa, lastTool: 'Read' }),
      A('m2', 'Chi risponde', 'in_progress', { since: cinqueFa }),
    ],
    { lastTool: 'Read', ...over }
  );
await tasks({ 'posta-a': m12() });
t(await aspetta(() => sedutiStaff(2), 30000), 'i due che si scrivono non si sono seduti');
await page.waitForTimeout(800);
await page.evaluate(() => (window.__buste = []));
const lettera = (id, from, to, over = {}) => ({ id, from, to, text: 'Hai finito di contare?', at: Date.now(), ...over });
const lettere = [
  lettera('sm1', 'm1', 'm2'),
  // Fuori anche dalla finestra del rimpallo: tre minuti fa.
  lettera('sm0', 'm2', 'm1', { at: Date.now() - 180000 }),
  lettera('sm2', 'm1', null, { out: true, toName: 'sconosciuto' }),
];
await tasks({ 'posta-a': m12({ mail: lettere }) });
await page.waitForTimeout(300);
const msg = await partite('lettera');
const [m1, m2] = [await mani('Chi scrive'), await mani('Chi risponde')];
const porta = await page.evaluate(() => ROOM.INGRESSO);
t(msg.length === 2, 'le buste dei messaggi sono ' + msg.length + ' invece di 2 (quella vecchia non deve volare)');
t(msg[0] && vicino(msg[0].da, m1) && vicino(msg[0].a, m2), 'il messaggio non vola da chi scrive a chi risponde: ' + JSON.stringify({ msg, m1, m2 }));
t(msg[1] && vicino(msg[1].a, porta), 'il messaggio a chi non e’ nella stanza non esce dalla porta: ' + JSON.stringify({ msg, porta }));
// Rispedire lo stesso quadro non rispedisce le buste: ognuna vola una volta sola.
await tasks({ 'posta-a': m12({ mail: lettere, doing: 'ancora' }) });
await page.waitForTimeout(300);
t((await partite('lettera')).length === 2, 'lo stesso messaggio e’ volato due volte');

// Il rimpallo: altre tre fra gli stessi due, e sono quattro in due minuti.
const rimpallo = lettere.concat([lettera('sm3', 'm2', 'm1'), lettera('sm4', 'm1', 'm2'), lettera('sm5', 'm2', 'm1')]);
await tasks({ 'posta-a': m12({ mail: rimpallo }) });
await page.waitForTimeout(300);
// Le pedine della fila non ci sono piu': il rimpallo lo dice la scheda di ognuno dei
// due, aperta dalla stanza.
const segnate = [];
for (const nome of ['Chi scrive', 'Chi risponde']) {
  await clicca(nome);
  await page.waitForTimeout(150);
  segnate.push([nome, await page.evaluate(() => document.querySelector('.of-scheda-rimpallo').textContent)]);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
}
t(
  segnate.every(([, r]) => /\b4\b/.test(r)) && /Chi risponde/.test(segnate[0][1]) && /Chi scrive/.test(segnate[1][1]),
  'il rimpallo non e’ nella scheda dei due con quattro buste: ' + JSON.stringify(segnate)
);
await page.locator('.of-kanban').click();
await page.waitForTimeout(300);
const rigaRimpallo = await page.evaluate(() => [...document.querySelectorAll('.of-sheet .of-tree-rimpallo')].map((n) => n.textContent));
t(
  rigaRimpallo.length === 1 && /Chi scrive/.test(rigaRimpallo[0]) && /Chi risponde/.test(rigaRimpallo[0]) && /\b4\b/.test(rigaRimpallo[0]),
  'il foglio della bacheca non dice chi si sta scrivendo troppo: ' + JSON.stringify(rigaRimpallo)
);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

// ---- l'archivio ----
//
// Chi cerca nella memoria va allo scaffale dei faldoni a passo svelto, ne prende uno
// e lo lascia sulla sua scrivania fino a fine lavoro; la scheda dice quali note. Il
// capo e un aiutante insieme: e' l'unica eccezione al "chi lavora resta seduto".
const archivio = (over = {}) =>
  turnoA(
    [
      A('m1', 'Chi scrive', 'in_progress', { since: cinqueFa, lastTool: 'mcp__memoria__memory_read', consulted: ['nota-x'] }),
      A('m2', 'Chi risponde', 'in_progress', { since: cinqueFa }),
    ],
    { mail: rimpallo, lastTool: 'mcp__memoria__memory_search', consulted: ['deploy-venerdi', 'stampanti'], ...over }
  );
await tasks({ 'posta-a': archivio() });
await page.waitForTimeout(700);
const inArchivio = await page.evaluate(() => [...document.querySelectorAll('.of-guy.archivio')].map((n) => n.title || n.getAttribute('aria-label')));
t(inArchivio.length === 2, 'chi ha cercato nella memoria non si e’ alzato per l’archivio: ' + JSON.stringify(inArchivio));
t(
  await aspetta(async () => !(await page.locator('.of-guy.archivio').count()), 40000),
  'il giro dell’archivio non finisce'
);
const faldoni = await page.evaluate(() => {
  const posti = ROOM.DESKS.map((_, i) => ROOM.posto(i));
  return [...document.querySelectorAll('.of-faldone.posato')].map((f) => {
    const x = parseFloat(f.style.left);
    const y = parseFloat(f.style.top);
    // Il faldone sta sul piano di una scrivania, accanto al monitor.
    return posti.some((p) => Math.abs(x - (p.x - 10)) <= 1 && Math.abs(y - (p.y - 8)) <= 1);
  });
});
t(faldoni.length === 2 && faldoni.every(Boolean), 'i faldoni non sono sulle scrivanie di chi li ha presi: ' + JSON.stringify(faldoni));
const tornati = await page.evaluate(() => {
  const posti = ROOM.DESKS.map((_, i) => ROOM.posto(i));
  return ['Chi da il lavoro', 'Chi scrive']
    .map((nome) => window.__trova(nome))
    .map((n) => !!n && posti.some((p) => Math.abs(parseFloat(n.style.left) - p.x) <= 1 && Math.abs(parseFloat(n.style.top) - p.y) <= 1));
});
t(tornati.length === 2 && tornati.every(Boolean), 'chi e’ andato in archivio non e’ tornato al suo posto: ' + JSON.stringify(tornati));
// La scheda dice cosa hanno consultato: solo i nomi delle note.
await clicca('Chi da il lavoro');
await page.waitForTimeout(200);
const memoCapo = await page.evaluate(() => document.querySelector('.of-scheda-memo').textContent);
t(memoCapo === 'Consulted: deploy-venerdi, stampanti', 'la scheda del capo non dice cosa ha consultato: ' + memoCapo);
await page.keyboard.press('Escape');
await clicca('Chi scrive');
await page.waitForTimeout(200);
const memoAiuto = await page.evaluate(() => document.querySelector('.of-scheda-memo').textContent);
t(memoAiuto === 'Consulted: nota-x', 'la scheda dell’aiutante non dice cosa ha consultato: ' + memoAiuto);
await page.keyboard.press('Escape');
// Un'altra ricerca subito dopo non e' un altro viaggio: uno ogni tanto per persona.
await tasks({ 'posta-a': archivio({ lastTool: 'Read' }) });
await tasks({ 'posta-a': archivio() });
await page.waitForTimeout(700);
t(!(await page.locator('.of-guy.archivio').count()), 'una seconda ricerca subito dopo rimanda in archivio');
// Fine del turno: il faldone del capo torna in archivio. Quello dell'aiutante resta
// finche' lavora, e se ne va con lui.
await ctx(data([card({ id: 'posta-a', name: 'Chi da il lavoro', busy: false, done: true })]));
await page.waitForTimeout(300);
t((await page.locator('.of-faldone.posato').count()) === 1, 'a fine turno il faldone del capo resta sulla scrivania');
await tasks({
  'posta-a': archivio({
    busy: false,
    agents: [A('m1', 'Chi scrive', 'completed'), A('m2', 'Chi risponde', 'completed')],
  }),
});
await page.waitForTimeout(1500);
t(!(await page.locator('.of-faldone').count()), 'chi se ne va lascia il faldone sulla scrivania');

// ---- la squadra con tanta gente ----
//
// «Chi lavora per chi» con una lista lunga: chi lavora adesso in alto, ad albero, e
// chi ha finito raccolto sotto, chiuso. Le cose che si rompono in silenzio: il
// gomito di chi e' stato lanciato da un aiutante, la sezione chiusa che si apre al
// clic (un `onclick` del foglio tornava `false` e annullava ogni clic li' dentro), e
// che resti aperta quando il quadro cambia sotto i piedi.
const tanti5 = [1, 2, 3, 4, 5].map((n) => A('f' + n, 'Finito ' + n, n === 3 ? 'failed' : 'completed', { type: 'Explore', ms: n * 1000 }));
const squadra = (extra = []) =>
  turnoA([
    A('v1', 'Padre', 'in_progress', { since: Date.now() - 4000, type: 'general-purpose' }),
    A('v11', 'Figlio', 'in_progress', { since: Date.now() - 2000, parentId: 'v1', depth: 2 }),
    A('v12', 'Altro figlio', 'in_progress', { since: Date.now() - 1000, parentId: 'v1', depth: 2 }),
    ...tanti5,
    ...extra,
  ]);
await tasks({ 'posta-a': squadra() });
await page.waitForTimeout(400);
await page.locator('.of-kanban').click();
await page.waitForTimeout(300);
const sq = await page.evaluate(() => {
  const s = document.querySelector('.of-sheet .of-squadra');
  const det = s && s.querySelector('details.of-finiti');
  return {
    vivi: [...s.querySelectorAll('.of-albero:not(.chiuso) .of-nodo')].map((n) => n.dataset.livello + ':' + n.querySelector('.of-nodo-titolo').textContent),
    gomiti: s.querySelectorAll('.of-albero:not(.chiuso) .of-gomito').length,
    filo: s.querySelectorAll('.of-albero:not(.chiuso) .of-filo.basso').length,
    chiusa: det ? !det.open : null,
    somma: det ? det.querySelector('summary').textContent : '',
    finiti: s.querySelectorAll('.of-finiti .of-nodo').length,
    pastiglie: [...s.querySelectorAll('.of-pastiglia')].map((p) => p.textContent).join('+'),
  };
});
t(sq.vivi.join(' | ') === '1:Padre | 2:Figlio | 2:Altro figlio', 'la squadra non e’ un albero: ' + sq.vivi.join(' | '));
t(sq.gomiti === 2 && sq.filo === 1, 'i fili dell’albero non portano dal padre ai figli: ' + JSON.stringify(sq));
t(sq.chiusa === true && sq.somma === 'Finished · 5' && sq.finiti === 5, 'chi ha finito non sta raccolto sotto, chiuso: ' + JSON.stringify(sq));
t(sq.pastiglie === '3 at work+4 done+1 failed', 'le pastiglie della squadra non tornano: ' + sq.pastiglie);
await page.locator('.of-sheet .of-finiti summary').first().click();
await page.waitForTimeout(150);
t(await page.evaluate(() => document.querySelector('.of-sheet .of-finiti').open), 'cliccando «Finished» la sezione non si apre');
await tasks({ 'posta-a': squadra([A('v2', 'Nuovo arrivato', 'in_progress', { since: Date.now() })]) });
await page.waitForTimeout(300);
t(await page.evaluate(() => document.querySelector('.of-sheet .of-finiti').open), 'la sezione aperta si richiude quando il quadro cambia');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

// ---- e chi legge la bacheca non torna da capo ----
//
// Il foglio si ridipinge a ogni giro dei consumi e a ogni quadro delle task, e chi lo
// sta leggendo non se ne deve accorgere. Tornava in cima quando Claude andava avanti
// di un passo — la lista correva dietro alla riga accesa, come nella colonna stretta
// del contesto — e «chi lavora per chi» si rifaceva da zero a ogni giro: sotto il
// mouse spariva il fumetto del compito e la selezione si perdeva. E la riga che si
// legge resta dov'era anche quando sopra una sezione se ne va (una conversazione che
// finisce il piano) o torna, anche a foglio non scorso, dove Chromium da solo non la
// tiene ferma.
//
// Il quadro si rimanda sempre con gli stessi aiutanti: `squadra()` rifa' i tempi a
// ogni chiamata, e una squadra con i tempi nuovi e' una squadra cambiata.
const agentiA = squadra([A('v2', 'Nuovo arrivato', 'in_progress', { since: Date.now() })]).agents;
const pianoDi = (n, fatti) =>
  Array.from({ length: n }, (_, i) => T('l' + i, 'Passo ' + (i + 1), i < fatti ? 'completed' : i === fatti ? 'in_progress' : 'pending'));
const quadroLungo = (fatti, conPiano = true) => ({
  'posta-a': { items: conPiano ? pianoDi(12, fatti) : [], agents: agentiA, done: fatti, total: 12, active: conPiano ? fatti : -1, busy: false },
  'lungo-b': { items: pianoDi(40, 3), done: 3, total: 40, active: 3, busy: false },
});
const consumiLunghi = data([
  card({ id: 'posta-a', name: 'Chi da il lavoro', busy: false, done: true }),
  card({ id: 'lungo-b', name: 'Un piano lungo' }),
]);
await ctx(consumiLunghi);
await tasks(quadroLungo(4));
await page.waitForTimeout(400);
// Puo' essere ancora aperta dalla prova di sopra: il suo Esc arriva quando la scheda
// che aveva il fuoco e' gia' stata rifatta (e' arrivato un aiutante), e non chiude.
if (await page.evaluate(() => document.querySelector('.of-sheet').hidden)) await page.locator('.of-kanban').click();
await page.waitForTimeout(300);
// Scorso a meta': in cima al foglio, il quarto passo del piano lungo.
const primaDi = await page.evaluate(() => {
  const b = document.querySelector('.of-sheet-body');
  const lungo = [...b.querySelectorAll('.of-sheet-who')].find((s) => s.firstChild.textContent === 'Un piano lungo');
  window.__letta = lungo.querySelectorAll('.tk-row')[3];
  b.scrollTop += window.__letta.getBoundingClientRect().top - b.getBoundingClientRect().top - 20;
  window.__albero = [...b.querySelectorAll('.of-tree *')];
  return { scorso: b.scrollTop, nodi: window.__albero.length };
});
t(primaDi.scorso > 100 && primaDi.nodi > 20, 'il foglio della prova non scorre, o non ha l’albero: ' + JSON.stringify(primaDi));
// Claude va avanti di un passo, poi i consumi e lo stesso quadro, come arrivano davvero.
await tasks(quadroLungo(5));
await page.waitForTimeout(200);
await ctx(consumiLunghi);
await page.waitForTimeout(200);
await tasks(quadroLungo(5));
await page.waitForTimeout(300);
const dopoDi = await page.evaluate(() => {
  const b = document.querySelector('.of-sheet-body');
  const ora = [...b.querySelectorAll('.of-tree *')];
  return { scorso: b.scrollTop, stessi: ora.length === window.__albero.length && ora.every((n, i) => n === window.__albero[i]) };
});
t(Math.abs(dopoDi.scorso - primaDi.scorso) <= 1, 'la bacheca scorsa torna su quando Claude va avanti di un passo: ' + primaDi.scorso + ' → ' + dopoDi.scorso);
t(dopoDi.stessi, '«chi lavora per chi» si rifa’ da zero a ogni giro anche se non e’ cambiato niente');
/** Dove sta la riga che si legge, sotto la cima del foglio. */
const letta = () =>
  page.evaluate(() => window.__letta.getBoundingClientRect().top - document.querySelector('.of-sheet-body').getBoundingClientRect().top);
for (const [conPiano, cosa] of [[false, 'se ne va'], [true, 'torna']]) {
  const y0 = await letta();
  await tasks(quadroLungo(5, conPiano));
  await page.waitForTimeout(300);
  const y1 = await letta();
  t(Math.abs(y1 - y0) <= 1, `quando sopra una sezione ${cosa}, la riga che si legge si sposta: ${y0} → ${y1}`);
}
// A foglio non scorso: in cima c'e' il piano lungo, e sopra gli torna l'altro.
await tasks(quadroLungo(5, false));
await page.waitForTimeout(300);
await page.evaluate(() => {
  const b = document.querySelector('.of-sheet-body');
  b.scrollTop = 0;
  window.__letta = b.firstChild;
});
const inCima = await letta();
await tasks(quadroLungo(5));
await page.waitForTimeout(300);
const spinta = await letta();
t(Math.abs(spinta - inCima) <= 1, 'a foglio non scorso, la sezione che compare in cima spinge giu’ quella che si legge: ' + inCima + ' → ' + spinta);
await page.locator('.of-sheet-x').click();
await page.waitForTimeout(200);
// Com'era prima, per chi viene dopo.
await ctx(data([card({ id: 'posta-a', name: 'Chi da il lavoro', busy: false, done: true })]));
await tasks({ 'posta-a': turnoA(agentiA) });

// ---- e con le animazioni ridotte le buste non restano appese ----
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.evaluate(() => (window.__buste = []));
await tasks({
  'posta-a': archivio({ busy: false, agents: [], mail: [lettera('sm9', null, null, { out: true, toName: 'fuori' })] }),
});
await page.waitForTimeout(250);
t((await partite('lettera')).length === 1, 'con le animazioni ridotte la busta non parte nemmeno');
t(!(await page.locator('.of-mail.lettera').count()), 'con le animazioni ridotte la busta del messaggio resta appesa');
// E quelle dell'esito di chi sta uscendo adesso: nemmeno quelle restano in aria.
t(
  await aspetta(async () => (await page.locator('.of-staff').count()) === 0, 40000),
  'chi ha finito non se n’e’ andato, con le animazioni ridotte'
);
await page.waitForTimeout(300);
t(!(await page.locator('.of-mail').count()), 'con le animazioni ridotte delle buste restano appese: ' + (await page.locator('.of-mail').count()));
await page.emulateMedia({ reducedMotion: null });

// ---- la scheda nascosta ----
//
// L'utente lavora altrove, e intanto conversazioni e aiutanti arrivano e se ne
// vanno. Al ritorno la stanza e' quella di adesso: chi se n'e' andato non c'e', chi
// e' arrivato e' gia' al suo posto. Prima arrivi e partenze si accodavano coi timer
// rallentati della scheda nascosta, e al ritorno sfilavano tutti insieme.
await ctx(data([card({ id: 'vis-a', name: 'Prima di andare', busy: true })]));
await tasks({});
await fermi();
const nascondi = (si) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, si);
await nascondi(true);
await ctx(data([card({ id: 'vis-b', name: 'Arrivata di nascosto', busy: true }), card({ id: 'vis-c', name: 'Anche questa', busy: true })]));
await tasks({ 'vis-b': { items: [], agents: [A('vh1', 'Aiuto arrivato di nascosto', 'in_progress')], done: 0, total: 0, active: -1, busy: true } });
await page.waitForTimeout(3000);
await nascondi(false);
const sfilata = [];
for (let i = 0; i < 6; i++) {
  sfilata.push(
    await page.evaluate(() => ({
      porta: document.querySelectorAll('.of-guy.soglia, .of-guy.in-arrivo, .of-guy.via').length,
      gesti: [...document.querySelectorAll('.of-guy[data-gesto]')].map((g) => g.dataset.gesto).join(','),
      capi: [...document.querySelectorAll('.of-guy:not(.of-staff):not(.via)')].map((g) => (g.getAttribute('aria-label') || '').split(' ')[0]).sort().join(','),
      aiutanti: document.querySelectorAll('.of-staff:not(.via)').length,
    }))
  );
  await page.waitForTimeout(200);
}
t(
  sfilata.every((x) => !x.porta && !/stacca|appende/.test(x.gesti)),
  'tornati sulla scheda, c’e’ chi sfila dalla porta per cose successe mentre era nascosta: ' + JSON.stringify(sfilata)
);
t(
  sfilata.every((x) => x.capi === 'Anche,Arrivata' && x.aiutanti === 1),
  'tornati sulla scheda, la gente non e’ quella di adesso: ' + JSON.stringify(sfilata[0])
);
await ctx(data([]));
await tasks({});
await fermi();

// ---- la scheda che si stringe ----
//
// Aprire la barra laterale di VS Code stringe la scheda. La stanza non si rifa':
// si rimpicciolisce tutta intera, e i mobili, le scrivanie e la gente restano dove
// sono nella pianta — nessuno si alza, nessuno cammina. E una persona si clicca
// ancora, col mouse vero, dove la si vede.
await ctx(data([0, 1, 2].map((i) => card({ id: 'riv-' + i, name: 'Stretta ' + i, busy: true }))));
await tasks({ 'riv-0': { items: [], agents: [A('rv1', 'Aiuto che non si alza', 'in_progress')], done: 0, total: 0, active: -1, busy: true } });
await fermi();
for (let i = 0; i < 60 && (await page.locator('.of-staff:not(.via)').count()) < 1; i++) await page.waitForTimeout(500);
await page.waitForTimeout(12000);
const alPosto = () =>
  page.evaluate(() => {
    const R = window.ROOM;
    const posti = [...R.DESKS.map((_, i) => R.posto(i)), ...R.SGABELLI].map((c) => [c.x + 8, c.y + 24]);
    return [...document.querySelectorAll('.of-guy:not(.via)')].filter((g) => {
      // Dove si vede adesso, non dove sta andando: una figura che scivola al posto nuovo e' una che trasloca.
      const cs = getComputedStyle(g);
      const x = parseFloat(cs.left) + 8;
      const y = parseFloat(cs.top) + 24;
      return !posti.some(([px, py]) => Math.hypot(px - x, py - y) <= 2);
    }).map((g) => g.getAttribute('aria-label') || g.title);
  });
/** Le voci che cambiano fra due elenchi (separati da ' | ' o da spazi): per dire chi si e' mosso, non tutto l'elenco. */
const diversi = (x, y) => {
  const sep = x.includes(' | ') ? ' | ' : ' ';
  const b = new Set(y.split(sep));
  const a = new Set(x.split(sep));
  return [...x.split(sep).filter((v) => !b.has(v)), '→', ...y.split(sep).filter((v) => !a.has(v))].join(' ').slice(0, 400);
};
/** Dove stanno nella pianta i mobili, le scrivanie e la gente: in pixel di stanza, che la scala non tocca. */
const fermoImmagine = () =>
  page.evaluate(() => {
    const R = window.ROOM;
    const dove = (n) => n.style.left + ',' + n.style.top;
    return {
      stanza: R.W + 'x' + R.H,
      scrivanie: JSON.stringify(R.DESKS),
      mobili: [...document.querySelectorAll('.of-stage .of-desk, .of-stage .of-prop, .of-stage .of-wall')].map(dove).join(' '),
      gente: [...document.querySelectorAll('.of-guy:not(.via)')].map((g) => (g.getAttribute('aria-label') || g.title).split(' — ')[0] + '@' + dove(g)).sort().join(' | '),
    };
  });
const primaStretta = await alPosto();
const immagine = await fermoImmagine();
t(!primaStretta.length, 'prima di stringere la scheda c’e’ chi non e’ al suo posto: ' + primaStretta.join(' | '));
const stretti = [];
for (const w of [1200, 1500]) {
  await page.setViewportSize({ width: w, height: 940 });
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(250);
    stretti.push(...(await alPosto()).map((n) => w + ': ' + n));
    const cammina = await page.locator('.of-guy.fuori:not(.via)').count();
    if (cammina) stretti.push(w + ': ' + cammina + ' in cammino');
  }
  const ora = await fermoImmagine();
  for (const k of Object.keys(immagine)) if (ora[k] !== immagine[k]) stretti.push(w + ': ' + k + ' spostati (' + diversi(immagine[k], ora[k]) + ')');
}
t(!stretti.length, 'stringendo e riallargando la scheda la gente si alza e trasloca: ' + [...new Set(stretti)].join(' | '));
// E dopo, il clic vero — il mouse dove la persona si vede — apre ancora la sua scheda.
await page.setViewportSize({ width: 1200, height: 940 });
await page.waitForTimeout(300);
const bersaglio = await page.evaluate(() => {
  const n = [...document.querySelectorAll('.of-guy:not(.of-staff):not(.via)')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Stretta 1 '));
  const r = n && n.querySelector('.of-body').getBoundingClientRect();
  return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
t(bersaglio, 'nella stanza stretta non trovo «Stretta 1» da cliccare');
if (bersaglio) {
  await page.mouse.click(bersaglio.x, bersaglio.y);
  await page.waitForTimeout(200);
  const s = await page.evaluate(() => ({ aperta: !document.querySelector('.of-scheda').hidden, nome: document.querySelector('.of-scheda-nome').textContent }));
  t(s.aperta && /Stretta 1/.test(s.nome), 'nella scheda stretta un clic su una persona non apre la sua scheda: ' + JSON.stringify(s));
  await page.keyboard.press('Escape');
}
await page.setViewportSize({ width: 1500, height: 940 });
await page.waitForTimeout(200);
await ctx(data([]));
await tasks({});
await fermi();

// ---- le tazze ----
//
// Quattro, e sono quelle: girano fra la rastrelliera, la mano di chi le porta,
// la scrivania di chi se l'e' riportata indietro e il lavandino dove restano
// sporche, ma sono sempre quattro. E' l'unica cosa che rende il bar un posto
// invece che un'animazione — quando finiscono, la rastrelliera e' vuota davvero,
// e chi vuole un caffe' lava quelle del lavandino o torna a mani vuote. In mano se
// ne possono avere piu' d'una (chi le sta lavando): quante, lo dice `data-n`. E
// chi sta allungando la mano alla rastrelliera (`data-gesto="prende"`) ne ha una
// in viaggio: dallo scaffale e' gia' sparita, in mano non ce l'ha ancora.
//
// Il conto e' anche l'unico modo in cui questa scena si rompe in silenzio: una
// tazza persa non si vede finche' non sono finite tutte, e a quel punto e'
// finito il caffe' in un ufficio dove nessuno ha bevuto niente. Qui si guarda
// alla fine di tutto, quando la stanza ha gia' avuto un minuto per girare.
const contaTazze = (p) =>
  p.evaluate(() => ({
    scaffale: document.querySelectorAll('.of-tazze:not(.of-sporche) .of-tazza').length,
    lavandino: document.querySelectorAll('.of-sporche .of-tazza').length,
    mano: [...document.querySelectorAll('.of-tazza.addosso')].reduce((n, e) => n + (Number(e.dataset.n) || 1), 0),
    scrivania: document.querySelectorAll('.of-tazza.piena').length,
    viaggio: document.querySelectorAll('.of-guy[data-gesto="prende"]').length,
  }));
const somma = (c) => c.scaffale + c.lavandino + c.mano + c.scrivania + c.viaggio;
const tazze = await contaTazze(page);
t(somma(tazze) === 4, 'le tazze non sono piu\' quattro: ' + JSON.stringify(tazze));

// Nessuno ha una tazza sua. Era un accessorio, disegnato in mano a chi entrava, e
// nel 3D diventava una tazza vera da posare sulla scrivania: una tazza fuori dal
// conto, che non finiva mai nel lavandino.
const sue = await page.evaluate(() =>
  Array.from({ length: 300 }, (_, i) => 'seme ' + i + '#' + (i % 8)).filter((s) => window.NPC.traits(s).accessorio === 'tazza')
);
t(!sue.length, 'c’e’ ancora chi ha una tazza sua: ' + sue.slice(0, 3).join(', '));

// E un'ora d'ufficio, a orologio finto su una pagina sua. A ogni campione le tazze
// sono quattro; nessuno lava finche' sulla rastrelliera ce n'e' una pulita, nessuno
// fa il broncio finche' nel lavandino ce n'e' una da lavare, e chi le ha lavate
// dopo si fa il caffe'. Se in un'ora il caso non capita da solo lo si prepara:
// Math.random fermo a 0.65 vuol dire che chi arriva con la sua la lascia nel
// lavandino (>= 0.6) e ne vuole un'altra (< 0.75), e in pochi giri la
// rastrelliera e' vuota.
const ora = await browser.newPage({ viewport: { width: 1500, height: 940 } });
const erroriOra = [];
ora.on('pageerror', (e) => erroriOra.push(String(e)));
await ora.clock.install({ time: new Date('2026-10-14T09:00:00') });
// Fermo: senza, l'orologio finto corre anche col tempo vero.
await ora.clock.pauseAt(new Date('2026-10-14T09:00:01'));
await ora.addInitScript(() => {
  window.__bar = [];
  addEventListener('DOMContentLoaded', () =>
    new MutationObserver((ms) => {
      for (const m of ms) {
        const g = m.target.dataset.gesto;
        if (!g || g === m.oldValue || !m.target.classList.contains('of-guy')) continue;
        window.__bar.push({
          g,
          chi: m.target.querySelector('.of-body')?.dataset.seme,
          r: document.querySelectorAll('.of-tazze:not(.of-sporche) .of-tazza').length,
          s: document.querySelectorAll('.of-sporche .of-tazza').length,
        });
      }
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-gesto'] })
  );
});
await ora.goto(url + '?office');
await ora.clock.runFor(3000);
const fuoriConto = [];
const gira = async (secondi) => {
  for (let i = 0; i < secondi / 2; i++) {
    await ora.clock.runFor(2000);
    const c = await contaTazze(ora);
    if (somma(c) !== 4 && fuoriConto.length < 3) fuoriConto.push(c);
  }
};
await gira(3600);
const preparato = !(await ora.evaluate(() => window.__bar.some((e) => e.g === 'lava')));
if (preparato) {
  await ora.evaluate(() => (Math.random = () => 0.65));
  await gira(900);
}
const bar = await ora.evaluate(() => window.__bar);
await ora.close();
t(!fuoriConto.length, 'in un’ora d’ufficio le tazze non sono sempre quattro: ' + JSON.stringify(fuoriConto));
t(!erroriOra.length, 'nell’ora d’ufficio la pagina ha protestato: ' + erroriOra.join(' | '));
// E il bancone: chi passa dietro per primo fa il caffe' anche a chi si siede davanti,
// e glielo consegna dall'altra parte (`serve`). In un'ora qualcuno ordina di sicuro.
t(bar.some((e) => e.g === 'serve'), 'in un’ora d’ufficio nessun barista ha servito un caffe’ al bancone');
const lavate = bar.filter((e) => e.g === 'lava');
t(lavate.length, 'nessuno ha lavato le tazze, nemmeno col caso preparato');
t(!lavate.some((e) => e.r > 0), 'qualcuno lava una tazza mentre sulla rastrelliera ce n’e’ una pulita');
t(!bar.some((e) => e.g === 'broncio' && e.s > 0), 'qualcuno fa il broncio con le tazze sporche nel lavandino');
// Chi ha lavato si fa il caffe': le posa sulla rastrelliera, ne prende una e la
// mette sotto la macchina. I gesti di ognuno in fila, coi lavaggi di fila contati
// una volta; quello rimasto a meta' quando l'ora e' finita vale. (In due al
// lavandino l'ultima la prende uno solo, e l'altro torna senza: per questo si
// guarda chi le ha posate, non chi ha strofinato.)
const file = [...new Set(lavate.map((e) => e.chi))].map((chi) => bar.filter((e) => e.chi === chi).map((e) => e.g).join(' ').replace(/lava( lava)*/g, 'lava') + ' fine');
t(
  file.some((f) => f.includes('lava posa prende caffe')) && !file.some((f) => /lava posa (?!prende caffe|(prende )?fine)/.test(f)),
  'chi ha lavato le tazze non si e’ fatto il caffe’' + (preparato ? ' (caso preparato)' : '') + ': ' + file.join(' | ').slice(0, 300)
);

// ---- la scheda dentro lo schermo ----
//
// Chi sta nell'ultima fila di scrivanie ha sotto solo il muro, e la scheda che si
// apriva sotto la pedina usciva dal bordo di sotto, tagliata a meta'. Adesso, se
// sotto non ci sta, si apre sopra. Si porta un impiegato in fondo alla stanza a
// mano — la stanza lo manderebbe dove vuole lei — e lo si clicca.
await ctx(data([card({ id: 'giu-a', name: 'In fondo', busy: true })]));
await tasks({
  'giu-a': {
    items: [],
    agents: [A('g1', 'Cerca in fondo', 'in_progress', { type: 'Explore', doing: 'Read fondo.ts', brief: 'Un compito lungo abbastanza da andare a capo nella scheda, almeno una volta o due' })],
    done: 0,
    total: 0,
    active: -1,
    busy: true,
  },
});
await fermi();
const fondo = await page.evaluate(() => {
  const b = document.querySelector('.of-staff:not(.via)');
  if (!b) return null;
  b.style.transition = 'none';
  b.style.top = window.ROOM.H - 34 + 'px';
  void b.offsetHeight;
  b.click();
  const s = document.querySelector('.of-scheda');
  const r = s.getBoundingClientRect();
  const o = document.querySelector('.office').getBoundingClientRect();
  const p = b.getBoundingClientRect();
  return { aperta: !s.hidden, sotto: Math.round(r.bottom - o.bottom), sopra: Math.round(r.top - o.top), sopraLui: r.bottom <= p.top + 1 };
});
t(!!fondo, 'per la prova della scheda in fondo non e’ entrato nessun impiegato');
if (fondo) {
  t(fondo.aperta, 'cliccando l’impiegato in fondo la scheda non si apre');
  t(fondo.sotto <= -8 && fondo.sopra >= 8, 'la scheda di chi sta in fondo esce dallo schermo: ' + JSON.stringify(fondo));
  t(fondo.sopraLui, 'la scheda di chi sta in fondo non si e’ aperta sopra di lui: ' + JSON.stringify(fondo));
}
await page.keyboard.press('Escape');
await page.waitForTimeout(150);

// E la nuvoletta di chi sta col naso contro il muro di sopra: sopra la testa non ci
// sta, e usciva dalla stanza tagliata dal bordo. Va sotto i piedi.
const muro = await page.evaluate(() => {
  document.querySelectorAll('.of-say').forEach((n) => n.remove());
  const g = document.querySelector('.of-crowd .of-guy:not(.via)');
  if (!g) return null;
  g.style.transition = 'none';
  g.style.top = '8px';
  const ms = window.ROOM.parla({ el: g }, 'Ciao dal muro di sopra');
  const s = g.querySelector('.of-say');
  if (!s) return { ms, nessuna: true };
  const r = s.getBoundingClientRect();
  const st = document.querySelector('.of-stage').getBoundingClientRect();
  return { ms, sotto: s.classList.contains('sotto'), dentro: r.top >= st.top - 0.5 };
});
t(!!muro && !muro.nessuna, 'contro il muro di sopra nessuno riesce a parlare: ' + JSON.stringify(muro));
if (muro && !muro.nessuna) {
  t(muro.sotto && muro.dentro, 'la nuvoletta di chi sta contro il muro di sopra esce dalla stanza: ' + JSON.stringify(muro));
}

// ---- tutto l'ufficio si usa ----
//
// I due piani si riempiono insieme; chi lavora ogni tanto si alza, va da qualche
// parte e torna al SUO posto; una squadra lanciata insieme fa il kickoff in sala
// riunioni prima di sedersi; il ping-pong si gioca in due; chi rivede il lavoro sta
// al tavolo tondo; chi scrive il piano va alla lavagna. Il ritmo vero e' di minuti:
// qui lo si accelera (ROOM.RITMO), e `prossima` sceglie la capatina.
await tasks({});
await ctx(data([]));
await fermi();
/** I piedi di ognuno, per nome: [x, y, fuori]. */
const piediDi = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.of-crowd .of-guy:not(.via)')].map((p) => [
        p.getAttribute('aria-label') || p.title,
        [parseFloat(p.style.left) + 8, parseFloat(p.style.top) + 24, p.classList.contains('fuori'), p.dataset.gesto || ''],
      ])
    )
  );
const presso = (p, q, r = 3) => !!p && !!q && Math.hypot(p[0] - q[0], p[1] - q[1]) <= r;
const RIU = await page.evaluate(() => ({ riunione: ROOM.RIUNIONE, coppie: ROOM.COPPIE, sopra: ROOM.SOPPALCO.y0, W: ROOM.W, H: ROOM.H, D: ROOM.DESTINAZIONI }));

await page.evaluate(() => Object.assign(ROOM.RITMO, { prima: [3000, 4000], ogni: [3e5, 3e5], prossima: 'finestra' }));
await ctx(data([card({ id: 'u0', name: 'Capo di sotto', busy: true }), card({ id: 'u1', name: 'Capo di sopra', busy: true })]));
await fermi();
const accese = await page.evaluate(() => [...document.querySelectorAll('.of-mon')].map((m, i) => (m.classList.contains('on') ? i : -1)).filter((i) => i >= 0));
t(accese.some((i) => i < DI_SOTTO) && accese.some((i) => i >= DI_SOTTO), 'con due conversazioni non si usano tutti e due i piani: ' + accese.join(', '));

// Chi lavora si alza (stavolta alla vetrata, quindi su per la scala) e torna al suo posto.
const casaDi = await page.evaluate((idx) => idx.map((i) => [ROOM.posto(i).x + 8, ROOM.posto(i).y + 24]), accese);
const alzati = new Set();
const sopraVisti = new Set();
let tornato = false;
let fuoriMuri = [];
// Si aspetta che si siano alzati e tornati tutti e due: dopo, fino al kickoff, restano seduti (`ogni`).
const tutti2 = () => alzati.size >= 2;
for (let k = 0; k < 260 && !(tornato && tutti2()); k++) {
  await page.waitForTimeout(400);
  const p = await piediDi();
  for (const [nome, q] of Object.entries(p)) {
    if (q[0] < 16 || q[1] < 16 || q[0] > RIU.W - 16 || q[1] > RIU.H - 16) fuoriMuri.push(nome + '@' + q.slice(0, 2).join(','));
    if (q[2]) alzati.add(nome);
    if (q[2] && q[1] < RIU.sopra) sopraVisti.add(nome);
  }
  tornato = alzati.size > 0 && [...alzati].every((n) => p[n] && !p[n][2] && casaDi.some((c) => presso(c, p[n], 1)));
}
t(alzati.size >= 1, 'chi lavora non si alza mai dalla scrivania');
t(tornato, 'chi lavora si e’ alzato e non e’ tornato al suo posto: ' + [...alzati].join(', '));
t(sopraVisti.size >= 1, 'chi va alla vetrata non sale la scala');
t(!fuoriMuri.length, 'qualcuno e’ uscito dai muri: ' + fuoriMuri.slice(0, 3).join(' '));

// La squadra: tre aiutanti lanciati insieme, il kickoff al tavolo tondo col capo, poi alle scrivanie.
await page.evaluate(() => Object.assign(ROOM.RITMO, { prima: [1500, 2500], prossima: 'pingpong' }));
const oraSquadra = Date.now();
await tasks({
  u0: {
    items: [],
    agents: [1, 2, 3].map((n) => A('k' + n, 'Pezzo ' + n, 'in_progress', { since: oraSquadra })),
    done: 0,
    total: 0,
    active: -1,
    busy: true,
  },
});
let maxAlTavolo = 0;
let capoAlTavolo = false;
for (let k = 0; k < 120 && maxAlTavolo < 4; k++) {
  await page.waitForTimeout(400);
  const p = await piediDi();
  const qui = Object.values(p).filter((q) => RIU.riunione.some((r) => presso(r, q)));
  maxAlTavolo = Math.max(maxAlTavolo, qui.length);
  if (Object.values(p).some((q) => presso(q, RIU.riunione[0]))) capoAlTavolo = true;
}
t(maxAlTavolo >= 4, 'il kickoff della squadra non si fa in sala riunioni: al tavolo al massimo ' + maxAlTavolo + ' (servono i tre e il capo)');
t(capoAlTavolo, 'al kickoff il capo non sale al suo posto al tavolo');
// (Ognuno visto seduto almeno una volta: subito dopo puo' gia' essere in pausa, il ritmo e' accelerato.)
const seduti3 = new Set();
for (let i = 0; i < 100 && seduti3.size < 3; i++) {
  await page.waitForTimeout(400);
  const banchi3 = await staffAlBanco();
  const nomi3 = await page.evaluate(() => [...document.querySelectorAll('.of-staff')].map((n) => n.title));
  banchi3.forEach((b, i) => b >= 0 && seduti3.add(nomi3[i]));
}
t(seduti3.size === 3, 'dopo il kickoff la squadra non va alle scrivanie: ' + [...seduti3].join(', '));

// Il ping-pong: due che lavorano si prendono una pausa insieme, ognuno a una testa del tavolo.
let partita = false;
for (let k = 0; k < 150 && !partita; k++) {
  await page.waitForTimeout(400);
  const p = Object.values(await piediDi()).filter((q) => q[3] === 'pingpong');
  const palla = await page.locator('.of-pallina').count();
  partita = p.length === 2 && palla === 1 && RIU.coppie.pingpong.every((c) => p.some((q) => presso(c, q)));
}
t(partita, 'nessuno gioca a ping-pong in due nella sala giochi');

// La revisione: chi rivede il lavoro sta al tavolo tondo, non a una scrivania.
await page.evaluate(() => Object.assign(ROOM.RITMO, { prima: [45000, 90000], ogni: [70000, 140000], prossima: '' }));
await tasks({
  u0: {
    items: [],
    agents: [...[1, 2, 3].map((n) => A('k' + n, 'Pezzo ' + n, 'in_progress', { since: oraSquadra })), A('r1', 'Review the diff', 'in_progress', { type: 'code-reviewer', since: Date.now() })],
    done: 0,
    total: 0,
    active: -1,
    busy: true,
  },
});
let revisore = false;
for (let k = 0; k < 120 && !revisore; k++) {
  await page.waitForTimeout(400);
  revisore = await page.evaluate((r) => {
    const s = [...document.querySelectorAll('.of-staff:not(.via)')].find((n) => /Review/.test(n.title));
    return !!s && !s.classList.contains('fuori') && Math.hypot(parseFloat(s.style.left) + 8 - r[0], parseFloat(s.style.top) + 24 - r[1]) <= 2;
  }, RIU.riunione[1]);
}
t(revisore, 'chi rivede il lavoro non sta al tavolo della sala riunioni');

// Il piano: chi lo scrive va alla lavagna.
let lavagna = false;
for (let k = 0; k < 120 && !lavagna; k++) {
  if (k % 5 === 0) await tasks({ u1: { items: [], agents: [], done: 0, total: 0, active: -1, busy: true, lastTool: 'ExitPlanMode' } });
  await page.waitForTimeout(400);
  lavagna = Object.values(await piediDi()).some((q) => presso(q, RIU.D.lavagna) && q[3] === 'bacheca');
}
t(lavagna, 'chi scrive il piano non va alla lavagna');
await tasks({});
await ctx(data([]));
await fermi();

// ---- le pelli ----
//
// Tre stanze sulla stessa pianta: cambiare pelle e' un attributo sul palco, e i nodi
// restano quelli — nessun mobile si rimonta, nessuno rientra dalla porta. I mobili
// ricolorati devono arrivare davvero (un foglio mancante lascia rettangoli vuoti, e
// lo direbbe `requestfailed`), la vetrata e' il muro di sopra e solo quello, la
// scelta parte verso l'estensione per essere ricordata, e quella che arriva dalle
// preferenze — un'altra finestra, un reload — la stanza la indossa da sola.
const bottone = await page.evaluate(() => {
  const b = document.querySelector('.of-bar .of-pelle');
  document.querySelectorAll('.of-wall, .of-prop').forEach((n) => (n.__marca = 1));
  return { esiste: !!b, prima: !!b && b.nextElementSibling === document.querySelector('.of-uso') };
});
t(bottone.esiste, 'nella fascia non c’e’ il bottone delle pelli');
t(bottone.prima, 'il bottone delle pelli non sta subito prima dei consumi');
// Mentre Claude lavora, perche' Esc sul menu non deve fermare anche lui.
await post({ k: 'busy', value: true });
await page.waitForTimeout(60);
await page.locator('.of-pelle').click();
await page.waitForTimeout(150);
const menuPelli = await page.evaluate(() => {
  const m = document.querySelector('.of-pelli');
  const r = m.getBoundingClientRect();
  return {
    aperto: !m.hidden,
    voci: [...m.querySelectorAll('button')].map((b) => b.dataset.pelle + ':' + b.getAttribute('aria-checked')).join(' '),
    nomi: [...m.querySelectorAll('.of-pelle-nome')].map((n) => n.textContent).join(' / '),
    dentro: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
  };
});
t(menuPelli.aperto, 'il bottone delle pelli non apre il menu');
t(menuPelli.voci === 'classico:true notte:false bali:false inverno:false sakura:false nuvole:false fondale:false orbita:false', 'il menu delle pelli non dice quale e’ scelta: ' + menuPelli.voci);
t(menuPelli.nomi === 'Classic / Miami nights / Bali / Winter lodge / Kyoto spring / Airship / Coral reef / Orbital station', 'il menu delle pelli non ha i nomi giusti: ' + menuPelli.nomi);
t(menuPelli.dentro, 'il menu delle pelli esce dallo schermo');
const giaMandati = await page.evaluate(() => (window.__sent || []).length);
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
const escPelli = await page.evaluate(
  (n) => ({
    chiuso: document.querySelector('.of-pelli').hidden,
    fermato: (window.__sent || []).slice(n).some((m) => m.cmd === 'interrupt'),
  }),
  giaMandati
);
t(escPelli.chiuso, 'Esc non chiude il menu delle pelli');
t(!escPelli.fermato, 'Esc sul menu delle pelli ha fermato anche Claude');
await post({ k: 'busy', value: false });

const veste = async (nome) => {
  await page.locator('.of-pelle').click();
  await page.waitForTimeout(100);
  await page.locator(`.of-pelli button[data-pelle="${nome}"]`).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(root, 'dist', 'preview-office-' + nome + '.png') });
  return page.evaluate(() => {
    const visibili = (sel) => [...document.querySelectorAll(sel)].filter((n) => getComputedStyle(n).display !== 'none').length;
    const nord = [...document.querySelectorAll('.of-wall.nord')];
    return {
      skin: document.querySelector('.of-stage').dataset.skin || 'classico',
      luci: visibili('.of-luce'),
      tappeto: visibili('.of-tappeto'),
      nord: nord.length,
      vetrata: nord.length > 0 && nord.every((n) => /data:image\/svg/.test(getComputedStyle(n).backgroundImage)),
      foglio: getComputedStyle(document.querySelector('.of-prop')).backgroundImage,
      stessi: [...document.querySelectorAll('.of-wall, .of-prop')].every((n) => n.__marca === 1),
      chiuso: document.querySelector('.of-pelli').hidden,
      mandata: (window.__sent || [])
        .filter((m) => m.cmd === 'setPrefs' && m.value && m.value.skin)
        .map((m) => m.value.skin)
        .at(-1),
    };
  });
};
const notte = await veste('notte');
t(notte.skin === 'notte', 'scelta «Miami di notte», la stanza non la indossa: ' + notte.skin);
t(notte.luci === DESKS && notte.tappeto === 0, 'di notte mancano le luci sotto le scrivanie (o c’e’ il tappeto): ' + JSON.stringify(notte));
// Un pezzo solo: la vetrata in fondo al soppalco non ha piu' la porta in mezzo.
t(notte.nord === 1 && notte.vetrata, 'di notte il muro di sopra non e’ la vetrata con la citta’: ' + JSON.stringify(notte));
t(/sv-room-notte\.png/.test(notte.foglio), 'di notte i mobili non sono quelli ricolorati: ' + notte.foglio);
t(notte.stessi, 'cambiando pelle la stanza si e’ rimontata');
t(notte.chiuso, 'scelta la pelle, il menu resta aperto');
t(notte.mandata === 'notte', 'la pelle scelta non parte verso l’estensione: ' + notte.mandata);
const bali = await veste('bali');
// Due tappeti: uno sotto le scrivanie di sotto, uno sotto l'open space del soppalco.
t(bali.skin === 'bali' && bali.tappeto === 2 && bali.luci === 0, 'a Bali manca il tappeto (o restano le luci): ' + JSON.stringify(bali));
t(bali.vetrata, 'a Bali il muro di sopra non e’ la vetrata sul mare');
t(/sv-room-bali\.png/.test(bali.foglio), 'a Bali i mobili non sono quelli ricolorati: ' + bali.foglio);
t(bali.stessi, 'passando a Bali la stanza si e’ rimontata');
t(bali.mandata === 'bali', 'la pelle Bali non parte verso l’estensione: ' + bali.mandata);
await post({ k: 'prefs', value: { skin: 'classico' } });
await page.waitForTimeout(150);
const legno = await page.evaluate(() => ({
  skin: document.querySelector('.of-stage').dataset.skin || 'classico',
  luci: [...document.querySelectorAll('.of-luce, .of-tappeto')].filter((n) => getComputedStyle(n).display !== 'none').length,
  foglio: getComputedStyle(document.querySelector('.of-prop')).backgroundImage,
}));
t(
  legno.skin === 'classico' && legno.luci === 0 && /sv-room\.png/.test(legno.foglio),
  'le preferenze non riportano la stanza di legno: ' + JSON.stringify(legno)
);

t(!errors.length, 'la pagina ha protestato: ' + errors.join(' | '));

await page.screenshot({ path: path.join(root, 'dist', 'preview-office-full.png') });
await browser.close();

if (fails.length) {
  console.error('office-check FAIL\n - ' + fails.join('\n - '));
  process.exit(1);
}
console.log(
  'office-check ok — il bottone, la pianta, la gente, i posti a sedere, la posta, gli impiegati, chi porta il passo, gli sgabelli coi portatili, la fascia in cima, la bacheca, chi lavora per chi, l’aura del capo, le chiacchiere a due, le buste del lavoro, il rimpallo, l’archivio, le tazze, la scheda in fondo, tutto l’ufficio che si usa (i due piani, le capatine, il kickoff, il ping-pong, la revisione, la lavagna) e le pelli'
);

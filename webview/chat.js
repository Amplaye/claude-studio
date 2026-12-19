/* Claude Studio — chat.
   House rule: no innerHTML with data. Everything goes through textContent or nodes
   built by hand, same as in the context-bar. */
(() => {
  const vscode = acquireVsCodeApi();
  const $ = (id) => document.getElementById(id);
  const log = $('log');
  const input = $('input');
  const composer = $('composer');
  const sendBtn = $('send');
  const modeBox = $('mode');
  const SVG = 'http://www.w3.org/2000/svg';
  /** Every word you can read on this page goes through here. See i18n.js. */
  const t = (key, vars) => window.I18N.t(key, vars);

  /** La conversazione che questa faccia ha davanti: la dice il filo `sid`. */
  let mySid = '';
  /** L'ultimo quadro dei consumi arrivato, per ridipingere senza aspettarne un altro. */
  let lastCtx = null;

  // ---------- the conversation, a page at a time ----------
  // Declared up here because half the page reads them: see "pages of history" below.
  /** A page of history is being drawn: no entrances, no announcements, no scrolling per piece. */
  let bulk = false;
  /** Where `add` puts things while an older page is built off screen. */
  let sink = null;
  /** The empty screen, while it's up. */
  let emptyBox = null;
  /** Your last message on screen (or in the page being built): where recalled notes go. */
  let lastUser = null;

  // ---------- DOM helpers ----------
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  /**
   * Quanto contesto si e' mangiato questa conversazione.
   *
   * Il numero c'era gia' — nella colonna delle conversazioni — ma nell'ufficio
   * quella colonna e' spenta per scelta, e nella barra laterale sta sotto la
   * piega: per sapere a che punto eri dovevi andartelo a cercare. Qui sta nella
   * testata, accanto al nome, e non se ne va mai.
   */
  function paintTok() {
    const box = $('tok');
    if (!box) return;
    const card = lastCtx && mySid ? (lastCtx.cards || []).find((c) => c.id === mySid) : null;
    if (!card || card.pct == null) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const pct = Math.max(0, Math.min(100, card.pct));
    $('tokPct').textContent = pct + '%';
    // Lo stesso semaforo delle barre: il colore sta nel numero che cambia, non
    // nella parola accanto.
    $('tokPct').style.color = pct >= 80 ? 'var(--bad)' : pct >= 60 ? 'var(--warn)' : 'var(--ok)';
    $('tokN').textContent = card.tokens + (lastCtx.limit ? ' / ' + lastCtx.limit : '');
    box.title = t('top.tokens', { tokens: card.tokens, limit: lastCtx.limit || '', pct: pct });
  }

  // ---------- l'orologio della cache ----------
  //
  // La cache del prompt dura un'ora in abbonamento (5 minuti con una chiave API):
  // finche' e' calda il prossimo messaggio rilegge la conversazione per una frazione
  // del prezzo, scaduta la riscrive da capo. Qui si vede quanto manca, e il menu la
  // tiene calda piu' a lungo col mod keepwarm (mod/keepwarm), mandando /keepwarm in
  // silenzio: il controller lo gira al mod senza che entri nel discorso.

  /** L'ultimo quadro {k:'cache'} della conversazione: lo fonde il controller. */
  let cache = null;
  let ccTimer = 0;
  const TTL_MS = { '5m': 300000, '1h': 3600000 };
  const hhmm = (ms) => {
    const d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  };

  /** Lo stato dell'orologio adesso, o null se non si sa ancora niente. */
  function cacheNow(now) {
    if (!cache || !mySid) return null;
    const kw = cache.kw || null;
    const pc = (kw && kw.promptCache) || {};
    const ttl = TTL_MS[pc.ttl || cache.ttl] || TTL_MS['1h'];
    // Il motore non sposta expiresAt dopo un ping del mod: vale la piu' lontana delle tre.
    const exp = Math.max(cache.at ? cache.at + ttl : 0, pc.expiresAt || 0, (kw && kw.warmUntil) || 0);
    if (!exp) return null;
    const state = kw && kw.on ? 'kept' : now < exp ? 'warm' : 'cold';
    return { state, exp, size: fmtTokens(cache.tokens || pc.recacheTokens || 0), kw };
  }

  /** Perche' keepwarm si e' fermato, se non l'hai spento tu e non e' finito il tempo. */
  const ccStopped = (kw) => (kw && kw.stopped && kw.stopped !== 'off' && kw.stopped !== 'until' ? kw.stopped : '');

  function paintCache() {
    const b = $('cclock');
    if (!b) return;
    clearTimeout(ccTimer);
    const now = Date.now();
    const v = cacheNow(now);
    b.hidden = !v;
    if (!v) return closeCacheMenu(false);
    const min = Math.max(1, Math.ceil((v.exp - now) / 60000));
    // Due etichette, la lunga e la corta: quale si vede lo decide la larghezza (chat.css).
    const vars = { min, time: hhmm(v.state === 'kept' ? v.kw.until : v.exp), tokens: v.size };
    $('ccT').textContent = t('cache.' + v.state, vars);
    $('ccS').textContent = t('cache.' + v.state + '.short', vars);
    let tip = t('cache.' + v.state + '.tip', vars);
    // In largo la fredda dice anche quanto costa: nello stretto resta nel suggerimento.
    $('ccX').textContent = v.state === 'cold' ? t('cache.coldSize', { tokens: v.size }) : '';
    if (ccStopped(v.kw)) tip += ' ' + t('cache.st.stopped', { why: ccStopped(v.kw) });
    b.dataset.state = v.state;
    b.querySelector('use').setAttribute('href', '#ion-' + { kept: 'flame', warm: 'hourglass', cold: 'snow' }[v.state]);
    b.title = tip;
    b.setAttribute('aria-label', tip);
    // Fredda e spenta: accenderla pagherebbe la riscrittura intera, e il mod si spegnerebbe da solo.
    b.setAttribute('aria-disabled', String(v.state === 'cold'));
    if (v.state === 'cold') closeCacheMenu(false);
    else ccTimer = setTimeout(paintCache, 30000);
  }

  const ccMenu = $('ccMenu');
  /** Le righe di stato in cima al menu. */
  function cacheStatus(v) {
    const kw = v.kw;
    const out = [];
    if (v.state === 'kept') {
      out.push(t('cache.st.kept', { time: hhmm(kw.until) }));
      if (kw.nextPingAt) out.push(t('cache.st.next', { time: hhmm(kw.nextPingAt) }));
    } else out.push(t('cache.st.warm', { time: hhmm(v.exp), tokens: v.size }));
    if (kw && kw.lastPing) {
      out.push(t('cache.st.last', { time: hhmm(kw.lastPing.at), tokens: fmtTokens(kw.lastPing.cache_read_input_tokens || 0) }));
    }
    if (ccStopped(kw)) out.push(t('cache.st.stopped', { why: ccStopped(kw) }));
    return out;
  }

  function openCacheMenu() {
    const btn = $('cclock');
    const v = cacheNow(Date.now());
    if (!v || v.state === 'cold') return;
    ccMenu.replaceChildren();
    ccMenu.setAttribute('aria-label', t('cache.menu'));
    for (const line of cacheStatus(v)) ccMenu.append(el('p', 'cc-st', line));
    const item = (label, fn, cls) => {
      const it = el('button', 'sel-opt' + (cls ? ' ' + cls : ''));
      it.type = 'button';
      it.setAttribute('role', 'menuitem');
      it.append(el('span', 'opt-label', label));
      it.addEventListener('click', fn);
      ccMenu.append(it);
    };
    for (const h of [1, 2, 4, 8]) item(t('cache.for', { n: h }), () => keepwarm(h + 'h'));
    item(t('cache.custom'), customCache);
    if (v.kw && v.kw.on) item(t('cache.off'), () => keepwarm('off'), 'cc-off');
    ccMenu.hidden = false;
    // Sotto il bottone, ma dentro la testata: nello stretto si sposta a sinistra.
    const room = btn.parentElement.clientWidth - ccMenu.offsetWidth - 8;
    ccMenu.style.setProperty('left', Math.max(8, Math.min(btn.offsetLeft, room)) + 'px');
    btn.setAttribute('aria-expanded', 'true');
    ccMenu.querySelector('[role=menuitem]').focus();
  }

  function closeCacheMenu(focus) {
    if (!ccMenu || ccMenu.hidden) return;
    ccMenu.hidden = true;
    $('cclock').setAttribute('aria-expanded', 'false');
    if (focus) $('cclock').focus();
  }

  /** In silenzio: e' il controller a girarlo al mod, nel discorso non entra. */
  function keepwarm(arg) {
    vscode.postMessage({ cmd: 'send', text: '/keepwarm ' + arg });
    closeCacheMenu(true);
  }

  /** «Personalizza…» diventa un campo: 90m, 3h, 1.5h (le stesse durate che legge il mod). */
  function customCache(e) {
    const f = el('input', 'cc-in');
    f.type = 'text';
    f.placeholder = t('cache.customPh');
    f.setAttribute('aria-label', t('cache.customLabel'));
    e.currentTarget.replaceWith(f);
    f.focus();
    f.addEventListener('keydown', (k) => {
      if (k.key !== 'Enter') return;
      k.preventDefault();
      const d = f.value.trim().toLowerCase().replace(/\s+/g, '');
      if (/^\d+(\.\d+)?(m|min|h)?$/.test(d) && parseFloat(d) > 0) keepwarm(d);
      else f.classList.add('bad');
    });
  }

  $('cclock').addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.currentTarget.getAttribute('aria-disabled') === 'true') return;
    if (ccMenu.hidden) openCacheMenu();
    else closeCacheMenu(true);
  });
  // Le frecce fra le voci, Esc chiude e torna al bottone, Tab esce.
  ccMenu.addEventListener('keydown', (e) => {
    const items = [...ccMenu.querySelectorAll('[role=menuitem], .cc-in')];
    const at = items.indexOf(document.activeElement);
    const go = (i) => (e.preventDefault(), items[(i + items.length) % items.length].focus());
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Escape') (e.preventDefault(), closeCacheMenu(true));
    else if (e.key === 'Tab') closeCacheMenu(false);
  });
  document.addEventListener('mousedown', (e) => {
    if (!ccMenu.hidden && !ccMenu.contains(e.target) && !$('cclock').contains(e.target)) closeCacheMenu(false);
  });

  /**
   * La striscia delle conversazioni di questa scheda.
   *
   * La manda solo chi ne tiene piu' d'una, cioe' l'ufficio: una stanza sola con
   * dentro tutte le sessioni, e queste sono le linguette per passare dall'una
   * all'altra. Il pallino dice cosa le sta succedendo — sta lavorando, ha finito,
   * ti aspetta — cosi' la si vede anche mentre guardi un'altra.
   */
  function paintTabs(items) {
    const box = $('sesstabs');
    if (!box) return;
    box.textContent = '';
    box.hidden = !items.length;
    // Detto anche addosso al corpo della pagina: la striscia sta SOTTO la
    // testata, e il CSS non sa guardare indietro fra fratelli. Alla testata
    // serve saperlo — quando la striscia c'e', il suo "+" e' lo stesso di
    // quello qui in fondo alla riga (tutti e due mandano 'newTab'), e due volte
    // lo stesso bottone a un centimetro di distanza sono uno di troppo.
    document.body.classList.toggle('linguette', items.length > 0);
    if (!items.length) return;
    for (const it of items) {
      const nome = it.name || t('tabs.fresh');
      const chip = el('div', 'sesstab' + (it.active ? ' on' : ''));
      const go = el('button', 'sesstab-go');
      go.type = 'button';
      go.title = nome;
      const stato = it.asking ? ' ask' : it.busy ? ' busy' : it.done ? ' done' : '';
      go.append(el('span', 'sesstab-dot' + stato), el('span', 'sesstab-n', nome));
      go.addEventListener('click', () => vscode.postMessage({ cmd: 'pickSession', key: it.key }));
      chip.append(go);
      // L'ultima non si chiude: una scheda senza conversazioni non e' piu' una chat.
      if (items.length > 1) {
        const x = el('button', 'sesstab-x');
        x.type = 'button';
        x.title = t('tabs.close');
        x.setAttribute('aria-label', t('tabs.close'));
        x.append(icon('close'));
        x.addEventListener('click', () => vscode.postMessage({ cmd: 'closeSession', key: it.key }));
        chip.append(x);
      }
      box.append(chip);
    }
    const add = el('button', 'sesstab-add');
    add.type = 'button';
    add.title = t('tabs.new');
    add.setAttribute('aria-label', t('tabs.new'));
    add.append(icon('add'));
    add.addEventListener('click', () => vscode.postMessage({ cmd: 'newTab' }));
    box.append(add);
  }

  function icon(name, cls) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls ? 'ico ' + cls : 'ico');
    const use = document.createElementNS(SVG, 'use');
    use.setAttribute('href', '#ion-' + name);
    svg.appendChild(use);
    return svg;
  }

  /**
   * How long the checkmark's path is: 340.2 for the long stroke plus 135.8 for the
   * short one. It is always the same path, so it is a number and not a measurement:
   * `getTotalLength()` asked the browser for a fresh layout of the whole page, once
   * per finished tool — a hundred layouts to redraw a conversation with a hundred
   * steps.
   */
  const CHECK_LEN = 476;

  /** The checkmark is a real path (not a <use>): that way it can draw itself. */
  function drawnCheck(cls) {
    const svg = document.createElementNS(SVG, 'svg');
    // Drawn as part of a page of history it is already there: it does not draw itself
    // again, a hundred at a time, every time you come back to the conversation.
    svg.setAttribute('class', (cls ? 'ico ' + cls : 'ico') + (bulk ? ' still' : ''));
    svg.setAttribute('viewBox', '0 0 512 512');
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', 'M416 128 192 384l-96-96');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '44');
    p.setAttribute('stroke-linecap', 'round');
    p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
    svg.style.setProperty('--len', CHECK_LEN);
    return svg;
  }

  const TOOL_ICONS = {
    Read: 'document-text',
    Write: 'create',
    Edit: 'pencil',
    NotebookEdit: 'pencil',
    Bash: 'terminal',
    PowerShell: 'terminal',
    Glob: 'folder-open',
    Grep: 'search',
    WebFetch: 'globe',
    WebSearch: 'globe',
    Agent: 'people',
    Task: 'people',
    SendMessage: 'mail',
    TodoWrite: 'list',
    Skill: 'cube',
    Artifact: 'layers',
    ExitPlanMode: 'shield-checkmark',
    AskUserQuestion: 'options',
    ToolSearch: 'search',
    Workflow: 'git-branch',
    'mcp__editor__plan': 'list',
    'mcp__memoria__memory_search': 'library',
    'mcp__memoria__memory_read': 'library',
  };

  /**
   * La memoria del progetto (vedi src/memory). Una card stretta — «Memoria: «query» →
   * 3 note» — e dentro solo nomi e date, cliccabili. Mai i corpi: fra le note ci sono
   * credenziali, e quello che si vede in chat si condivide con una schermata.
   */
  const MEMORY_TOOL = /^mcp__memoria__memory_(search|read)$/;

  /** Il piano che Claude si scrive: e' il nostro (vedi src/engine/ide.ts). */
  const PLAN_TOOL = 'mcp__editor__plan';

  /**
   * Come si chiama uno strumento, a leggerlo.
   *
   * Gli strumenti del ponte con l'editor si annunciano col loro nome MCP intero —
   * `mcp__editor__open_files` — che in mezzo a `Read` e `Bash` sembra un errore di
   * stampa. Il server e' uno solo, quindi il prefisso non distingue niente: se ne va,
   * e restano due parole che si leggono.
   */
  function toolName(name) {
    const m = /^mcp__[a-z0-9_-]+__(.+)$/i.exec(name || '');
    if (!m) return name;
    const words = m[1].replace(/_/g, ' ');
    return words.charAt(0).toUpperCase() + words.slice(1);
  }

  /** Tools that show a diff: the "before" comes from the tool's data, not from disk. */
  const DIFF_TOOLS = { Write: 1, Edit: 1, NotebookEdit: 1 };
  /** Tools that already speak for themselves: on success there's nothing to add. */
  const QUIET = { Write: 1, Edit: 1, NotebookEdit: 1, TodoWrite: 1, [PLAN_TOOL]: 1 };

  /**
   * Tools that leave nothing behind them.
   *
   * A turn is a stack of cards all the same size, and a Read that changed nothing
   * takes exactly as much room as an Edit that rewrote a module. Forty steps of that
   * is half a kilometre of identical rectangles you have to read one by one to find
   * the two that matter.
   *
   * These get a single line, a third of the height, and consecutive ones close ranks
   * into one block (see .tool.slim in chat.css). Everything else — anything that
   * writes, a permission, a sub-agent — keeps its full card. The names stay: "Read ×4"
   * would be shorter and would throw away exactly the thing you look for, which is
   * *which* files it opened.
   *
   * Nothing is hidden: a slim card opens like any other, and one that fails gets its
   * full weight back the moment it does (see toolEnd), because a failure is never
   * background noise.
   */
  const SLIM = {
    Read: 1,
    Glob: 1,
    Grep: 1,
    LS: 1,
    NotebookRead: 1,
    WebFetch: 1,
    WebSearch: 1,
    ToolSearch: 1,
    TaskCreate: 1,
    TaskUpdate: 1,
    TaskList: 1,
    ListAgents: 1,
    // Un messaggio a un aiutante: una riga, a chi e cosa. Nell'ufficio e' una busta
    // che vola da una scrivania all'altra.
    SendMessage: 1,
  };
  /** Anche il ponte con l'editor: leggere gli errori o sapere quali file sono aperti
      non cambia niente sul disco. */
  const slimTool = (name) =>
    !!SLIM[name] || /^mcp__editor__(open_files|editor_errors|plan)$/.test(name) || MEMORY_TOOL.test(name);

  let cwd = '';
  /** Absolute paths fill the line without saying anything: keep the useful part. */
  function shortPath(p) {
    const s = String(p || '');
    if (cwd && s.toLowerCase().startsWith(cwd.toLowerCase())) {
      return s.slice(cwd.length).replace(/^[\\/]+/, '') || s;
    }
    return s;
  }

  /** A tool's summary line: the first argument that actually says something. */
  function toolArg(inp, name) {
    if (!inp || typeof inp !== 'object') return '';
    // The whole todo list shows up below: up top the JSON would just be noise.
    if (name === 'TodoWrite' || name === PLAN_TOOL) {
      const n = (inp.todos || inp.steps || []).length;
      return n === 1 ? t('msg.item') : t('msg.items', { n });
    }
    // A chi, e cosa: "→ contatore: hai finito?". Il messaggio puo' anche non essere
    // testo (una richiesta strutturata), e allora si legge com'e'.
    if (name === 'SendMessage') {
      const m = inp.message;
      const what = typeof m === 'string' ? m : m != null ? JSON.stringify(m) : String(inp.summary || '');
      return ((inp.to ? '→ ' + inp.to + ': ' : '') + what).replace(/\s+/g, ' ').slice(0, 200);
    }
    for (const k of ['command', 'file_path', 'path', 'pattern', 'query', 'url', 'description', 'prompt']) {
      const v = inp[k];
      if (typeof v === 'string' && v.trim()) {
        const shown = k === 'file_path' || k === 'path' ? shortPath(v) : v;
        return shown.replace(/\s+/g, ' ').slice(0, 200);
      }
    }
    try {
      return JSON.stringify(inp).slice(0, 200);
    } catch (_) {
      return '';
    }
  }

  // ---------- scroll ----------
  let stick = true;
  log.addEventListener('scroll', () => {
    stick = log.scrollHeight - log.scrollTop - log.clientHeight < 64;
  });
  // Once per frame, not once per event: reading scrollHeight right after every
  // delta forced a layout of the whole thread, and a long conversation went from
  // 16ms to 300ms of work per turn just to stay at the bottom.
  let scrollFrame = 0;
  function toBottom() {
    if (!stick || scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (stick) log.scrollTop = log.scrollHeight;
    });
  }

  // Infinite loops stop when off screen: twenty halos pulsing where you aren't
  // looking heat up the laptop for nothing.
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) e.target.classList.toggle('offscreen', !e.isIntersecting);
    },
    { root: log, rootMargin: '160px' }
  );

  /**
   * Empties the thread — and the observer above lets go of every card it was
   * watching. It never did: an observer holds on to what it observes, so every
   * conversation switch left the whole previous thread alive in memory, taken off
   * the page but never freed, one more copy at every switch.
   */
  function clearLog() {
    seen.disconnect();
    log.replaceChildren();
    emptyBox = null;
    setPin(null);
  }

  // ---------- il tuo ultimo messaggio, fissato in cima ----------
  // Viene dal discorso (dal vivo o ridisegnato dalla storia), non da una memoria a
  // parte: per questo torna uguale dopo un reload o un riavvio, allegati compresi.
  const pinBox = $('pinned');
  /** { m: l'evento `user`, node: il suo messaggio nel discorso, se e' gia' disegnato } */
  let pinned = null;

  function setPin(m, node) {
    pinned = m ? { m, node: node || null } : null;
    paintPin();
  }

  function paintPin() {
    pinBox.hidden = !pinned;
    pinBox.classList.remove('open');
    pinBox.replaceChildren();
    if (!pinned) return;
    const m = pinned.m;
    const go = el('button', 'pin-go');
    go.type = 'button';
    go.title = t('pin.go');
    go.append(icon('arrow-up'), el('span', 'pin-text', m.text || ''));
    go.addEventListener('click', () => {
      const n = pinned && pinned.node;
      // Non ancora disegnato (sta in una pagina vecchia): si sale in cima, e le pagine arrivano.
      if (!n || !n.isConnected) return void (log.scrollTop = 0);
      n.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    const more = el('button', 'pin-more');
    more.type = 'button';
    more.append(icon('chevron-down'));
    const label = () => {
      const open = pinBox.classList.contains('open');
      more.setAttribute('aria-expanded', String(open));
      more.title = t(open ? 'pin.less' : 'pin.more');
      more.setAttribute('aria-label', more.title);
    };
    more.addEventListener('click', () => {
      pinBox.classList.toggle('open');
      label();
    });
    label();
    const head = el('div', 'pin-head');
    head.append(go, more);
    pinBox.append(head, ...attachRows(m.images, m.files));
    // La freccia serve solo se il testo e' davvero tagliato.
    requestAnimationFrame(() => {
      const tx = pinBox.querySelector('.pin-text');
      more.hidden = !tx || tx.scrollHeight <= tx.clientHeight + 1;
    });
  }
  window.I18N.onChange(paintPin);

  /** If the piece comes from a sub-agent it goes inside the card of the Task that
      launched it; otherwise at the bottom of the conversation.

      While a page of history is being drawn nothing scrolls per piece — that asked
      the browser for a fresh layout of the whole thread once per event, which is
      what made a long conversation take seconds to come back — and nothing makes an
      entrance: those messages were already there. An older page goes into `sink`,
      off screen, and lands on top in one go. */
  function add(node, parent) {
    if (bulk) node.classList.add('replayed');
    const nest = parent && tools.get(parent);
    if (nest && nest._kids) {
      nest._kids.appendChild(node);
      seen.observe(node);
      if (!bulk) toBottom();
      return node;
    }
    // The empty screen goes as soon as the first real thing arrives. Kept in a
    // variable: looking it up in the log meant walking the whole thread every time.
    if (emptyBox) {
      emptyStop();
      emptyBox.remove();
      emptyBox = null;
    }
    (sink || log).appendChild(node);
    seen.observe(node);
    if (!bulk) toBottom();
    return node;
  }

  // ---------- empty state ----------
  // Declared up here, not down by the "/" menu that also reads it: the empty screen
  // paints the command list on first render, long before that section is reached.
  let commands = [];

  /** Shortcuts only get learned if they're written where you look while waiting. */
  // The modifier is written the way this machine writes it: "Alt+N" on a PC, "⌥N"
  // on a Mac. Nobody looks up a shortcut written for somebody else's keyboard.
  const KEYS = [
    ['@', 'empty.key.file'],
    ['/', 'empty.key.command'],
    [I18N.alt + 'N', 'empty.key.new'],
    [I18N.alt + 'H', 'empty.key.history'],
    ['Esc', 'empty.key.stop'],
  ];

  // Every timer the empty screen starts is registered here, so repainting it (a new
  // language, a theme change, the first message landing) cannot leave a half-finished
  // typewriter running against a node that is no longer on screen.
  let emptyTimers = [];
  /** Which tip was shown last, so the next draw picks a different one. */
  let lastTip = -1;
  /**
   * The tip the extension picked for this session, as {en, it}. Kept rather than
   * drawn once, so switching language redraws the same fact in the other language
   * instead of silently changing the subject.
   */
  let currentTip = null;
  function emptyRun(fn, ms) {
    emptyTimers.push(setTimeout(fn, ms));
  }
  function emptyStop() {
    for (const id of emptyTimers) clearTimeout(id);
    emptyTimers = [];
  }

  /**
   * A line that types itself out. The finished text is always in the DOM as a hidden
   * copy, so the line reserves its full height from the start and nothing below it
   * moves while the words arrive; the visible copy is laid over it and filled a
   * character at a time. Returns the node and the function that starts it.
   */
  function typed(tag, text) {
    const node = el(tag, 'typed');
    const ghost = el('span', 'ghost', text);
    const ink = el('span', 'ink');
    const out = el('span', 'tx');
    const caret = el('span', 'tcaret');
    ink.append(out, caret);
    node.append(ghost, ink);
    return {
      node,
      /** cps: characters per second. `then` runs once the last one has landed. */
      type(cps, then) {
        let i = 0;
        const step = () => {
          // A typewriter is not metronomic: it stalls a beat on a full stop and skips
          // ahead over a space. Without that it reads as a progress bar.
          out.textContent = text.slice(0, ++i);
          if (i >= text.length) {
            node.classList.add('done');
            if (then) then();
            return;
          }
          const c = text[i - 1];
          const pause = /[.,;:—]/.test(c) ? 5 : c === ' ' ? 0.4 : 1;
          emptyRun(step, (1000 / cps) * pause);
        };
        step();
      },
    };
  }

  // The empty screen: the brand mark, "Ready.", a line about what this is, and the
  // five shortcut pills. The command list that briefly lived here dumped every skill
  // the CLI reports — dozens of rows nobody reads — while the five pills teach the
  // handful of keys you actually need on the first day.
  function showEmpty() {
    emptyStop();
    clearLog();
    const box = el('div', 'empty');
    const title = typed('h2', t('empty.title'));
    // The tip belongs to the session, not to the repaint: it is chosen once by the
    // extension and redrawn as-is, so scrolling away and back does not swap the line
    // out from under you mid-sentence. Which one you get, and the promise that you
    // will not see it again until the library runs dry, is src/chat/tips.ts.
    //
    // The short built-in list is the fallback for a missing library — a screen with no
    // tip at all would look broken rather than plain.
    let text = '';
    if (currentTip) {
      text = currentTip[I18N.lang] || currentTip.en || '';
    } else {
      const builtin = I18N.list('empty.tips');
      if (builtin.length) {
        let pick = 0;
        do {
          pick = Math.floor(Math.random() * builtin.length);
        } while (builtin.length > 1 && pick === lastTip);
        lastTip = pick;
        text = builtin[pick];
      }
    }
    // "{alt}H" is Alt+H on a PC and ⌥H on a Mac. The library stores the placeholder so
    // one sentence can be right on both.
    const body = typed('p', String(text).split('{alt}').join(I18N.alt));
    const lead = el('span', 'tiplead', t('empty.didyouknow'));
    box.append(icon('studio-logo', 'brandmark'), title.node, lead, body.node);

    const keys = el('div', 'keys');
    KEYS.forEach(([k, what], i) => {
      const item = el('span', 'key');
      item.append(el('kbd', null, k), el('span', null, t(what)));
      item.style.setProperty('--i', i);
      keys.append(item);
    });
    box.append(keys);
    log.appendChild(box);
    emptyBox = box;

    // The screen assembles in one order: the mark turns in, the title types itself,
    // then the blurb, then the pills drop in. Each step starts the next one, so the
    // timings can never drift apart the way separate delays do.
    const MARK = 920; // ms, matches cs-mark-* in motion.css
    keys.style.setProperty('--pill-base', '0s');
    keys.classList.add('waiting');
    emptyRun(() => title.type(26, () => body.type(90, () => keys.classList.remove('waiting'))), MARK * 0.55);
  }

  /**
   * Switching conversation: the old one slides away while the new one comes in.
   * The nodes aren't copied, they're moved into a ghost laid over the log and
   * clipped to the same window you were looking at — so what leaves is exactly
   * what you were seeing, not a reconstruction.
   */
  function swapLog(paint) {
    const kids = [...log.children];
    if (!kids.length) {
      paint();
      return;
    }
    // La fascia del messaggio fissato e' della conversazione che se ne va: via prima di
    // misurare, se no il discorso nuovo sale e quello vecchio esce piu' in basso.
    setPin(null);
    const col = document.querySelector('.chatcol');
    const box = log.getBoundingClientRect();
    const host = col.getBoundingClientRect();
    const ghost = el('div', 'log-ghost');
    ghost.style.top = box.top - host.top + 'px';
    ghost.style.left = box.left - host.left + 'px';
    ghost.style.width = box.width + 'px';
    ghost.style.height = box.height + 'px';
    // same stylesheet as the log, so the moved nodes stay identical to how they were
    const inner = el('div', 'log log-ghost-in');
    // Only what you could actually see leaves on screen. The rest of a long thread —
    // hundreds of cards above and below the window — would be moved, restyled and
    // animated for a third of a second to show nothing.
    const shown = kids.filter((k) => {
      const r = k.getBoundingClientRect();
      return r.bottom > box.top && r.top < box.bottom;
    });
    if (shown.length) {
      // The first card that was in view lands exactly where it was: its distance from
      // the top of the log, minus the padding the copy puts before it.
      const pad = parseFloat(getComputedStyle(log).paddingTop) || 0;
      inner.style.transform = `translateY(${shown[0].getBoundingClientRect().top - box.top - pad}px)`;
      inner.append(...shown);
    } else {
      inner.style.transform = `translateY(${-log.scrollTop}px)`;
      inner.append(...kids);
    }
    ghost.append(inner);
    col.appendChild(ghost);
    setTimeout(() => ghost.remove(), 420);

    clearLog();
    log.classList.remove('swap-in');
    void log.offsetWidth; // restarts even on two changes back to back
    log.classList.add('swap-in');
    stick = true;
    paint();
  }

  // ---------- blocks ----------
  const blocks = new Map(); // id -> {node, body, caret, kind, raw}
  const tools = new Map(); // tool_use_id -> node

  function textBlock(id, parent) {
    let b = blocks.get(id);
    if (b) return b;
    const node = el('div', 'msg assistant');
    const caret = el('span', 'caret');
    node.appendChild(caret);
    b = { node, body: node, caret, kind: 'text', raw: '' };
    blocks.set(id, b);
    add(node, parent);
    return b;
  }

  function thinkBlock(id, parent) {
    let b = blocks.get(id);
    if (b) return b;
    const node = document.createElement('details');
    // `live` is what makes the light run around the border: it's on while the
    // reasoning is still arriving and goes off the moment the block is closed.
    // A dashed border said "this is a draft"; a light going round says "it's
    // thinking right now", which is the thing you actually want to know.
    node.className = 'msg think live';
    node.open = false;
    const sum = el('summary');
    sum.append(icon('bulb'), el('span', 'think-label', t('msg.reasoning')), el('span', 'grow'), icon('chevron-down', 'chev'));
    const body = el('div', 'body');
    const caret = el('span', 'caret');
    body.appendChild(caret);
    node.append(sum, body);
    b = { node, body, caret, kind: 'thinking', raw: '' };
    blocks.set(id, b);
    add(node, parent);
    return b;
  }

  function appendDelta(id, kind, text, parent) {
    const b = kind === 'thinking' ? thinkBlock(id, parent) : textBlock(id, parent);
    b.raw += text;
    const chunk = el('span', 'chunk', text);
    b.body.insertBefore(chunk, b.caret);
    toBottom();
  }

  /* The final text arrives with the complete message: the block gets redrawn just
     once, with the markdown rendered. That way streaming stays raw and fast and the
     end result stays clean. */
  function finalize(id, kind, text, parent) {
    const b = kind === 'thinking' ? thinkBlock(id, parent) : textBlock(id, parent);
    b.raw = text;
    if (kind === 'thinking') {
      b.body.replaceChildren(document.createTextNode(text));
      b.node.classList.remove('live'); // it has finished thinking: the light stops
    } else {
      b.body.replaceChildren(...markdown(text));
      b.node.classList.add('done');
    }
    b.caret = null;
    toBottom();
  }

  /* ---------- markdown ----------
     What Claude writes at the end of a turn is a recap: headings, lists, a table
     now and then. Rendering only the code fences left all the rest on screen as
     it was typed — "## What I changed" with the hashes still on, bullets as bare
     hyphens — which reads like a log file, not like an answer.
     Everything here is built as nodes, never as innerHTML: the same house rule as
     the rest of the page, so a stray "<" in a diff can't become markup. */

  const RX = {
    fence: /^\s{0,3}```+\s*([\w+#.-]*)\s*$/,
    head: /^\s{0,3}(#{1,6})\s+(.*)$/,
    rule: /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/,
    quote: /^\s{0,3}>\s?(.*)$/,
    ul: /^(\s*)[-*+]\s+(.*)$/,
    ol: /^(\s*)(\d{1,3})[.)]\s+(.*)$/,
    row: /^\s*\|(.+)\|\s*$/,
    split: /^\s*\|?[\s:|-]+\|[\s:|-]*$/,
  };

  /* ---------- links ----------
     An address written out in full is a link whether or not somebody wrapped it
     in brackets — and Claude writes them bare most of the time, inside numbered
     steps and inside code blocks. Copying one out by hand to paste it in a
     browser is the sort of small tax you pay ten times a day without noticing.
     Here they become clickable wherever they turn up. */
  const URL_RX = /https?:\/\/[^\s<>"'`\\]+/g;

  /**
   * One anchor. The trailing punctuation is trimmed off first: "…see https://x.com."
     ends a sentence, the full stop isn't part of the address. Closing brackets go
   * too, unless the address itself opened one (wiki-style URLs do).
   */
  function linkNode(raw) {
    let url = raw;
    let tail = '';
    for (;;) {
      const last = url[url.length - 1];
      if ('.,;:!?'.includes(last)) {
        tail = last + tail;
        url = url.slice(0, -1);
        continue;
      }
      const pair = { ')': '(', ']': '[', '}': '{' }[last];
      if (pair && url.split(pair).length < url.split(last).length) {
        tail = last + tail;
        url = url.slice(0, -1);
        continue;
      }
      break;
    }
    const a = el('a', 'mdlink', url);
    a.href = url;
    a.title = url;
    return [a, tail];
  }

  /** Text where every bare address becomes a link. Everything else stays text. */
  function autolink(text, into) {
    const box = into || document.createDocumentFragment();
    let last = 0;
    for (const m of String(text).matchAll(URL_RX)) {
      if (m.index > last) box.append(document.createTextNode(text.slice(last, m.index)));
      const [a, tail] = linkNode(m[0]);
      box.append(a);
      if (tail) box.append(document.createTextNode(tail));
      last = m.index + m[0].length;
    }
    if (last < text.length) box.append(document.createTextNode(text.slice(last)));
    return box;
  }

  /** Bold, italic, code, strike, links. What it doesn't know stays as typed. */
  const INLINE =
    /\*\*([^*]+)\*\*|\*([^*\n]+)\*|`([^`\n]+)`|~~([^~\n]+)~~|\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>"'`\\]+)/g;

  function inline(text, into) {
    const box = into || document.createDocumentFragment();
    let last = 0;
    for (const m of String(text).matchAll(INLINE)) {
      if (m.index > last) box.append(document.createTextNode(text.slice(last, m.index)));
      if (m[1] != null) box.append(el('strong', null, m[1]));
      else if (m[2] != null) box.append(el('em', null, m[2]));
      else if (m[3] != null) box.append(el('code', null, m[3]));
      else if (m[4] != null) box.append(el('s', null, m[4]));
      else if (m[7] != null) {
        // written bare, no brackets around it
        const [a, tail] = linkNode(m[7]);
        box.append(a);
        if (tail) box.append(document.createTextNode(tail));
      } else if (/^https?:\/\//i.test(m[6])) {
        // Only real web links become links: a "(see below)" must not turn into
        // something clickable that goes nowhere.
        const a = el('a', 'mdlink', m[5]);
        a.href = m[6];
        a.title = m[6];
        box.append(a);
      } else {
        box.append(document.createTextNode(m[0]));
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) box.append(document.createTextNode(text.slice(last)));
    return box;
  }

  /* ---------- copy ----------
     A block of code, a command, a message to forward to someone: what it's for is
     to end up somewhere else. The clipboard API is the quick road; inside a
     webview it can be refused, so the extension holds the door open behind it —
     it has a clipboard of its own and no such doubts. */
  function copyText(text) {
    const ask = () => vscode.postMessage({ cmd: 'copy', text });
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(null, ask);
        return;
      }
    } catch (_) {
      /* falls through to the extension */
    }
    ask();
  }

  /**
   * The button that lives in the corner of a copyable block. It answers: the icon
   * becomes a tick and the word changes for a second and a half, then it goes back
   * — the confirmation you want after pressing it, without a toast covering the page.
   */
  function copyButton(getText, cls) {
    const b = el('button', 'copybtn' + (cls ? ' ' + cls : ''));
    b.type = 'button';
    b.title = t('code.copy');
    const paint = (label, ico) => {
      b.replaceChildren(ico, el('span', 'copybtn-t', label));
    };
    paint(t('code.copy'), icon('copy'));
    let back = 0;
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      copyText(getText());
      b.classList.add('ok');
      paint(t('code.copied'), drawnCheck());
      clearTimeout(back);
      back = setTimeout(() => {
        b.classList.remove('ok');
        paint(t('code.copy'), icon('copy'));
      }, 1500);
    });
    return b;
  }

  function codeBlock(lang, body) {
    const text = body.replace(/\n+$/, '');
    const wrap = el('div', 'code-wrap');
    const bar = el('div', 'code-bar');
    if (lang) bar.append(el('span', 'code-lang', lang));
    bar.append(copyButton(() => text));
    wrap.append(bar);
    const pre = el('pre');
    // Addresses inside a fenced block are links too: half of what Claude writes
    // in one is a URL to open, and a block you can't click is a block you retype.
    pre.appendChild(autolink(text, el('code')));
    wrap.append(pre);
    return wrap;
  }

  function tableBlock(rows) {
    const cells = (r) =>
      r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
    const table = el('table', 'md-table');
    const thead = el('thead');
    const hrow = el('tr');
    for (const c of cells(rows[0])) hrow.append(inline(c, el('th')));
    thead.append(hrow);
    const body = el('tbody');
    for (const r of rows.slice(2)) {
      const tr = el('tr');
      for (const c of cells(r)) tr.append(inline(c, el('td')));
      body.append(tr);
    }
    table.append(thead, body);
    // Too wide for the panel: it scrolls sideways instead of being cut or squeezed.
    const wrap = el('div', 'md-table-wrap');
    wrap.append(table);
    return wrap;
  }

  function markdown(src) {
    const out = [];
    const lines = String(src == null ? '' : src).replace(/\r\n?/g, '\n').split('\n');
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // ``` code ```
      const fence = line.match(RX.fence);
      if (fence) {
        const body = [];
        i++;
        while (i < lines.length && !RX.fence.test(lines[i])) body.push(lines[i++]);
        i++; // the closing fence — or the end of the text, same thing
        out.push(codeBlock(fence[1], body.join('\n')));
        continue;
      }

      if (!line.trim()) {
        i++;
        continue;
      }

      // ### heading
      const head = line.match(RX.head);
      if (head) {
        const level = Math.min(4, head[1].length);
        out.push(inline(head[2].trim(), el('div', 'md-h md-h' + level)));
        i++;
        continue;
      }

      // ---
      if (RX.rule.test(line)) {
        out.push(el('div', 'md-rule'));
        i++;
        continue;
      }

      // > quote
      if (RX.quote.test(line)) {
        const said = [];
        while (i < lines.length && RX.quote.test(lines[i])) said.push(lines[i++].match(RX.quote)[1]);
        out.push(inline(said.join('\n'), el('blockquote', 'md-quote')));
        continue;
      }

      // | a | b |
      if (RX.row.test(line) && RX.split.test(lines[i + 1] || '')) {
        const rows = [];
        while (i < lines.length && RX.row.test(lines[i])) rows.push(lines[i++]);
        out.push(tableBlock(rows));
        continue;
      }

      // - list, 1. list
      if (RX.ul.test(line) || RX.ol.test(line)) {
        const ordered = RX.ol.test(line);
        const list = el(ordered ? 'ol' : 'ul', 'md-list');
        while (i < lines.length) {
          const m = lines[i].match(ordered ? RX.ol : RX.ul);
          if (!m) {
            // An indented line with no bullet belongs to the item above it.
            if (/^\s{2,}\S/.test(lines[i]) && list.lastChild) {
              list.lastChild.append(document.createTextNode(' '), inline(lines[i].trim()));
              i++;
              continue;
            }
            break;
          }
          const li = el('li');
          if (m[1] && m[1].length >= 2) li.className = 'sub'; // one level of nesting is plenty
          li.append(inline(ordered ? m[3] : m[2]));
          list.append(li);
          i++;
        }
        out.push(list);
        continue;
      }

      // a plain paragraph: up to the empty line, or to the next block
      const para = [];
      while (i < lines.length && lines[i].trim()) {
        const l = lines[i];
        if (RX.fence.test(l) || RX.head.test(l) || RX.rule.test(l) || RX.quote.test(l)) break;
        if (RX.ul.test(l) || RX.ol.test(l)) break;
        para.push(l.trim());
        i++;
      }
      if (para.length) out.push(inline(para.join('\n'), el('p', 'md-p')));
    }

    return out.length ? out : [document.createTextNode('')];
  }

  // A link opens in the browser, and it's VS Code that opens it. The frame it wraps
  // every webview in listens for clicks on an <a> and — without looking at
  // defaultPrevented — sends the address to the workbench, which opens it with
  // `fromWorkspace`: in a trusted workspace (the only kind this extension runs in)
  // that skips the "Open external website?" prompt. This page used to also send the
  // address to the extension, whose `openExternal` has no `fromWorkspace`: out came
  // the prompt, and clicking "Open" opened the page a second time. So here the page
  // only keeps itself from navigating — which matters where VS Code isn't around,
  // like the browser preview: a panel that has left the chat has no way back.
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest && e.target.closest('a.mdlink');
    if (a) e.preventDefault();
  });

  // ---------- tool ----------

  /** A line-by-line diff. The "before" comes from the tool's data, never re-read from
      disk: re-reading it would mean racing against the write that's happening. */
  function diffBody(name, inp) {
    const box = el('div', 'diff');
    const rows = [];
    const push = (sign, text) => {
      if (!text) return;
      for (const l of String(text).replace(/\n$/, '').split('\n')) rows.push([sign, l]);
    };
    if (name === 'Write') push('+', inp.content);
    else if (name === 'NotebookEdit') {
      push('-', inp.old_source);
      push('+', inp.new_source ?? inp.new_string);
    } else {
      push('-', inp.old_string);
      push('+', inp.new_string);
    }
    if (!rows.length) return null; // nothing to show: better no box than an empty one

    // Sixty rows at a time: a Write of a new file is the whole file, and pouring a
    // thousand lines into the thread is how you lose the message above it. The rest
    // is one click away — it used to be a full stop ("+840 lines") with nothing
    // behind it, which meant the tail of a change you were being asked to approve
    // simply could not be read.
    const MAX = 60;
    let drawn = 0;
    const paint = () => {
      const upto = Math.min(rows.length, drawn + MAX);
      for (const [sign, text] of rows.slice(drawn, upto)) {
        const row = el('div', 'row ' + (sign === '+' ? 'add' : 'del'));
        row.append(el('span', 'sign', sign), el('span', 'code', text || ' '));
        box.append(row);
      }
      drawn = upto;
    };
    paint();
    if (rows.length > drawn) {
      const more = el('button', 'more more-btn');
      more.type = 'button';
      const label = () => t('msg.moreLines', { n: rows.length - drawn });
      more.textContent = label();
      more.addEventListener('click', (e) => {
        // The diff lives inside a <details>: without this the click folds the card.
        e.preventDefault();
        e.stopPropagation();
        paint();
        if (rows.length > drawn) {
          more.textContent = label();
          box.append(more); // the fresh rows landed after it: it goes back to the end
        } else more.remove();
      });
      box.append(more);
    }
    if (inp.replace_all) box.append(el('div', 'more', t('msg.replaceAll')));
    return box;
  }

  const TODO_ICON = { completed: 'checkmark-circle', in_progress: 'play', pending: 'time' };

  function todoBody(inp) {
    const list = el('div', 'todos');
    for (const t of inp.todos || inp.steps || []) {
      const row = el('div', 'todo ' + (t.status || 'pending'));
      const text = t.status === 'in_progress' ? t.activeForm || t.content : t.content;
      row.append(icon(TODO_ICON[t.status] || 'time'), el('span', null, String(text || '')));
      list.append(row);
    }
    return list;
  }

  function toolStart(id, name, inp, parent) {
    // Its card is already on screen as "Plan ready" (the plan can be announced before
    // the call that closes it gets drawn): a second, failed-looking card would only
    // contradict it.
    if (plansShown.has(id)) return;
    const node = document.createElement('details');
    node.className = 'msg tool running' + (slimTool(name) ? ' slim' : '');
    node.dataset.tool = name;
    const i = inp && typeof inp === 'object' ? inp : {};

    const sum = el('summary');
    const head = el('div', 'head');
    const ic = icon(TOOL_ICONS[name] || 'flash', 'tool-ico');
    const memory = MEMORY_TOOL.test(name);
    // If the tool touches a file, the path is a link: one click opens it in the
    // editor, where you actually need to look at it.
    const file = i.file_path || i.path;
    const arg = el(
      typeof file === 'string' ? 'button' : 'span',
      'arg',
      memory ? (/_read$/.test(name) ? String(i.name || '') : '«' + String(i.query || '') + '»') : toolArg(inp, name)
    );
    node._arg = arg;
    if (typeof file === 'string') {
      arg.type = 'button';
      arg.classList.add('link');
      arg.title = t('msg.openInEditor');
      arg.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        vscode.postMessage({ cmd: 'openFile', path: file });
      });
    }
    head.append(ic, el('span', 'name', memory ? t('mem.title') : toolName(name)), arg, icon('chevron-down', 'chev'));
    sum.append(head, el('div', 'tool-bar'));

    // Nothing opens by itself. A diff that unfolds on its own pushes the message
    // you were reading off the screen, and three of them in a row turn the
    // conversation into a wall of code you never asked to see. The card says
    // what it holds; opening it is your call.
    const body = el('div', 'body');
    const diff = DIFF_TOOLS[name] ? diffBody(name, i) : null;
    if (diff) {
      body.append(diff);
    } else if (name === 'TodoWrite' || name === PLAN_TOOL) {
      body.append(todoBody(i));
    } else if (name === 'Task' || name === 'Agent') {
      if (i.prompt) body.append(el('div', 'prompt', String(i.prompt).slice(0, 600)));
      node._kids = el('div', 'kids');
      body.append(node._kids);
    }
    // Closed isn't empty: a card with a diff inside has to keep its arrow, or the
    // change becomes something you can't get to.
    node._full = body.childElementCount > 0;

    node.append(sum, body);
    node._ico = ic;
    node._body = body;
    // If you're the one opening or closing the card, the result stops meddling with it.
    sum.addEventListener('click', (e) => {
      // La riga di un agente che la mappa conosce porta alla sua scheda, non si apre qui.
      if ((name === 'Task' || name === 'Agent') && openAgentOf(id)) return e.preventDefault();
      node._touched = true;
    });

    tools.set(id, node);
    add(node, parent);
  }

  /**
   * `info` carries what the extension knows about a result it shortened before
   * sending (`lines`, the real count, and `clipped`): the card shows the first four
   * hundred lines anyway, and a huge `Read` used to travel whole every time you came
   * back to the conversation.
   */
  function toolEnd(id, ok, text, info) {
    const node = tools.get(id);
    if (!node) return;
    node.classList.remove('running');
    // Una lettura andata storta non e' rumore di fondo: la riga sottile torna carta
    // piena, con la sua altezza e il suo stacco dalle vicine.
    if (!ok) node.classList.remove('slim');
    node.classList.add(ok ? 'done' : 'fail');
    const fresh = ok ? drawnCheck('tool-ico') : icon('alert-circle', 'tool-ico');
    node._ico.replaceWith(fresh);
    node._ico = fresh;
    // The flash says "this one just finished": on a page of history nothing just did.
    if (ok && !bulk) {
      const spark = el('span', 'spark');
      node.appendChild(spark);
      setTimeout(() => spark.remove(), 800);
    }

    // The memory's answer carries lines out of the notes, and the notes carry
    // credentials: what shows here is which notes, and when they were written.
    if (ok && MEMORY_TOOL.test(node.dataset.tool)) {
      memoryResult(node, text);
      if (!bulk) toBottom();
      return;
    }

    // "File updated successfully" under a diff you can already see is noise:
    // for these tools the result only shows up when something goes wrong.
    const res = ok && QUIET[node.dataset.tool] ? '' : String(text || '').trim();
    if (res) {
      const lines = res.split('\n');
      const total = Math.max(lines.length, (info && info.lines) || 0);
      const cut = lines.length > 400 || !!(info && info.clipped);
      // In cards that already have something to show (diff, todo, sub-agent)
      // the result is a note at the bottom, not the main content.
      if (node._kids) node._body.append(el('div', 'sub-result', res.slice(0, 2000)));
      else node._body.append(el('div', 'out', cut ? lines.slice(0, 400).join('\n') + '\n…' : res));
      const n = node.querySelector('.count');
      if (n) n.remove();
      if (total > 12) {
        node.querySelector('.head').insertBefore(
          el('span', 'count', t('msg.lines', { n: total })),
          node.querySelector('.chev')
        );
      }
    } else if (!node._full && !node.open) {
      node.classList.add('bare'); // nothing to open: drop the arrow
    }
    if (!bulk) toBottom();
  }

  // ---------- the memory ----------

  /** dd/mm/yyyy: how dates read here, and a month never passes for a day. */
  function dayOf(ms) {
    const d = new Date(ms);
    if (!isFinite(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  /**
   * Which notes the memory answered with: name, date and file, and nothing else. The
   * answer is written for the model (src/memory/memory.ts): a numbered line per note
   * ending in "(type · dd/mm/yyyy · N⚠️)", then "file: …" — or, for a single note read
   * whole, "name (slug · … · dd/mm/yyyy)" and "file: …" on the line after.
   */
  function memoryNotes(tool, text) {
    const lines = String(text || '').split('\n');
    const out = [];
    const dateIn = (s) => (s.match(/(\d{2}\/\d{2}\/\d{4})[^()]*\)\s*$/) || [])[1] || '';
    const fileAfter = (k) => {
      const f = (lines[k + 1] || '').match(/^\s*file: (.+)$/);
      return f ? f[1].trim() : '';
    };
    if (/_read$/.test(tool)) {
      const m = (lines[0] || '').match(/^.* \(([^\s()]+) · [^()]*\)\s*$/);
      if (m) out.push({ slug: m[1], date: dateIn(lines[0]), file: fileAfter(0) });
      return out;
    }
    lines.forEach((l, k) => {
      const m = l.match(/^\d+\. (\S+)(?: \[[^\]]*\])? — /);
      if (m) out.push({ slug: m[1], date: dateIn(l), file: fileAfter(k) });
    });
    return out;
  }

  /** A button per note: its name, its date, and one click to open it in the editor. */
  function noteButton(n, cls) {
    const b = el('button', cls);
    b.type = 'button';
    b.append(el('span', 'mem-name', n.slug));
    if (n.date) b.append(el('span', 'mem-date', n.date));
    if (n.file) {
      b.title = n.file;
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        vscode.postMessage({ cmd: 'openFile', path: n.file });
      });
    }
    return b;
  }

  function memoryResult(node, text) {
    const notes = memoryNotes(node.dataset.tool, text);
    if (!/_read$/.test(node.dataset.tool) && node._arg) {
      const n = notes.length;
      node._arg.textContent += ' → ' + (n === 0 ? t('mem.none') : n === 1 ? t('mem.one') : t('mem.many', { n }));
    }
    if (!notes.length) {
      if (!node.open) node.classList.add('bare');
      return;
    }
    const list = el('div', 'mem-notes');
    for (const n of notes) list.append(noteButton(n, 'mem-note'));
    node._body.append(list);
    node._full = true;
  }

  /** "Recalled: a, b" — what the memory put next to your message on its own. */
  function recalledRow(m) {
    // Your last message, kept as it is drawn — in the log, or in the older page
    // being built off screen. Looking it up meant walking the whole thread.
    const last = lastUser;
    const notes = (m.notes || []).filter((n) => n && n.slug);
    if (!last || !notes.length) return;
    const old = last.querySelector('.recalled');
    if (old) old.remove();
    const row = el('div', 'recalled');
    row.append(icon('library'), el('span', 'rc-label', t('mem.recalled')));
    for (const n of notes) row.append(noteButton({ slug: n.slug, date: dayOf(n.date), file: n.file }, 'rc-note'));
    last.append(row);
    if (!bulk) toBottom();
  }

  // ---------- permissions ----------
  const asks = new Map(); // id -> the card's node

  function button(cls, iconName, text) {
    const b = el('button', 'btn ' + cls);
    b.type = 'button';
    b.append(icon(iconName), el('span', null, text));
    return b;
  }

  /**
   * Multiple-choice questions: one answer per question, then you send.
   *
   * Every question also gets a line to write on. What gets offered is what Claude
   * imagined the answer might be, and often the answer is something else: without
   * somewhere to write it you either pick the least wrong option or you cancel the
   * card and explain yourself in the next message. What you write counts exactly
   * like an option — on a multiple choice it adds to the ones you ticked.
   */
  function questionBody(node, m, send) {
    const answers = {};
    const box = el('div', 'qs');
    const go = button('ok', 'send', t('perm.send'));
    go.disabled = true;

    const check = () => {
      go.disabled = m.questions.some((q) => !answers[q.question]);
    };

    for (const q of m.questions) {
      const group = el('div', 'q');
      const head = el('div', 'q-head');
      if (q.header) head.append(el('span', 'tag', q.header));
      head.append(el('span', 'q-text', q.question));
      group.append(head);

      const opts = el('div', 'opts');

      // the line you write on, built first so the buttons can talk to it
      const own = el('div', 'own');
      const field = document.createElement('input');
      field.type = 'text';
      field.className = 'own-input';
      field.placeholder = q.multiSelect ? t('perm.alsoWrite') : t('perm.orWrite');
      own.append(icon('pencil', 'own-ico'), field);

      const collect = () => {
        const picked = [...opts.querySelectorAll('.opt.on .opt-label')].map((n) => n.textContent);
        const typed = field.value.trim();
        if (typed) picked.push(typed);
        own.classList.toggle('on', !!typed);
        if (picked.length) answers[q.question] = picked.join(', ');
        else delete answers[q.question];
        check();
      };

      for (const o of q.options) {
        const b = el('button', 'opt');
        b.type = 'button';
        b.append(el('span', 'opt-label', o.label));
        if (o.description) b.append(el('span', 'opt-desc', o.description));
        b.addEventListener('click', () => {
          if (q.multiSelect) {
            b.classList.toggle('on');
          } else {
            for (const other of opts.querySelectorAll('.opt.on')) other.classList.remove('on');
            b.classList.add('on');
            // One answer means one: choosing a card puts down what you'd written.
            field.value = '';
          }
          collect();
        });
        opts.append(b);
      }

      field.addEventListener('input', () => {
        // Same rule the other way round: on a single choice, writing wins.
        if (!q.multiSelect && field.value.trim()) {
          for (const other of opts.querySelectorAll('.opt.on')) other.classList.remove('on');
        }
        collect();
      });
      // Enter in the field sends, if every question has an answer by then.
      field.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (!go.disabled) go.click();
      });

      group.append(opts, own);
      box.append(group);
    }

    go.addEventListener('click', () => send('allow', answers));
    node.append(box);
    return [go];
  }

  function askCard(m) {
    if (asks.has(m.id)) return;
    const node = el('div', 'msg perm card-hover');
    node.dataset.kind = m.kind;

    const head = el('div', 'head');
    const ic = m.kind === 'plan' ? 'list' : m.kind === 'question' ? 'options' : 'shield-checkmark';
    // The engine writes its own title when it has something to say; otherwise we
    // build one here, so it comes out in the language you're reading.
    const title = m.title || (m.tool ? t('perm.wants', { tool: m.tool }) : t('perm.title'));
    head.append(icon(ic, 'perm-ico'), el('span', 'title', title));
    node.append(head);

    const acts = el('div', 'acts');
    const answered = (choice, answers) => {
      if (node.classList.contains('resolved')) return;
      vscode.postMessage({ cmd: 'answer', id: m.id, choice, answers });
      // No waiting on the extension: whoever clicked sees the button go dead right away.
      for (const b of node.querySelectorAll('button')) b.disabled = true;
    };

    if (m.kind === 'plan') {
      const body = el('div', 'plan');
      body.replaceChildren(...markdown(m.plan || m.detail || ''));
      node.append(body);
      const ok = button('ok', 'checkmark', t('perm.approve'));
      const auto = button('always', 'flash', t('perm.approveAuto'));
      const no = button('no', 'close', t('perm.keepPlanning'));
      ok.addEventListener('click', () => answered('allow'));
      auto.addEventListener('click', () => answered('always'));
      no.addEventListener('click', () => answered('deny'));
      acts.append(ok, auto, no);
    } else if (m.kind === 'question' && m.questions && m.questions.length) {
      const [go] = questionBody(node, m, answered);
      acts.append(go);
    } else {
      if (m.detail) node.append(el('div', 'detail', m.detail));
      const ok = button('ok', 'checkmark', t('perm.allow'));
      ok.addEventListener('click', () => answered('allow'));
      acts.append(ok);
      if (m.canAlways) {
        const always = button('always', 'checkmark-circle', t('perm.always'));
        // This isn't a "just this once" promise: the rule stays written on disk.
        always.title = t('perm.alwaysHint');
        always.addEventListener('click', () => answered('always'));
        acts.append(always);
      }
      const no = button('no', 'close', t('perm.deny'));
      no.addEventListener('click', () => answered('deny'));
      acts.append(no);
    }

    node.append(acts);
    // It is a question that blocks the turn until you answer it, so it says so:
    // without a role a screen reader meets it as one more paragraph scrolling past,
    // and the turn just sits there for reasons nobody announced.
    node.setAttribute('role', 'alertdialog');
    node.setAttribute('aria-label', title);
    asks.set(m.id, node);
    // On a page of history the question is old news — answered a few lines further
    // down, almost always. Whether one is still waiting is decided once the page is
    // drawn (see `afterPage`), and an older page must never yank you to the bottom.
    if (bulk) {
      add(node);
      return;
    }
    stick = true; // a permission request must not get lost off screen
    add(node);
    callAttention(node, title);
  }

  /**
   * A question that is waiting for you says so, and takes the keyboard. Not while you
   * are typing, though: stealing the caret mid-sentence to put it on "Deny" is how a
   * queued message ends up half written into a button. If you are writing, the card
   * waits its turn.
   */
  function callAttention(node, title) {
    say(title);
    const typing =
      document.activeElement &&
      (document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'INPUT');
    if (!typing) {
      const first = node.querySelector('button:not([disabled])');
      if (first) requestAnimationFrame(() => first.focus());
    }
  }

  function askDone(m) {
    const node = asks.get(m.id);
    if (!node) return;
    asks.delete(m.id);
    // Answered, the card's buttons all go dead: leaving the keyboard parked on a
    // disabled button means the next thing you type goes nowhere. It goes back to
    // the writing field, which is where you were headed anyway.
    if (node.contains(document.activeElement)) input.focus();
    node.classList.add('resolved', m.ok ? 'ok' : 'no');
    const acts = node.querySelector('.acts');
    const verdict = el('div', 'verdict');
    // The label is written by the extension. If it's one of the ones it always
    // words the same way, it gets said in your language; anything else passes
    // through as it came.
    verdict.append(
      m.ok ? drawnCheck('perm-ico') : icon('close', 'perm-ico'),
      el('span', null, t('label.' + m.label) === 'label.' + m.label ? m.label : t('label.' + m.label))
    );
    if (acts) acts.replaceWith(verdict);
    else node.append(verdict);
    // Once it's answered only what you chose stays: the options you didn't take
    // and the empty writing line have nothing left to say.
    for (const opts of node.querySelectorAll('.opts')) {
      for (const b of opts.querySelectorAll('.opt:not(.on)')) b.remove();
    }
    for (const own of node.querySelectorAll('.own')) {
      const field = own.querySelector('.own-input');
      if (own.classList.contains('on') && field) {
        own.replaceChildren(icon('pencil', 'own-ico'), el('span', 'own-said', field.value.trim()));
      } else {
        own.remove();
      }
    }
    if (!bulk) toBottom();
  }

  // ---------- the plan, saved ----------
  //
  // In plan mode nobody approves the plan: it is already saved, and it gets run later
  // in a new conversation. So no Yes/No here — the card says the plan's name (that is
  // what you will look for afterwards), where it lives, and hands over the sentence
  // that starts it. It takes the place of the ExitPlanMode card, which the engine
  // closes with a refusal on purpose and would otherwise read as a failure.
  const plansShown = new Set();

  function planReadyCard(m) {
    if (!m.id || plansShown.has(m.id)) return;
    plansShown.add(m.id);
    const node = el('div', 'msg perm plan-ready card-hover');
    const head = el('div', 'head');
    head.append(icon('list', 'perm-ico'), el('span', 'title', t('plan.ready')));
    node.append(head, el('div', 'pr-name', m.name || ''), el('div', 'pr-path', m.path || ''));
    if (m.plan) {
      const body = el('div', 'plan');
      body.replaceChildren(...markdown(m.plan));
      node.append(body);
    }
    const acts = el('div', 'acts');
    const open = button('ok', 'open', t('plan.open'));
    open.addEventListener('click', () => vscode.postMessage({ cmd: 'openFile', path: m.path }));
    const copy = button('always', 'copy', t('plan.copy'));
    let back = 0;
    copy.addEventListener('click', () => {
      // Straight to the extension's clipboard: this is the one sentence that has to
      // arrive whole, in a new conversation, and the page's own clipboard can refuse.
      vscode.postMessage({ cmd: 'copy', text: t('plan.run', { path: m.path }) });
      copy.replaceChildren(drawnCheck(), el('span', null, t('plan.copied')));
      clearTimeout(back);
      back = setTimeout(() => copy.replaceChildren(icon('copy'), el('span', null, t('plan.copy'))), 1500);
    });
    acts.append(open, copy, el('span', 'pr-hint', t('plan.hint')));
    node.append(acts);
    node.setAttribute('role', 'status');
    node.setAttribute('aria-label', t('plan.ready') + ': ' + (m.name || ''));

    const call = tools.get(m.id);
    if (call) {
      tools.delete(m.id);
      if (bulk) node.classList.add('replayed');
      seen.unobserve(call);
      call.replaceWith(node);
      seen.observe(node);
      if (!bulk) toBottom();
    } else add(node);
    if (!bulk) say(t('plan.ready') + ': ' + (m.name || ''));
  }

  // ---------- errors ----------
  //
  // Whatever the engine sends is what you get: sometimes a sentence, often a message
  // written for whoever reads the logs. Here we say what happened and what you can do
  // about it, and the original text stays below for anyone who wants to see it.
  // The wording lives in i18n.js: here we only say which case it is, so an error
  // already on screen reads in whatever language you switch to next time it happens.
  const ERRORS = [
    {
      re: /cli\.js|@anthropic-ai\/claude-code|non trovo la cli|command not found|ENOENT|spawn/i,
      key: 'err.cli',
      keep: false,
    },
    { re: /rate.?limit|\b429\b|too many requests|usage limit/i, key: 'err.rate' },
    { re: /\b401\b|\b403\b|unauthor|authentic|not logged in|invalid api key|oauth/i, key: 'err.auth' },
    { re: /credit|billing|insufficient|payment/i, key: 'err.credit' },
    {
      re: /prompt is too long|context (window|length|limit)|too many tokens|exceeds? .{0,20}tokens/i,
      key: 'err.context',
    },
    {
      re: /ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|socket hang up|network|offline/i,
      key: 'err.net',
    },
    { re: /interrupt|interrott|abort|cancell?ed|annullat/i, key: 'err.stopped', calm: true },
    {
      re: /exit(ed)? (with )?code|process (exited|terminated|died)|SIGTERM|SIGKILL|killed/i,
      key: 'err.exit',
    },
  ];

  function readableError(raw) {
    const s = String(raw || '').trim() || t('err.none');
    for (const e of ERRORS) {
      if (e.re.test(s)) {
        return {
          title: t(e.key + '.title'),
          hint: t(e.key + '.hint'),
          calm: !!e.calm,
          raw: e.keep === false ? '' : s,
        };
      }
    }
    // A message already written for a person gets shown as it is: rewriting it
    // would mean hiding it.
    if (s.length <= 220 && !/\n|Error:|Exception|\bat .+:\d+|[{}]/.test(s)) {
      return { title: s, hint: '', calm: false, raw: '' };
    }
    return {
      title: t('err.generic.title'),
      hint: t('err.generic.hint'),
      calm: false,
      raw: s,
    };
  }

  function errorCard(message) {
    const e = readableError(message);
    const node = el('div', 'msg err' + (e.calm ? ' calm' : ''));
    const body = el('div', 'err-body');
    body.append(el('div', 'err-title', e.title));
    if (e.hint) body.append(el('div', 'err-hint', e.hint));
    if (e.raw && e.raw !== e.title) {
      const det = document.createElement('details');
      det.className = 'err-raw';
      det.append(el('summary', null, t('err.details')), el('pre', null, e.raw.slice(0, 4000)));
      body.append(det);
    }
    node.append(icon(e.calm ? 'stop-circle' : 'alert-circle'), body);
    add(node);
  }

  // ---------- waiting ----------
  let waiting = null;
  function showWaiting() {
    if (waiting) return;
    waiting = el('div', 'msg pulse');
    // Two movements, not one: the pulsing halo says "it's working", the spinning
    // gradient says "it's still alive". Together they are the wait.
    const orb = el('span', 'orb');
    orb.append(el('span', 'thinking-ring'), el('span', 'dot thinking-halo'));
    waiting.append(orb, el('span', 'pulse-label', t('msg.thinking')));
    add(waiting);
  }
  function hideWaiting() {
    // An older page being built off screen is yesterday: the pulse at the bottom is
    // about now, and stays.
    if (!waiting || sink) return;
    seen.unobserve(waiting);
    waiting.remove();
    waiting = null;
  }

  // ---------- history ----------
  const drawer = $('drawer');

  function fmtAgo(ms) {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 90) return t('ago.now');
    const m = Math.round(s / 60);
    if (m < 60) return t('ago.min', { n: m });
    const h = Math.round(m / 60);
    if (h < 24) return h === 1 ? t('ago.hour') : t('ago.hours', { n: h });
    const g = Math.round(h / 24);
    return g === 1 ? t('ago.yesterday') : t('ago.days', { n: g });
  }

  function showHistory(items) {
    const list = $('drawerList');
    list.replaceChildren();
    if (!items.length) {
      list.append(el('div', 'drawer-empty', t('drawer.empty')));
    }
    for (const it of items) {
      const row = el('div', 'hrow card-hover');
      const open = el('button', 'hopen');
      open.type = 'button';
      open.append(el('span', 'hsummary', it.summary), el('span', 'hwhen', fmtAgo(it.when)));
      open.addEventListener('click', () => {
        vscode.postMessage({ cmd: 'open', id: it.id });
        closeDrawer();
      });
      row.append(open);
      list.append(row);
    }
    drawer.hidden = false;
  }

  /**
   * Hide after the exit animation — but not only after that: if the system has
   * animations turned off, `animationend` never arrives and the panel would sit
   * there open forever. The safety net is a timer a little longer than the
   * animation.
   */
  function hideAfterClosing(node, ms) {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      node.hidden = true;
      node.classList.remove('closing');
      node.removeEventListener('animationend', finish);
    };
    node.classList.add('closing');
    node.addEventListener('animationend', finish);
    setTimeout(finish, ms || 320);
  }

  function closeDrawer() {
    if (drawer.hidden) return;
    hideAfterClosing(drawer);
  }

  $('btnHistory').addEventListener('click', () => toggleHistory());
  $('drawerClose').addEventListener('click', closeDrawer);

  // ---------- what it cost ----------
  // The tokens are the ones from the last turn: how much context the conversation is
  // carrying right now. What you spend is read in the context panel — the header
  // chip that used to show it here is gone, and so is the code that filled it.
  const fmtTokens = (n) =>
    n >= 1000000 ? (n / 1000000).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 1000) + 'k' : String(n);

  /**
   * "claude-opus-5-5[1m]" → "Opus 5.5". No list of models in here: whatever the engine
   * answers with reads the same way the cards do, and a model that ships tomorrow
   * needs nobody to come and add it. The date some ids carry ("-20250929") is
   * dropped: it's an id, not something you read at the end of a turn.
   */
  function servedLabel(id) {
    const bare = String(id || '')
      .replace(/\[.*$/, '')
      .replace(/^claude-/, '');
    if (!bare) return '';
    const [fam, ...rest] = bare.split('-');
    const ver = rest.filter((p) => !/^\d{6,}$/.test(p)).slice(0, 2).join('.');
    return fam.charAt(0).toUpperCase() + fam.slice(1) + (ver ? ' ' + ver : '');
  }

  /**
   * "Ha rotto qualcosa e lo sta chiudendo."
   *
   * L'estensione guarda le sottolineature rosse che l'editor ha gia' calcolato sui
   * soli file che il turno ha toccato, tiene quelle che prima non c'erano, e le
   * rimanda indietro. Il turno riparte da solo: e' comodo finche' si vede, quindi si
   * vede — con quante ne restano, in quali file, e a che giro siamo.
   *
   * `gaveUp`: i giri sono finiti e gli errori no. Si smette e si dice, invece di
   * riprovare la stessa correzione a spese tue.
   */
  function autofixCard(m) {
    const node = el('div', 'msg fixcard' + (m.gaveUp ? ' bad' : ''));
    node.append(icon(m.gaveUp ? 'alert-circle' : 'refresh', 'fix-ico'));
    const body = el('div', 'fix-body');
    body.append(
      el(
        'div',
        'fix-head',
        t(m.gaveUp ? 'fix.gaveup' : 'fix.on', { n: m.n, round: m.round, max: 2 })
      )
    );
    const files = (m.files || []).slice(0, 4);
    if (files.length) {
      const row = el('div', 'fix-files');
      for (const p of files) {
        const b = el('button', 'recap-file', p.split(/[\\/]/).pop() || p);
        b.type = 'button';
        b.title = p;
        b.addEventListener('click', () => vscode.postMessage({ cmd: 'openFile', path: p }));
        row.append(b);
      }
      if ((m.files || []).length > files.length) {
        row.append(el('span', 'recap-more', t('recap.more', { n: m.files.length - files.length })));
      }
      body.append(row);
    }
    node.append(body);
    return node;
  }

  /**
   * The line that closes a turn: it went well or it didn't, how long it took,
   * how many steps, how much context it's carrying now. Four facts on one line —
   * the answer above says what was done, this says what it cost.
   */
  function turnRecap(m) {
    const node = el('div', 'msg recap' + (m.ok === false ? ' bad' : ''));
    node.append(m.ok === false ? icon('alert-circle', 'recap-ico') : drawnCheck('recap-ico'));
    const body = el('div', 'recap-body');
    const paths = [...filesTouched.keys()];

    // Line one — the outcome, the size of the change, the time. Three facts, in the
    // order you want them: whether it worked, what it moved, how long you waited.
    const chips = el('div', 'recap-chips');
    const chip = (text, cls) => chips.append(el('span', 'recap-chip' + (cls ? ' ' + cls : ''), text));
    chip(t(m.ok === false ? 'recap.stopped' : 'recap.done'), 'strong');
    if (paths.length) {
      chip(t(paths.length === 1 ? 'recap.file' : 'recap.files', { n: paths.length }), 'files');
    }
    // Tested or not, said from what actually ran after the last edit.
    if (paths.length && checksKnown) {
      const after = checks.filter((c) => c.at > lastEditAt);
      const last = after[after.length - 1];
      const n = chips.childElementCount;
      if (!last) chip(t('recap.untested'), 'untested');
      else if (last.ok === false) chip(t('recap.testFailed'), 'testbad');
      else chip(t('recap.tested'), 'tested');
      chips.children[n].title = last ? last.cmd : t('recap.untestedWhy');
    }
    if (m.durationMs) chip(clock(m.durationMs));
    // Who actually answered. It closes the row because it's the receipt, not the
    // headline — but it is always there, on every turn: the day the model gets
    // picked for you, the one that did the work must never be something you have to
    // go and look for. The effort rides along when there is one to name ('' is
    // whatever the CLI works at, which is not a choice anybody made).
    const who = servedLabel(m.model);
    if (who) {
      const level = m.effort ? ' · ' + effortLabel(m.effort) : '';
      chip(who + level, 'model fam-' + modelFamily({ value: m.model, resolved: m.model }));
    }
    body.append(chips);

    // Line two — which files, by name, each one click from the editor. "3 files
    // changed" is a number; "auth.ts, login.tsx" is something you can go and check.
    if (paths.length) {
      const files = el('div', 'recap-files');
      for (const p of paths.slice(0, RECAP_FILES)) {
        const b = el('button', 'recap-file', p.split(/[\\/]/).pop() || p);
        b.type = 'button';
        b.title = p; // the full path, for when two folders hold the same name
        b.addEventListener('click', () => vscode.postMessage({ cmd: 'openFile', path: p }));
        files.append(b);
      }
      if (paths.length > RECAP_FILES) {
        files.append(el('span', 'recap-more', t('recap.more', { n: paths.length - RECAP_FILES })));
      }
      body.append(files);
      // A second pair of eyes that didn't write the code: an Opus reviewer with a
      // clean context, given the diff and not the author's conclusions. Only on the
      // live turn — on an old one the diff is no longer what it changed.
      if (!bulk) {
        const rev = el('button', 'recap-review');
        rev.type = 'button';
        rev.append(icon('eye'), el('span', null, t('recap.review')));
        rev.title = t('recap.reviewWhy');
        rev.addEventListener('click', () => {
          rev.disabled = true;
          vscode.postMessage({ cmd: 'send', text: reviewPrompt(paths) });
        });
        files.append(rev);
      }
    }

    // Line three — what it cost. Worth having, never the headline, so it is dimmer
    // and last instead of sitting in the same row as the result.
    const meta = [];
    if (stepsN) meta.push(t(stepsN === 1 ? 'act.step' : 'act.steps', { n: stepsN }));
    if (m.tokens) meta.push(t('recap.context', { n: fmtTokens(m.tokens) }));
    if (meta.length) body.append(el('div', 'recap-meta', meta.join(' · ')));

    node.append(body);
    add(node);
  }

  /** Other live sessions in this project: a count in the header, who and where in its tooltip. */
  function paintNeighbours(items) {
    const chip = document.getElementById('nbChip');
    chip.hidden = !items.length;
    if (!items.length) return;
    document.getElementById('nbN').textContent = String(items.length);
    const who = items.map((n) => (n.worktree ? t('nb.inWorktree', { name: n.name, wt: n.worktree }) : t('nb.here', { name: n.name })));
    const label = t(items.length === 1 ? 'nb.one' : 'nb.many', { n: items.length }) + '\n' + who.join('\n');
    chip.title = label;
    chip.setAttribute('aria-label', label);
  }

  /** The message the review button sends: what to check, never what to conclude. */
  function reviewPrompt(paths) {
    return (
      'Have the changes of the last turn reviewed by an independent reviewer: launch one Agent with ' +
      'model "opus" and give it only the diff of these files (git diff, or the files themselves if they ' +
      'are new) and what the change was meant to do — not your conclusions, not "it works". Ask it for ' +
      'real bugs, edge cases and regressions with file:line and a concrete repro, ranked. Then verify ' +
      'each finding yourself, fix the confirmed ones, run the checks again, and tell me what was ' +
      'confirmed, what was fixed and what was wrong.\n\nFiles:\n' +
      paths.map((p) => '- ' + p).join('\n')
    );
  }

  /**
   * The send arrow: a paper plane, the one everybody already knows from every
   * chat they've used.
   *
   * It's drawn here rather than pulled from the sprite for the same reason as
   * before — the sprite's "navigate" is a jet tip that has to be rotated 45° to
   * point the right way, and a rotated asymmetric glyph never sits in the middle
   * of its square. This plane is built flat inside the 24-box, its body centred
   * on y=12, with the notch cut into the tail: it flies to the right without
   * being turned, so "centred" stays a property of the drawing.
   */
  function sendArrow() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'ico send-arrow');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute(
      'd',
      'M21.4 11.13 4.07 3.5a1 1 0 0 0-1.4 1.15l1.6 6.05a1 1 0 0 0 .8.72L12.3 12.5l-7.23 1.08a1 1 0 0 0-.8.72l-1.6 6.05a1 1 0 0 0 1.4 1.15l17.33-7.63a1 1 0 0 0 0-1.74z'
    );
    p.setAttribute('fill', 'currentColor');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '0.7');
    p.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(p);
    return svg;
  }

  /** Stop: a full square, no ring around it. Same box, so it can't drift. */
  function stopSquare() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'ico stop-square');
    svg.setAttribute('viewBox', '0 0 24 24');
    const r = document.createElementNS(SVG, 'rect');
    r.setAttribute('x', '6');
    r.setAttribute('y', '6');
    r.setAttribute('width', '12');
    r.setAttribute('height', '12');
    r.setAttribute('rx', '2.5');
    r.setAttribute('fill', 'currentColor');
    svg.appendChild(r);
    return svg;
  }

  // ---------- what it's doing, right now ----------
  //
  // The chat can stay still for a minute while a tool chews on something, and a
  // still chat looks like a stuck chat. This pill lives in the header, beside the
  // mode switch, and says two things: what state it's in and how long the turn has
  // been going. The clock ticks every second — a moving clock is the cheapest
  // proof that nothing is frozen — and if nothing has happened for a while it
  // says that too, instead of leaving you to guess.
  //
  // The step count still gets kept (`stepsN`) — it's worth reading once, at the
  // end, in the recap. It's not worth a chip that changes every two seconds up
  // here, and neither was the command line it used to repeat from the thread.
  const actBar = $('activity');
  const actWhat = $('actWhat');
  const actTime = $('actTime');
  let actStart = 0;
  let actLast = 0;
  let actKey = 'act.working';
  let actVars = null;
  let stepsN = 0;
  /**
   * The files this turn wrote to, in the order it first touched them. A recap that
   * only counts steps and tokens tells you what the turn cost and not what it did;
   * after ten minutes away the question is "what did it change", and the answer was
   * scattered across a dozen collapsed cards you had to scroll back through.
   */
  const filesTouched = new Map();
  /** Past this many names the line stops being a summary and becomes a list. */
  const RECAP_FILES = 5;
  /**
   * What the turn ran to check its own work, and when the last edit happened, both
   * as a step number. The recap says "tested" only if a check ran AFTER the last
   * edit — a test that passed before the final change proves nothing about it — and
   * says nothing at all when the turn began on an earlier page it can't see: a
   * wrong "tested" is worse than no badge.
   */
  const checks = [];
  let lastEditAt = 0;
  let checksKnown = true;
  const CHECK_RE =
    /\b(jest|vitest|pytest|mocha|tsc|eslint|ruff|mypy|phpunit|rspec|playwright test)\b|\b(test|tests|typecheck|lint|build)\b|[-_.]check\b|\bcargo (test|check|build)\b|\bgo (test|vet|build)\b/;
  let actTimer = 0;

  const clock = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  };

  function paintActivity() {
    if (!actBar || actBar.hidden) return;
    const now = Date.now();
    const quiet = now - actLast;
    actWhat.textContent = actVars ? t(actKey, actVars) : t(actKey);
    actTime.textContent = clock(now - actStart);
    // Twelve seconds with nothing new is where the doubt starts: better to say
    // "still on it" than to let the silence say "it crashed".
    actBar.classList.toggle('quiet', quiet > 12000);
    actBar.dataset.quiet = quiet > 12000 ? t('act.quiet', { n: Math.round(quiet / 1000) }) : '';
  }

  // What a screen reader hears. The thread can't be a live region — it would read
  // every streamed token — so the one sentence the pill already writes is mirrored
  // here instead, and only when it actually changes: the pill repaints every second
  // to move its clock, and re-announcing "Reading store.ts" once a second is worse
  // than saying nothing.
  const sayNode = $('say');
  let saidLast = '';
  function say(text) {
    if (!sayNode || !text || text === saidLast) return;
    saidLast = text;
    sayNode.textContent = text;
  }

  /** Every event that means "it's alive" passes through here. */
  function activity(key, vars) {
    // A page of history is not news: the pill and the screen reader stay on what is
    // happening now, instead of reading out a hundred steps of yesterday.
    if (bulk) return;
    actKey = key;
    actVars = vars || null;
    actLast = Date.now();
    paintActivity();
    say(vars ? t(key, vars) : t(key));
  }

  /**
   * `since`: the turn was already running when this face arrived (a conversation
   * switch, a tab opened halfway). The clock starts from when it really started, and
   * the steps the page of history has just counted stay counted — before, both went
   * back to zero at every switch.
   */
  function startActivity(since) {
    if (!actBar) return;
    actStart = since || Date.now();
    actLast = Date.now();
    if (!since) {
      stepsN = 0;
      filesTouched.clear();
      checks.length = 0;
      lastEditAt = 0;
    }
    actKey = 'act.working';
    actVars = null;
    actBar.hidden = false;
    // The header rearranges itself around the pill: in the narrow face the
    // wordmark steps aside to make room for it (see chat.css).
    actBar.parentElement.classList.add('busy');
    paintActivity();
    clearInterval(actTimer);
    actTimer = setInterval(paintActivity, 1000);
  }

  function stopActivity() {
    if (!actBar) return;
    clearInterval(actTimer);
    actTimer = 0;
    actBar.hidden = true;
    actBar.parentElement.classList.remove('busy');
    actBar.classList.remove('quiet');
  }

  // ---------- busy ----------
  let busy = false;
  function setBusy(v, since) {
    busy = v;
    sendBtn.classList.toggle('stop', v);
    sendBtn.title = v ? t('composer.stop') : t('composer.send');
    sendBtn.replaceChildren(v ? stopSquare() : sendArrow());
    if (v) {
      showWaiting();
      if (!actTimer) startActivity(since);
      // Switched from one conversation at work to another at work: the clock that was
      // running belonged to the first one.
      else if (since) actStart = since;
    } else {
      hideWaiting();
      stopActivity();
    }
  }

  /**
   * The images and the files that travel with a message.
   *
   * Drawn once and used in both the places a message can be: down in the thread once
   * it has gone, and up above the writing field while it is still queued. Same
   * shapes, same clicks — a PDF you attached has to look like the same PDF in both,
   * or you are left wondering whether it really went with it.
   *
   * Images go on top, above the words, exactly where they sat in the composer while
   * you were writing. Everything else travelled as a path, so without a chip the
   * message would show nothing at all: a PDF simply disappeared on Enter while a PNG
   * stayed put. The chip is the way back in, too — three messages later you can still
   * open what you attached without going to look for it.
   */
  function attachRows(images, files) {
    const out = [];
    if (images && images.length) {
      const box = el('div', 'uimgs');
      for (const im of images) {
        const src = `data:${im.mime};base64,${im.data}`;
        const thumb = document.createElement('img');
        thumb.className = 'uimg';
        thumb.src = src;
        thumb.alt = window.I18N.t('composer.attachedImage');
        thumb.addEventListener('click', () => openLightbox(src));
        box.append(thumb);
      }
      out.push(box);
    }
    if (files && files.length) {
      const box = el('div', 'ufiles');
      for (const f of files) {
        const chip = el('span', 'att att-file' + (f.path ? ' att-open' : ''));
        chip.title = f.path ? t('composer.previewFile', { name: f.name }) : f.name;
        const info = el('span', 'att-info');
        info.append(el('span', 'att-name', f.name));
        if (f.size) info.append(el('span', 'att-size', humanSize(f.size)));
        if (f.path) {
          chip.addEventListener('click', (e) => {
            e.stopPropagation();
            vscode.postMessage({ cmd: 'preview', path: f.path });
          });
        }
        chip.append(icon(fileIcon(f.name)), info);
        box.append(chip);
      }
      out.push(box);
    }
    return out;
  }

  // ---------- messages from the extension ----------
  // One function and not the listener itself: the events inside a page of history
  // go through exactly the same road as the live ones (see `drawPage`).
  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (!m || !m.k) return;
    handle(m);
  });

  function handle(m) {
    switch (m.k) {
      case 'hello': {
        // The first greeting of this page, or a switch to another conversation (the
        // office changes them without reloading anything).
        const firstHello = !convKey;
        // In a tab the text column stays narrow: lines two metres long don't get
        // read. The "open as tab" button disappears when you're already there.
        document.body.classList.toggle('wide', m.surface === 'panel');
        $('btnTab').hidden = m.surface === 'panel';
        // The context alongside only makes sense where there's room: in the tab.
        $('btnCtx').hidden = m.surface !== 'panel';
        // L'ufficio, stessa storia ma per un motivo diverso: nella barra laterale il
        // bottone ce l'ha gia' VS Code sulla testata della vista, e uno in piu' qui
        // dentro strizzerebbe la pillola dello stato fino a tagliarne le parole. Nella
        // scheda quella testata non esiste, e senza questo l'ufficio non si aprirebbe
        // da nessuna parte.
        $('btnOffice').hidden = m.surface !== 'panel';
        // And a tab can be closed; the sidebar can't. There's no button for it any
        // more — the header was crowded and VS Code already draws an X on the tab —
        // but Alt+W still has to know where it is.
        isTab = m.surface === 'panel';
        if (m.surface === 'panel') showRail((vscode.getState() || {}).rail !== false);
        cwd = m.cwd || '';
        if (m.tip) currentTip = m.tip;
        // Whatever was in the box when this face last went away.
        //
        // Solo al primo saluto della pagina. Un `hello` con un'altra chiave vuol dire
        // che la faccia e' passata a un'altra conversazione (l'ufficio le cambia senza
        // ricaricare): nella casella va la bozza di quella, e la tua resta alla sua.
        if (m.key && convKey && m.key !== convKey) {
          takeDraft(m.key, m.sid || '');
        } else if (!convKey) {
          const { draft, att } = vscode.getState() || {};
          if (draft && !input.value) {
            input.value = draft;
            grow();
            input.setSelectionRange(draft.length, draft.length);
          }
          // E gli allegati che c'erano: dopo un reload o un riavvio sono ancora li'.
          if (att && !images.length && !files.length) putAtt(att);
        }
        if (m.key) convKey = m.key;
        // A conversation is coming right behind this greeting: the empty screen would
        // start typing itself out for a tenth of a second, only to be thrown away.
        if (m.past) {
          emptyStop();
          clearLog();
        } else showEmpty();
        // Opening animation: the tab comes in whole, while the side panel
        // (which is always there) sticks to its own conversation. Only when the page
        // opens: on a switch the thread already slides in (see `swapLog`), and the
        // whole column zooming in on top of that every time was motion — and work —
        // for nothing.
        if (firstHello) {
          if (m.surface === 'panel') playTabIn();
          log.classList.remove('fresh-open');
          void log.offsetWidth;
          log.classList.add('fresh-open');
        }
        break;
      }
      // The tail of the conversation, in one message. The older pages come when you
      // scroll up to them (`older`).
      case 'replay':
        drawPage(m);
        break;
      case 'older':
        drawOlder(m);
        break;
      case 'reset':
        // La bozza si mette da parte adesso, sotto la conversazione che se ne va: e'
        // l'ultimo momento in cui la faccia sa ancora qual era. Se poi arriva un
        // `hello` con un'altra chiave la casella passa all'altra (`takeDraft`); se no
        // e' la stessa chat che ricomincia, e il testo resta dov'e'.
        draftAtSid = false;
        keepDraft();
        // Conversazione cambiata: il conto di prima non e' piu' il tuo. Torna al
        // primo quadro dei consumi che arriva, con l'id nuovo.
        mySid = '';
        paintTok();
        cache = null;
        paintCache();
        blocks.clear();
        tools.clear();
        asks.clear();
        agentAsks.clear();
        agentLogs.clear();
        agentBoard = null;
        if (agentMap.isOpen()) agentMap.open({ kind: 'closed' });
        paintAgents();
        plansShown.clear();
        waiting = null;
        stepsN = 0;
        filesTouched.clear();
      checks.length = 0;
      lastEditAt = 0;
        lastUser = null;
        // The pages belonged to the conversation that is leaving: the row on top goes
        // before the thread is handed to the ghost, and an answer still on its way
        // will not match any more.
        setOlder(false);
        pageEpoch = 0;
        // Con la conversazione se ne va anche la fila: quei messaggi erano per lei.
        clearQueued();
        // A new conversation is a new empty screen, so it earns a new tip.
        if (m.tip) currentTip = m.tip;
        // the previous conversation scrolls out while the new one takes its place.
        // On a switch the greeting right behind decides whether there is an empty
        // screen to draw; while a transcript is read from disk its page is a moment
        // away — in both cases the empty screen would only flash.
        swapLog(m.swap || m.wait ? () => {} : showEmpty);
        break;
      case 'mode':
        paintMode(m.value);
        break;
      case 'prefs':
        prefs = Object.assign({}, prefs, m.value || {});
        // The extension is the one that remembers which language you chose — this
        // is where a freshly opened tab finds out, and where a change made in the
        // other face of the chat lands.
        window.I18N.set(prefs.lang || 'en');
        paintCfg();
        // La pelle dell'ufficio sta con le altre preferenze: si ricorda fra una
        // finestra e l'altra, e la stanza la indossa anche se non e' ancora montata.
        if (window.OFFICE) window.OFFICE.pelle(prefs.skin);
        // E la vista: piatta o in 3D. Stessa strada della pelle.
        if (window.OFFICE) window.OFFICE.vista(prefs.office3d);
        break;
      case 'models':
        models = m.items || [];
        paintCfg();
        break;
      // The extension decides whether it's time to play a sound: it's the only one
      // that knows if the window is in front of you. Here we just play it.
      case 'chime':
        if (window.Chime) window.Chime.play(m.sound, m.event, m.volume);
        break;
      case 'history':
        showHistory(m.items || []);
        break;
      case 'ctx':
        lastCtx = m.d;
        paintTok();
        rail.render(m.d);
        // Stessi dati, seconda faccia: la colonna dice quanto contesto resta a
        // ognuna, l'ufficio dice chi c'e' e chi sta lavorando. Si ridipinge anche
        // da spento — quando la scheda torna sull'ufficio la stanza e' gia'
        // giusta, invece di essere ferma al giro prima per un secondo e mezzo.
        if (window.OFFICE) window.OFFICE.render(m.d);
        break;
      // "Claude Studio: L'ufficio" da fuori: dal comando o dalla testata della
      // barra laterale. Apre la scheda e la mette subito sulla faccia giusta.
      case 'view':
        showOffice(m.value === 'office');
        break;
      // I passi stanno nella stessa colonna, sotto l'ultima card: arrivano a parte
      // perche' cambiano al ritmo di Claude, non a quello dei consumi.
      // E all'ufficio, che dei passi fa gente: ogni sub-attivita' e' un impiegato
      // che entra dalla porta, si mette accanto al capo che l'ha aperta e se ne va
      // quando ha finito.
      case 'tasks':
        rail.renderTasks(m.d);
        if (window.OFFICE) window.OFFICE.renderTasks(m.d);
        agentBoards = m.d || {};
        agentBoard = agentBoards[mySid] || null;
        paintAgents();
        break;
      // La trascrizione di un agente, chiesta aprendola: vuota = non c'e' ancora, restano i passi.
      case 'agent_log':
        if (m.items && m.items.length) {
          // Le ultime aperte e basta: una trascrizione e' lunga, e restavano tutte fino al cambio di conversazione.
          agentLogs.delete(m.id);
          agentLogs.set(m.id, m.items);
          for (const k of agentLogs.keys()) if (agentLogs.size > MAX_AGENT_LOGS) agentLogs.delete(k);
        }
        paintAgents();
        break;
      case 'commands':
        commands = m.items || [];
        // The empty screen *is* the command list, so it has to be repainted when the
        // list finally arrives — otherwise a new tab keeps showing "loading commands"
        // until the first message replaces the screen entirely.
        if (log.querySelector('.empty')) showEmpty();
        break;
      case 'files':
        showFiles(m.items || []);
        break;
      case 'attached':
        for (const a of m.items || []) addAttachment(a, !!m.reread);
        paintAttach();
        break;
      // The contents of an attachment, come back to be looked at. Only what a page can
      // really draw arrives here — everything else the extension has already opened in
      // the program that handles it, and sends nothing.
      case 'preview':
        openLightbox(m);
        break;
      case 'selection':
        selection = m.file ? { file: m.file, lines: m.lines } : null;
        // every new selection starts out attached: that's what you'd expect
        useSelection = true;
        paintAttach();
        break;
      case 'ask':
        hideWaiting();
        askCard(m);
        activity('act.asking');
        if (m.agentId) {
          agentAsks.set(m.id, { agentId: m.agentId, tool: m.tool, title: m.title, detail: m.detail });
          paintAgents();
        }
        break;
      case 'ask_done':
        if (agentAsks.delete(m.id)) paintAgents();
        askDone(m);
        if (busy && !bulk) showWaiting();
        break;
      case 'plan_ready':
        hideWaiting();
        planReadyCard(m);
        break;
      case 'recalled':
        recalledRow(m);
        break;
      case 'session':
        // The model icon in the header was removed:
        // the model gets picked in the settings.
        break;
      // Quale conversazione sta in questa scheda. Non si disegna: si mette da parte
      // qui e basta, perche' questa memoria e' l'unica che appartiene alla singola
      // scheda e sopravvive a "Developer: Reload Window". Al ritorno VS Code la
      // ridà all'estensione, che riapre in ogni scheda la sua invece di lasciarne
      // una sola in piedi. Vuota = schermata nuova, niente da riaprire.
      case 'sid':
        vscode.setState(Object.assign({}, vscode.getState() || {}, { sid: m.id || '' }));
        mySid = m.id || '';
        paintTok();
        paintCache();
        agentBoard = agentBoards[mySid] || null;
        paintAgents();
        // La conversazione su cui la faccia e' appena passata sa adesso il suo id: se
        // aveva una bozza messa da parte, e tu non hai ancora scritto niente, torna.
        if (draftAtSid && mySid) {
          draftAtSid = false;
          const st = vscode.getState() || {};
          const old = (st.drafts || {})[mySid];
          const oldAtt = (st.atts || {})[mySid];
          if ((old || oldAtt) && !input.value && !images.length && !files.length) {
            input.value = old || '';
            grow();
            if (oldAtt) putAtt(oldAtt);
            writeDraft();
          }
        }
        break;
      case 'tabs':
        paintTabs(m.items || []);
        // Le conversazioni della scheda si mettono da parte: dopo un reload della
        // finestra le chiavi non esistono piu', gli id sul disco si'. E' quello che
        // permette all'ufficio di tornare con dentro la stessa gente.
        vscode.setState(
          Object.assign({}, vscode.getState() || {}, {
            sids: (m.items || []).map((x) => x.sid).filter(Boolean),
          })
        );
        break;
      case 'user': {
        // On a page of history a message of yours opens a new turn: its steps and its
        // files count from here. Live, the same happens when the turn starts (see
        // `startActivity`) — the page has no `busy` to tell it.
        if (bulk) {
          stepsN = 0;
          filesTouched.clear();
      checks.length = 0;
      lastEditAt = 0;
        }
        const n = el('div', 'msg user');
        lastUser = n;
        // Una pagina vecchia che arriva sopra non e' il tuo ultimo messaggio.
        if (!sink) setPin(m, n);
        n.append(...attachRows(m.images, m.files));
        if (m.text) n.append(el('div', 'utext', m.text));
        // Torna a prima di questo messaggio.
        //
        // I checkpoint c'erano da sempre — com'era ogni file un attimo prima che
        // Claude lo toccasse — ma l'unica porta era "/rewind" e un elenco a scelta
        // rapida in cui riconoscere il proprio messaggio da settanta caratteri. Il
        // punto pero' e' esattamente qui, accanto al messaggio che l'ha aperto: e'
        // dove lo cerchi guardando. Cosa rimettere a posto — codice, conversazione o
        // tutti e due — lo chiede ancora l'estensione, perche' riscrivere dei file e'
        // roba che si conferma.
        if (typeof m.cp === 'number') {
          const back = el('button', 'rewind');
          back.type = 'button';
          back.title = t('msg.rewind');
          back.setAttribute('aria-label', t('msg.rewind'));
          back.append(icon('arrow-undo'));
          back.addEventListener('click', () =>
            vscode.postMessage({ cmd: 'rewind', id: m.cp })
          );
          n.append(back);
        }
        add(n);
        break;
      }
      // Scritto mentre Claude lavorava: aspetta sopra la barra di scrittura invece
      // di entrare nel discorso come se fosse gia' partito.
      case 'queued':
        addQueued(m);
        break;
      case 'unqueued':
        dropQueued(m);
        break;
      // Il turno che riparte da solo per chiudere gli errori che ha appena aperto.
      // Ha una card sua e non entra come un messaggio tuo: un turno che riparte in
      // silenzio e' la cosa piu' inquietante che un pannello possa fare.
      case 'autofix':
        // A fix round is a turn of its own: on a page of history its steps count from
        // here, like after a message of yours (pages.ts counts it the same way).
        if (bulk) {
          stepsN = 0;
          filesTouched.clear();
      checks.length = 0;
      lastEditAt = 0;
        }
        add(autofixCard(m));
        break;
      case 'turn_start':
        hideWaiting();
        activity('act.thinking');
        break;
      case 'block_start':
        hideWaiting();
        m.kind === 'thinking' ? thinkBlock(m.id, m.parent) : textBlock(m.id, m.parent);
        activity(m.kind === 'thinking' ? 'act.reasoning' : 'act.writing');
        break;
      case 'delta':
        hideWaiting();
        appendDelta(m.id, m.kind || 'text', m.text, m.parent);
        activity(m.kind === 'thinking' ? 'act.reasoning' : 'act.writing');
        break;
      case 'block_final':
        finalize(m.id, m.kind, m.text, m.parent);
        break;
      case 'tool_start':
        hideWaiting();
        toolStart(m.id, m.name, m.input, m.parent);
        stepsN++;
        // Only the tools that actually write. A Read of the same path is not a change,
        // and counting it would make the recap claim edits that never happened.
        if (DIFF_TOOLS[m.name] && m.input && typeof m.input === 'object') {
          const wrote = m.input.file_path || m.input.path;
          if (typeof wrote === 'string' && wrote) {
            filesTouched.set(wrote, (filesTouched.get(wrote) || 0) + 1);
            lastEditAt = stepsN;
          }
        }
        if (m.name === 'Bash' && m.input && CHECK_RE.test(String(m.input.command || ''))) {
          checks.push({ id: m.id, cmd: String(m.input.command), at: stepsN, ok: null });
        }
        // The name of the tool and nothing else: what it's running is already
        // written in full in the card that just opened in the thread.
        activity('act.tool', { tool: toolName(m.name) });
        break;
      case 'tool_end':
        toolEnd(m.id, m.ok, m.text, m);
        for (const c of checks) if (c.id === m.id) c.ok = m.ok;
        activity('act.working');
        break;
      case 'neighbours':
        paintNeighbours(m.items || []);
        break;
      case 'cache':
        cache = m;
        paintCache();
        break;
      case 'turn_end':
        blocks.clear();
        turnRecap(m);
        break;
      case 'busy':
        setBusy(m.value, m.since);
        break;
      case 'error':
        errorCard(m.message);
        break;
    }
  }

  // ---------- pages of history ----------
  //
  // Coming into a conversation used to mean all of it: every event of the transcript
  // posted one by one — up to four thousand — each drawn, each scrolled to, each
  // making its entrance. Switching conversation in the office took seconds, and the
  // page filled up with cards nobody was going to scroll back to.
  //
  // Now the tail comes in one message and is drawn in one go: no entrances (those
  // messages were already there), no scrolling per piece (a fresh layout of the whole
  // thread every time), no announcements. When you scroll up to the top, the page
  // before arrives the same way and lands above, without moving what you were reading.
  // Where a page starts — never in the middle of something — is decided by the
  // extension (src/chat/pages.ts).

  /** Which version of the conversation the pages on screen belong to (0 = none). */
  let pageEpoch = 0;
  /** The bookmark of the first event on screen: what to ask "before" of. */
  let firstSeq = 0;
  /** The row at the top that says there is more, and fetches it. */
  let olderBox = null;
  let olderBusy = false;
  let olderTimer = 0;
  /** The row is near the top of the window: time to fetch, before you get there. */
  const olderSeen = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) askOlder();
    },
    { root: log, rootMargin: '600px 0px 0px 0px' }
  );

  /** Draws the events of a page with the per-turn counters it starts from. */
  function drawEvents(m) {
    stepsN = (m.carry && m.carry.steps) || 0;
    checksKnown = !stepsN;
    filesTouched.clear();
      checks.length = 0;
      lastEditAt = 0;
    for (const [p, n] of (m.carry && m.carry.files) || []) filesTouched.set(p, n);
    bulk = true;
    try {
      for (const e of m.events || []) handle(e);
    } finally {
      bulk = false;
    }
  }

  /** The tail of a conversation: it takes the whole log, and you land at the bottom. */
  function drawPage(m) {
    if (m.key && convKey && m.key !== convKey) return;
    emptyStop();
    clearLog();
    lastUser = null;
    // The cards these pointed at have just left the log.
    blocks.clear();
    tools.clear();
    asks.clear();
    plansShown.clear();
    pageEpoch = m.epoch || 0;
    firstSeq = m.first || 0;
    if (!(m.events || []).length) {
      showEmpty();
      return;
    }
    drawEvents(m);
    if (m.pin && !pinned) setPin(m.pin);
    setOlder(!!m.more);
    stick = true;
    log.scrollTop = log.scrollHeight;
    afterPage();
  }

  /**
   * A question still waiting for you at the end of the page — the conversation is
   * stuck on it — says so and takes the keyboard, as it did when it arrived.
   */
  function afterPage() {
    let open = null;
    for (const node of asks.values()) if (!node.classList.contains('resolved')) open = node;
    if (open) callAttention(open, open.getAttribute('aria-label') || '');
  }

  /**
   * The page before, landing on top. It is built off screen with counters of its own
   * — the turn running now keeps its steps, its blocks and its pulse — and goes in
   * above the thread in one go, with the scroll moved by exactly what was added: what
   * you were reading stays where it was.
   */
  function drawOlder(m) {
    if ((m.key && convKey && m.key !== convKey) || !pageEpoch || m.epoch !== pageEpoch) return;
    clearTimeout(olderTimer);
    olderBusy = false;
    // An answer to a question asked twice, or for a part already on screen.
    if (!(m.first < firstSeq)) {
      paintOlder();
      return;
    }
    const keep = { steps: stepsN, files: [...filesTouched], blocks: [...blocks], lastUser, checks: [...checks], lastEditAt, checksKnown };
    const frag = document.createDocumentFragment();
    blocks.clear();
    lastUser = null;
    sink = frag;
    try {
      drawEvents(m);
    } finally {
      sink = null;
      stepsN = keep.steps;
      filesTouched.clear();
      checks.length = 0;
      lastEditAt = 0;
      for (const [p, n] of keep.files) filesTouched.set(p, n);
      blocks.clear();
      for (const [k, v] of keep.blocks) blocks.set(k, v);
      // Il messaggio fissato era in questa pagina: adesso c'e' dove portarti.
      if (pinned && !pinned.node && lastUser && !keep.lastUser) pinned.node = lastUser;
      lastUser = keep.lastUser;
      checks.push(...keep.checks);
      lastEditAt = keep.lastEditAt;
      checksKnown = keep.checksKnown;
    }
    const h0 = log.scrollHeight;
    const t0 = log.scrollTop;
    if (olderBox && olderBox.parentNode === log) olderBox.after(frag);
    else log.prepend(frag);
    log.scrollTop = t0 + (log.scrollHeight - h0);
    firstSeq = m.first;
    setOlder(!!m.more);
    // Still near the top (a short page)? The observer only speaks when something
    // changes, and nothing did: asking it again makes it look once more.
    if (olderBox) {
      olderSeen.unobserve(olderBox);
      olderSeen.observe(olderBox);
    }
  }

  /** The row at the top: there while there is more, gone when there is not. */
  function setOlder(more) {
    if (!more) {
      clearTimeout(olderTimer);
      olderBusy = false;
      if (olderBox) {
        olderSeen.unobserve(olderBox);
        olderBox.remove();
        olderBox = null;
      }
      return;
    }
    if (!olderBox) {
      olderBox = el('div', 'log-older');
      const b = el('button', 'log-older-btn');
      b.type = 'button';
      b.append(icon('arrow-up'), el('span', 'log-older-t'));
      b.addEventListener('click', askOlder);
      olderBox.append(b);
    }
    if (log.firstChild !== olderBox) log.prepend(olderBox);
    paintOlder();
    olderSeen.unobserve(olderBox);
    olderSeen.observe(olderBox);
  }

  function paintOlder() {
    if (!olderBox) return;
    olderBox.classList.toggle('busy', olderBusy);
    olderBox.querySelector('.log-older-t').textContent = t(olderBusy ? 'log.olderLoading' : 'log.older');
  }

  function askOlder() {
    if (olderBusy || !olderBox || !pageEpoch) return;
    olderBusy = true;
    paintOlder();
    vscode.postMessage({ cmd: 'older', before: firstSeq, epoch: pageEpoch });
    // No answer — the conversation changed under the question — and the row goes back
    // to being a button you can press, instead of loading forever.
    clearTimeout(olderTimer);
    olderTimer = setTimeout(() => {
      olderBusy = false;
      paintOlder();
    }, 8000);
  }

  // ---------- the "@" and "/" menu ----------
  const menu = $('menu');
  let picking = null; // {kind:'@'|'/', start, end, items, sel}

  /** The piece of word under the caret, if it starts with @ or with /. */
  function token() {
    const pos = input.selectionStart;
    const before = input.value.slice(0, pos);
    const m = before.match(/(^|\s)([@/])([^\s]*)$/);
    if (!m) return null;
    // the slash only counts as the first character: "10/20" isn't a command
    if (m[2] === '/' && before.length !== m[3].length + 1) return null;
    return { kind: m[2], q: m[3], start: pos - m[3].length - 1, end: pos };
  }

  function closeMenu() {
    picking = null;
    menu.hidden = true;
    menu.replaceChildren();
  }

  /**
   * Two sections: the commands Claude has always understood — /clear, /rewind,
   * /resume — and the skills this project happens to bring. They come from different
   * places (the built-in list here, supportedCommands() from the CLI) and you look
   * for them for different reasons, so the menu stops pretending they are one pile.
   *
   * The grouping used to key off a "namespace:" prefix, which put every built-in and
   * every unprefixed skill together under "General" and told you nothing.
   *
   * Insertion order decides which section is drawn first, and the engine sends the
   * classics first — the two most-reached-for commands should not be below a scroll.
   */
  function categorize(items) {
    const cats = new Map();
    for (const it of items) {
      const cat = it.group === 'skill' ? t('menu.skills') : t('menu.claude');
      if (!cats.has(cat)) cats.set(cat, []);
      cats.get(cat).push(it);
    }
    return cats;
  }

  /** /stats has to find /usage, so the aliases are searched alongside the name. */
  function matchCmd(c, q) {
    if (!q) return true;
    if (String(c.name).toLowerCase().includes(q)) return true;
    return (c.aliases || []).some((a) => String(a).toLowerCase().includes(q));
  }

  /** One wire command as the menu wants it. */
  function toMenuItem(c) {
    return {
      label: '/' + c.name,
      hint: c.description,
      insert: '/' + c.name,
      group: c.group,
      arg: c.argumentHint || '',
      // Searched by the box in the menu header, never drawn: "/cost" finding "/usage"
      // is helpful, a row listing all its other names is just noise.
      aliases: (c.aliases || []).join(' '),
    };
  }

  let cmdSearchInput = null;

  function paintMenu(items) {
    if (!picking) return;
    picking.items = items;
    picking.sel = 0;
    menu.replaceChildren();
    if (!items.length) {
      closeMenu();
      return;
    }
    const isCmd = picking.kind === '/';
    if (isCmd) {
      // Header with search bar
      const head = el('div', 'menu-head');
      head.append(icon('terminal'), el('span', null, t('menu.commands')));
      menu.append(head);

      const searchBox = el('div', 'menu-search');
      cmdSearchInput = document.createElement('input');
      cmdSearchInput.type = 'text';
      cmdSearchInput.placeholder = t('menu.search');
      searchBox.append(icon('search'), cmdSearchInput);
      menu.append(searchBox);

      // Grid by category
      const grid = el('div', 'menu-grid');
      const cats = categorize(items);
      let idx = 0;
      for (const [cat, catItems] of cats) {
        if (cats.size > 1) grid.append(el('div', 'menu-cat', cat));
        for (const it of catItems) {
          const row = el('div', 'mitem mitem-cmd' + (idx === 0 ? ' on' : ''));
          row.dataset.idx = idx;
          row.append(el('span', 'mico', '/'));
          const info = el('span', 'minfo');
          const lab = el('span', 'mlabel', it.label);
          // "<file>" — a command that wants an argument says so before you pick it,
          // rather than after, when it has already landed in the composer. It goes
          // inside the label so it sits on that line: .minfo is a column, and as a
          // sibling it became a third row that made the card taller than its neighbours.
          if (it.arg) lab.append(el('span', 'marg', it.arg));
          info.append(lab);
          if (it.hint) info.append(el('span', 'mdesc', it.hint));
          row.append(info);
          // Not drawn, only searched: see toMenuItem.
          if (it.aliases) row.dataset.alias = it.aliases;
          const ci = idx;
          row.addEventListener('mousedown', (e) => {
            e.preventDefault();
            choose(ci);
          });
          grid.append(row);
          idx++;
        }
      }
      menu.append(grid);

      // Live filtering from the search bar
      cmdSearchInput.addEventListener('input', () => {
        const q = cmdSearchInput.value.toLowerCase();
        let first = -1;
        for (const row of grid.querySelectorAll('.mitem-cmd')) {
          const label = row.querySelector('.mlabel')?.textContent?.toLowerCase() || '';
          const desc = row.querySelector('.mdesc')?.textContent?.toLowerCase() || '';
          const alias = (row.dataset.alias || '').toLowerCase();
          const show = !q || label.includes(q) || desc.includes(q) || alias.includes(q);
          row.hidden = !show;
          row.classList.remove('on');
          if (show && first < 0) first = Number(row.dataset.idx);
        }
        // Hide the empty categories
        for (const cat of grid.querySelectorAll('.menu-cat')) {
          let next = cat.nextElementSibling;
          let visible = false;
          while (next && !next.classList.contains('menu-cat')) {
            if (!next.hidden) visible = true;
            next = next.nextElementSibling;
          }
          cat.hidden = !visible;
        }
        if (first >= 0) {
          picking.sel = first;
          const r = grid.querySelector(`.mitem-cmd[data-idx="${first}"]`);
          if (r) r.classList.add('on');
        }
      });
      // Clicking the search box moves focus here on purpose: the textarea's blur
      // handler knows not to close the menu when focus lands inside it. Leaving for
      // anywhere else does close it.
      cmdSearchInput.addEventListener('blur', (e) => {
        if (e.relatedTarget === input || (e.relatedTarget && menu.contains(e.relatedTarget))) return;
        closeMenu();
      });
      cmdSearchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); closeMenu(); input.focus(); }
        else if (e.key === 'Enter') { e.preventDefault(); choose(); input.focus(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); moveSel(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); moveSel(-1); }
      });
    } else {
      items.forEach((it, i) => {
        const row = el('div', 'mitem' + (i === 0 ? ' on' : '') + (it.kind ? ' mitem-sym' : ''));
        row.append(el('span', 'mlabel', it.label));
        // "function", "class": la pastiglia e' come si distingue a colpo d'occhio un
        // simbolo da un file senza leggere il percorso.
        if (it.kind) row.append(el('span', 'mkind', it.kind));
        if (it.hint) row.append(el('span', 'mhint', it.hint));
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          choose(i);
        });
        menu.append(row);
      });
    }
    menu.hidden = false;
  }

  function moveSel(d) {
    if (!picking || !picking.items.length) return;
    const rows = [...menu.querySelectorAll('.mitem, .mitem-cmd')].filter((r) => !r.hidden);
    if (!rows.length) return;
    const cur = rows.findIndex((r) => r.classList.contains('on'));
    for (const r of rows) r.classList.remove('on');
    const next = (cur + d + rows.length) % rows.length;
    rows[next]?.classList.add('on');
    rows[next]?.scrollIntoView({ block: 'nearest' });
    if (rows[next]?.dataset.idx != null) picking.sel = Number(rows[next].dataset.idx);
    else picking.sel = next;
  }

  function choose(i) {
    if (!picking) return;
    const it = picking.items[i ?? picking.sel];
    if (!it) return;
    const v = input.value;
    input.value = v.slice(0, picking.start) + it.insert + ' ' + v.slice(picking.end);
    const caret = picking.start + it.insert.length + 1;
    closeMenu();
    input.focus();
    input.setSelectionRange(caret, caret);
    grow();
  }

  let filesTimer = 0;
  function refreshMenu() {
    // `tok`, not `t`: `t` is the translator, and shadowing it here is how the whole
    // menu went down with "t is not a function".
    const tok = token();
    if (!tok) {
      closeMenu();
      return;
    }
    picking = { kind: tok.kind, start: tok.start, end: tok.end, items: [], sel: 0 };
    if (tok.kind === '/') {
      if (!commands.length) {
        // Without an active session there are no commands: show a message
        menu.replaceChildren();
        const hint = el('div', 'menu-head');
        hint.append(icon('terminal'), el('span', null, t('menu.needSession')));
        menu.append(hint);
        menu.hidden = false;
        return;
      }
      const q = tok.q.toLowerCase();
      // No cap. There used to be one at forty, and because the built-ins were appended
      // after the CLI's list, a project with enough skills pushed /clear and /rewind
      // off the end — present in the data, absent from the menu. The list has its own
      // search box and scrolls at 420px, which is what should be bounding it.
      paintMenu(
        commands.filter((c) => matchCmd(c, q)).map(toMenuItem)
      );
      return;
    }
    clearTimeout(filesTimer);
    filesTimer = setTimeout(() => vscode.postMessage({ cmd: 'files', q: tok.q }), 110);
  }

  function showFiles(items) {
    if (!picking || picking.kind !== '@') return;
    // the caret may have moved while the extension was searching
    const t = token();
    if (!t) {
      closeMenu();
      return;
    }
    picking.start = t.start;
    picking.end = t.end;
    // Due specie di riga, un solo inserimento. Un file si annuncia col suo nome e il
    // percorso sotto; un simbolo col nome della funzione, il tipo, e il file con la
    // riga esatta — ma quello che entra nel messaggio e' sempre il percorso, perche'
    // e' l'unica cosa che "@" sa espandere in contenuto. Il simbolo e' come lo hai
    // trovato, non cosa gli mandi.
    paintMenu(
      items.map((p) =>
        p.symbol
          ? {
              label: p.symbol,
              kind: p.kind || '',
              hint: p.line ? `${p.path}:${p.line}` : p.path,
              insert: '@' + p.path,
            }
          : { label: p.path.split('/').pop(), hint: p.path, insert: '@' + p.path }
      )
    );
  }

  // ---------- lightbox ----------
  //
  // Whatever you attached, looked at without leaving the chat. An image opens big; a
  // file that turns out to be text — a log, a .csv, an .env, a source file: anything
  // without a zero byte in its head — opens as text, with its name on top. A PDF, a
  // spreadsheet, a video never reach here at all: the extension hands those to the
  // program that already opens them on this computer, which is a better reader than
  // anything a webview is allowed to draw (see chat/attach.ts).
  //
  // `item` is either a data: URL (the images already in the page) or the preview the
  // extension sent back.
  function openLightbox(item) {
    const it = typeof item === 'string' ? { kind: 'image', src: item } : item;
    const overlay = el('div', 'lightbox');
    const box = el('div', 'lb-box' + (it.kind === 'text' ? ' lb-text' : ''));

    // The name of what you're looking at. An image opened from the chat has none —
    // it's the one already in front of you — and then the bar simply isn't there.
    if (it.name) {
      const bar = el('div', 'lb-head');
      bar.append(icon(fileIcon(it.name), 'lb-ico'), el('span', 'lb-name', it.name));
      if (it.clipped) bar.append(el('span', 'lb-clip', t('lightbox.clipped')));
      box.append(bar);
    }

    let body;
    if (it.kind === 'text') {
      // textContent, never innerHTML: this is a file off the disk, and the house rule
      // is that data never becomes markup.
      body = el('pre', 'lb-pre', it.text || '');
    } else {
      body = document.createElement('img');
      body.alt = it.name || '';
      body.src = it.src || `data:${it.mime};base64,${it.data}`;
    }
    box.append(body);
    overlay.appendChild(box);

    // The X at the top right: clicking the backdrop already closes it, but without a
    // visible button nobody knows that. Esc does the same thing.
    const x = el('button', 'lbx');
    x.type = 'button';
    x.title = t('lightbox.close');
    x.setAttribute('aria-label', t('common.close'));
    x.append(icon('close'));
    overlay.appendChild(x);

    // A dialog for screen readers and the keyboard: focus goes into it, and comes
    // back where it was when it closes — before, Tab walked the page underneath.
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', it.name || t('lightbox.close'));
    const back = document.activeElement;
    const close = () => {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      if (back && back.isConnected && back.focus) back.focus();
    };
    function onKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    }
    x.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
    });
    // Clicking what you're looking at doesn't close it: sometimes you just want to
    // look, or select a line of the file.
    box.addEventListener('click', (e) => e.stopPropagation());
    overlay.addEventListener('click', close);
    // In capture, and that is the whole point. The page-wide Escape handler is
    // registered first (it goes up at start-up, this one only when a preview opens),
    // so on the way out it would run first and take Escape as "stop what Claude is
    // doing" — you closed a preview and killed the turn with it. Capture runs before
    // any of the bubbling listeners, marks the key as handled with preventDefault,
    // and the shortcut below stands down on `defaultPrevented`.
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    x.focus();
  }

  // ---------- the queue ----------
  //
  // Enter while Claude is working has always queued the message — the engine lines
  // them up — but the chat drew it as if it had gone out. You could not tell it was
  // waiting, could not take it back, and two of them looked exactly like two already
  // sent. They live here until they really leave, and then they take their place in
  // the conversation like any other message.
  // It used to be a dashed pill with a turning clock, your words on one truncated
  // line, and an ×. Three things nobody can be expected to work out. Nothing said
  // *why* it was sitting there or *when* it would leave — the clock says "wait", not
  // "goes out when this turn ends". Nothing said which of two went first. And the
  // photo or the PDF you had attached was simply not drawn, so a message you queued
  // ten minutes ago was a line of text with no way of telling what was riding on it.
  //
  // So it is a place now, not a pill: a tray with a sentence at the top that says in
  // words what is happening and when it stops, numbered rows once there is more than
  // one, and each message showing everything it carries — the same thumbnails and
  // the same chips it will show in the thread once it has gone.
  const queuedBox = $('queued');
  const queued = new Map(); // id -> the row
  const qhead = el('div', 'qhead');
  const qheadText = el('span', 'qhead-text');
  qhead.append(icon('time', 'qico'), qheadText);

  function paintQueued() {
    // Chiuso solo quando non c'e' piu' nessuna riga *sullo schermo*. Una che sta
    // uscendo e' ancora li', e sparecchiarle il riquadro da sotto le porterebbe via
    // la spunta prima che tu faccia in tempo a vederla.
    queuedBox.hidden = !queuedBox.querySelector('.qmsg');
    // La frase in testa conta chi aspetta davvero: a zero non c'e' piu' niente da
    // dire, e resta solo la riga che si sta congedando.
    qhead.hidden = !queued.size;
    if (!queued.size) return;
    qheadText.textContent = t('queue.head', { n: String(queued.size) });
    // Numbered only from two up: a "1" on the only thing in the queue is a label
    // for an order that isn't there.
    queuedBox.classList.toggle('many', queued.size > 1);
    let i = 0;
    for (const row of queued.values()) {
      const n = row.querySelector('.qn');
      if (n) n.textContent = String(++i);
    }
  }

  function addQueued(m) {
    if (queued.has(m.id)) return;
    const row = el('div', 'qmsg');
    row.style.setProperty('--i', queued.size);
    row.append(el('span', 'qn'));

    const body = el('div', 'qbody');
    // Everything it carries, drawn the way the thread will draw it in a moment.
    body.append(...attachRows(m.images, m.files));
    let said = (m.text || '').trim();
    const txt = el('div', 'qtext', said);
    if (said) body.append(txt);
    row.append(body);

    /**
     * Cambiare le parole senza perdere il posto in fila.
     *
     * Ritirarlo e riscriverlo lo farebbe passare ultimo — e con due messaggi in
     * attesa correggere un refuso nel primo vorrebbe dire mandarlo dopo il secondo,
     * che e' l'unica cosa che la coda deve garantire. Quindi si modifica dove sta:
     * il campo prende il posto della riga, e il messaggio resta dov'era.
     *
     * Solo le parole. Gli allegati non si toccano da qui: viaggiano gia' col
     * messaggio e il motore se li tiene appesi in coda al testo (vedi editQueued in
     * engine/session.ts), quindi una correzione non stacca il PDF che avevi messo.
     */
    let editing = false;
    function edit() {
      if (editing) return;
      editing = true;
      const box = document.createElement('textarea');
      box.className = 'qedit';
      box.value = said;
      box.rows = 1;
      const fit = () => {
        box.style.height = 'auto';
        box.style.height = Math.min(140, box.scrollHeight) + 'px';
      };
      let closed = false;
      /**
       * `next` = le parole nuove, o `null` per "lascia stare".
       *
       * Chiudere e' idempotente perche' arriva da due parti: togliere il campo fa
       * scattare anche il suo `blur`, e senza questa guardia un Esc verrebbe subito
       * dopo annullato dal blur che applica quello che avevi appena buttato via.
       */
      const close = (next) => {
        if (closed) return;
        closed = true;
        editing = false;
        box.replaceWith(txt);
        // Svuotarlo del tutto non e' una modifica: un messaggio senza parole non e'
        // un messaggio, e per toglierlo c'e' la × qui accanto.
        if (next && next !== said) {
          said = next;
          txt.textContent = next;
          vscode.postMessage({ cmd: 'editQueued', id: m.id, text: next });
        }
        input.focus();
      };
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation(); // Esc qui non ferma il turno: chiude il campo e basta
          close(null);
        } else if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          close(box.value.trim());
        }
      });
      // Cliccare altrove vale come "va bene cosi'": chiudere buttando via quello che
      // hai appena scritto sarebbe il modo piu' rapido di perderlo.
      box.addEventListener('blur', () => close(box.value.trim()));
      box.addEventListener('input', fit);
      if (txt.isConnected) txt.replaceWith(box);
      else body.append(box);
      fit();
      box.focus();
      box.setSelectionRange(box.value.length, box.value.length);
    }

    const pen = el('button', 'qedit-btn');
    pen.type = 'button';
    pen.title = t('queue.edit');
    pen.setAttribute('aria-label', t('queue.edit'));
    pen.append(icon('pencil'));
    pen.addEventListener('click', edit);
    row.append(pen);
    // La riga stessa e' il bersaglio grande: si clicca dove si legge.
    txt.addEventListener('click', edit);

    const x = el('button', 'qx');
    x.type = 'button';
    x.title = t('queue.drop');
    x.setAttribute('aria-label', t('queue.drop'));
    x.append(icon('close'));
    x.addEventListener('click', () => {
      // Taking it back should not mean losing it. What you wrote goes back into the
      // box you wrote it in — unless you have started something else in there, in
      // which case that is the thing worth keeping and this one just goes.
      if (!input.value.trim() && said) {
        input.value = said;
        grow();
        saveDraft();
        input.focus();
        input.setSelectionRange(said.length, said.length);
      }
      vscode.postMessage({ cmd: 'unqueue', id: m.id });
    });
    row.append(x);

    queued.set(m.id, row);
    if (!qhead.isConnected) queuedBox.append(qhead);
    queuedBox.append(row);
    paintQueued();
    say(t('queue.head', { n: String(queued.size) }));
  }

  /**
   * Fuori dalla coda. Ma quale delle due cose e' successa?
   *
   * Partito e ritirato sono opposti, e uscivano con la stessa animazione: la riga
   * scivolava via uguale, quindi guardando non c'era modo di sapere se il messaggio
   * era stato preso in carico o buttato via — con la × li' accanto, che e' il posto
   * peggiore in cui avere un dubbio del genere. Adesso il motore dice quale delle due
   * (`sent`), e chi parte lo dice: la riga diventa verde, si spunta, e solo dopo se ne
   * va — abbastanza da vederlo, e in ogni caso il messaggio ricompare subito sotto,
   * nel discorso, che e' la conferma vera.
   */
  function dropQueued(m) {
    const id = typeof m === 'string' ? m : m.id;
    const sent = typeof m === 'object' && !!m.sent;
    const row = queued.get(id);
    if (!row) return;
    queued.delete(id);
    if (sent) {
      // Da qui non si torna indietro: la × non deve piu' esserci nemmeno per un attimo.
      for (const b of row.querySelectorAll('button')) b.remove();
      row.classList.add('sent');
      const mark = el('span', 'qsent');
      mark.append(icon('checkmark'), el('span', null, t('queue.sent')));
      row.append(mark);
    } else {
      row.classList.add('going');
    }
    setTimeout(
      () => {
        row.remove();
        paintQueued();
      },
      sent ? 900 : 200
    );
    // Il conteggio in testa si aggiorna subito: la riga che se ne sta andando non e'
    // piu' in attesa, e dire "2 in attesa" mentre una sta uscendo e' una bugia breve.
    paintQueued();
  }

  function clearQueued() {
    queued.clear();
    queuedBox.replaceChildren();
    paintQueued();
  }

  // ---------- attachments: editor selection, images and files of any kind ----------
  const attach = $('attach');
  const btnAttach = $('btnAttach');
  let selection = null; // {file, lines}
  let useSelection = true;
  let images = [];
  /** Everything that isn't an image: {path, name, size}. It travels as a path. */
  let files = [];

  /** "482 KB", "3.1 MB" — enough to think twice before sending a whole database. */
  function humanSize(n) {
    if (!n && n !== 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(1) + ' GB';
  }

  /** The icon says what kind of file it is before you've read its name. */
  const FILE_ICONS = [
    [/\.(png|jpe?g|gif|webp|bmp|svg|ico|avif|heic)$/i, 'image'],
    [/\.(mp4|mov|mkv|avi|webm|m4v|wmv)$/i, 'film'],
    [/\.(mp3|wav|flac|ogg|m4a|aac|wma)$/i, 'musical-notes'],
    [/\.(zip|rar|7z|tar|gz|bz2|xz)$/i, 'archive'],
    [/\.(csv|tsv|xlsx?|ods|numbers|parquet)$/i, 'grid'],
    [/\.(js|ts|tsx|jsx|py|rb|go|rs|java|cs|cpp|c|h|php|swift|kt|sh|ps1|sql|json|ya?ml|toml|xml|html?|css|scss)$/i, 'code-slash'],
    [/\.(txt|md|log|pdf|docx?|rtf|odt|pages|epub)$/i, 'document-text'],
  ];
  function fileIcon(name) {
    for (const [re, ico] of FILE_ICONS) if (re.test(name)) return ico;
    return 'document';
  }

  function paintAttach() {
    attach.replaceChildren();
    let i = 0;
    const stagger = (chip) => {
      chip.style.setProperty('--i', i++);
      attach.append(chip);
    };
    if (selection && useSelection) {
      const chip = el('span', 'att');
      chip.append(icon('code-slash'), el('span', null, `${selection.file}:${selection.lines}`));
      const x = el('button', 'attx');
      x.type = 'button';
      x.title = t('composer.dropSelection');
      x.append(icon('close'));
      x.addEventListener('click', () => {
        useSelection = false;
        paintAttach();
      });
      chip.append(x);
      stagger(chip);
    }
    images.forEach((im, n) => {
      const chip = el('span', 'att');
      const thumb = document.createElement('img');
      thumb.className = 'thumb';
      // Ancora senza byte (si stanno rileggendo dal disco): niente src rotto, solo il posto.
      if (im.data) thumb.src = `data:${im.mime};base64,${im.data}`;
      // Click on the thumbnail: opens the image full screen
      thumb.addEventListener('click', (e) => {
        e.stopPropagation();
        openLightbox(`data:${im.mime};base64,${im.data}`);
      });
      const x = el('button', 'attx');
      x.type = 'button';
      x.title = t('composer.removeImage');
      x.append(icon('close'));
      x.addEventListener('click', () => {
        images.splice(n, 1);
        paintAttach();
        saveDraft();
      });
      chip.append(thumb, x);
      stagger(chip);
    });
    files.forEach((f, n) => {
      const chip = el('span', 'att att-file att-open');
      chip.title = t('composer.previewFile', { name: f.name });
      const info = el('span', 'att-info');
      info.append(el('span', 'att-name', f.name));
      if (f.size) info.append(el('span', 'att-size', humanSize(f.size)));
      const x = el('button', 'attx');
      x.type = 'button';
      x.title = t('composer.removeFile');
      x.append(icon('close'));
      x.addEventListener('click', (e) => {
        // Otherwise removing a file would also open it: the × sits inside the chip,
        // and the chip is now the button that shows you what you attached.
        e.stopPropagation();
        files.splice(n, 1);
        paintAttach();
        saveDraft();
      });
      // An image gets a thumbnail you can click; everything else used to be a name
      // and nothing more, so the one thing you actually want — "is this the right
      // file?" — meant sending it and hoping. Same click, same preview.
      chip.addEventListener('click', () => vscode.postMessage({ cmd: 'preview', path: f.path }));
      chip.append(icon(fileIcon(f.name)), info, x);
      stagger(chip);
    });
    attach.hidden = !attach.childElementCount;
  }

  /** One attachment as the extension found it, into the right pile. */
  function addAttachment(a, reread) {
    if (!a) return;
    if (a.kind === 'image' && a.data) {
      const same = a.path ? images.find((im) => im.path === a.path) : null;
      if (same) same.data = same.data || a.data; // il segnaposto di una bozza riletta
      // Riletta per una bozza che non e' piu' in casella: quella la tiene gia' per percorso.
      else if (!reread) images.push({ mime: a.mime, data: a.data, path: a.path, name: a.name });
    }
    else if (a.path) files.push({ path: a.path, name: a.name, size: a.size });
    saveDraft();
  }

  // The paperclip. The picker is VS Code's own, and it filters nothing.
  btnAttach.addEventListener('click', () => {
    vscode.postMessage({ cmd: 'pickFiles' });
    input.focus();
  });

  input.addEventListener('paste', (e) => {
    const list = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith('image/'));
    if (!list.length) return;
    e.preventDefault();
    for (const it of list) {
      const file = it.getAsFile();
      if (!file) continue;
      const r = new FileReader();
      // Su disco subito, come i file trascinati: la bozza poi si tiene solo il percorso.
      r.onload = () => {
        const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
        vscode.postMessage({ cmd: 'stashFile', name: 'incollata.' + ext, data: String(r.result).split(',')[1] || '' });
      };
      r.readAsDataURL(file);
    }
  });

  // ---------- dropping files on the composer ----------
  //
  // Two ways a file can arrive, and they need different handling. Dragged out of
  // the VS Code explorer it comes as a list of URIs: it's already on disk, and
  // the path is all we need. Dragged out of a browser or a mail client the page
  // holds the only copy of the bytes — those go to the extension, which writes
  // them into a file of its own and hands back a real path.
  const MAX_DROP = 12 * 1024 * 1024;

  const dragOver = (e) => {
    if (!e.dataTransfer?.types?.length) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    composer.classList.add('dropping');
  };
  composer.addEventListener('dragover', dragOver);
  composer.addEventListener('dragenter', dragOver);
  composer.addEventListener('dragleave', (e) => {
    if (composer.contains(e.relatedTarget)) return;
    composer.classList.remove('dropping');
  });
  composer.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    if (!dt) return;
    composer.classList.remove('dropping');

    const uris = (dt.getData('text/uri-list') || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('#') && /^file:/i.test(s));
    const dropped = [...(dt.files || [])];
    if (!uris.length && !dropped.length) return;
    e.preventDefault();

    for (const u of uris) {
      let p = '';
      try {
        p = decodeURIComponent(u.replace(/^file:\/{2,}/i, ''));
      } catch (_) {
        continue;
      }
      // "/c:/work/x.pdf" is what a file: URI looks like on Windows
      if (/^\/[a-z]:/i.test(p)) p = p.slice(1);
      const name = p.split(/[\\/]/).pop() || p;
      if (!files.some((f) => f.path === p)) files.push({ path: p, name, size: 0 });
    }
    // A file that came in as a URI is already on the list: no need to copy its
    // bytes anywhere.
    for (const f of dropped) {
      if (uris.length) break;
      if (f.size > MAX_DROP) continue;
      const r = new FileReader();
      r.onload = () => {
        const data = String(r.result).split(',')[1] || '';
        // No path here: the extension makes one (images too, so a draft keeps only the path).
        vscode.postMessage({ cmd: 'stashFile', name: f.name, data });
      };
      r.readAsDataURL(f);
    }
    paintAttach();
  });

  // ---------- sending ----------
  /** The last message sent: the up arrow fishes it back out. */
  let lastText = '';

  function grow() {
    input.style.height = 'auto';
    input.style.height = Math.min(190, input.scrollHeight) + 'px';
  }
  // What you had written, still there when you come back.
  //
  // `vscode.setState` is the only memory that belongs to this single face of the
  // chat and survives "Developer: Reload Window" — the same one that already
  // remembers which conversation is in this tab. Half a paragraph typed and then a
  // reload, a theme change, a switch to another tab and back used to throw the lot
  // away, which is the cheapest possible way to lose real work.
  //
  // E la bozza e' della conversazione su cui l'hai scritta. Nell'ufficio una scheda
  // sola ne tiene tante, e la casella e' una: passando a un'altra dalla striscia — o
  // cliccando una persona nella stanza — il testo non ancora mandato restava li',
  // pronto a partire verso chi non c'entrava niente. Adesso ognuna ha la sua: cambiando
  // conversazione la tua resta dov'era, e tornandoci la ritrovi. Con gli allegati, che
  // sono la stessa cosa: una foto incollata per una non deve finire nell'altra.
  //
  // Dentro la vita della pagina la conversazione si riconosce dalla chiave del suo
  // controller (`hello.key`). Dopo un reload le chiavi sono nuove, e vale l'id della
  // sessione: le bozze di chi ce l'ha si mettono da parte in `drafts` — solo il testo,
  // perche' un'immagine in base64 nello stato della scheda e' una zavorra a ogni
  // salvataggio. `draft` resta la casella di questa faccia, com'era.
  let draftTimer = 0;
  /** La conversazione che questa faccia ha davanti: la chiave del suo controller. */
  let convKey = '';
  /** Le bozze delle conversazioni lasciate, per chiave: { text, images, files }. */
  const bozze = new Map();
  /** L'id sotto cui la casella e' stata messa da parte l'ultima volta. */
  let savedSid = '';
  /** Arrivata in una conversazione che non sapeva ancora il suo id: la bozza si cerca quando lo sa. */
  let draftAtSid = false;
  /** Quante bozze per id si tengono da parte: una scheda non deve ingrassare per sempre. */
  const MAX_DRAFTS = 30;

  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(writeDraft, 300);
  }

  let usedSig = null;
  /** Le foto delle bozze stanno su disco: chi pulisce gli allegati vecchi deve saperlo. */
  function reportUsed() {
    const st = vscode.getState() || {};
    const used = [st.att, ...Object.values(st.atts || {})].flatMap((x) => (x && x.images) || []).map((im) => im.path).filter(Boolean);
    const sig = used.join('|');
    if (sig === usedSig) return;
    usedSig = sig;
    vscode.postMessage({ cmd: 'draftFiles', face: faceId(), paths: [...new Set(used)] });
  }
  /** Chi e' questa faccia, stabile fra i reload: il registro dei file delle bozze e' per faccia. */
  function faceId() {
    const st = vscode.getState() || {};
    if (st.face) return st.face;
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    vscode.setState(Object.assign({}, st, { face: id }));
    return id;
  }

  function writeDraft() {
    clearTimeout(draftTimer);
    const st = Object.assign({}, vscode.getState() || {});
    const drafts = Object.assign({}, st.drafts || {});
    // La bozza segue la casella. Se la conversazione e' cambiata sotto di lei — una
    // nuova, una riaperta dalla cronologia, nella stessa faccia — il testo e' rimasto
    // nella casella, e quella di prima non lo tiene piu'. Il cambio di conversazione
    // dell'ufficio no: li' la bozza resta a chi l'ha scritta (vedi `keepDraft`).
    if (savedSid && savedSid !== mySid) delete drafts[savedSid];
    // Gli allegati allo stesso modo, a parte: `drafts` resta testo, com'era.
    const atts = Object.assign({}, st.atts || {});
    if (savedSid && savedSid !== mySid) delete atts[savedSid];
    const att = draftAtt();
    if (mySid) {
      delete drafts[mySid]; // in fondo all'elenco: e' la piu' recente
      if (input.value) drafts[mySid] = input.value;
      delete atts[mySid];
      if (att) atts[mySid] = att;
    }
    savedSid = mySid;
    for (const pile of [drafts, atts]) {
      const ids = Object.keys(pile);
      for (const k of ids.slice(0, Math.max(0, ids.length - MAX_DRAFTS))) delete pile[k];
    }
    vscode.setState(Object.assign(st, { draft: input.value, att, drafts, atts }));
    reportUsed();
  }

  /** Base64 delle immagini senza percorso che una bozza si porta dietro: lo stato si riscrive a ogni tasto. */
  const MAX_DRAFT_IMAGES = 1500000;
  /**
   * Gli allegati della casella da mettere da parte. Le immagini stanno su disco
   * (incollate e trascinate passano da stashFile): nello stato va solo il percorso, e i
   * byte si rileggono quando la bozza torna. Solo una senza percorso viaggia in base64.
   */
  function draftAtt() {
    let room = MAX_DRAFT_IMAGES;
    const imgs = images
      .map((im) => (im.path ? { mime: im.mime, path: im.path, name: im.name } : im))
      .filter((im) => im.path || (room -= im.data.length) >= 0);
    return imgs.length || files.length ? { images: imgs, files } : null;
  }

  /** Gli allegati messi da parte tornano nella casella; le immagini salvate per percorso si rileggono. */
  function putAtt(a) {
    // Le immagini salvate per percorso restano come segnaposto finche' i byte non
    // tornano: cosi' un salvataggio nel frattempo non le perde, e se nel frattempo cambi
    // conversazione i byte non finiscono nella bozza sbagliata (vedi addAttachment).
    images = (a ? a.images || [] : []).map((im) => ({ ...im }));
    files = a ? [...(a.files || [])] : [];
    const paths = images.filter((im) => !im.data && im.path).map((im) => im.path);
    if (paths.length) vscode.postMessage({ cmd: 'reattach', paths });
    reportUsed(); // anche una bozza solo riaperta conta: la pulizia gira all'avvio
    paintAttach();
  }

  /** La faccia sta per lasciare questa conversazione: la sua bozza resta a lei. */
  function keepDraft() {
    if (convKey) bozze.set(convKey, { text: input.value, images, files });
    writeDraft();
  }

  /**
   * La faccia e' passata a un'altra conversazione (`hello` con un'altra chiave): nella
   * casella va la bozza di quella — o niente, se non ne aveva.
   */
  function takeDraft(key, sid) {
    const mine = bozze.get(key);
    bozze.delete(key);
    const st = vscode.getState() || {};
    const text = mine ? mine.text : (sid && (st.drafts || {})[sid]) || '';
    putAtt(mine || (sid && (st.atts || {})[sid]) || null);
    input.value = text;
    grow();
    // Senza id ancora — una conversazione appena rimessa in piedi dopo un reload — la
    // bozza messa da parte si cerca quando l'id arriva.
    draftAtSid = !mine && !sid;
    // L'id di questa faccia arriva fra un attimo (wire `sid`): fino ad allora la
    // casella non e' di nessun id, e quella messa da parte sotto il suo resta dov'e'.
    savedSid = '';
    writeDraft();
  }

  input.addEventListener('input', () => {
    // Hai cominciato a scrivere: e' questa la bozza, non una da ripescare.
    draftAtSid = false;
    grow();
    refreshMenu();
    saveDraft();
  });
  // Leaving the textarea closes the menu — unless you're going *into* the menu.
  // The command search box is a real field: clicking it blurs the textarea, and
  // closing on that blur is what made the search box impossible to use.
  input.addEventListener('blur', (e) => {
    if (e.relatedTarget && menu.contains(e.relatedTarget)) return;
    closeMenu();
  });

  input.addEventListener('keydown', (e) => {
    // with the menu open the arrows and Enter belong to the menu, not to the message
    if (picking && !menu.hidden) {
      if (e.key === 'ArrowDown') return e.preventDefault(), moveSel(1);
      if (e.key === 'ArrowUp') return e.preventDefault(), moveSel(-1);
      if (e.key === 'Enter' || e.key === 'Tab') return e.preventDefault(), choose();
      if (e.key === 'Escape') return e.preventDefault(), closeMenu();
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      composer.requestSubmit();
      return;
    }
    // Up arrow on an empty field: the last message sent comes back, to touch up
    // instead of rewriting from scratch. With Alt held it isn't ours: that is the
    // map of the turn stepping, and answering it here would swallow it before the
    // page ever sees it.
    if (e.key === 'ArrowUp' && !e.altKey && !input.value && lastText) {
      e.preventDefault();
      input.value = lastText;
      grow();
      input.setSelectionRange(lastText.length, lastText.length);
    }
  });

  // The button is the only Stop. Enter is never a Stop: while Claude is working it
  // queues the message for the next turn — the engine already lines them up — and
  // interrupting on Enter meant a command typed mid-turn killed the turn instead of
  // running.
  sendBtn.addEventListener('click', () => {
    if (busy) {
      vscode.postMessage({ cmd: 'interrupt' });
      return;
    }
    composer.requestSubmit();
  });

  composer.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text && !images.length && !files.length) return;
    const sentFiles = [
      ...files.map((f) => ({ path: f.path, name: f.name, size: f.size })),
      ...images.filter((im) => !im.data && im.path).map((im) => ({ path: im.path, name: im.name || im.path, size: 0 })),
    ];
    lastText = text;
    vscode.postMessage({
      cmd: 'send',
      text,
      images: images.some((im) => im.data) ? images.filter((im) => im.data) : undefined,
      // `size` comes back too: the chip in the sent message shows it, same as the one
      // in the composer did a moment earlier. Un'immagine non ancora riletta parte come file.
      files: sentFiles.length ? sentFiles : undefined,
      withSelection: !!(selection && useSelection),
    });
    input.value = '';
    saveDraft(); // gone out: there is no draft left to come back to
    images = [];
    files = [];
    // The selection gets attached only once: it stays selected in the editor, but it
    // shouldn't sneak into the messages after it too. It re-arms if you change it.
    useSelection = false;
    paintAttach();
    closeMenu();
    grow();
    composer.classList.remove('sending');
    void composer.offsetWidth; // restarts the animation even on back-to-back sends
    composer.classList.add('sending');
  });

  // ---------- mode segmented control with slider ----------
  // The slider glides from one button to the next without recreating anything.
  const modeSlider = el('div', 'modeseg-slider');
  modeBox.appendChild(modeSlider);

  /**
   * Puts the slider over the active button.
   *
   * The measurement is taken from the container's *padding* box, because that's
   * what an absolutely-positioned child resolves `left` against — while offsetLeft
   * counts from the border box. The switch has a 1px border, so the two differ by
   * exactly that, and the slider sat one pixel to the right of its button forever.
   * Widths come from the rect, not from offsetWidth: offsetWidth is rounded to a
   * whole pixel and the buttons are not whole pixels wide.
   *
   * (Whoever wrote this before was right about one thing: don't measure while the
   * page is still moving. Hence the guard below and the re-measure on the font,
   * on a resize and after a repaint.)
   */
  function placeMode() {
    const active = modeBox.querySelector('.modeseg-btn.on');
    // Nothing to measure while the header is hidden: better to leave the slider
    // where it is than to pin it to zero and watch it jump later.
    if (!active || !modeBox.offsetParent) return;
    const box = modeBox.getBoundingClientRect();
    const on = active.getBoundingClientRect();
    modeSlider.style.left = on.left - box.left - modeBox.clientLeft + 'px';
    modeSlider.style.width = on.width + 'px';
  }

  function paintMode(value) {
    document.body.dataset.mode = value;
    for (const btn of modeBox.querySelectorAll('.modeseg-btn')) {
      btn.classList.toggle('on', btn.dataset.mode === value);
    }
    modeSlider.className = 'modeseg-slider mode-' + value;
    placeMode();
    requestAnimationFrame(placeMode);
  }

  // The buttons change width when the font arrives, when the sidebar is dragged,
  // and when a label folds away to make room for the activity pill: the slider
  // follows on its own instead of waiting for a click.
  //
  // Every button is watched, not just the box around them. In a tight header the
  // switch can be squeezed by its neighbours, so its own width stays put while the
  // buttons inside it move — and the slider was left behind, a pixel at a time.
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(placeMode);
    ro.observe(modeBox);
    for (const btn of modeBox.querySelectorAll('.modeseg-btn')) ro.observe(btn);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeMode);
  for (const btn of modeBox.querySelectorAll('.modeseg-btn')) {
    btn.addEventListener('click', () => {
      vscode.postMessage({ cmd: 'setMode', value: btn.dataset.mode });
      paintMode(btn.dataset.mode);
    });
  }

  $('btnNew').addEventListener('click', () => vscode.postMessage({ cmd: 'newTab' }));
  // ---------- l'ufficio ----------
  //
  // Non e' piu' una scheda a parte: e' l'altra faccia di questa, e il bottone la
  // gira. Una scheda sola vuol dire una conversazione sola da tenere dietro —
  // e vuol dire che dall'ufficio si torna dove si stava, non in una finestra
  // nuova da richiudere.
  function showOffice(on) {
    if (on && window.OFFICE) {
      window.OFFICE.mount($('office'), (m) => {
        // La sola cosa che l'ufficio sa dire alla pagina invece che
        // all'estensione: "riportami alla chat".
        if (m.cmd === 'view') return showOffice(false);
        vscode.postMessage(m);
      });
    }
    document.body.classList.toggle('inoffice', !!on);
    $('btnOffice').classList.toggle('on', !!on);
    placeAgentPill();
    // Che questa scheda sia l'ufficio se lo ricorda la pagina: dopo un reload della
    // finestra e' l'unico appunto rimasto, ed e' quello che la fa tornare la stanza
    // invece di una scheda qualunque (vedi ChatPanel.register).
    vscode.setState(Object.assign({}, vscode.getState() || {}, { office: !!on }));
    // Acceso mentre era spento non aveva misure: il piano si adatta ora che ce le ha.
    if (on && window.OFFICE) window.OFFICE.resize();
  }

  // Da dentro l'ufficio il bottone riporta alla chat, che e' dove sei. Da fuori lo
  // si chiede all'estensione, che sa se un ufficio c'e' gia': se c'e' ti ci porta,
  // se no e' questa scheda a diventarlo, con la conversazione che hai davanti.
  $('btnOffice').addEventListener('click', () => {
    if (document.body.classList.contains('inoffice')) return showOffice(false);
    vscode.postMessage({ cmd: 'openOffice' });
  });
  // La stessa via d'uscita che stava nella fascia dell'ufficio, spostata fra i
  // bottoni della testata: si vede solo da dentro l'ufficio (office.css).
  $('btnBackChat').addEventListener('click', () => showOffice(false));
  $('btnTab').addEventListener('click', () => vscode.postMessage({ cmd: 'openTab' }));

  // ---------- opening and closing the tab ----------
  //
  // The tab strip at the top is drawn by VS Code and it won't let us touch it; what's
  // inside, though, is ours. On opening the page comes in, on closing it goes out and
  // only then does it really close — so the gesture has a beginning and an end
  // instead of being a flicker.
  const shell = document.querySelector('.shell');
  /** Only a tab can close itself: the sidebar is always there. */
  let isTab = false;

  function playTabIn() {
    if (!shell) return;
    shell.classList.add('tab-in');
    shell.addEventListener('animationend', () => shell.classList.remove('tab-in'), { once: true });
  }

  function closeTab() {
    const bye = () => vscode.postMessage({ cmd: 'closeTab' });
    if (!shell) return bye();
    shell.classList.add('tab-out');
    // If the animation doesn't start (reduced motion, page hidden) the button has to
    // close it anyway: the safety net is the timer.
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      bye();
    };
    shell.addEventListener('animationend', fire, { once: true });
    setTimeout(fire, 320);
  }

  // ---------- settings: model, thinking, alerts ----------
  //
  // The extension holds the choices (they survive from one window to the next): here
  // we just draw them and send them back one piece at a time. The list of models
  // comes from the CLI once the session is up, so until it's there the "default"
  // entry stays — which is also the right choice for most cases.
  const cfg = $('cfg');
  const btnCfg = $('btnCfg');
  let prefs = {
    model: '',
    effort: '',
    thinking: 'on',
    sound: 'cozy',
    volume: 0.6,
    onlyWhenAway: false,
    soundOnAsk: true,
    toast: true,
    lang: 'en',
  };
  let models = [];

  // Every effort level has a name and a plain explanation. The words live in
  // i18n.js — here we only keep which levels exist, and in what order.
  const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
  const effortLabel = (v) => t('effort.' + v);
  const effortDesc = (v) => t('effort.' + v + '.desc');

  /**
   * Da qui in su il ragionamento deve stare acceso, e non lo diciamo noi: l'API
   * rifiuta la richiesta, testualmente —
   *
   *   400 output_config.effort 'xhigh' is not supported when thinking is disabled on
   *   this model. Use effort 'high' or below, or enable thinking.
   *
   * Si guarda l'ordine, non i due nomi: un livello nuovo sopra questi ci finisce
   * dentro da solo. Il gemello sta in `src/engine/protocol.ts` — questa pagina non
   * e' bundlata e da li' non puo' importare (vedi build.mjs).
   */
  const THINKING_FROM = EFFORTS.indexOf('xhigh');
  const needsThinking = (e) => EFFORTS.indexOf(e) >= THINKING_FROM;

  const THINKS = ['on', 'off'];
  const thinkLabel = (v) => t('think.' + v);
  const thinkDesc = (v) => t('think.' + v + '.desc');

  // -- model cards --
  //
  // The cards are dictated by the installed CLI, not by a list written here: the day
  // a new model comes out it shows up by itself, and one that disappears doesn't hang
  // around pretending. The name and description are its own, trimmed only as much as
  // it takes to fit.

  /** From the CLI's description we keep the last piece: the "what it's for". */
  function modelPurpose(m) {
    const d = String(m.description || '');
    const parts = d.split('·');
    const tail = (parts[parts.length - 1] || '').trim();
    const key = PURPOSE_KEY[tail];
    return (key && t(key)) || tail || String(m.resolved || '');
  }

  /** The handful of phrases the CLI always words the same way: shortened, and said
   *  in whichever language the panel is set to. Anything else it sends comes
   *  through untouched — we can't translate what we've never seen. */
  const PURPOSE_KEY = {
    'Best for everyday, complex tasks': 'model.everyday',
    'Most capable for your hardest and longest-running tasks': 'model.hardest',
    'Efficient for routine tasks': 'model.routine',
    'Fastest for quick answers': 'model.fastest',
  };

  /**
   * The name on the card, broken across two lines.
   *
   * The CLI tacks the context window onto the name — "Opus (1M context)" — and on
   * a single line the card becomes unreadable. The name stays big up top, the
   * qualifier wraps smaller underneath.
   */
  function bareName(m) {
    const raw = String(m.label || m.value).trim();
    // Tail in round or square brackets: "(1M context)", "[1m]", ...
    const cut = raw.match(/^(.*?)[\s]*[([]([^)\]]+)[)\]]\s*$/);
    if (cut) return { name: cut[1].trim(), note: cut[2].trim() };
    return { name: raw, note: '' };
  }

  /**
   * "Opus" on its own doesn't say which Opus. But the number is already there in
   * the resolved model — claude-opus-5-5 → 5.5 — and failing that in the CLI's own
   * description ("Opus 5.5 with 1M context · …"). Nothing is written down here: a
   * version kept by hand in this file is exactly how the card went on saying
   * "Opus 5" the day the CLI moved to 5.5. If neither says it, the card says "Opus".
   */
  function versioned(name, resolved, description) {
    if (!name || /\d/.test(name)) return name; // it already has the version
    const esc = name.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // A minor version is one or two digits: in claude-sonnet-4-20250514 the
    // "-20250514" is a date, not a ".20250514".
    const id = String(resolved || '')
      .toLowerCase()
      .match(new RegExp(esc + '-(\\d+)(?:-(\\d{1,2}))?(?!\\d)'));
    if (id) return name + ' ' + id[1] + (id[2] ? '.' + id[2] : '');
    const said = String(description || '').match(new RegExp('\\b' + esc + '\\s+(\\d+(?:\\.\\d+)?)', 'i'));
    return said ? name + ' ' + said[1] : name;
  }

  function modelName(m) {
    const b = bareName(m);
    return { name: versioned(b.name, m.resolved, m.description), note: b.note };
  }

  /**
   * Every family has its own colour and its own effect: it isn't a scale from little
   * to a lot, they're four different things. That way you recognise the model at a
   * glance from the colour, before you even read the name.
   *
   *   haiku   cyan     fast streak crossing through
   *   sonnet  purple   soft breathing
   *   opus    clay     gradient border going round
   *   fable   gold     quick spin + halo + floats
   */
  const FAMILY = [
    [/fable|mythos/i, 'fable'],
    [/opus/i, 'opus'],
    [/sonnet/i, 'sonnet'],
    [/haiku/i, 'haiku'],
  ];

  function modelFamily(m) {
    const hay =
      bareName(m).name + ' ' + String(m.value || '') + ' ' + String(m.resolved || '');
    for (const [re, name] of FAMILY) if (re.test(hay)) return name;
    return 'sonnet';
  }

  /**
   * The order on the two-column grid: Opus and Fable on the top row, Sonnet and
   * Haiku underneath. The ones you reach for when the job is hard sit where the eye
   * lands first. Anything the CLI adds that we don't recognise goes at the bottom,
   * in the order the CLI gave it.
   */
  const FAMILY_ORDER = { opus: 0, fable: 1, sonnet: 2, haiku: 3 };

  function byFamily(a, b) {
    const ra = FAMILY_ORDER[modelFamily(a)] ?? 9;
    const rb = FAMILY_ORDER[modelFamily(b)] ?? 9;
    return ra - rb;
  }

  function paintModels() {
    const list = $('cfgModelList');
    list.replaceChildren();

    if (!models.length) {
      list.append(el('p', 'phint', t('cfg.models.waiting')));
      return;
    }

    // A copy: `models` is what the CLI said, and the order on screen is ours.
    for (const m of [...models].sort(byFamily)) {
      // No "Automatic": the model is always picked by hand.
      if (m.recommended) continue;
      const value = m.value;
      const isOn = prefs.model === value;
      // Every family has its own colour and its own effect.
      const cls = 'model-card fam-' + modelFamily(m) + (isOn ? ' on' : '');
      const card = el('button', cls);
      card.type = 'button';
      card.title = String(m.description || m.resolved || m.value);
      const info = el('span', 'mc-info');
      const nm = modelName(m);
      info.append(el('span', 'mc-name', nm.name));
      if (nm.note) info.append(el('span', 'mc-note', nm.note));
      info.append(el('span', 'mc-desc', modelPurpose(m)));
      card.append(info);
      // The tick on the one in force. It's built only for that card, so it draws
      // itself the moment the panel is repainted after a choice — which is the
      // moment it means something.
      if (isOn) {
        const badge = el('span', 'mc-check');
        badge.append(icon('checkmark'));
        card.append(badge);
      }
      card.addEventListener('click', () => {
        pulse(card);
        push({ model: value });
      });
      list.append(card);
    }
  }

  /**
   * The receipt for a click, on anything that gets picked.
   *
   * The class is taken off and put back with a reflow in between, so two clicks in
   * a row both land: an animation that is already running does not restart just
   * because the class it hangs off was added again.
   */
  function pulse(node, cls = 'picked') {
    if (!node) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    setTimeout(() => node.classList.remove(cls), 420);
  }

  /**
   * A dropdown that belongs to this panel.
   *
   * A <select> opens a menu drawn by the operating system: the wrong colours, the
   * wrong corners, and nothing that can be animated — in the middle of a panel
   * where every other choice slides, glows or ticks. This is a button and a list:
   * the list unrolls from the button, its options arrive one behind the other, the
   * one in force carries a tick, and the keyboard does what a <select>'s does
   * (arrows, Home/End, Enter, Escape, and typing a letter jumps to it).
   *
   * @param box       the container (.sel)
   * @param items     [{value, label, icon}]
   * @param value     the one in force
   * @param onChange  called with the chosen value
   */
  function makeSelect(box, items, value, onChange) {
    box.replaceChildren();
    box.classList.remove('open');

    const btn = el('button', 'sel-btn');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    const cur = items.find((i) => i.value === value) || items[0];
    const val = el('span', 'sel-val', cur ? cur.label : '');
    btn.append(val, icon('chevron-down', 'sel-caret'));
    box.append(btn);
    box.dataset.value = cur ? cur.value : '';

    let list = null;

    const close = (focus) => {
      if (!list) return;
      const dying = list;
      list = null;
      box.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      dying.classList.add('closing');
      // The list leaves with its animation and only then stops existing: taken out
      // on the spot it would vanish, and a menu that vanishes reads as a menu that
      // never opened.
      setTimeout(() => dying.remove(), 160);
      if (focus) btn.focus();
    };

    const open = () => {
      if (list) return close(true);
      list = el('div', 'sel-list');
      list.setAttribute('role', 'listbox');
      items.forEach((it, i) => {
        const opt = el('button', 'sel-opt' + (it.value === box.dataset.value ? ' on' : ''));
        opt.type = 'button';
        opt.setAttribute('role', 'option');
        opt.style.setProperty('--i', i);
        if (it.icon) opt.append(icon(it.icon));
        opt.append(el('span', 'opt-label', it.label));
        if (it.value === box.dataset.value) opt.append(drawnCheck('opt-check'));
        opt.addEventListener('click', () => {
          pulse(opt);
          box.dataset.value = it.value;
          val.textContent = it.label;
          // Long enough for the option to finish its little punch: choosing is the
          // one gesture in the panel that also closes what you chose it from.
          setTimeout(() => close(true), 160);
          onChange(it.value);
        });
        list.append(opt);
      });
      box.append(list);
      box.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
      const on = list.querySelector('.sel-opt.on') || list.firstElementChild;
      if (on) on.classList.add('hot');
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      open();
    });

    /** Arrows, Home/End, Enter, Escape and the first letter: what a <select> does. */
    const move = (d) => {
      if (!list) return open();
      const opts = [...list.querySelectorAll('.sel-opt')];
      const at = opts.findIndex((o) => o.classList.contains('hot'));
      const next = opts[Math.max(0, Math.min(opts.length - 1, (at < 0 ? 0 : at) + d))];
      if (!next) return;
      opts.forEach((o) => o.classList.remove('hot'));
      next.classList.add('hot');
      next.scrollIntoView({ block: 'nearest' });
    };
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') return e.preventDefault(), move(1);
      if (e.key === 'ArrowUp') return e.preventDefault(), move(-1);
      if (e.key === 'Home') return e.preventDefault(), move(-999);
      if (e.key === 'End') return e.preventDefault(), move(999);
      if (e.key === 'Escape' && list) return e.preventDefault(), close(true);
      if ((e.key === 'Enter' || e.key === ' ') && list) {
        e.preventDefault();
        list.querySelector('.sel-opt.hot')?.click();
        return;
      }
      if (/^[a-z0-9]$/i.test(e.key) && list) {
        const opts = [...list.querySelectorAll('.sel-opt')];
        const hit = opts.find((o) => o.textContent.toLowerCase().startsWith(e.key.toLowerCase()));
        if (hit) {
          opts.forEach((o) => o.classList.remove('hot'));
          hit.classList.add('hot');
          hit.scrollIntoView({ block: 'nearest' });
        }
      }
    });

    // A click anywhere else closes it — including on the panel it lives in.
    document.addEventListener('mousedown', (e) => {
      if (list && !box.contains(e.target)) close(false);
    });

    return {
      set(v) {
        const it = items.find((i) => i.value === v);
        if (!it) return;
        box.dataset.value = v;
        val.textContent = it.label;
      },
    };
  }

  // -- generic segmented control with slider --

  /**
   * Puts the slider over the active button. We use the offsets (not the rects):
   * they're already relative to the container — which is `position: relative` — so
   * they don't miss by half a pixel and, above all, they hold up even while the
   * panel is still sliding in with its animation.
   */
  function placeSeg(container) {
    const slider = container.querySelector('.seg-slider');
    if (!slider) return;
    const active = container.querySelector('.seg-btn.on');
    // With the panel closed there's nothing to measure: better not to move it at all
    // than to pin it to zero and then watch it jump on the first click.
    if (!active || !container.offsetParent) return;
    slider.style.left = active.offsetLeft + 'px';
    slider.style.top = active.offsetTop + 'px';
    slider.style.width = active.offsetWidth + 'px';
    slider.style.height = active.offsetHeight + 'px';
    slider.style.display = '';
  }

  /** Every time the container changes size (the buttons wrap, the panel opens)
   *  the slider puts itself back in place on its own. */
  function watchSeg(container) {
    if (container.dataset.watched || typeof ResizeObserver === 'undefined') return;
    container.dataset.watched = '1';
    new ResizeObserver(() => placeSeg(container)).observe(container);
  }

  /** Puts all the sliders back in place: needed when the panel opens. */
  function placeAllSegs() {
    for (const c of document.querySelectorAll('.seg')) placeSeg(c);
  }

  function paintSeg(container, items, value, onChange) {
    // Keep the existing slider or make one
    let slider = container.querySelector('.seg-slider');
    if (!slider) {
      slider = el('div', 'seg-slider');
      container.appendChild(slider);
    }
    watchSeg(container);

    // The buttons are reused, never rebuilt. Picking an option repaints the whole
    // panel, and tearing the row down threw away the element the slider was
    // measuring: it came back already sitting under the new choice, so the move you
    // were meant to see had happened in the dark. Same buttons, only the classes
    // change — and the slider slides, exactly like the mode control up top.
    const old = [...container.querySelectorAll('.seg-btn')];
    const same =
      old.length === items.length &&
      items.every((it, i) => old[i].dataset.value === String(it.value));

    if (!same) {
      for (const b of old) b.remove();
      for (const it of items) {
        const btn = el('button', 'seg-btn');
        btn.type = 'button';
        btn.dataset.value = String(it.value);
        btn.addEventListener('click', () => {
          if (btn.disabled) return;
          pulse(btn);
          onChange(it.value);
        });
        container.append(btn);
      }
    }

    // The labels are refreshed either way: switching language keeps the same values
    // and only changes the words.
    const btns = container.querySelectorAll('.seg-btn');
    items.forEach((it, i) => {
      const btn = btns[i];
      if (!btn) return;
      if (btn.textContent !== it.label) btn.textContent = it.label;
      btn.disabled = !!it.disabled;
      btn.classList.toggle('on', it.value === value);
    });

    if (!container.querySelector('.seg-btn.on')) slider.style.display = 'none';
    // Right away and then after a frame: the first pass handles the normal case, the
    // second the one where the buttons have just wrapped.
    placeSeg(container);
    requestAnimationFrame(() => placeSeg(container));
  }

  /** The model effort and thinking apply to: the chosen one, or the recommended one. */
  function chosenModel() {
    return prefs.model
      ? models.find((m) => m.value === prefs.model)
      : models.find((m) => m.recommended);
  }

  function paintEffort() {
    // With no choice made the recommended one applies: its levels are the good ones.
    const chosen = chosenModel();
    const levels = chosen ? chosen.efforts : ['low', 'medium', 'high'];
    const noEffort = !!chosen && !chosen.efforts.length;
    // No "Auto" any more. There was never a level by that name — it meant "tell the
    // engine nothing", which leaves the CLI's own fixed level in force. A button
    // that says Claude decides, sitting next to four that really are choices, was
    // the panel promising something no part of this ever did.
    const items = levels.map((l) => ({
      value: l,
      label: EFFORTS.includes(l) ? effortLabel(l) : l,
      disabled: noEffort,
    }));
    paintSeg($('cfgEffort'), items, prefs.effort, (v) => push({ effort: v }));
    $('cfgEffortHint').textContent = noEffort
      ? t('effort.none')
      : (EFFORTS.includes(prefs.effort) ? effortDesc(prefs.effort) : '') +
        (needsThinking(prefs.effort) ? t('effort.needsThink') : '');
  }

  function paintThinking() {
    const chosen = chosenModel();
    // Not every model can decide on its own how much to think: where they can't,
    // "On" is a fixed token ceiling, not adaptive thinking. Better to say so than to
    // show buttons that look like they mean the same thing everywhere.
    const adaptive = !chosen || chosen.adaptive !== false;
    // From "very thorough" up, the API refuses the request outright with thinking
    // off. Raising the effort turns it on (the extension does that, and you see it
    // land here); "Off" then stays out of reach until you come back down. Better a
    // button you can see is unavailable, with the reason written underneath, than
    // one that takes your click and gets you a 400 on the next message.
    const forced = needsThinking(prefs.effort);
    const items = THINKS.map((v) => ({
      value: v,
      label: thinkLabel(v),
      disabled: forced && v === 'off',
    }));
    paintSeg($('cfgThink'), items, prefs.thinking, (v) => push({ thinking: v }));
    const base = THINKS.includes(prefs.thinking) ? thinkDesc(prefs.thinking) : '';
    $('cfgThinkHint').textContent = forced
      ? t('think.forced', { level: effortLabel(prefs.effort) })
      : adaptive || prefs.thinking === 'off'
        ? base
        : base + t('think.capped');
  }

  /**
   * The language of the whole interface. It's a preference like the others — it
   * lives with the extension and follows you from one window to the next — but it's
   * the only one that redraws the panel you're setting it from, so the switch has
   * to happen before the redraw. `push` handles that.
   */
  function paintLang() {
    const items = [
      { value: 'en', label: 'English' },
      { value: 'it', label: 'Italiano' },
    ];
    paintSeg($('cfgLang'), items, prefs.lang || 'en', (v) => push({ lang: v }));
  }

  /** The sounds, each with the icon that says what kind of thing it is. */
  const SOUNDS = [
    { value: 'cozy', key: 'sound.cozy', icon: 'musical-notes' },
    { value: 'harvest', key: 'sound.harvest', icon: 'musical-notes' },
    { value: 'levelup', key: 'sound.levelup', icon: 'flash' },
    { value: 'starlit', key: 'sound.starlit', icon: 'sparkles' },
    { value: 'chest', key: 'sound.chest', icon: 'cube' },
    { value: 'off', key: 'sound.off', icon: 'close' },
  ];

  /** The dropdown, built once and then only told what the value is. */
  let soundSel = null;

  function paintSound() {
    const items = SOUNDS.map((s) => ({ value: s.value, label: t(s.key), icon: s.icon }));
    // Rebuilt when the language changes (the labels are different words), told the
    // value when only the value changed — otherwise choosing a sound would tear
    // down the very list you chose it from, mid-animation.
    if (!soundSel || $('cfgSound').dataset.lang !== window.I18N.lang) {
      $('cfgSound').dataset.lang = window.I18N.lang;
      soundSel = makeSelect($('cfgSound'), items, prefs.sound, (v) => {
        push({ sound: v });
        previewSound();
      });
    } else {
      soundSel.set(prefs.sound);
    }
    $('cfgSound').classList.toggle('off', false);
  }

  /** The track fills up to the handle: `--v` is what the CSS paints it with. */
  function paintVol() {
    const vol = $('cfgVol');
    const pct = Math.round((prefs.volume == null ? 0.6 : prefs.volume) * 100);
    vol.value = pct;
    vol.style.setProperty('--v', pct + '%');
    vol.disabled = prefs.sound === 'off';
  }

  function paintCfg() {
    paintModels();
    paintEffort();
    paintThinking();
    paintLang();
    paintSound();
    paintVol();
    $('cfgAutofix').checked = !!prefs.autofix;
    $('cfgRecall').checked = prefs.memoryRecall !== false;
    $('cfgAway').checked = !!prefs.onlyWhenAway;
    $('cfgAsk').checked = !!prefs.soundOnAsk;
  }

  /** Only what you changed gets sent: the extension already knows the rest. */
  function push(patch) {
    prefs = Object.assign({}, prefs, patch);
    vscode.postMessage({ cmd: 'setPrefs', value: patch });
    // The language has to be in force before anything redraws, or the panel would
    // repaint itself once in the old words and only catch up on the next change.
    if (patch.lang) window.I18N.set(patch.lang);
    else paintCfg();
  }

  /** The sound plays right away: picking one blind makes no sense. */
  function previewSound() {
    if (window.Chime) window.Chime.play(prefs.sound, 'done', prefs.volume);
  }

  /**
   * The panel deals itself out: each row a beat after the one above it.
   *
   * The delay is a number written onto the row (`--i`), not a rule per row in the
   * stylesheet: the panel's sections change with the model — five effort levels or
   * three, a hint that's there or isn't — so what's on screen is only known here.
   */
  function dealCfg() {
    const rows = cfg.querySelectorAll('.pop-sec, .model-list, .seg, .phint, .prow, .pcheck, .pbtn');
    rows.forEach((r, i) => r.style.setProperty('--i', i));
    cfg.classList.remove('dealing');
    void cfg.offsetWidth;
    cfg.classList.add('dealing');
    // Once dealt, the class goes: with it left on, every repaint (a model chosen, a
    // level changed) would deal the whole panel out again under your hand.
    setTimeout(() => cfg.classList.remove('dealing'), 900);
  }

  function toggleCfg(on) {
    const show = on == null ? cfg.hidden : on;
    if (show) {
      cfg.hidden = false;
      cfg.classList.remove('closing');
      btnCfg.classList.add('on');
      // Now that the panel can be measured, the sliders take up the right position
      // without waiting for the first click.
      placeAllSegs();
      requestAnimationFrame(placeAllSegs);
      dealCfg();
      wake();
      // The cards must be the models of the CLI installed now. A list said by an older
      // CLI has already been taken away by the extension; this is the moment to ask
      // for the real one (see ChatController.freshModels).
      vscode.postMessage({ cmd: 'models' });
    } else {
      // Closing animation: the panel slides away, then hides.
      btnCfg.classList.remove('on');
      hideAfterClosing(cfg);
    }
  }

  btnCfg.addEventListener('click', () => toggleCfg());
  $('cfgClose').addEventListener('click', () => toggleCfg(false));
  document.addEventListener('mousedown', (e) => {
    if (cfg.hidden || cfg.contains(e.target) || btnCfg.contains(e.target)) return;
    toggleCfg(false);
  });

  // While you drag only the preview volume changes; it gets saved when you let go.
  // The track is repainted on every step, though: a bar that only catches up when
  // you release is a bar that isn't telling you what you're setting.
  $('cfgVol').addEventListener('input', (e) => {
    prefs.volume = Number(e.target.value) / 100;
    e.target.style.setProperty('--v', e.target.value + '%');
  });
  $('cfgVol').addEventListener('change', (e) => {
    push({ volume: Number(e.target.value) / 100 });
    previewSound();
  });
  $('cfgAutofix').addEventListener('change', (e) => push({ autofix: e.target.checked }));
  $('cfgRecall').addEventListener('change', (e) => push({ memoryRecall: e.target.checked }));
  $('cfgAway').addEventListener('change', (e) => push({ onlyWhenAway: e.target.checked }));
  $('cfgAsk').addEventListener('change', (e) => push({ soundOnAsk: e.target.checked }));
  $('cfgTest').addEventListener('click', previewSound);

  // The first gesture on the page unlocks the audio: from then on the end-of-work
  // alert can sound even with the window behind all the others.
  //
  // And the extension is told: with two or three sessions open the conversation
  // that finishes is often one whose page you've never touched, and a page that
  // has never been touched isn't allowed to make a sound. Knowing who can, it
  // sends the chime there instead of into the void (chat/sound.ts).
  let audioSaid = null;
  const tellAudio = (ok) => {
    // Only when it changes: this hangs off every keystroke, and repeating "still
    // awake" a hundred times a minute is noise on the wire for nothing.
    if (audioSaid === !!ok) return;
    audioSaid = !!ok;
    vscode.postMessage({ cmd: 'audio', ok: audioSaid });
  };
  const wake = () => {
    if (audioSaid === true) return; // already awake: nothing left to unlock
    if (window.Chime) window.Chime.unlock(tellAudio);
  };
  document.addEventListener('pointerdown', wake);
  document.addEventListener('keydown', wake);
  // Worth a try straight away: some hosts allow it, and the ones that don't just
  // say no — the first gesture then puts it right.
  wake();

  // ---------- shortcuts ----------
  //
  // They work anywhere on the page, even while you're typing: they're the same things
  // the header buttons do, without taking your hands off the keyboard. Whoever
  // already handled them (the "@" and "/" menu) leaves a mark with preventDefault,
  // and here we don't step on it.
  function toggleHistory() {
    if (!drawer.hidden) {
      closeDrawer();
      return;
    }
    vscode.postMessage({ cmd: 'history' });
  }

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.isComposing) return;

    if (e.key === 'Escape') {
      if (agentMap.isOpen()) {
        e.preventDefault();
        agentMap.back();
        return;
      }
      if (!cfg.hidden) {
        e.preventDefault();
        toggleCfg(false);
        return;
      }
      if (!drawer.hidden) {
        e.preventDefault();
        closeDrawer();
        return;
      }
      // Stop only if there's really something to stop: otherwise Escape stays the
      // key that does nothing, and that's how it should be.
      if (busy) {
        e.preventDefault();
        vscode.postMessage({ cmd: 'interrupt' });
      }
      return;
    }

    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    // Not `e.key`: on a Mac, Option is a compose key, so Option+N never reports "n".
    // It reports "˜" (Option+N is the dead key for a tilde), Option+M reports "µ",
    // Option+C reports "ç". Every one of these shortcuts was dead on macOS for that
    // one reason. `e.code` is the key you physically pressed — "KeyN" — and it says
    // the same thing on a Mac, on a PC, and on a French keyboard.
    const key = /^Key[A-Z]$/.test(e.code || '') ? e.code.slice(3).toLowerCase() : (e.key || '').toLowerCase();
    switch (key) {
      case 'n':
        // A new session is a new tab, not this one wiped: whatever is running here
        // keeps running.
        e.preventDefault();
        vscode.postMessage({ cmd: 'newTab' });
        return;
      case 'h':
        e.preventDefault();
        toggleHistory();
        return;
      case 'i':
        e.preventDefault();
        toggleCfg();
        return;
      case 'm': {
        e.preventDefault();
        const modes = ['default', 'plan', 'bypassPermissions'];
        const cur = document.body.dataset.mode || 'default';
        const next = modes[(modes.indexOf(cur) + 1) % modes.length];
        vscode.postMessage({ cmd: 'setMode', value: next });
        paintMode(next);
        return;
      }
      case 'c':
        // the context alongside only exists in the tab: where it isn't there, the key
        // mustn't pretend it is
        if ($('btnCtx').hidden) return;
        e.preventDefault();
        $('btnCtx').click();
        return;
      case 'w':
        // same again: from the sidebar there's no tab to close
        if (!isTab) return;
        e.preventDefault();
        closeTab();
        return;
    }
  });

  // ---------- the context column (tab only) ----------
  // In the sidebar the context has a panel of its own, below the chat; in a tab that
  // panel doesn't exist, so the same drawing gets mounted here alongside. The code is
  // the same, ctxpanel.js: two places, one single panel.
  const rail = window.CtxPanel($('rail'), (m) => vscode.postMessage(m));

  // ---------- the agent map ----------
  // Il bottone nel composer apre la mappa sopra la chat (agentmap.js). I dati sono la
  // lista degli agenti di questa conversazione (tasks/store.ts) piu' due cose che lo
  // store non sa: chi aspetta un permesso (le domande col loro agentId) e le
  // trascrizioni, chieste quando le apri.
  const amRoot = el('div');
  document.querySelector('.chatcol').append(amRoot);
  /** Le domande aperte che vengono da un agente, per id della domanda. */
  const agentAsks = new Map();
  /** Le trascrizioni arrivate, per agente: le ultime MAX_AGENT_LOGS aperte. */
  const agentLogs = new Map();
  const MAX_AGENT_LOGS = 5;

  /** L'ultima bacheca intera, e quella di questa conversazione. */
  let agentBoards = {};
  let agentBoard = null;
  const agentMap = window.AgentMap(amRoot, {
    md: (text) => markdown(text),
    onAction(kind, id, text) {
      if (kind === 'allow' || kind === 'deny') {
        // La stessa risposta della scheda in chat: la domanda e' una, vince chi risponde prima.
        for (const [askId, q] of agentAsks) {
          if (q.agentId !== id) continue;
          agentAsks.delete(askId);
          vscode.postMessage({ cmd: 'answer', id: askId, choice: kind });
          break;
        }
        paintAgents();
      } else if (kind === 'stop') vscode.postMessage({ cmd: 'stopAgent', id });
      else if (kind === 'copy') vscode.postMessage({ cmd: 'copy', text: text || '' });
    },
    onTranscript: (id) => vscode.postMessage({ cmd: 'agentLog', id }),
  });
  // Il bottone sta accanto al 2D/3D quando c'e' l'ufficio, se no in testata davanti
  // all'attivita': fuori dal composer, che si tiene tutta la riga per scrivere.
  function placeAgentPill() {
    const vista = document.body.classList.contains('inoffice') && document.querySelector('#office .of-vista');
    if (vista) vista.after(agentMap.pill);
    else $('activity').before(agentMap.pill);
  }
  placeAgentPill();
  // Nell'ufficio stretto la chat (e la mappa sopra di lei) non c'e': il bottone ci riporta.
  agentMap.pill.addEventListener('click', () => {
    if (document.body.classList.contains('inoffice') && getComputedStyle(document.querySelector('.shell')).display === 'none') showOffice(false);
  });

  function paintAgents() {
    const d = agentBoard;
    const asks = [...agentAsks.values()];
    const agents = ((d && d.agents) || [])
      .filter((a) => !a.ambient)
      .map((a) => {
        const q = a.status === 'in_progress' || a.status === 'pending' ? asks.find((x) => x.agentId === a.id) : null;
        // La riga "Agent · …" in chat si apre sulla mappa: lo si dice a chi ci passa sopra.
        const card = a.toolUseId && tools.get(a.toolUseId);
        if (card && !card.classList.contains('on-map')) {
          card.classList.add('on-map');
          card.querySelector('summary').title = t('am.openMap');
        }
        return {
          id: a.id,
          parentId: a.parentId,
          title: a.title,
          type: a.type,
          model: a.model,
          status: q ? 'waiting' : a.status,
          since: a.since,
          ms: a.ms,
          brief: a.brief,
          steps: a.steps,
          stepsTotal: a.stepsTotal,
          files: (a.files || []).map((f) => ({ ...f, path: shortPath(f.path) })),
          summary: a.report || a.summary,
          error: a.error,
          ...(q ? { ask: { tool: q.tool, what: q.detail || q.title } } : {}),
          ...(agentLogs.has(a.id) ? { transcript: agentLogs.get(a.id) } : {}),
        };
      });
    agentMap.render({ session: { busy: !!(d && d.busy) }, agents });
  }

  /** La riga "Agent · …" in chat: se la mappa conosce quell'agente, lo apre li'. */
  function openAgentOf(toolUseId) {
    const a = ((agentBoard && agentBoard.agents) || []).find((x) => x.toolUseId === toolUseId);
    if (!a) return false;
    agentMap.open({ kind: 'card', id: a.id });
    return true;
  }

  function showRail(on) {
    document.body.classList.toggle('rail-on', on);
    $('btnCtx').classList.toggle('on', on);
    vscode.setState({ ...(vscode.getState() || {}), rail: on });
  }

  $('btnCtx').addEventListener('click', () =>
    showRail(!document.body.classList.contains('rail-on'))
  );

  // ---------- switching language ----------
  //
  // i18n.apply() has already rewritten everything the HTML declared. What's left is
  // the parts this file builds by hand: they get drawn again from the same state.
  // The conversation itself is deliberately left alone — those are Claude's words
  // and yours, and translating them would be a lie. Only the chrome moves.
  window.I18N.onChange(() => {
    paintCfg();
    setBusy(busy);
    paintCache();
    // The empty state is ours to redraw; a conversation in progress isn't.
    if (emptyBox) showEmpty();
    const label = waiting && waiting.querySelector('.pulse-label');
    if (label) label.textContent = t('msg.thinking');
    paintOlder();
    paintActivity();
    paintAttach();
    // An open menu still holds the old words: it's rebuilt against what you typed.
    if (picking && !menu.hidden) refreshMenu();
    // The buttons change width in another language: the slider follows.
    paintMode(document.body.dataset.mode || 'default');
    placeAllSegs();
  });

  window.I18N.apply();
  showEmpty();
  setBusy(false);
  paintMode('default');
  paintCfg();
  // The mode slider positions itself after the first render
  requestAnimationFrame(() => paintMode(document.body.dataset.mode || 'default'));
  vscode.postMessage({ cmd: 'ready' });
})();

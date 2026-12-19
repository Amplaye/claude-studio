/* Claude Studio — la mappa degli agenti.
 *
 * Il modello di Claude Code: un bottone nella barra del composer apre la mappa sopra
 * la chat (albero: la conversazione, i suoi agenti, i loro); una riga porta alla
 * scheda, la scheda alla trascrizione. In piu': il permesso si risponde dalla riga,
 * chi finisce a mappa chiusa lo dice il bottone e una riga sopra il composer, e largo
 * la scheda sta di fianco alla mappa.
 *
 * Stesse regole di taskspanel.js: niente innerHTML con dati non nostri, e lo stato
 * di cosa e' aperto sta qui, non nel DOM, perche' ogni notizia ridisegna tutto.
 * Le parole stanno in i18n.js, sotto 'am.'.
 *
 * Un agente, come lo vuole questo file (lo compone chat.js da tasks/store.ts):
 *   { id, parentId, title, type, model, status: in_progress|waiting|completed|failed|pending,
 *     since, ms, steps: [{ tool, what, plus, minus }], stepsTotal, files: [{ path, plus, minus }],
 *     brief, summary, error, ask: { tool, what }, transcript: [{ text } | { tool, what, out }] }
 * L'ultimo passo di chi lavora e' quello in corso.
 */
(() => {
  /** Le parole, dalla lingua di adesso: si rifanno quando cambia. */
  function strings() {
    const t = (k, v) => window.I18N.t('am.' + k, v);
    const pl = (k) => (n) => (n === 1 ? t(k + '.one') : t(k, { n }));
    return {
      region: t('region'),
      earlier: pl('earlier'),
      of: (n, m) => t('of', { n, m }),
      hideEarlier: t('hideEarlier'),
      asks: (tool) => t('asks', { tool }),
      allow: t('allow'),
      deny: t('deny'),
      transcript: t('transcript'),
      stop: t('stop'),
      copy: t('copy'),
      copied: t('copied'),
      why: t('why'),
      task: t('task'),
      more: t('more'),
      less: t('less'),
      files: t('files'),
      pick: t('pick'),
      st: {
        in_progress: t('st.in_progress'),
        waiting: t('st.waiting'),
        completed: t('st.completed'),
        failed: t('st.failed'),
        pending: t('st.pending'),
      },
      said: (who, st) => t('said', { who, st }),
      map: t('map'),
      session: t('session'),
      main: t('main'),
      earlierDone: pl('earlierDone'),
      startedBy: (n) => t('startedBy', { n }),
      by: t('by'),
      back: t('back'),
      close: t('close'),
      now: t('now'),
      fresh: t('fresh'),
      count: (n, w, q) => pl('count')(n) + (w ? ' · ' + t('count.w', { n: w }) : '') + (q ? ' · ' + pl('count.q')(q) : ''),
      pill: {
        idle: t('pill.idle'),
        working: (n) => t('pill.working', { n }),
        waiting: pl('pill.waiting'),
        done: pl('pill.done'),
        failed: pl('pill.failed'),
      },
      pillHint: t('pillHint'),
      ended: (x) => t('ended', { t: x }),
      endedBad: (x) => t('endedBad', { t: x }),
      read: t('read'),
      readWhy: t('readWhy'),
      dismiss: t('dismiss'),
      still: t('still'),
      result: t('result'),
    };
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function icon(name, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#ion-' + name);
    svg.appendChild(use);
    return svg;
  }

  const STATE_ICON = { in_progress: 'play', waiting: 'warning', completed: 'checkmark-circle', failed: 'alert-circle', pending: 'time' };
  const TOOL_ICON = {
    Read: 'document-text', Edit: 'create', Write: 'create', MultiEdit: 'create', NotebookEdit: 'create',
    Bash: 'terminal', PowerShell: 'terminal', Grep: 'search', Glob: 'folder-open',
    WebFetch: 'globe', WebSearch: 'globe', Agent: 'people', Task: 'people', SendMessage: 'mail',
  };

  /** Minuti finche' si puo', ore quando serve: "42s", "4m", "1h 07m". */
  function clock(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return s + 's';
    const m = Math.floor(s / 60);
    if (m < 60) return m + 'm';
    return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm';
  }

  const isLive = (a) => a.status === 'in_progress' || a.status === 'waiting';
  const isDone = (a) => a.status === 'completed' || a.status === 'failed';
  const firstPara = (s) => String(s || '').split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();

  /**
   * opts: onAction(kind, id) per allow/deny/stop/copy; onTranscript(id) quando si apre
   * una trascrizione (la si carica allora); md(text) → nodi, per scrivere il rapporto e
   * la trascrizione come la chat; view/unseen/open per partire da uno stato (anteprime).
   */
  window.AgentMap = function mount(root, opts) {
    const o = opts || {};
    let S = strings();
    const act = o.onAction || (() => {});
    const md = o.md || null;
    /** Cosa e' aperto: "steps:<id>", "report:<id>", "earlier". Sopravvive ai ridisegni. */
    const open = new Set(o.open || []);
    let data = { agents: [] };
    const lastStatus = new Map();

    root.classList.add('am', 'am-map', 'am-overlay');
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', S.region);
    const live = el('div', 'sr-only');
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');

    // Largo o stretto lo decide lo spazio del pannello, non la finestra: la stessa
    // pagina sta nella barra laterale e in una scheda dell'editor.
    const ro = new ResizeObserver(() => {
      const wide = root.clientWidth >= 620;
      if (wide !== root.classList.contains('wide')) {
        root.classList.toggle('wide', wide);
        paint();
      }
    });
    ro.observe(root);

    const ticker = setInterval(() => {
      if (document.hidden) return;
      for (const n of root.querySelectorAll('[data-since]')) {
        const txt = clock(Date.now() - Number(n.dataset.since));
        if (n.textContent !== txt) n.textContent = txt;
      }
    }, 1000);

    // ---- pezzi comuni -------------------------------------------------------

    function button(kind, ico, label, id) {
      const b = el('button', 'am-btn am-' + kind);
      b.type = 'button';
      b.dataset.k = kind + ':' + id;
      b.append(icon(ico), el('span', null, label));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (kind === 'copy') return copy(b, id);
        if (kind === 'transcript') return go({ kind: 'transcript', id });
        act(kind, id);
      });
      return b;
    }

    function toggle(key, label, labelOpen, controls) {
      const b = el('button', 'am-fold');
      b.type = 'button';
      b.dataset.k = 'fold:' + key;
      const on = open.has(key);
      b.setAttribute('aria-expanded', String(on));
      b.setAttribute('aria-controls', controls);
      b.append(icon(on ? 'chevron-down' : 'chevron-forward'), el('span', null, on ? labelOpen : label));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        open.has(key) ? open.delete(key) : open.add(key);
        paint();
      });
      return b;
    }

    function copy(b, id) {
      const a = data.agents.find((x) => x.id === id);
      const text = (a && a.summary) || '';
      const done = () => {
        b.lastChild.textContent = S.copied;
        setTimeout(() => (b.lastChild.textContent = S.copy), 1500);
      };
      // Il clipboard di una webview puo' dire di no; quello di VS Code no (vedi 'copy' in bind.ts).
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => (act('copy', id, text), done()));
      else act('copy', id, text), done();
    }

    function clockNode(a) {
      const n = el('span', 'am-clock');
      if (isLive(a) && a.since) {
        const v = el('span', null, clock(Date.now() - a.since));
        v.dataset.since = String(a.since);
        n.append(icon('time'), v);
      } else if (a.ms) n.append(el('span', null, clock(a.ms)));
      return n;
    }

    function delta(plus, minus) {
      const f = document.createDocumentFragment();
      if (plus) f.append(el('span', 'am-plus', '+' + plus));
      if (minus) f.append(el('span', 'am-minus', '−' + minus));
      return f;
    }

    function step(s, cls) {
      const li = el('li', 'am-step' + (cls ? ' ' + cls : ''));
      li.append(icon(TOOL_ICON[s.tool] || 'ellipsis-horizontal', 'am-tool-ico'));
      const txt = el('span', 'am-step-txt');
      txt.append(el('b', null, s.tool), document.createTextNode(' ' + (s.what || '')));
      txt.title = s.tool + ' ' + (s.what || '');
      li.append(txt, delta(s.plus, s.minus));
      return li;
    }

    /** Un testo dell'agente: come la chat, se ce lo da', altrimenti a paragrafi. */
    function prose(box, text) {
      if (md) box.append(...md(String(text)));
      else for (const para of String(text).split(/\n\s*\n/)) box.append(el('p', null, para.trim()));
      return box;
    }

    /** Il corpo della scheda: cosa fa adesso, il compito, il rapporto, i passi prima, i file, i bottoni. */
    function detail(a) {
      const box = el('div', 'am-detail');
      const steps = a.steps || [];
      const running = isLive(a);
      const now = running ? steps[steps.length - 1] : null;
      const earlier = running ? steps.slice(0, -1) : steps;

      if (a.status === 'waiting' && a.ask) {
        const ask = el('div', 'am-ask');
        ask.append(el('div', 'am-ask-h', S.asks(a.ask.tool)), el('code', 'am-ask-what', a.ask.what));
        if (a.ask.why) ask.append(el('div', 'am-ask-why', a.ask.why));
        const row = el('div', 'am-acts');
        row.append(button('allow', 'checkmark', S.allow, a.id), button('deny', 'close', S.deny, a.id));
        ask.append(row);
        box.append(ask);
      } else if (now) {
        const n = el('ol', 'am-now');
        n.append(step(now, 'live'));
        n.firstChild.prepend(el('span', 'am-now-l', S.now));
        box.append(n);
      }

      if (a.brief) {
        const k = 'task:' + a.id;
        const t = el('div', 'am-task');
        const p = el('p', 'am-brief' + (open.has(k) ? ' open' : ''), a.brief);
        p.id = 'am-b-' + a.id;
        t.append(el('div', 'am-label', S.task), p);
        // Tre righe bastano a riconoscerlo; il resto a richiesta.
        if (a.brief.length > 180) t.append(toggle(k, S.more, S.less, p.id));
        box.append(t);
      }

      if (a.status === 'failed' && a.error) {
        const f = el('div', 'am-fail');
        f.append(el('div', 'am-label', S.why), el('p', null, a.error));
        box.append(f);
      }

      // Il rapporto prima dei passi: a lavoro finito e' la cosa che si viene a leggere.
      if (a.status === 'completed' && a.summary) {
        const rep = prose(el('div', 'am-report'), a.summary);
        rep.id = 'am-r-' + a.id;
        box.append(rep);
      }

      if (earlier.length) {
        const k = 'steps:' + a.id;
        const ol = el('ol', 'am-steps');
        ol.id = 'am-s-' + a.id;
        ol.hidden = !open.has(k);
        for (const s of earlier) ol.append(step(s));
        // Se ne tengono gli ultimi: lo si dice, invece di far credere che siano tutti.
        const total = (a.stepsTotal || steps.length) - (running ? 1 : 0);
        const more = total > earlier.length ? ' · ' + S.of(earlier.length, total) : '';
        box.append(toggle(k, S.earlier(earlier.length) + more, S.hideEarlier, ol.id), ol);
      }

      if (a.files && a.files.length) {
        const ul = el('ul', 'am-files');
        ul.setAttribute('aria-label', S.files);
        for (const f of a.files) {
          const li = el('li', 'am-file');
          li.title = f.path;
          li.append(el('span', 'am-file-n', f.path.split(/[\\/]/).pop()), delta(f.plus, f.minus));
          ul.append(li);
        }
        box.append(ul);
      }

      const acts = el('div', 'am-acts am-acts-end');
      acts.append(button('transcript', 'open', S.transcript, a.id));
      if (a.status === 'completed' && a.summary) acts.append(button('copy', 'copy', S.copy, a.id));
      if (running) acts.append(button('stop', 'stop-circle', S.stop, a.id));
      box.append(acts);
      return box;
    }

    function head(a, byId) {
      const h = el('div', 'am-head');
      const st = el('span', 'am-state');
      st.append(icon(STATE_ICON[a.status] || 'time'));
      const id = el('div', 'am-id');
      const title = el('div', 'am-title', a.title || a.type || '');
      title.id = 'am-t-' + a.id;
      const parent = a.parentId && byId.get(a.parentId);
      const f = el('div', 'am-facts');
      f.append(el('b', null, S.st[a.status] || ''));
      for (const bit of [a.type, a.model, parent ? S.by + ' «' + parent.title + '»' : '']) if (bit) f.append(el('span', null, ' · ' + bit));
      id.append(title, f);
      h.append(st, id, clockNode(a));
      return h;
    }

    function rowKeys(list) {
      list.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
        const rows = [...list.querySelectorAll('.am-row')];
        const i = rows.indexOf(document.activeElement);
        if (i < 0) return;
        e.preventDefault();
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : i + (e.key === 'ArrowDown' ? 1 : -1);
        if (rows[j]) rows[j].focus();
      });
    }

    // ---- la mappa, sopra la chat ----------------------------------------------

    /** Dove si e': chiusa, la mappa, la scheda di uno, la sua trascrizione. */
    let view = (() => {
      const [kind, id] = String(o.view || 'closed').split(':');
      return { kind, id };
    })();
    /** Finiti a mappa chiusa: restano in vista (non piegati) finche' non apri la mappa. */
    const unseen = new Set(o.unseen || []);
    /**
     * Chi stava fra i vivi mentre la mappa e' aperta resta li' anche se finisce: una riga
     * che scappa nella piega mentre la stai per cliccare e' peggio di una lista in ritardo.
     */
    const pinned = new Set();
    let notice = null;
    /** La vista dell'ultimo disegno: lo scorrimento si tiene solo se si ridisegna la stessa. */
    let painted = '';
    let opener = null;
    const pill = el('button', 'am-pill');
    pill.type = 'button';
    pill.addEventListener('click', () => go({ kind: 'map' }));
    const toast = el('div', 'am-toast');
    toast.hidden = true;
    const sheet = el('div', 'am-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', S.map);
    sheet.tabIndex = -1;
    sheet.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      back();
    });
    root.append(live, sheet);

    function go(v) {
      const wasClosed = view.kind === 'closed';
      if (wasClosed && v.kind !== 'closed') opener = document.activeElement;
      // Aprire la mappa e' averli visti: chi era nuovo torna nella piega dei finiti.
      if (v.kind !== 'closed' && wasClosed) notice = null;
      if (v.kind === 'closed') {
        unseen.clear();
        pinned.clear();
      }
      view = v;
      if (v.kind === 'transcript' && o.onTranscript) o.onTranscript(v.id);
      paint();
      if (v.kind === 'closed') (opener && opener.isConnected && !root.contains(opener) ? opener : pill).focus();
      else if (wasClosed || v.kind === 'transcript') sheet.focus();
    }

    function back() {
      const wide = root.classList.contains('wide');
      if (view.kind === 'transcript') go({ kind: 'card', id: view.id });
      else if (view.kind === 'card' && !wide) go({ kind: 'map' });
      else go({ kind: 'closed' });
    }

    function paintPill(all) {
      const n = (st) => all.filter((a) => a.status === st).length;
      const w = n('waiting');
      const r = n('in_progress');
      const bad = all.filter((a) => a.status === 'failed' && unseen.has(a.id)).length;
      const ok = all.filter((a) => a.status === 'completed' && unseen.has(a.id)).length;
      const [state, label] = w ? ['waiting', S.pill.waiting(w)]
        : bad ? ['failed', S.pill.failed(bad)]
        : r ? ['in_progress', S.pill.working(r)]
        : ok ? ['completed', S.pill.done(ok)]
        : ['idle', S.pill.idle];
      pill.dataset.state = state;
      pill.hidden = !all.length;
      pill.setAttribute('aria-label', label + ' · ' + S.pillHint);
      pill.title = S.pillHint;
      pill.setAttribute('aria-expanded', String(view.kind !== 'closed'));
      pill.replaceChildren(icon('people'), el('i', 'am-dot'), el('span', null, label));

      const a = notice && all.find((x) => x.id === notice);
      toast.hidden = !a || view.kind !== 'closed';
      toast.replaceChildren();
      if (!a) return;
      toast.className = 'am-toast s-' + a.status;
      const read = el('button', 'am-toast-go', a.status === 'failed' ? S.readWhy : S.read);
      read.type = 'button';
      read.addEventListener('click', () => go({ kind: 'card', id: a.id }));
      const x = el('button', 'am-toast-x');
      x.type = 'button';
      x.setAttribute('aria-label', S.dismiss);
      x.append(icon('close'));
      x.addEventListener('click', () => {
        notice = null;
        paint();
        pill.focus();
      });
      const txt = el('span', 'am-toast-t', (a.status === 'failed' ? S.endedBad : S.ended)(a.title));
      txt.title = a.title;
      toast.append(icon(STATE_ICON[a.status]), txt, read, x);
    }

    function mapRow(a, lv, kids) {
      const li = el('li', 'am-li s-' + a.status);
      li.style.setProperty('--lv', String(lv));
      const r = el('button', 'am-row' + (view.id === a.id && root.classList.contains('wide') ? ' sel' : ''));
      if (r.classList.contains('sel')) r.setAttribute('aria-current', 'true');
      r.type = 'button';
      r.dataset.k = 'row:' + a.id;
      r.dataset.id = a.id;
      const st = el('span', 'am-state');
      st.append(icon(STATE_ICON[a.status] || 'time'));
      const id = el('span', 'am-id');
      const title = el('span', 'am-title', a.title || a.type || '');
      if (unseen.has(a.id)) title.prepend(el('span', 'am-new', S.fresh));
      const steps = a.steps || [];
      const last = steps[steps.length - 1];
      const line =
        a.status === 'waiting' ? '' // lo dice la striscia del permesso qui sotto
          : a.status === 'failed' ? a.error
          : a.status === 'completed' ? firstPara(a.summary)
          : last ? last.tool + ' ' + last.what
          : '';
      id.append(title);
      if (line) {
        const l = el('span', 'am-line');
        if (a.status === 'in_progress' && last) l.append(icon(TOOL_ICON[last.tool] || 'ellipsis-horizontal'), el('span', null, line));
        else l.append(el('span', null, line));
        id.append(l);
      }
      id.append(el('span', 'sr-only', ' · ' + S.st[a.status]));
      r.append(st, id, clockNode(a), icon('chevron-forward', 'am-go'));
      r.addEventListener('click', () => go({ kind: 'card', id: a.id }));
      li.append(r);
      // Il permesso si risponde da qui: Claude Code ti fa chiudere la mappa per farlo.
      // Largo, se la sua scheda e' gia' aperta di fianco, la domanda sta li': due Consenti sono uno di troppo.
      if (a.status === 'waiting' && a.ask && !r.classList.contains('sel')) {
        const ask = el('div', 'am-ask am-ask-row');
        const q = el('div', 'am-ask-h');
        q.append(el('span', null, S.asks(a.ask.tool) + ' '), el('code', null, a.ask.what));
        const btns = el('div', 'am-acts');
        btns.append(button('allow', 'checkmark', S.allow, a.id), button('deny', 'close', S.deny, a.id));
        ask.append(q, btns);
        li.append(ask);
      }
      const mine = kids.get(a.id) || [];
      if (mine.length) {
        const ul = el('ul', 'am-tree');
        ul.setAttribute('role', 'group');
        ul.setAttribute('aria-label', S.startedBy(a.title));
        for (const k of mine) ul.append(mapRow(k, lv + 1, kids));
        li.append(ul);
      }
      return li;
    }

    function mapList(all, tops, kids) {
      const box = el('div', 'am-maplist');
      const w = all.filter((a) => a.status === 'in_progress').length;
      const q = all.filter((a) => a.status === 'waiting').length;
      box.append(el('div', 'am-count-line', S.count(all.length, w, q)));
      const sess = data.session || {};
      const top = el('div', 'am-root-row');
      const dot = el('span', 'am-state');
      dot.append(icon(sess.busy ? 'play' : 'checkmark-circle'));
      const t = el('span', 'am-id');
      t.append(el('span', 'am-title', sess.title || S.session), el('span', 'am-line', [S.main, sess.model].filter(Boolean).join(' · ')));
      top.append(dot, t);
      top.classList.toggle('s-in_progress', !!sess.busy);
      box.append(top);
      // In ordine d'arrivo, e fermi (vedi `pinned`).
      const old = (a) => isDone(a) && !unseen.has(a.id) && !pinned.has(a.id);
      const ul = el('ul', 'am-tree am-tree-top');
      for (const a of tops.filter((x) => !old(x))) {
        pinned.add(a.id);
        ul.append(mapRow(a, 0, kids));
      }
      box.append(ul);
      const done = tops.filter(old);
      if (done.length) {
        const k = 'earlier';
        const ul2 = el('ul', 'am-tree am-tree-top');
        ul2.id = 'am-earlier';
        ul2.hidden = !open.has(k);
        for (const a of done) ul2.append(mapRow(a, 0, kids));
        const f = toggle(k, S.earlierDone(done.length), S.earlierDone(done.length), ul2.id);
        f.classList.add('am-earlier');
        box.append(f, ul2);
      }
      rowKeys(box);
      return box;
    }

    function cardView(a, byId) {
      const c = el('div', 'am-cardview s-' + a.status);
      c.append(head(a, byId), detail(a));
      return c;
    }

    function transcriptView(a, byId) {
      const c = el('div', 'am-tview s-' + a.status);
      c.append(head(a, byId));
      const log = el('ol', 'am-log');
      log.setAttribute('aria-label', S.transcript);
      if (a.brief) {
        const m = el('li', 'am-msg am-msg-task');
        m.append(el('div', 'am-label', S.task), el('p', null, a.brief));
        log.append(m);
      }
      // Finche' la trascrizione vera non arriva, i passi che si conoscono gia'.
      const items = a.transcript || (a.steps || []).map((s) => ({ ...s }));
      items.forEach((it, i) => {
        if (it.text) {
          log.append(prose(el('li', 'am-msg am-msg-agent'), it.text));
          return;
        }
        const li = el('li', 'am-msg am-msg-tool' + (it.bad ? ' bad' : ''));
        const live = isLive(a) && i === items.length - 1;
        const s = step(it, live ? 'live' : '');
        const row = el('div', 'am-call' + (live ? ' live' : ''));
        row.append(...s.childNodes);
        li.append(row);
        if (it.out) li.append(el('pre', 'am-out', it.out));
        log.append(li);
      });
      if (isLive(a)) log.append(el('li', 'am-msg am-msg-still', a.status === 'waiting' && a.ask ? S.asks(a.ask.tool) + ': ' + a.ask.what : S.still));
      else if (a.summary || a.error) {
        const bad = a.status === 'failed' && a.error;
        const m = el('li', 'am-msg am-msg-agent am-msg-end' + (bad ? ' bad' : ''));
        m.append(el('div', 'am-label', bad ? S.why : S.result));
        prose(m, bad ? a.error : a.summary);
        log.append(m);
      }
      c.append(log);
      return c;
    }

    function paint() {
      const all = data.agents || [];
      paintPill(all);
      sheet.hidden = view.kind === 'closed';
      root.classList.toggle('open', view.kind !== 'closed');
      if (view.kind === 'closed') return;
      const byId = new Map(all.map((a) => [a.id, a]));
      const kids = new Map();
      const tops = [];
      for (const a of all) {
        if (a.parentId && byId.has(a.parentId)) {
          if (!kids.has(a.parentId)) kids.set(a.parentId, []);
          kids.get(a.parentId).push(a);
        } else tops.push(a);
      }
      const wide = root.classList.contains('wide');
      // Largo, la mappa da sola e' mezza vuota: di fianco la scheda di chi ti serve di piu'.
      if (wide && (view.kind === 'map' || !byId.has(view.id))) {
        const first = all.find((a) => a.status === 'waiting') || all.find((a) => a.status === 'in_progress') || all[0];
        if (first) view = { kind: 'card', id: first.id };
      }
      // Stretto, la scheda di uno che non c'e' piu' torna alla mappa.
      if (!wide && view.kind !== 'map' && !byId.has(view.id)) view = { kind: 'map' };
      const a = byId.get(view.id);
      const keep = document.activeElement && sheet.contains(document.activeElement) ? document.activeElement.dataset.k : null;
      const here = view.kind + ':' + view.id + (wide ? ':w' : '');
      const scroll = here === painted ? [...sheet.querySelectorAll('.am-sheet-body, .am-sheet-body > *')].map((n) => n.scrollTop) : [];
      painted = here;

      sheet.replaceChildren();
      const bar = el('div', 'am-bar');
      const inner = !wide && view.kind !== 'map';
      if (inner || (wide && view.kind === 'transcript')) {
        const b = el('button', 'am-iconbtn');
        b.type = 'button';
        b.dataset.k = 'back';
        b.setAttribute('aria-label', S.back);
        b.append(icon('chevron-forward', 'am-flip'));
        b.addEventListener('click', back);
        bar.append(b);
      }
      // Il nome dell'agente sta gia' in testa alla scheda: qui basta dire dove sei.
      bar.append(el('h2', 'am-bar-t', inner && view.kind === 'transcript' ? S.transcript : S.map));
      const x = el('button', 'am-iconbtn');
      x.type = 'button';
      x.dataset.k = 'close';
      x.setAttribute('aria-label', S.close);
      x.append(icon('close'));
      x.addEventListener('click', () => go({ kind: 'closed' }));
      bar.append(x);
      sheet.append(bar);

      const main = el('div', 'am-sheet-body');
      if (wide) {
        main.classList.add('two');
        const side = el('div', 'am-sheet-side');
        side.append(view.kind === 'transcript' && a ? transcriptView(a, byId) : a ? cardView(a, byId) : el('p', 'am-empty', S.pick));
        main.append(mapList(all, tops, kids), side);
      } else if (view.kind === 'card' && a) main.append(cardView(a, byId));
      else if (view.kind === 'transcript' && a) main.append(transcriptView(a, byId));
      else main.append(mapList(all, tops, kids));
      sheet.append(main);
      // Ogni notizia ridisegna: chi stava leggendo piu' giu' resta dov'era.
      [main, ...main.children].forEach((n, i) => {
        if (scroll[i]) n.scrollTop = scroll[i];
      });
      if (keep) {
        const n = sheet.querySelector('[data-k="' + CSS.escape(keep) + '"]');
        if (n) n.focus();
      }
    }

    function render(d) {
      data = d || { agents: [] };
      // Detto a voce solo quando cambia: chi lavora da un'ora non va annunciato ogni secondo.
      const said = [];
      for (const a of data.agents || []) {
        const was = lastStatus.get(a.id);
        if (was && was !== a.status) said.push(S.said(a.title, S.st[a.status]));
        // Finito mentre la mappa era chiusa: lo deve dire il bottone, o non lo sai.
        if (was && !isDone({ status: was }) && isDone(a) && view.kind === 'closed') {
          unseen.add(a.id);
          notice = a.id;
        }
        lastStatus.set(a.id, a.status);
      }
      if (said.length) live.textContent = said.join('. ');
      paint();
    }

    window.I18N.onChange(() => {
      S = strings();
      sheet.setAttribute('aria-label', S.map);
      root.setAttribute('aria-label', S.region);
      paint();
    });

    return {
      render,
      /** Il bottone da mettere nella barra del composer, e l'avviso che gli sta sopra. */
      pill,
      toast,
      open: (v) => go(v || { kind: 'map' }),
      isOpen: () => view.kind !== 'closed',
      back,
      destroy() {
        clearInterval(ticker);
        ro.disconnect();
        root.replaceChildren();
      },
    };
  };
})();

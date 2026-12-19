// Makes the webview act out a whole turn — streaming text, reasoning, two tools in
// parallel that finish in reverse order — and checks that every result ended up
// under the right tool. That's the third-party bug: the result matched by position
// instead of by tool_use_id.
// It runs twice: narrow face (panel) and wide face (tab).
import { chromium } from 'playwright';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = pathToFileURL(path.join(root, 'dist', 'preview.html')).href;
const outDir = path.join(root, 'dist');

const browser = await chromium.launch();
const fails = [];

for (const surface of ['view', 'panel']) {
  const wide = surface === 'panel';
  const page = await browser.newPage({
    viewport: { width: wide ? 1180 : 460, height: 900 },
    colorScheme: 'dark',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);

  const post = (m) => page.evaluate((x) => window.postMessage(x, '*'), m);
  const t = (cond, msg) => !cond && fails.push(`[${surface}] ` + msg);
  /** The last message the page sent to the extension. */
  const lastSent = () => page.evaluate(() => (window.__sent || []).at(-1));

  // ---- the page under the real CSP ----
  //
  // In the webview the CSP has no 'unsafe-inline': style attributes written into
  // the markup get thrown away. Here we simulate that by removing them, because a
  // piece of interface that only stands up thanks to an inline style looks fine in
  // the preview and is broken in VS Code. It really happened: the icon sprite hid
  // itself with style="display:none", the CSP ignored it, and that <svg> became a
  // 150px-tall block at the top of the document that pushed the composer off screen.
  await page.evaluate(() => {
    for (const n of document.querySelectorAll('[style]')) n.removeAttribute('style');
  });
  const layout = await page.evaluate(() => {
    const sprite = document.querySelector('svg.sprite');
    const comp = document.getElementById('composer').getBoundingClientRect();
    return {
      topY: Math.round(document.querySelector('.top').getBoundingClientRect().top),
      compBottom: Math.round(comp.bottom),
      compH: Math.round(comp.height),
      winH: window.innerHeight,
      sprite: sprite ? getComputedStyle(sprite).display : 'missing',
    };
  });
  t(layout.sprite === 'none', 'the icon sprite is visible (and takes up space): display=' + layout.sprite);
  t(layout.topY === 0, 'something is pushing the header down: it starts at ' + layout.topY + 'px');
  t(
    layout.compH > 20 && layout.compBottom <= layout.winH,
    'the composer does not fit in the window: it ends at ' +
      layout.compBottom +
      ' out of ' +
      layout.winH
  );

  await post({ k: 'hello', cwd: 'C:/Users/Steward/CRM', project: 'CRM', cliVersion: '2.1.79', surface });

  // ---- the empty state: the brand mark, "Ready.", the blurb and the five pills ----
  await page.waitForTimeout(120);
  const empty = await page.evaluate(() => {
    const mark = document.querySelector('.empty .ico.brandmark use');
    return {
      // The five shortcut pills are the point of the screen: each one has to carry a
      // key and its label, or it teaches nothing.
      pills: [...document.querySelectorAll('.empty .key')].map((k) => ({
        key: (k.querySelector('kbd') || {}).textContent || '',
        label: (k.querySelector('span') || {}).textContent || '',
      })),
      body: (document.querySelector('.empty p') || {}).textContent || '',
      mark: mark ? mark.getAttribute('href') : '',
      title: (document.querySelector('.empty h2') || {}).textContent || '',
    };
  });
  t(empty.pills.length === 5, 'the empty state should show 5 shortcut pills, not ' + empty.pills.length);
  t(
    empty.pills.every((p) => p.key.trim() && p.label.trim()),
    'a shortcut pill is missing its key or its label: ' + JSON.stringify(empty.pills)
  );
  t(!!empty.body.trim(), 'the empty state lost the line about what this is');
  t(empty.mark === '#ion-studio-logo', 'the empty state is not showing the Claude Studio mark: ' + empty.mark);
  t(!!empty.title.trim(), 'the empty state lost its title');
  // the screenshot waits for the icon to finish drawing: halfway through it would
  // look like a broken icon
  await page.waitForTimeout(1100);
  await page.screenshot({ path: path.join(outDir, `preview-${surface}-empty.png`), fullPage: true });

  await post({ k: 'session', id: 'abc', model: 'claude-opus-4-6[1m]', cwd: 'C:/Users/Steward/CRM' });
  await post({ k: 'busy', value: true });
  // `cp` = il checkpoint che questo messaggio ha aperto: e' quello che accende la
  // freccia "torna a un attimo prima di qui" accanto al messaggio.
  await post({ k: 'user', text: 'Read the two config files and tell me what the difference is.', cp: 7 });

  await post({ k: 'turn_start' });
  await post({ k: 'block_start', id: 'b1_0', kind: 'thinking' });
  for (const t of ['I need to open ', 'both files ', 'before answering.'])
    await post({ k: 'delta', id: 'b1_0', kind: 'thinking', text: t });
  await post({
    k: 'block_final',
    id: 'b1_0',
    kind: 'thinking',
    text: 'I need to open both files before answering.',
  });

  await post({ k: 'block_start', id: 'b1_1', kind: 'text' });
  for (const t of ['Opening ', 'the two files ', 'together.'])
    await post({ k: 'delta', id: 'b1_1', kind: 'text', text: t });
  await post({ k: 'block_final', id: 'b1_1', kind: 'text', text: 'Opening the two files together.' });

  // two tools in parallel, results in reverse order
  await post({ k: 'tool_start', id: 'tu_A', name: 'Read', input: { file_path: 'package.json' } });
  await post({ k: 'tool_start', id: 'tu_B', name: 'Bash', input: { command: 'git status --porcelain' } });
  await post({ k: 'tool_end', id: 'tu_B', ok: true, text: 'RESULT-OF-B' });
  await post({ k: 'tool_end', id: 'tu_A', ok: true, text: 'RESULT-OF-A' });

  await post({ k: 'tool_start', id: 'tu_C', name: 'Write', input: { file_path: 'out.txt' } });
  await post({ k: 'tool_end', id: 'tu_C', ok: false, text: 'permission denied' });

  // ---- the tools that draw themselves: todo, diff, sub-agent ----
  await post({
    k: 'tool_start',
    id: 'tu_T',
    name: 'TodoWrite',
    input: {
      todos: [
        { content: 'Read the files', status: 'completed', activeForm: 'Reading the files' },
        { content: 'Write the diff', status: 'in_progress', activeForm: 'Writing the diff' },
        { content: 'Test it', status: 'pending', activeForm: 'Testing it' },
      ],
    },
  });
  await post({ k: 'tool_end', id: 'tu_T', ok: true, text: 'Todos have been modified successfully.' });

  await post({
    k: 'tool_start',
    id: 'tu_E',
    name: 'Edit',
    input: {
      file_path: 'C:/Users/Steward/CRM/src/app.ts',
      old_string: 'const a = 1;\nconst b = 2;',
      new_string: 'const a = 3;',
    },
  });
  await post({ k: 'tool_end', id: 'tu_E', ok: true, text: 'The file has been updated successfully.' });

  // a sub-agent: its work goes INSIDE the Task card, not at the end of the thread
  await post({ k: 'tool_start', id: 'tu_S', name: 'Task', input: { description: 'Count the files', prompt: 'Count the .ts files' } });
  await post({ k: 'tool_start', id: 'tu_S1', name: 'Glob', input: { pattern: '**/*.ts' }, parent: 'tu_S' });
  await post({ k: 'tool_end', id: 'tu_S1', ok: true, text: 'src/a.ts\nsrc/b.ts' });
  await post({ k: 'block_start', id: 'sub_0', kind: 'text', parent: 'tu_S' });
  await post({ k: 'delta', id: 'sub_0', kind: 'text', text: 'I counted ', parent: 'tu_S' });
  await post({ k: 'block_final', id: 'sub_0', kind: 'text', text: 'I counted 2 files.', parent: 'tu_S' });
  await post({ k: 'tool_end', id: 'tu_S', ok: true, text: 'That is 2 files.' });

  // a long output: the card stays closed and says how many lines it has
  await post({ k: 'tool_start', id: 'tu_L', name: 'Bash', input: { command: 'git log' } });
  await post({
    k: 'tool_end',
    id: 'tu_L',
    ok: true,
    text: Array.from({ length: 40 }, (_, i) => 'line ' + i).join('\n'),
  });
  await page.waitForTimeout(200);

  const tr = await page.evaluate(() => {
    const task = document.querySelector('.tool[data-tool="Task"]');
    return {
      todoDone: document.querySelectorAll('.todo.completed').length,
      todoNow: document.querySelector('.todo.in_progress span')?.textContent,
      adds: [...document.querySelectorAll('.diff .add .code')].map((n) => n.textContent),
      dels: [...document.querySelectorAll('.diff .del .code')].map((n) => n.textContent),
      editArg: document.querySelector('.tool[data-tool="Edit"] .arg')?.textContent,
      kidsTools: task ? task.querySelectorAll('.kids .tool').length : -1,
      kidsText: task ? task.querySelector('.kids .msg.assistant')?.textContent : null,
      strayGlob: !!document.querySelector('.log > .tool[data-tool="Glob"]'),
      longOpen: document.querySelector('.tool[data-tool="Bash"][data-tool]:last-of-type')?.open,
      counts: [...document.querySelectorAll('.count')].map((n) => n.textContent),
    };
  });
  t(tr.todoDone === 1, 'the completed todos are not marked: ' + tr.todoDone);
  t(tr.todoNow === 'Writing the diff', 'the todo in progress does not show the active form: ' + tr.todoNow);
  t(tr.dels.join('|') === 'const a = 1;|const b = 2;', 'the "before" of the diff is wrong: ' + tr.dels.join('|'));
  t(tr.adds.join('|') === 'const a = 3;', 'the "after" of the diff is wrong: ' + tr.adds.join('|'));
  t(tr.editArg === 'src/app.ts', 'the path is not shortened against the working folder: ' + tr.editArg);
  t(tr.kidsTools === 1, 'the sub-agent tool did not end up inside the Task: ' + tr.kidsTools);
  t(/I counted 2 files/.test(tr.kidsText || ''), 'the sub-agent thread is not nested: ' + tr.kidsText);
  t(!tr.strayGlob, 'the sub-agent tool also ended up at the end of the conversation');
  t(tr.counts.includes('40 lines'), 'a long output does not say how many lines it has: ' + tr.counts.join(','));

  // ---- a diff longer than what fits: the rest has to be reachable ----
  await post({
    k: 'tool_start',
    id: 'tu_BIG',
    name: 'Write',
    input: {
      file_path: 'C:/Users/Steward/CRM/src/big.ts',
      content: Array.from({ length: 80 }, (_, i) => 'row ' + i).join('\n'),
    },
  });
  await post({ k: 'tool_end', id: 'tu_BIG', ok: true, text: 'The file has been created.' });
  await page.waitForTimeout(150);
  const bigSel = '.tool[data-tool="Write"]:last-of-type .diff';
  t(
    (await page.locator(bigSel + ' .row').count()) === 60,
    'the long diff does not stop at sixty rows: ' + (await page.locator(bigSel + ' .row').count())
  );
  // Le carte nascono chiuse: per arrivare al bottone la si apre, come faresti tu.
  await page.evaluate(() => {
    const cards = document.querySelectorAll('.tool[data-tool="Write"]');
    cards[cards.length - 1].open = true;
  });
  await page.waitForTimeout(150);
  t(await page.isVisible(bigSel + ' .more-btn'), 'the rest of a long diff has no way in');
  await page.click(bigSel + ' .more-btn');
  await page.waitForTimeout(80);
  t(
    (await page.locator(bigSel + ' .row').count()) === 80,
    'clicking does not open the rest of the diff: ' + (await page.locator(bigSel + ' .row').count())
  );
  t((await page.locator(bigSel + ' .more-btn').count()) === 0, 'the button stays once there is nothing left');
  t(await page.isVisible(bigSel), 'opening the rest folded the card shut');

  // ---- back to just before a message ----
  const back = await page.locator('.msg.user .rewind').first();
  t((await page.locator('.msg.user .rewind').count()) === 1, 'the message with a checkpoint has no way back');
  await back.click();
  const rw = await lastSent();
  t(
    rw?.cmd === 'rewind' && rw.id === 7,
    'the arrow does not ask to go back to its own checkpoint: ' + JSON.stringify(rw)
  );

  // ---- what you write while it is still working ----
  //
  // It has to say three things a turning clock cannot: that it is waiting, when it
  // stops waiting, and what it is carrying. That last one is the one that was
  // missing — the photo and the spreadsheet you hung on it are exactly the things
  // you forget you attached, and a message that shows a line of text and nothing
  // else gives you no way of remembering.
  const PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await page.fill('#input', '');
  await post({
    k: 'queued',
    id: 'q1',
    text: 'e poi controlla il foglio dei conti',
    images: [{ mime: 'image/png', data: PNG }],
    files: [{ path: 'C:/proj/conti.xlsx', name: 'conti.xlsx', size: 48210 }],
  });
  await post({ k: 'queued', id: 'q2', text: 'infine committa tutto' });
  await page.waitForTimeout(200);
  const q = await page.evaluate(() => {
    const box = document.getElementById('queued');
    const rows = [...box.querySelectorAll('.qmsg')];
    return {
      shown: !box.hidden,
      rows: rows.length,
      head: (box.querySelector('.qhead-text') || {}).textContent || '',
      // quello che si porta dietro, disegnato come lo disegnera' il discorso
      imgs: rows[0] ? rows[0].querySelectorAll('.uimg').length : -1,
      chip: rows[0] ? (rows[0].querySelector('.att-name') || {}).textContent : null,
      // il posto in fila si vede solo quando una fila c'e' davvero
      numbered: rows.map((r) => getComputedStyle(r.querySelector('.qn')).display),
      nums: rows.map((r) => r.querySelector('.qn').textContent),
    };
  });
  t(q.shown && q.rows === 2, 'the queued messages are not there: ' + JSON.stringify(q));
  t(/\b2\b/.test(q.head), 'the queue does not say in words what is happening: ' + q.head);
  t(q.imgs === 1, 'an image attached to a queued message is not shown: ' + q.imgs);
  t(q.chip === 'conti.xlsx', 'a file attached to a queued message is not shown: ' + q.chip);
  t(q.numbered.every((d) => d !== 'none') && q.nums.join('') === '12', 'two queued messages are not numbered: ' + q.nums.join(','));

  // ---- cambiare le parole senza perdere il posto in fila ----
  //
  // Ritirare e riscrivere manderebbe il messaggio in fondo, e con due in attesa
  // correggere un refuso nel primo vorrebbe dire spedirlo dopo il secondo — che e'
  // l'unica cosa che una coda deve garantire. Quindi si modifica dove sta.
  await page.locator('.qmsg .qedit-btn').first().click();
  await page.waitForTimeout(120);
  t((await page.locator('.qmsg .qedit').count()) === 1, 'la matita non apre nessun campo');
  t(
    (await page.locator('.qmsg .qedit').inputValue()) === 'e poi controlla il foglio dei conti',
    'il campo non parte da quello che avevi scritto'
  );
  await page.locator('.qmsg .qedit').fill('e controlla soprattutto la colonna IVA');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  const ed = await lastSent();
  t(
    ed?.cmd === 'editQueued' && ed.id === 'q1' && ed.text === 'e controlla soprattutto la colonna IVA',
    'la modifica non arriva all’estensione: ' + JSON.stringify(ed)
  );
  const edited = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#queued .qmsg')];
    return {
      order: rows.map((r) => r.querySelector('.qtext')?.textContent || ''),
      // gli allegati restano attaccati: correggere un refuso non stacca il PDF
      imgs: rows[0].querySelectorAll('.uimg').length,
      chips: rows[0].querySelectorAll('.att-name').length,
      open: document.querySelectorAll('#queued .qedit').length,
    };
  });
  t(
    edited.order[0] === 'e controlla soprattutto la colonna IVA',
    'la riga non mostra le parole nuove: ' + edited.order[0]
  );
  t(
    edited.order[1] === 'infine committa tutto',
    'la modifica ha fatto perdere il posto in fila: ' + edited.order.join(' | ')
  );
  t(
    edited.imgs === 1 && edited.chips === 1,
    'la modifica ha staccato gli allegati: ' + edited.imgs + '/' + edited.chips
  );
  t(edited.open === 0, 'il campo di modifica resta aperto dopo l’invio');

  // Esc lascia le cose com'erano — e non deve essere il `blur` che lo segue a
  // rimettere dentro quello che hai appena buttato via.
  await page.locator('.qmsg .qedit-btn').first().click();
  await page.waitForTimeout(120);
  await page.locator('.qmsg .qedit').fill('roba scritta per sbaglio');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  t(
    (await page.locator('.qmsg .qtext').first().textContent()) ===
      'e controlla soprattutto la colonna IVA',
    'Esc ha applicato la modifica che stavi annullando'
  );
  t(
    (await lastSent())?.text === 'e controlla soprattutto la colonna IVA',
    'Esc ha mandato la modifica annullata: ' + JSON.stringify(await lastSent())
  );

  // taking one back must not throw away what you wrote in it
  // .nth(1), non :nth-of-type(2): la frase in testa e' un div anche lei, e il
  // selettore CSS conta i fratelli dello stesso tipo, non quelli con la stessa classe.
  await page.locator('.qmsg .qx').nth(1).click();
  const un = await lastSent();
  t(un?.cmd === 'unqueue' && un.id === 'q2', 'the × does not take the message back: ' + JSON.stringify(un));
  t(
    (await page.inputValue('#input')) === 'infine committa tutto',
    'what you had written is lost when you take it back: ' + (await page.inputValue('#input'))
  );
  await post({ k: 'unqueued', id: 'q2' });
  await page.waitForTimeout(320);
  const q1 = await page.evaluate(() => {
    const box = document.getElementById('queued');
    const n = box.querySelector('.qmsg .qn');
    return { rows: box.querySelectorAll('.qmsg').length, num: n ? getComputedStyle(n).display : '?' };
  });
  t(q1.rows === 1 && q1.num === 'none', 'the last one in the queue is still numbered: ' + JSON.stringify(q1));

  // ---- partito non e' ritirato, e si deve vedere ----
  //
  // Le due uscite sono opposte e uscivano con la stessa animazione: la riga scivolava
  // via uguale, quindi guardando non c'era modo di sapere se il messaggio era stato
  // preso in carico o buttato via — con la × li' accanto, cioe' nel posto peggiore in
  // cui avere quel dubbio.
  await post({ k: 'unqueued', id: 'q1', sent: true });
  await page.waitForTimeout(150);
  const off = await page.evaluate(() => {
    const row = document.querySelector('#queued .qmsg');
    return {
      row: !!row,
      sent: !!row && row.classList.contains('sent'),
      going: !!row && row.classList.contains('going'),
      says: row?.querySelector('.qsent')?.textContent || '',
      // Da li' non si torna indietro: la × non deve restare nemmeno per un attimo.
      buttons: row ? row.querySelectorAll('button').length : -1,
      boxShown: !document.getElementById('queued').hidden,
      headShown: !document.querySelector('#queued .qhead').hidden,
    };
  });
  t(off.row && off.sent && !off.going, 'un messaggio partito esce come uno ritirato');
  t(off.says.trim().length > 0, 'niente dice che il messaggio e’ partito');
  t(off.buttons === 0, 'la × resta su un messaggio che e’ gia’ partito: ' + off.buttons);
  t(off.boxShown, 'il riquadro si chiude sotto la riga che sta uscendo');
  t(!off.headShown, 'la frase in testa conta ancora chi non aspetta piu’');

  await page.fill('#input', '');
  await page.waitForTimeout(1100);
  t(await page.locator('#queued').isHidden(), 'the empty queue leaves its box behind');

  // ---- permissions: the three kinds of question, really clicked ----
  await post({
    k: 'ask',
    id: 'ask_1',
    kind: 'tool',
    tool: 'Bash',
    title: 'Claude wants to run a command',
    detail: 'rm -rf dist',
    canAlways: true,
  });
  await page.waitForTimeout(120);
  t(await page.isVisible('.perm[data-kind="tool"]'), 'the permission card does not appear');
  t(
    (await page.locator('.perm[data-kind="tool"] .btn.always').count()) === 1,
    '"Always allow" is missing when the engine allows it'
  );
  await page.click('.perm[data-kind="tool"] .btn.always');
  const s1 = await lastSent();
  t(
    s1?.cmd === 'answer' && s1.id === 'ask_1' && s1.choice === 'always',
    'wrong answer to the permission: ' + JSON.stringify(s1)
  );
  t(
    await page.locator('.perm[data-kind="tool"] .btn.ok').isDisabled(),
    'after the click the buttons are still clickable'
  );
  await post({ k: 'ask_done', id: 'ask_1', ok: true, label: 'Always allowed' });
  await page.waitForTimeout(120);
  t(await page.isVisible('.perm.resolved.ok .verdict'), 'the card does not show the outcome');
  t((await page.locator('.perm .acts').count()) === 0, 'the buttons stay after the answer');

  // the plan
  await post({
    k: 'ask',
    id: 'ask_2',
    kind: 'plan',
    tool: 'ExitPlanMode',
    title: 'Claude is done planning',
    detail: '',
    canAlways: false,
    plan: 'Step one: read.\nStep two: write.\n\n```js\nconst a = 1;\n```\n',
  });
  await page.waitForTimeout(120);
  t(
    (await page.locator('.perm[data-kind="plan"] .plan pre code').count()) === 1,
    'the plan is not rendered with its code block'
  );
  t(
    (await page.locator('.perm[data-kind="plan"] .btn').count()) === 3,
    'the plan is missing its three choices'
  );
  await page.click('.perm[data-kind="plan"] .btn.no');
  const s2 = await lastSent();
  t(s2?.cmd === 'answer' && s2.id === 'ask_2' && s2.choice === 'deny', 'denying the plan does not fire: ' + JSON.stringify(s2));
  await post({ k: 'ask_done', id: 'ask_2', ok: false, label: 'Keep planning' });

  // the multiple-choice questions
  await post({
    k: 'ask',
    id: 'ask_3',
    kind: 'question',
    tool: 'AskUserQuestion',
    title: 'Claude is asking you something',
    detail: '',
    canAlways: false,
    questions: [
      {
        question: 'Which bundler should I use?',
        header: 'Bundler',
        options: [
          { label: 'esbuild', description: 'Fast.' },
          { label: 'tsc', description: 'Slow but official.' },
        ],
      },
    ],
  });
  await page.waitForTimeout(120);
  t(
    await page.locator('.perm[data-kind="question"] .btn.ok').isDisabled(),
    '"Send" is active before there is an answer'
  );
  await page.click('.perm[data-kind="question"] .opt:nth-child(2)');
  await page.click('.perm[data-kind="question"] .btn.ok');
  const s3 = await lastSent();
  t(
    s3?.cmd === 'answer' && s3.answers?.['Which bundler should I use?'] === 'tsc',
    'the chosen answer does not reach the extension: ' + JSON.stringify(s3)
  );
  await post({ k: 'ask_done', id: 'ask_3', ok: true, label: 'tsc' });

  // ---- plan mode: the plan is saved and named, nobody votes on it ----
  // Live, the "Plan ready" event comes between the call and its (refused) result;
  // from the history it comes after both. Either way the ExitPlanMode card must not
  // stay on screen looking failed, and the card has to hand over the right sentence.
  const planPath = 'C:\\Users\\x\\.claude\\plans\\crea-un-piano-twinkling-owl.md';
  await post({ k: 'tool_start', id: 'xp_1', name: 'ExitPlanMode', input: { plan: '# P' }, parent: null });
  await post({ k: 'plan_ready', id: 'xp_1', name: 'crea-un-piano-twinkling-owl', path: planPath, plan: '# Piano\n\n- uno\n- due\n' });
  await post({ k: 'tool_end', id: 'xp_1', ok: false, text: 'Plan saved at ' + planPath + '. The user will run it in a new conversation: do not start it, do not ask to.' });
  await page.waitForTimeout(150);
  const pr = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.plan-ready')].at(-1);
    return {
      cards: document.querySelectorAll('.plan-ready').length,
      name: card?.querySelector('.pr-name')?.textContent,
      path: card?.querySelector('.pr-path')?.textContent,
      items: card?.querySelectorAll('.plan li').length,
      buttons: card?.querySelectorAll('.btn').length,
      exitCards: document.querySelectorAll('.tool[data-tool="ExitPlanMode"]').length,
    };
  });
  t(pr.cards === 1, 'the "Plan ready" card does not appear: ' + JSON.stringify(pr));
  t(pr.name === 'crea-un-piano-twinkling-owl' && pr.path === planPath, 'the card does not show name and path: ' + JSON.stringify(pr));
  t(pr.items === 2, 'the plan body is not drawn: ' + JSON.stringify(pr));
  t(pr.buttons === 2, 'the card should have Open and Copy, and no Yes/No: ' + JSON.stringify(pr));
  t(pr.exitCards === 0, 'the refused ExitPlanMode card is still on screen next to the plan');
  await page.locator('.plan-ready .btn.always').last().click();
  const sc = await lastSent();
  t(sc?.cmd === 'copy' && sc.text === 'Run the plan ' + planPath, 'Copy does not hand over the sentence that runs the plan: ' + JSON.stringify(sc));
  await page.locator('.plan-ready .btn.ok').last().click();
  const sOpen = await lastSent();
  t(sOpen?.cmd === 'openFile' && sOpen.path === planPath, 'Open does not open the plan: ' + JSON.stringify(sOpen));
  // the order the history uses: the call, its result, then the card
  await post({ k: 'tool_start', id: 'xp_2', name: 'ExitPlanMode', input: {}, parent: null });
  await post({ k: 'tool_end', id: 'xp_2', ok: false, text: 'Plan saved at x' });
  await post({ k: 'plan_ready', id: 'xp_2', name: 'altro', path: 'C:\\p\\altro.md', plan: '' });
  await post({ k: 'plan_ready', id: 'xp_2', name: 'altro', path: 'C:\\p\\altro.md', plan: '' }); // a second face
  await page.waitForTimeout(120);
  const pr2 = await page.evaluate(() => ({
    cards: document.querySelectorAll('.plan-ready').length,
    exitCards: document.querySelectorAll('.tool[data-tool="ExitPlanMode"]').length,
  }));
  t(pr2.cards === 2 && pr2.exitCards === 0, 'from the history the card does not take the place of the call: ' + JSON.stringify(pr2));

  // ---- the memory: which notes and when, never what is inside them ----
  // The answer is written for the model and carries lines out of the notes — and
  // notes carry credentials. On screen: a slim card, names and dates you can click.
  const memFile = 'C:\\Users\\x\\.claude\\projects\\c--x-CRM\\memory\\fuoricitta-stampanti.md';
  const memAnswer = [
    'Notes written in the past: each one holds as of its date — check its ⚠️ before relying on it.',
    '',
    '1. fuoricitta-stampanti — La stampante (192.168.2.12) su una rete separata (project · 22/09/2026 · 2⚠️)',
    '   file: ' + memFile,
    '   > SEGRETO-DA-NON-MOSTRARE password: hunter2hunter2',
    '   see also: comanda-accodata',
    '',
    '2. comanda-accodata [altro] — accodata dal server (project · 21/09/2026)',
    '   file: C:\\m\\comanda-accodata.md',
    '',
    'Read a whole note with memory_read.',
  ].join('\n');
  await post({ k: 'user', text: 'cosa sappiamo delle stampanti?' });
  await post({ k: 'recalled', notes: [{ slug: 'fuoricitta-stampanti', name: 'Stampanti', date: Date.UTC(2026, 8, 22, 12), file: memFile }] });
  await post({ k: 'tool_start', id: 'mem_1', name: 'mcp__memoria__memory_search', input: { query: 'stampanti' }, parent: null });
  await post({ k: 'tool_end', id: 'mem_1', ok: true, text: memAnswer });
  await post({ k: 'tool_start', id: 'mem_2', name: 'mcp__memoria__memory_read', input: { name: 'fuoricitta-stampanti' }, parent: null });
  await post({
    k: 'tool_end',
    id: 'mem_2',
    ok: true,
    text: 'Stampanti (fuoricitta-stampanti · project · 22/09/2026 · 2⚠️)\nfile: ' + memFile + '\nWritten on 22/09/2026: it holds as of that date.\ncited by: no other note\n\nSEGRETO-DA-NON-MOSTRARE',
  });
  await page.waitForTimeout(150);
  const mem = await page.evaluate(() => {
    const card = document.querySelector('.tool[data-tool="mcp__memoria__memory_search"]');
    const read = document.querySelector('.tool[data-tool="mcp__memoria__memory_read"]');
    const user = [...document.querySelectorAll('.msg.user')].at(-1);
    return {
      slim: !!card && card.classList.contains('slim'),
      name: card?.querySelector('.name')?.textContent,
      arg: card?.querySelector('.arg')?.textContent,
      notes: [...(card?.querySelectorAll('.mem-note .mem-name') || [])].map((x) => x.textContent),
      dates: [...(card?.querySelectorAll('.mem-note .mem-date') || [])].map((x) => x.textContent),
      outs: (card?.querySelectorAll('.out').length || 0) + (read?.querySelectorAll('.out').length || 0),
      readNotes: [...(read?.querySelectorAll('.mem-note .mem-name') || [])].map((x) => x.textContent),
      leaked: document.body.innerText.includes('SEGRETO-DA-NON-MOSTRARE') || document.body.innerHTML.includes('hunter2'),
      recalled: [...(user?.querySelectorAll('.recalled .rc-note .mem-name') || [])].map((x) => x.textContent),
      recalledDate: user?.querySelector('.recalled .mem-date')?.textContent,
    };
  });
  t(mem.slim && mem.name === 'Memory', 'the memory card is not a slim "Memory" line: ' + JSON.stringify(mem));
  t(mem.arg === '«stampanti» → 2 notes', 'the memory card does not say what it looked for and how many it found: ' + JSON.stringify(mem.arg));
  t(mem.notes.join(',') === 'fuoricitta-stampanti,comanda-accodata' && mem.dates.join(',') === '22/09/2026,21/09/2026', 'the notes found are not listed by name and date: ' + JSON.stringify(mem));
  t(mem.outs === 0 && !mem.leaked, 'the inside of the notes is on screen: ' + JSON.stringify(mem));
  t(mem.readNotes.join(',') === 'fuoricitta-stampanti', 'the note read is not named: ' + JSON.stringify(mem.readNotes));
  t(mem.recalled.join(',') === 'fuoricitta-stampanti' && mem.recalledDate === '22/09/2026', '"Recalled" does not show under the message: ' + JSON.stringify(mem));
  await page.evaluate(() => document.querySelector('.tool[data-tool="mcp__memoria__memory_search"]').setAttribute('open', ''));
  await page.locator('.tool[data-tool="mcp__memoria__memory_search"] .mem-note').first().click();
  const sMem = await lastSent();
  t(sMem?.cmd === 'openFile' && sMem.path === memFile, 'a note does not open in the editor: ' + JSON.stringify(sMem));
  await page.locator('.msg.user .recalled .rc-note').last().click();
  const sRec = await lastSent();
  t(sRec?.cmd === 'openFile' && sRec.path === memFile, 'a recalled note does not open in the editor: ' + JSON.stringify(sRec));
  // ---- a message to a helper: one slim line, to whom and what ----
  // In the office it is an envelope flying from one desk to another; in the chat it
  // is a line like a Read, with its own icon — not a full card of JSON.
  await post({
    k: 'tool_start',
    id: 'sm_1',
    name: 'SendMessage',
    input: { to: 'contatore', message: 'Hai finito di contare i file?' },
    parent: null,
  });
  await page.waitForTimeout(80);
  // While it runs: the envelope icon (when it is done the check takes its place).
  const smIcon = await page.evaluate(
    () => document.querySelector('.tool[data-tool="SendMessage"] .head .tool-ico use')?.getAttribute('href') || ''
  );
  t(smIcon === '#ion-mail', 'a SendMessage has no envelope icon: ' + smIcon);
  await post({ k: 'tool_end', id: 'sm_1', ok: true, text: 'Message sent.' });
  await page.waitForTimeout(120);
  const smLine = await page.evaluate(() => {
    const card = document.querySelector('.tool[data-tool="SendMessage"]');
    return {
      slim: !!card && card.classList.contains('slim'),
      arg: card?.querySelector('.arg')?.textContent || '',
    };
  });
  t(smLine.slim, 'a SendMessage is a full card instead of a slim line: ' + JSON.stringify(smLine));
  t(smLine.arg === '→ contatore: Hai finito di contare i file?', 'a SendMessage does not say to whom and what: ' + JSON.stringify(smLine.arg));
  // Out of the way: the turn checked further down counts its own tools.
  await page.evaluate(() => {
    for (const n of document.querySelectorAll('.tool[data-tool^="mcp__memoria__"], .tool[data-tool="SendMessage"]')) n.remove();
  });

  // ---- the permission mode ----
  // It's no longer a dropdown but three buttons with the slider underneath.
  await post({ k: 'mode', value: 'plan' });
  await page.waitForTimeout(80);
  t(
    (await page.locator('#mode .modeseg-btn.on').getAttribute('data-mode')) === 'plan',
    'the header does not follow the mode decided by the extension'
  );
  await page.locator('#mode .modeseg-btn[data-mode="bypassPermissions"]').click();
  const s4 = await lastSent();
  t(
    s4?.cmd === 'setMode' && s4.value === 'bypassPermissions',
    'the mode change does not reach the extension: ' + JSON.stringify(s4)
  );

  // ---- what it's doing, in the header ----
  // The pill moved next to the mode switch: state and clock, nothing else. The
  // header in the narrow face is already tight, so the thing to watch is that it
  // doesn't push the pills off the edge — and that the step counter, which used to
  // change every couple of seconds, has really gone (it lives in the recap).
  // We're still busy here: the pill is on screen.
  const act = await page.evaluate(() => {
    const a = document.getElementById('activity');
    const top = document.querySelector('.top');
    const mode = document.getElementById('mode');
    return {
      inHeader: top.contains(a),
      shown: !a.hidden && a.getBoundingClientRect().width > 0,
      leftOfMode: a.getBoundingClientRect().right <= mode.getBoundingClientRect().left + 1,
      time: document.getElementById('actTime').textContent,
      steps: !!document.getElementById('actSteps'),
      overflow: top.scrollWidth > top.clientWidth + 1,
      // one row, one height: pill, mode switch and icon buttons
      heights: [a, mode, document.getElementById('btnCfg')].map((n) =>
        Math.round(n.getBoundingClientRect().height)
      ),
      // and the state is readable in full, not cut down to one letter
      whatCut: (() => {
        const n = document.getElementById('actWhat');
        return n.scrollWidth > n.clientWidth + 1;
      })(),
    };
  });
  t(act.inHeader, 'the activity pill is no longer in the header');
  t(act.shown, 'the activity pill does not show while it is working');
  t(act.leftOfMode, 'the activity pill is not to the left of the mode switch');
  t(!act.steps, 'the step counter is back in the pill: it belongs to the recap');
  t(/^\d+:\d\d$/.test(act.time), 'the pill has lost its clock: ' + act.time);
  t(!act.overflow, 'with the activity pill on, the header overflows: ' + surface);
  t(
    new Set(act.heights).size === 1,
    'the header controls are not all the same height: ' + act.heights.join('/')
  );
  t(!act.whatCut, 'the state in the pill is cut off instead of fitting');
  await page.locator('.top').screenshot({ path: path.join(outDir, `preview-${surface}-act.png`) });

  // ---- one column: every box lines up with the writing field ----
  // Not just the left edge — the right one too. The scrollbar lives inside the
  // thread and used to eat ten pixels off every card on that side.
  //
  // First the boxes have to stop moving: every message arrives with a scale, and
  // measured mid-flight the last one is always a couple of pixels narrower than it
  // will be. That is the animation, not the layout — waiting for it to end is the
  // difference between measuring the column and measuring the entrance.
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('#log > .msg, #log > .perm')].every((n) =>
        n.getAnimations().every((a) => a.playState !== 'running')
      ),
    null,
    { timeout: 5000 }
  );
  const col = await page.evaluate(() => {
    const box = (n) => {
      const r = n.getBoundingClientRect();
      return { l: Math.round(r.left), r: Math.round(r.right) };
    };
    const comp = box(document.getElementById('composer'));
    const rows = [...document.querySelectorAll('#log > .msg, #log > .perm')].map((n) => ({
      cls: n.className,
      ...box(n),
    }));
    return { comp, rows };
  });
  const offL = col.rows.filter((r) => Math.abs(r.l - col.comp.l) > 1);
  const offR = col.rows.filter((r) => Math.abs(r.r - col.comp.r) > 1);
  t(col.rows.length > 3, 'no boxes to line up: ' + col.rows.length);
  t(!offL.length, 'boxes not aligned to the writing field on the left: ' + offL.map((r) => r.cls + '@' + r.l).join(', ') + ' vs ' + col.comp.l);
  t(!offR.length, 'boxes not aligned to the writing field on the right: ' + offR.map((r) => r.cls + '@' + r.r).join(', ') + ' vs ' + col.comp.r);

  // ---- the settings: model, effort, thinking, alerts ----
  await post({
    k: 'prefs',
    value: {
      model: '', effort: 'high', thinking: 'on',
      sound: 'cozy', volume: 0.6, onlyWhenAway: false, soundOnAsk: true, toast: true,
    },
  });
  // The list is exactly what the CLI says, in the order it says it — minus the
  // recommended one ('default'), which is no longer shown: you always pick the
  // model by hand.
  await post({
    k: 'models',
    items: [
      {
        value: 'default', label: 'Default (recommended)',
        description: 'Opus 5.5 · Best for everyday, complex tasks',
        resolved: 'claude-opus-5-5[1m]',
        efforts: ['low', 'medium', 'high', 'xhigh', 'max'], adaptive: true, recommended: true,
      },
      { value: 'opus', label: 'Opus', description: 'The smartest.', resolved: 'claude-opus-5-5', efforts: ['low', 'medium', 'high'], adaptive: true, recommended: false },
      // No number in the resolved model: the version comes from the CLI's own words.
      { value: 'sonnet', label: 'Sonnet', description: 'Sonnet 5 · The balanced one.', resolved: 'sonnet', efforts: ['low', 'medium', 'high'], adaptive: true, recommended: false },
      { value: 'haiku', label: 'Haiku', description: 'The fastest.', resolved: 'claude-haiku-4-5-20251001', efforts: [], adaptive: false, recommended: false },
    ],
  });
  const sentBefore = await page.evaluate(() => (window.__sent || []).length);
  await page.click('#btnCfg');
  await page.waitForTimeout(140);
  t(await page.isVisible('#cfg'), 'the settings panel does not open');
  // Opening the settings is when the list gets checked against the CLI installed now:
  // a list said by an older CLI is how the card kept saying "Opus 5" on a 5.5 CLI.
  t(
    (await page.evaluate((n) => (window.__sent || []).slice(n), sentBefore)).some((m) => m?.cmd === 'models'),
    'opening the settings does not ask for the list of models'
  );
  // One card per real model. The recommended one ('default') is not shown: it was
  // the "automatic" choice, and now you pick the model yourself.
  const modelCards = await page.locator('#cfgModelList .model-card').count();
  t(modelCards === 3, 'the model cards do not arrive: ' + modelCards);
  t(
    !(await page.locator('#cfgModelList .model-card .mc-name').allTextContents()).includes('Automatic'),
    'the "Automatic" card is still there: the model is picked by hand'
  );
  // Click the Opus card (the first one, now that the recommended one is gone)
  await page.locator('#cfgModelList .model-card:nth-child(1)').click();
  const sm = await lastSent();
  t(sm?.cmd === 'setPrefs' && sm.value?.model === 'opus', 'the chosen model does not arrive: ' + JSON.stringify(sm));
  await page.waitForTimeout(80);
  // Effort follows the model, and only real levels: no "Auto" among them — there is
  // no such level in the engine, and a button claiming one was a promise nothing kept.
  const effortBtns = await page.locator('#cfgEffort .seg-btn').allTextContents();
  t(effortBtns.length === 3, 'the effort levels do not follow the model: ' + effortBtns.join(', '));
  t(
    !effortBtns.some((b) => /auto|default|predefinito/i.test(b)),
    'there is still a non-level among the effort buttons: ' + effortBtns.join(', ')
  );
  // The Opus card must show the description in the card itself
  const opusDesc = await page.locator('#cfgModelList .model-card:nth-child(1) .mc-desc').textContent();
  t(opusDesc === 'The smartest.', 'the chosen model does not describe itself: ' + opusDesc);
  // "Opus" on its own does not say which one: the number comes from the resolved model,
  // minor version included — claude-opus-5-5 is 5.5, not 5.
  const opusName = await page.locator('#cfgModelList .model-card:nth-child(1) .mc-name').textContent();
  t(opusName === 'Opus 5.5', 'the model name does not carry its version: ' + opusName);
  const sonnetName = await page.locator('#cfgModelList .model-card:nth-child(2) .mc-name').textContent();
  t(sonnetName === 'Sonnet 5', 'the version is not read from the description: ' + sonnetName);
  // The date at the end of the id is not part of the version.
  const haikuName = await page.locator('#cfgModelList .model-card:nth-child(3) .mc-name').textContent();
  t(haikuName === 'Haiku 4.5', 'the Haiku version does not arrive: ' + haikuName);
  // Each family gets its own effect: Opus, Sonnet and Haiku have different classes.
  t(
    (await page.locator('#cfgModelList .model-card.fam-opus.on').count()) === 1,
    'Opus does not get its family effect'
  );
  t(
    (await page.locator('#cfgModelList .model-card.fam-sonnet').count()) === 1,
    'Sonnet does not get its family effect'
  );
  // Thinking: click Off (the second button; the first child is the slider)
  await page.locator('#cfgThink .seg-btn').nth(1).click();
  const st = await lastSent();
  t(st?.cmd === 'setPrefs' && st.value?.thinking === 'off', 'thinking does not turn off: ' + JSON.stringify(st));

  // ---- from "extra high" up, thinking is not optional ----
  //
  // Not our rule: the API refuses the request outright — "output_config.effort
  // 'xhigh' is not supported when thinking is disabled on this model. Use effort
  // 'high' or below, or enable thinking." So raising the effort turns thinking on
  // (the extension does that, and it lands here as a new prefs), and while you are
  // up there Off has to be out of reach instead of taking a click that would earn
  // you a 400 on the very next message.
  await post({ k: 'prefs', value: { model: 'default', effort: 'xhigh', thinking: 'on' } });
  await page.waitForTimeout(120);
  const forced = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#cfgThink .seg-btn')];
    return {
      on: btns.find((b) => b.classList.contains('on'))?.textContent,
      offDisabled: btns[1]?.disabled,
      hint: document.getElementById('cfgThinkHint').textContent,
    };
  });
  t(forced.on === 'On', 'at xhigh the thinking is not on: ' + forced.on);
  t(forced.offDisabled === true, 'at xhigh "Off" is still clickable: it would earn a 400');
  t(/extra high/i.test(forced.hint), 'the panel does not say who turned thinking on: ' + forced.hint);

  // Back down to a level that does not demand it, and Off is available again.
  await post({ k: 'prefs', value: { effort: 'high' } });
  await page.waitForTimeout(120);
  t(
    (await page.locator('#cfgThink .seg-btn:disabled').count()) === 0,
    'coming back down to "high", thinking is still locked'
  );

  // A model that takes no levels at all: the panel says so instead of showing
  // buttons nobody can press.
  await post({ k: 'prefs', value: { model: 'haiku', effort: '', thinking: 'on' } });
  await page.waitForTimeout(120);
  t(
    (await page.locator('#cfgModelList .model-card.fam-haiku.on').count()) === 1,
    'Haiku does not get its family effect'
  );
  const haikuHint = await page.locator('#cfgEffortHint').textContent();
  t(/nothing to set/i.test(haikuHint), 'with no levels the panel does not explain itself: ' + haikuHint);
  // The sound list is ours, not the operating system's: a button that opens a
  // listbox, so it can unroll and tick the one in force like everything else in
  // this panel. Which means it has to be driven like one.
  await page.click('#cfgSound .sel-btn');
  await page.waitForTimeout(160);
  t(await page.isVisible('#cfgSound .sel-list'), 'the sound list does not open');
  const soundOpts = await page.locator('#cfgSound .sel-opt').count();
  t(soundOpts === 6, 'the sounds are not all there: ' + soundOpts);
  t(
    (await page.locator('#cfgSound .sel-opt.on .opt-check').count()) === 1,
    'the sound in force does not carry its tick'
  );
  await page.locator('#cfgSound .sel-opt').nth(1).click();
  const ssnd = await lastSent();
  t(ssnd?.cmd === 'setPrefs' && ssnd.value?.sound === 'harvest', 'the chosen sound does not arrive: ' + JSON.stringify(ssnd));
  // It leaves in two beats: the option finishes its punch (160ms), then the list
  // plays its own way out (150ms) before it stops existing.
  await page.waitForTimeout(600);
  t(await page.locator('#cfgSound .sel-list').count() === 0, 'the sound list does not close after a choice');
  t(
    (await page.locator('#cfgSound .sel-val').textContent()) === 'Harvest',
    'the button does not show the sound that was chosen'
  );

  // ---- every switch in the panel is a switch, and it moves ----
  // The knob has to be somewhere else when the thing is on than when it is off:
  // that displacement is the whole answer to the click.
  const knob = async () =>
    page.evaluate(() => {
      const box = document.getElementById('cfgAway');
      return getComputedStyle(box, '::before').transform;
    });
  const knobOff = await knob();
  await page.click('#cfgAway');
  const saway = await lastSent();
  t(saway?.cmd === 'setPrefs' && saway.value?.onlyWhenAway === true, 'the switch does not arrive: ' + JSON.stringify(saway));
  await page.waitForTimeout(420);
  const knobOn = await knob();
  t(knobOff !== knobOn, 'the switch does not move when it comes on: ' + knobOn);
  t(
    await page.evaluate(() => getComputedStyle(document.getElementById('cfgAway')).appearance === 'none'),
    'the switch is still the browser default'
  );
  // The volume track fills up to the handle: the JS writes where that is.
  t(
    await page.evaluate(() => (document.getElementById('cfgVol').style.getPropertyValue('--v') || '').endsWith('%')),
    'the volume bar does not say how full it is'
  );
  await page.click('#cfgTest');
  await page.screenshot({ path: path.join(outDir, `preview-${surface}-cfg.png`) });
  // a real alert: it comes from the extension and the page plays it without complaining
  await post({ k: 'chime', event: 'done', sound: 'cozy', volume: 0.4 });
  await page.waitForTimeout(120);
  await page.click('#cfgClose');
  // the panel leaves with its animation: wait for it to actually finish
  await page.waitForTimeout(360);
  t(await page.locator('#cfg').isHidden(), 'the settings panel does not close');

  // ---- the inputs: history, "@", "/", selection from the editor ----
  // While Claude works the button says "stop", not "send": to test sending you have
  // to be idle first.
  await post({ k: 'busy', value: false });
  await post({
    k: 'history',
    items: [
      { id: 's1', summary: 'Fix the diff', when: Date.now() - 3600000 },
      { id: 's2', summary: 'First test', when: Date.now() - 86400000 * 2 },
    ],
  });
  await page.waitForTimeout(120);
  t((await page.locator('.hrow').count()) === 2, 'the history does not list the conversations');
  t(
    (await page.locator('.hwhen').first().textContent()) === 'an hour ago',
    'the conversation date is written wrong: ' + (await page.locator('.hwhen').first().textContent())
  );
  await page.locator('.hrow').nth(1).locator('.hopen').click();
  const sh = await lastSent();
  t(sh?.cmd === 'open' && sh.id === 's2', 'the chosen conversation does not reopen: ' + JSON.stringify(sh));
  await page.waitForTimeout(360);
  t(await page.locator('#drawer').isHidden(), 'the drawer stays open after choosing');

  await post({ k: 'commands', items: [{ name: 'commit', description: 'Makes a commit' }, { name: 'test', description: 'Runs the tests' }] });
  await page.click('#input');
  await page.type('#input', '/com');
  await page.waitForTimeout(120);
  t((await page.locator('.menu .mitem').count()) === 1, 'the slash commands do not filter');
  await page.keyboard.press('Enter');
  t((await page.inputValue('#input')) === '/commit ', 'the slash command does not complete: ' + (await page.inputValue('#input')));

  await page.fill('#input', '');
  await page.type('#input', 'look at @ap');
  await page.waitForTimeout(250);
  const sf = await lastSent();
  t(sf?.cmd === 'files' && sf.q === 'ap', 'the file search does not fire: ' + JSON.stringify(sf));
  // Two kinds of row, one insertion. A path arrives bare; a symbol arrives with the
  // name, the kind and the line it sits on — and picking either puts the *path* in
  // the message, because a path is the only thing "@" knows how to expand.
  await post({
    k: 'files',
    items: [
      { path: 'src/app.ts' },
      { path: 'docs/appunti.md' },
      { path: 'src/apply.ts', symbol: 'applyPatch', kind: 'function', line: 42 },
    ],
  });
  await page.waitForTimeout(120);
  t((await page.locator('.menu .mitem').count()) === 3, 'the files do not show up in the menu');
  t((await page.locator('.menu .mitem-sym').count()) === 1, 'the symbol row is not told apart from a file');
  t(
    (await page.locator('.menu .mitem-sym .mkind').textContent()) === 'function',
    'the symbol row does not say what kind of symbol it is'
  );
  t(
    (await page.locator('.menu .mitem-sym .mhint').textContent()) === 'src/apply.ts:42',
    'the symbol row does not say where the symbol lives'
  );
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  t(
    (await page.inputValue('#input')) === 'look at @docs/appunti.md ',
    'the chosen file does not end up in the message: ' + (await page.inputValue('#input'))
  );

  // and picking the symbol hands over the file it was found in
  await page.fill('#input', '');
  await page.type('#input', '@applyP');
  await page.waitForTimeout(250);
  await post({
    k: 'files',
    items: [{ path: 'src/apply.ts', symbol: 'applyPatch', kind: 'function', line: 42 }],
  });
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
  t(
    (await page.inputValue('#input')) === '@src/apply.ts ',
    'picking a symbol does not attach its file: ' + (await page.inputValue('#input'))
  );

  await post({ k: 'selection', file: 'src/app.ts', lines: '12-38' });
  await page.waitForTimeout(120);
  t(await page.isVisible('.attach .att'), 'the editor selection does not show among the attachments');
  await page.fill('#input', 'explain this to me');
  await page.locator('#send').click();
  const ss = await lastSent();
  t(
    ss?.cmd === 'send' && ss.withSelection === true && ss.text === 'explain this to me',
    'the selection is not attached to the message: ' + JSON.stringify(ss)
  );
  t(await page.locator('.attach').isHidden(), 'the attachments hang around after sending');

  // and if you remove it, it must not travel any more
  await post({ k: 'selection', file: 'src/app.ts', lines: '12-38' });
  await page.click('.attx');
  await page.fill('#input', 'without');
  await page.locator('#send').click();
  const ss2 = await lastSent();
  t(!ss2?.withSelection, 'the selection travels even after you removed it');

  // ---- the paperclip: files of any kind ----
  // The whole point is that nothing is filtered out. A PDF and a zip are not
  // pictures, and the original extension will not take them: here they attach as
  // paths, and it is the path that goes into the message.
  await page.click('#btnAttach');
  const sp = await lastSent();
  t(sp?.cmd === 'pickFiles', 'the paperclip does not open the picker: ' + JSON.stringify(sp));
  await post({
    k: 'attached',
    items: [
      { kind: 'file', path: 'C:/work/shop/docs/contract.pdf', name: 'contract.pdf', size: 421_000 },
      { kind: 'file', path: 'C:/work/shop/data/sales.xlsx', name: 'sales.xlsx', size: 2_400_000 },
      { kind: 'file', path: 'C:/work/shop/dump.zip', name: 'dump.zip', size: 48_000_000 },
    ],
  });
  await page.waitForTimeout(200);
  const chips = await page.locator('.attach .att-file').count();
  t(chips === 3, 'the attached files do not show up: ' + chips);
  t(
    (await page.locator('.attach .att-file .att-name').first().textContent()) === 'contract.pdf',
    'the chip does not carry the file name'
  );
  t(
    (await page.locator('.attach .att-file .att-size').first().textContent()) === '411 KB',
    'the chip does not say how big the file is: ' +
      (await page.locator('.attach .att-file .att-size').first().textContent())
  );
  // ---- looking at what you attached, and getting back out ----
  //
  // An image had a thumbnail you could click; every other file was a name and a size,
  // so "is this the right contract.pdf?" meant sending it and finding out. The chip is
  // the way in now, whatever the file is.
  await page.click('.attach .att-file');
  const spv = await lastSent();
  t(
    spv?.cmd === 'preview' && /contract\.pdf$/.test(spv.path || ''),
    'clicking an attached file does not ask for its preview: ' + JSON.stringify(spv)
  );
  await post({
    k: 'preview',
    kind: 'text',
    name: 'contract.pdf',
    path: 'C:/work/shop/docs/contract.pdf',
    text: 'FIRST LINE\nsecond line',
    clipped: true,
  });
  await page.waitForTimeout(160);
  const lb = await page.evaluate(() => {
    const o = document.querySelector('.lightbox');
    return {
      open: !!o,
      name: o?.querySelector('.lb-name')?.textContent || '',
      text: o?.querySelector('.lb-pre')?.textContent || '',
      clipped: !!o?.querySelector('.lb-clip'),
    };
  });
  t(lb.open, 'the preview of a file does not open');
  t(lb.name === 'contract.pdf', 'the preview does not say which file it is: ' + lb.name);
  t(/FIRST LINE/.test(lb.text), 'the preview shows no contents: ' + lb.text.slice(0, 40));
  t(lb.clipped, 'a preview cut short does not say so');

  // Esc closes the preview and nothing else. It used to do both: the page-wide
  // shortcut is registered before this one, so it read the key first and took it as
  // "stop" — you shut a preview and killed the turn you were watching.
  await post({ k: 'busy', value: true });
  await page.waitForTimeout(80);
  const mark = await page.evaluate(() => (window.__sent || []).length);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  const after = await page.evaluate((n) => (window.__sent || []).slice(n), mark);
  t((await page.locator('.lightbox').count()) === 0, 'Esc does not close the preview');
  t(
    !after.some((m) => m?.cmd === 'interrupt'),
    'Esc on a preview also stopped the session: ' + JSON.stringify(after)
  );
  // And with nothing open it still stops the turn: the fix must not have cost the
  // shortcut its day job.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(120);
  const sesc = await lastSent();
  t(sesc?.cmd === 'interrupt', 'Esc no longer stops a running turn: ' + JSON.stringify(sesc));
  await post({ k: 'busy', value: false });
  await page.waitForTimeout(80);

  // A file with nothing written: attaching one and pressing send has to work — it
  // is a perfectly good message on its own ("look at this").
  await page.fill('#input', '');
  await page.locator('#send').click();
  const sfile = await lastSent();
  t(
    sfile?.cmd === 'send' && sfile.files?.length === 3 && /contract\.pdf$/.test(sfile.files[0].path),
    'the attached files do not travel with the message: ' + JSON.stringify(sfile?.files)
  );
  t(await page.locator('.attach').isHidden(), 'the attachments hang around after sending');
  // An attached image still travels as an image, not as a path: it is the one kind
  // the model looks at directly.
  await post({
    k: 'attached',
    items: [{ kind: 'image', path: 'C:/work/shop/shot.png', name: 'shot.png', size: 900, mime: 'image/png', data: 'iVBORw0KGgo=' }],
  });
  await page.waitForTimeout(160);
  t((await page.locator('.attach .att .thumb').count()) === 1, 'the attached image has no thumbnail');
  await page.fill('#input', 'what is this');
  await page.locator('#send').click();
  const simg = await lastSent();
  t(
    simg?.images?.length === 1 && !simg.files,
    'an attached image should travel as an image: ' + JSON.stringify(simg)
  );

  // click a tool path -> open the file in the editor
  await page.click('.tool[data-tool="Edit"] .arg.link');
  const so = await lastSent();
  t(
    so?.cmd === 'openFile' && /app\.ts$/.test(so.path || ''),
    'the path in the tool does not open the file: ' + JSON.stringify(so)
  );

  // ---- the context alongside: only in the tab ----
  // In the sidebar the context has its own panel; in a tab that doesn't exist, and
  // without this column the wide face would be the only one that can't see it.
  await post({
    k: 'ctx',
    d: {
      project: 'CRM',
      limit: '1M',
      focusHow: 'studio',
      usage: { session: 34, week: 71 },
      usageWait: 'loading…',
      sessionReset: 'in 2h',
      weekReset: 'in 3d',
      branch: 'master',
      dirty: false,
      totalCostUsd: 1.2,
      cards: [
        {
          id: 'aaaa', shortId: 'aaaaaaaa', name: 'This conversation', own: true,
          tabName: 'Studio', preview: '', pct: 22, tokens: '220.0k', cost: '$0.42',
          lastClock: '09:41', lastAgo: 'just now', busy: false, recent: true, focused: true,
        },
      ],
    },
  });
  await page.waitForTimeout(150);

  const railed = await page.evaluate(() => {
    const rail = document.getElementById('rail');
    const box = rail.getBoundingClientRect();
    const log = document.getElementById('log').getBoundingClientRect();
    return {
      shown: getComputedStyle(rail).display !== 'none',
      btn: getComputedStyle(document.getElementById('btnCtx')).display !== 'none',
      cards: rail.querySelectorAll('.ctxcard').length,
      name: rail.querySelector('.cname')?.textContent,
      ccost: !!rail.querySelector('.ctxcard .ccost'),
      // no overlap: the column sits to the right of the thread
      apart: box.width === 0 || box.left >= log.right - 1,
      // the chat classes must not be repainted by the context stylesheet
      headerBtn: Math.round(document.getElementById('btnNew').getBoundingClientRect().width),
    };
  });

  t(railed.shown === wide, 'the context column is in the wrong place: shown=' + railed.shown);
  t(railed.btn === wide, 'the context button is in the wrong place: btn=' + railed.btn);
  if (wide) {
    t(railed.cards === 1, 'the context column does not draw the sessions: ' + railed.cards);
    t(railed.name === 'This conversation', 'wrong name in the column: ' + railed.name);
    t(railed.ccost === false, 'the dollar figure is back in the context column: it must not be shown');
    t(railed.apart, 'the context column overlaps the thread');
    // and it gets out of the way when you ask
    await page.click('#btnCtx');
    await page.waitForTimeout(80);
    t(
      await page.locator('#rail').isHidden(),
      'the button does not hide the context column'
    );
    await page.click('#btnCtx');
    await page.waitForTimeout(80);
    t(await page.locator('#rail').isVisible(), 'the context column does not come back');
  }
  t(railed.headerBtn > 10 && railed.headerBtn < 60, 'the context stylesheet repainted the chat buttons: ' + railed.headerBtn);

  const ending = 'The first one uses `esbuild`, the second does not:\n\n```json\n{ "build": "esbuild" }\n```\n';
  await post({ k: 'block_start', id: 'b2_0', kind: 'text' });
  for (const t of ['The first one ', 'uses `esbuild`, ', 'the second does not:\n\n```json\n{ "build": "esbuild" }\n```\n'])
    await post({ k: 'delta', id: 'b2_0', kind: 'text', text: t });
  await post({ k: 'block_final', id: 'b2_0', kind: 'text', text: ending });
  await post({
    k: 'turn_end',
    ok: true,
    totalUsd: 0.031,
    turnUsd: 0.014,
    durationMs: 4200,
    tokens: 18234,
    ctx: { input: 412, cacheRead: 16800, cacheCreate: 620, output: 402 },
    models: [{ model: 'claude-opus-5-5[1m]', input: 412, output: 402, cacheRead: 16800, cacheCreate: 620, costUsd: 0.014, contextWindow: 1000000 }],
    model: 'claude-opus-5-5[1m]',
    effort: 'high',
  });
  await post({ k: 'busy', value: false });

  await page.waitForTimeout(900);

  // Who actually answered has to be readable at the end of the turn. It is the one
  // promise the automatic mode rests on — a model picked for you and not shown is
  // exactly the thing this must never become — so it is checked here, not by eye.
  const recap = await page.evaluate(() => {
    const chip = document.querySelector('.msg.recap .recap-chip.model');
    if (!chip) return null;
    return { text: chip.textContent, fam: [...chip.classList].find((c) => c.startsWith('fam-')) };
  });
  t(!!recap, 'the end of turn does not say which model answered');
  t(/Opus 5\.5/.test(recap?.text || ''), 'the model chip does not name the model: ' + recap?.text);
  t(/· High/.test(recap?.text || ''), 'the model chip does not name the effort: ' + recap?.text);
  t(recap?.fam === 'fam-opus', 'the model chip is not in its family colour: ' + recap?.fam);

  const r = await page.evaluate(() => {
    const log = document.getElementById('log');
    const box = log.getBoundingClientRect();
    const first = log.querySelector('.msg.assistant');
    return {
      tools: [...log.querySelectorAll(':scope > .tool')].map((t) => ({
        name: t.querySelector('.name')?.textContent,
        out: t.querySelector('.out')?.textContent,
        cls: t.className,
      })),
      user: document.querySelector('.msg.user')?.textContent,
      headOverflow: (() => {
        const top = document.querySelector('.top');
        return top.scrollWidth > top.clientWidth + 1;
      })(),
      think: document.querySelector('.think .body')?.textContent,
      codeBlocks: document.querySelectorAll('.msg.assistant pre code').length,
      inlineCode: document.querySelectorAll('.msg.assistant code').length,
      textMsgs: [...document.querySelectorAll('.msg.assistant')].map((n) => n.textContent),
      carets: document.querySelectorAll('.caret').length,
      stopBtn: document.getElementById('send')?.className,
      isWide: document.body.classList.contains('wide'),
      // the `hidden` property is not enough: what counts is whether it really shows
      tabBtnHidden: getComputedStyle(document.getElementById('btnTab')).display === 'none',
      officeBtnShown: getComputedStyle(document.getElementById('btnOffice')).display !== 'none',
      composerLeft: Math.round(document.getElementById('composer').getBoundingClientRect().left),
      msgLeft: first ? Math.round(first.getBoundingClientRect().left) : 0,
      // width of the reading column and horizontal overflow
      colWidth: first ? Math.round(first.getBoundingClientRect().width) : 0,
      hOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      // no message should be squashed by the flex when the log is full
      squashed: [...log.querySelectorAll('.msg')]
        .filter((n) => n.scrollHeight > n.clientHeight + 2 && !n.querySelector('.plan, .out, .detail'))
        .map((n) => n.className),
      // Il discorso e' la colonna che non e' il contesto: la loro somma deve
      // riempire la finestra.
      logWidth: Math.round(document.getElementById('log').getBoundingClientRect().width),
      railWidth: Math.round(document.getElementById('rail').getBoundingClientRect().width),
      winWidth: document.documentElement.clientWidth,
    };
  });

  t(errors.length === 0, 'JS errors on the page: ' + errors.join(' | '));
  t(r.tools.length === 8, 'expected 8 top-level tools, found ' + r.tools.length);
  t(r.tools[0]?.name === 'Read' && r.tools[0]?.out === 'RESULT-OF-A', 'Read took the wrong result: ' + r.tools[0]?.out);
  t(r.tools[1]?.name === 'Bash' && r.tools[1]?.out === 'RESULT-OF-B', 'Bash took the wrong result: ' + r.tools[1]?.out);
  t(/\bdone\b/.test(r.tools[0]?.cls || ''), 'Read is not marked as completed');
  t(/\bfail\b/.test(r.tools[2]?.cls || ''), 'Write is not marked as failed');
  t(!r.headOverflow, 'the header overflows: the pills do not fit in the narrow face');
  t(/difference/.test(r.user || ''), 'user message missing');
  t(/both files/.test(r.think || ''), 'reasoning block missing');
  t(r.codeBlocks === 1, 'code block not rendered: ' + r.codeBlocks);
  t(r.inlineCode === 2, 'inline code not rendered: ' + r.inlineCode);
  t(r.carets === 0, 'caret left switched on after the turn ended');
  t(!/stop/.test(r.stopBtn || ''), 'the button is still on "stop"');
  t(!r.hOverflow, 'the page overflows sideways');
  t(!r.squashed.length, 'messages squashed by the flex: ' + r.squashed.join(' | '));
  const joined = r.textMsgs.join('\n');
  t((joined.match(/Opening the two files together\./g) || []).length === 1, 'text duplicated after block_final');

  t(r.isWide === wide, 'the face did not recognise itself');
  t(r.tabBtnHidden === wide, 'the "open as tab" button is in the wrong place');
  // Nella scheda la testata di VS Code non c'e', quindi il bottone dell'ufficio deve
  // stare qui dentro: senza, l'ufficio non si apre da nessuna parte per chi lavora
  // a tutto schermo — che e' esattamente chi lo guarderebbe.
  t(r.officeBtnShown === wide, "il bottone dell'ufficio e' nel posto sbagliato");
  if (wide) {
    // The tab uses the whole window: whatever is not thread is the context column,
    // not wasted space.
    t(
      r.logWidth + r.railWidth >= r.winWidth - 2,
      'the tab does not use the width of the window: ' + r.logWidth + '+' + r.railWidth + ' out of ' + r.winWidth
    );
    t(r.railWidth > 200, 'the context column has vanished from the tab: ' + r.railWidth);
    t(r.colWidth <= 880, 'in the tab the lines are too long: ' + r.colWidth + 'px');
    t(
      Math.abs(r.composerLeft - r.msgLeft) <= 1,
      'composer and messages are not aligned in a column: ' + r.composerLeft + ' vs ' + r.msgLeft
    );
  }

  // ---- links you can click, blocks you can copy ----
  // Claude writes addresses bare, in the middle of a numbered list and inside code
  // blocks. Copying one out by hand to paste it in a browser is a tax you pay ten
  // times a day; so is selecting a block of text to copy it.
  // A table too wide for the panel scrolls sideways, and a narrow column keeps its
  // words whole: they used to come out cut ("automatic / o") or clipped off the edge.
  const tables =
    '| # | What happens | Who |\n|---|---|---|\n| 1 | ' + 'a long sentence that wraps '.repeat(4) + '| Claude Studio, automatically |\n\n' +
    '| a | b | c | d | e | f | g |\n|---|---|---|---|---|---|---|\n| /Users/someone/Projects/very/long/path/to/a/file.py | 184min | 21 | 527s | claude-opus-5-5 | RistoOS | blocking wait |\n';
  await post({ k: 'block_start', id: 'b3_t', kind: 'text' });
  await post({ k: 'block_final', id: 'b3_t', kind: 'text', text: tables });
  await page.waitForTimeout(160);
  const tb = await page.evaluate(() => {
    const wraps = [...[...document.querySelectorAll('.msg.assistant')].at(-1).querySelectorAll('.md-table-wrap')];
    const who = wraps[0]?.querySelector('tbody td:last-child');
    // One line per word at most: "automatically" must not be split over two.
    const r = document.createRange();
    const word = who?.firstChild;
    let split = false;
    if (word && word.nodeType === 3) {
      const at = word.textContent.indexOf('automatically');
      r.setStart(word, at);
      r.setEnd(word, at + 'automatically'.length);
      split = r.getClientRects().length > 1;
    }
    return {
      n: wraps.length,
      overflow: wraps.map((w) => getComputedStyle(w).overflowX),
      wideScrolls: wraps[1] ? wraps[1].scrollWidth > wraps[1].clientWidth : null,
      split,
    };
  });
  t(tb.n === 2 && tb.overflow.every((o) => o === 'auto'), 'tables are not in their own sideways-scrolling box: ' + JSON.stringify(tb));
  if (!wide) t(tb.wideScrolls === true, 'a wide table should scroll in the narrow view: ' + JSON.stringify(tb));
  t(!tb.split, 'a word in a narrow table column was split over two lines');

  const linky =
    'Open https://business.facebook.com/settings/apps?business_id=905021967715680 and then read [the docs](https://docs.claude.com/x) (see https://example.com).\n\n' +
    '```\n1. https://business.facebook.com/settings/apps\n2. Done\n```\n';
  await post({ k: 'block_start', id: 'b3_0', kind: 'text' });
  await post({ k: 'block_final', id: 'b3_0', kind: 'text', text: linky });
  await page.waitForTimeout(160);

  const links = await page.evaluate(() => {
    const last = [...document.querySelectorAll('.msg.assistant')].at(-1);
    return {
      hrefs: [...last.querySelectorAll('a.mdlink')].map((a) => a.getAttribute('href')),
      inCode: last.querySelectorAll('pre code a.mdlink').length,
      copyBtns: last.querySelectorAll('.code-wrap .copybtn').length,
    };
  });
  t(
    links.hrefs.includes('https://business.facebook.com/settings/apps?business_id=905021967715680'),
    'a bare address does not become a link: ' + links.hrefs.join(' | ')
  );
  t(links.hrefs.includes('https://docs.claude.com/x'), 'a markdown link got lost: ' + links.hrefs.join(' | '));
  t(
    links.hrefs.includes('https://example.com'),
    'the full stop and the bracket stayed stuck to the address: ' + links.hrefs.join(' | ')
  );
  t(links.inCode === 1, 'an address inside a code block is not clickable: ' + links.inCode);
  t(links.copyBtns === 1, 'the code block has no copy button: ' + links.copyBtns);

  // VS Code opens the link on its own (its frame catches the click, and in a trusted
  // workspace no prompt shows up). The page must not ALSO hand it to the extension:
  // that road went through openExternal, which brought up the prompt and, on "Open",
  // opened the page a second time. And it must not navigate away from the chat.
  const sentBeforeLink = await page.evaluate(() => (window.__sent || []).length);
  const urlBeforeLink = page.url();
  await page.locator('.msg.assistant').last().locator('a.mdlink').first().click();
  await page.waitForTimeout(120);
  const afterLink = await page.evaluate((n) => (window.__sent || []).slice(n), sentBeforeLink);
  t(
    !afterLink.some((s) => s?.cmd === 'openLink'),
    'clicking a link still hands it to the extension, which opens it a second time: ' + JSON.stringify(afterLink)
  );
  t(page.url() === urlBeforeLink, 'clicking a link took the page away from the chat: ' + page.url());
  const firstHref = await page
    .locator('.msg.assistant')
    .last()
    .locator('a.mdlink')
    .first()
    .evaluate((a) => a.href);
  t(
    firstHref === 'https://business.facebook.com/settings/apps?business_id=905021967715680',
    'the link VS Code opens is not the whole address: ' + firstHref
  );

  const copyBtn = page.locator('.msg.assistant').last().locator('.copybtn').first();
  await copyBtn.click();
  await page.waitForTimeout(80);
  t(await copyBtn.evaluate((n) => n.classList.contains('ok')), 'the copy button does not confirm');
  const copied = await page.evaluate(() =>
    (window.__sent || []).filter((s) => s.cmd === 'copy').at(-1)
  );
  const clip = await page
    .evaluate(() => navigator.clipboard.readText().catch(() => null))
    .catch(() => null);
  t(
    /business\.facebook\.com/.test(copied?.text || clip || ''),
    'the copied text does not reach anybody: ' + JSON.stringify(copied)
  );

  // ---- errors: whatever the engine sends, said in plain words ----
  await post({
    k: 'error',
    message: 'Error: API error 429 rate_limit_error: too many requests\n    at send (/x/sdk.mjs:12:3)',
  });
  await page.waitForTimeout(120);
  const err = await page.evaluate(() => {
    const n = document.querySelector('.err:not(.calm)');
    return {
      title: n?.querySelector('.err-title')?.textContent || '',
      hint: n?.querySelector('.err-hint')?.textContent || '',
      raw: n?.querySelector('.err-raw pre')?.textContent || '',
    };
  });
  t(/usage limit/.test(err.title), 'the error is not turned into a readable sentence: ' + err.title);
  t(!/at send/.test(err.title + err.hint), 'the technical stack ended up in the error title');
  t(/rate_limit_error/.test(err.raw), 'the engine\u2019s real message is no longer reachable');

  // a turn you stopped yourself is not a fault: same box, different tone
  await post({ k: 'error', message: 'Turn interrupted.' });
  await page.waitForTimeout(120);
  t(await page.isVisible('.err.calm'), 'an interrupted turn is shown as a red error');

  // ---- the shortcuts ----
  await page.click('#input');
  await post({ k: 'busy', value: true });
  await page.waitForTimeout(120); // Esc only stops if the page already knows it is busy
  // and while it waits you should see both movements of the wait
  const waiting = await page.evaluate(() => {
    const ring = document.querySelector('.pulse .thinking-ring');
    return {
      ring: !!ring,
      halo: !!document.querySelector('.pulse .thinking-halo'),
      spinning: ring ? getComputedStyle(ring).animationName : '',
    };
  });
  t(waiting.ring && waiting.halo, 'the wait is missing a piece: halo=' + waiting.halo + ' ring=' + waiting.ring);
  t(waiting.spinning === 'cs-spin', 'the waiting ring does not spin: ' + waiting.spinning);
  await page.keyboard.press('Escape');
  const sEsc = await lastSent();
  t(sEsc?.cmd === 'interrupt', 'Esc does not stop the turn: ' + JSON.stringify(sEsc));
  await post({ k: 'busy', value: false });

  await page.keyboard.press('Alt+n');
  const sAlt = await lastSent();
  // A new session opens in a tab of its own: the one you're in keeps working, and
  // whatever is running in it is not interrupted.
  t(sAlt?.cmd === 'newTab', 'Alt+N does not open a new session in a new tab: ' + JSON.stringify(sAlt));

  // …and the same keystroke as a Mac reports it. Option is a compose key over
  // there: Option+N arrives with key "˜", Option+M with "µ", Option+C with "ç".
  // Anything reading `e.key` sees a tilde and does nothing, which is exactly how
  // every one of these shortcuts came to be dead on macOS. Only `e.code` survives
  // it, so that is what gets tested — with the real characters a Mac sends.
  for (const [ch, code, cmd] of [
    ['˜', 'KeyN', 'newTab'],
    ['µ', 'KeyM', 'setMode'],
  ]) {
    // Empty the outbox first. Alt+N above already sent a "newTab", so a handler
    // that did nothing at all would leave that one sitting there and the check
    // would pass on the previous test's result.
    await page.evaluate(() => (window.__sent = []));
    await page.evaluate(
      ([key, code]) =>
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key, code, altKey: true, bubbles: true, cancelable: true })
        ),
      [ch, code]
    );
    const sMac = await lastSent();
    t(sMac?.cmd === cmd, `Option+${code.slice(3)} is dead on macOS (key "${ch}"): ` + JSON.stringify(sMac));
  }
  // Option+M really did cycle the mode: put it back where the rest of the run
  // expects to find it, or the screenshots below show a header nobody asked for.
  await post({ k: 'mode', value: 'bypassPermissions' });

  // the up arrow fishes back the last message sent ("what is this", just above)
  await page.fill('#input', '');
  await page.keyboard.press('ArrowUp');
  t(
    (await page.inputValue('#input')) === 'what is this',
    'the up arrow does not fish back the last message: ' + (await page.inputValue('#input'))
  );
  await page.fill('#input', '');

  // the screenshots: the tail of the thread (where the errors we just tested are)…
  await page.evaluate(() => (document.getElementById('log').scrollTop = 1e6));
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, `preview-${surface}.png`), fullPage: true });
  // the log scrolls inside itself: to see the first half too you need a second shot
  await page.evaluate(() => (document.getElementById('log').scrollTop = 0));
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, `preview-${surface}-top.png`), fullPage: true });

  // ---- the light themes ----
  //
  // This panel was drawn on a dark surface, where "full contrast" means white: white
  // text, white borders at 14%, a white wash at 4% for a hover. On a light theme
  // every one of those is the colour of the paper — which is to say, not there. The
  // neutral is one token now (--ink), and this checks the flip actually lands rather
  // than that the stylesheet claims to do it. Contrast is measured on what the
  // browser computed, composited over what is really behind it.
  await page.evaluate(() => {
    document.body.classList.add('vscode-light');
    const s = document.documentElement.style;
    // the values VS Code injects with a light theme
    s.setProperty('--vscode-foreground', '#3b3b3b');
    s.setProperty('--vscode-editor-background', '#ffffff');
    s.setProperty('--vscode-sideBar-background', '#f8f8f8');
    s.setProperty('--vscode-editorWidget-background', '#f3f3f3');
  });
  await page.waitForTimeout(150);
  const light = await page.evaluate(() => {
    const rgba = (v) => {
      const m = String(v).match(/[\d.]+/g) || [];
      return { r: +m[0] || 0, g: +m[1] || 0, b: +m[2] || 0, a: m[3] === undefined ? 1 : +m[3] };
    };
    // what you actually see when a colour with alpha sits on top of another
    const over = (fg, bg) => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: 1,
    });
    const lum = (c) => {
      const f = (v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    };
    const ratio = (a, b) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    // the real backdrop of the panel, whatever the theme made it
    const paper = rgba(getComputedStyle(document.body).backgroundColor);
    const at = (sel, prop) => {
      const n = document.querySelector(sel);
      if (!n) return null;
      return ratio(over(rgba(getComputedStyle(n)[prop]), paper), paper);
    };
    return {
      ink: getComputedStyle(document.body).getPropertyValue('--ink').trim(),
      // L'argilla quando fa da testo. E' un token solo, quindi si controlla il token e
      // non i venti posti che lo useranno: il pesca su carta bianca sta a due a uno.
      accent: ratio(over(rgba(getComputedStyle(document.body).getPropertyValue('--accent')), paper), paper),
      // text has to be readable…
      userText: at('.msg.user .utext', 'color'),
      mode: at('.modeseg-btn', 'color'),
      queue: at('.qhead', 'color'),
      // …and the lines that draw the boxes have to be there at all
      iconBorder: at('.iconbtn', 'borderTopColor'),
      // non .slim: quelle il bordo non ce l'hanno per scelta, e' il loro sfondo a dirle
      cardBorder: at('.tool:not(.slim)', 'borderTopColor'),
    };
  });
  t(light.ink !== '#fff', 'the light theme did not turn the ink over: --ink is ' + light.ink);
  t(light.accent > 4.5, 'the clay accent is a smear on a light theme: ' + light.accent);
  t(light.userText > 4.5, 'your own message is unreadable on a light theme: ' + light.userText);
  t(light.mode > 4.5, 'the mode switch is unreadable on a light theme: ' + light.mode);
  t(light.queue > 4.5, 'the line that explains the queue is unreadable on a light theme: ' + light.queue);
  t(light.iconBorder > 1.2, 'the header buttons have no edge on a light theme: ' + light.iconBorder);
  t(light.cardBorder > 1.2, 'the cards have no edge on a light theme: ' + light.cardBorder);
  await page.screenshot({ path: path.join(outDir, `preview-${surface}-light.png`), fullPage: true });
  await page.evaluate(() => document.body.classList.remove('vscode-light'));
  await page.waitForTimeout(80);

  // ---- switching conversation: the old thread slides out ----
  // Tested last, because it leaves the chat empty and would ruin the screenshots.
  await page.evaluate(() => (document.getElementById('log').scrollTop = 1e6));
  await post({ k: 'reset' });
  await page.waitForTimeout(60);
  const swap = await page.evaluate(() => {
    const ghost = document.querySelector('.log-ghost');
    const log = document.getElementById('log');
    const gb = ghost?.getBoundingClientRect();
    const lb = log.getBoundingClientRect();
    return {
      ghost: !!ghost,
      // the ghost sits exactly on top of the thread, not somewhere else on the page
      onLog: gb ? Math.abs(gb.top - lb.top) < 2 && Math.abs(gb.width - lb.width) < 2 : false,
      // and it carries along what you were looking at, not a blank page
      hasKids: ghost ? ghost.querySelectorAll('.msg').length : 0,
      swapping: log.classList.contains('swap-in'),
      // meanwhile the new thread is already in place
      empty: !!log.querySelector('.empty'),
      strayInLog: log.querySelectorAll('.msg').length,
    };
  });
  t(swap.ghost && swap.onLog, 'the old thread does not exit above the log');
  t(swap.hasKids > 0, 'the ghost of the conversation switch is empty');
  t(swap.swapping, 'the new thread does not come in with its animation');
  t(swap.empty && swap.strayInLog === 0, 'after the switch the chat does not restart clean');
  await page.waitForTimeout(500);
  t(
    (await page.locator('.log-ghost').count()) === 0,
    'the ghost of the conversation switch hangs around above the chat'
  );
  t(errors.length === 0, 'JS errors on the page (phase 4): ' + errors.join(' | '));

  await page.close();
}

// ---- la bozza resta alla sua conversazione ----
//
// Nell'ufficio una scheda tiene tante conversazioni, e la casella per scrivere e' una:
// il testo non ancora mandato restava li' passando a un'altra dalla striscia, pronto
// a partire verso chi non c'entrava niente. Qui si scrive in A, si passa a B (che deve
// essere vuota), si scrive in B, e tornando su ognuna si ritrova la sua — allegati
// compresi. Poi un reload: le chiavi dei controller cambiano, l'id della sessione no,
// e la bozza di B deve tornare ripassando da B. E una chat che ricomincia nella stessa
// faccia (stessa chiave: una conversazione nuova, una riaperta dalla cronologia) si
// tiene il testo nella casella, com'e' sempre stato.
{
  const fails0 = fails.length;
  /** Una scheda con la memoria vera di VS Code: quello che si mette da parte, resta. */
  const stateful = (st) => {
    window.__state = st;
    window.acquireVsCodeApi = () => ({
      postMessage: (m) => (window.__sent ||= []).push(m),
      getState: () => window.__state,
      setState: (s) => (window.__state = s),
    });
  };
  const open = async (state) => {
    const page = await browser.newPage({ viewport: { width: 1180, height: 900 }, colorScheme: 'dark' });
    await page.addInitScript(stateful, state);
    await page.goto(url);
    return page;
  };
  const t = (cond, msg) => !cond && fails.push('[bozza] ' + msg);

  let page = await open({});
  const post = (m) => page.evaluate((x) => window.postMessage(x, '*'), m);
  const box = () => page.evaluate(() => document.getElementById('input').value);
  const chips = () => page.evaluate(() => document.querySelectorAll('#attach .att').length);
  /** La faccia passa a un'altra conversazione, come fa la striscia dell'ufficio. */
  const swap = async (key, sid, withSid = true) => {
    await post({ k: 'reset' });
    await post({ k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface: 'panel', key, sid });
    if (withSid) await post({ k: 'sid', id: sid });
    await page.waitForTimeout(60);
  };
  await post({ k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface: 'panel', key: 'chatA', sid: 'sid-a' });
  await post({ k: 'sid', id: 'sid-a' });
  await page.fill('#input', 'bozza di A');
  await swap('chatB', 'sid-b');
  t((await box()) === '', 'passando a un’altra conversazione il testo non mandato si porta dietro: ' + JSON.stringify(await box()));
  await page.fill('#input', 'bozza di B');
  await post({ k: 'attached', items: [{ path: 'C:/x/listino.pdf', name: 'listino.pdf', size: 2048 }] });
  await page.waitForTimeout(60);
  t((await chips()) === 1, 'l’allegato di B non si vede: ' + (await chips()));
  await swap('chatA', 'sid-a');
  t((await box()) === 'bozza di A', 'tornando su A la sua bozza non c’e’: ' + JSON.stringify(await box()));
  t((await chips()) === 0, 'l’allegato di B e’ finito in A: ' + (await chips()));
  await swap('chatB', 'sid-b');
  t((await box()) === 'bozza di B', 'tornando su B la sua bozza non c’e’: ' + JSON.stringify(await box()));
  t((await chips()) === 1, 'tornando su B il suo allegato si e’ perso: ' + (await chips()));

  // La stessa chat che ricomincia: il testo resta nella casella.
  await post({ k: 'sid', id: '' });
  await post({ k: 'reset' });
  await page.waitForTimeout(60);
  t((await box()) === 'bozza di B', 'una conversazione nuova nella stessa faccia ha svuotato la casella: ' + JSON.stringify(await box()));
  await post({ k: 'sid', id: 'sid-b' });

  // Il reload. La faccia sta su A; B ha la sua bozza messa da parte sotto il suo id.
  await swap('chatA', 'sid-a');
  await page.waitForTimeout(400); // il salvataggio della casella aspetta un attimo
  const st = await page.evaluate(() => window.__state);
  t(st.drafts && st.drafts['sid-b'] === 'bozza di B', 'la bozza di B non e’ messa da parte sotto il suo id: ' + JSON.stringify(st.drafts));
  t(st.draft === 'bozza di A', 'la casella della faccia non e’ quella di A: ' + JSON.stringify(st.draft));
  t(st.atts && st.atts['sid-b'] && st.atts['sid-b'].files[0].name === 'listino.pdf', 'l’allegato di B non e’ messo da parte sotto il suo id: ' + JSON.stringify(st.atts));
  await page.close();

  page = await open(st);
  // Chiavi nuove, come dopo un reload della finestra: la casella torna com'era.
  await post({ k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface: 'panel', key: 'chat1', sid: 'sid-a' });
  await post({ k: 'sid', id: 'sid-a' });
  await page.waitForTimeout(60);
  t((await box()) === 'bozza di A', 'dopo il reload la casella non e’ quella di prima: ' + JSON.stringify(await box()));
  await swap('chat2', 'sid-b');
  t((await box()) === 'bozza di B', 'dopo il reload la bozza di B non torna: ' + JSON.stringify(await box()));
  t((await chips()) === 1, 'dopo il reload l’allegato di B si e’ perso: ' + (await chips()));
  // E una conversazione che il suo id lo sa solo un attimo dopo: la bozza arriva con lui.
  await swap('chat3', '', false);
  t((await box()) === '', 'una conversazione senza id ha preso una bozza non sua: ' + JSON.stringify(await box()));
  await post({ k: 'sid', id: 'sid-a' });
  await page.waitForTimeout(60);
  t((await box()) === 'bozza di A', 'la bozza non arriva quando la conversazione sa il suo id: ' + JSON.stringify(await box()));
  await page.close();
  if (fails.length === fails0) console.log('ui-check: la bozza resta alla sua conversazione');
}

// ---- l'orologio della cache, e il menu che la tiene calda ----
//
// Tre stati (calda, fredda, tenuta calda dal mod keepwarm), il menu che manda
// /keepwarm in silenzio — niente messaggio tuo nel discorso — e la testata, a riposo
// coi consumi e l'orologio accesi, che non deve sforare a nessuna larghezza.
{
  const fails0 = fails.length;
  const t = (cond, msg) => !cond && fails.push('[cache] ' + msg);
  const MIN = 60000;
  const CTX = { project: 'x', limit: '1M', usage: {}, cards: [{ id: 'abc', shortId: 'abc', name: 'x', own: true, pct: 22, tokens: '220.0k' }] };
  const open = async (w, surface = 'view') => {
    const page = await browser.newPage({ viewport: { width: w, height: 600 }, colorScheme: 'dark' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url);
    // postMessage arriva al giro dopo: senza la pausa si legge lo stato di prima
    const post = async (m) => {
      await page.evaluate((x) => window.postMessage(x, '*'), m);
      await page.waitForTimeout(40);
    };
    await post({ k: 'hello', cwd: 'C:/x', project: 'x', cliVersion: '1', surface });
    await post({ k: 'sid', id: 'abc' });
    await post({ k: 'ctx', d: CTX });
    return { page, post, errors };
  };
  const read = (page) =>
    page.evaluate(() => {
      const b = document.getElementById('cclock');
      return {
        shown: !b.hidden && b.offsetWidth > 0,
        text: document.getElementById('ccT').textContent,
        extra: document.getElementById('ccX').textContent,
        state: b.dataset.state,
        disabled: b.getAttribute('aria-disabled'),
        label: b.getAttribute('aria-label') || '',
        menu: !document.getElementById('ccMenu').hidden,
        focused: document.activeElement?.textContent || '',
        users: document.querySelectorAll('.msg.user').length,
      };
    });

  const { page, post, errors } = await open(460);
  const now = Date.now();
  t(!(await read(page)).shown, 'the clock shows before anything is known about the cache');
  await post({ k: 'cache', at: now - 18 * MIN, ttl: '1h', tokens: 180000 });
  let r = await read(page);
  t(r.shown && r.state === 'warm' && r.text === 'cache 42m', 'warm: ' + JSON.stringify(r));
  t(/42 more min/.test(r.label), 'warm: the button has no spoken label: ' + r.label);
  // 5 minuti con una chiave API: la stessa risposta di prima e' gia' fredda.
  await post({ k: 'cache', at: now - 6 * MIN, ttl: '5m', tokens: 180000 });
  r = await read(page);
  t(r.state === 'cold' && r.text === 'cache cold' && r.disabled === 'true', 'cold on a 5m TTL: ' + JSON.stringify(r));
  t(/180k tokens/.test(r.label) && /after the next message/.test(r.label), 'cold: the tooltip does not say the size and why it is off: ' + r.label);
  await page.click('#cclock', { force: true }); // aria-disabled: Playwright non lo cliccherebbe
  t(!(await read(page)).menu, 'cold: the menu opens anyway');
  // Il ping del mod: expiresAt del motore resta indietro, warmUntil no.
  const until = now + 3 * 60 * MIN;
  await post({
    k: 'cache', at: now - 2 * 60 * MIN, ttl: '1h', tokens: 180000,
    kw: { on: true, until, nextPingAt: now + 50 * MIN, warmUntil: now + 55 * MIN, lastPing: { at: now - 5 * MIN, cache_read_input_tokens: 178000, cache_creation_input_tokens: 0, input_tokens: 10, output_tokens: 1 }, promptCache: { isWarm: false, expiresAt: now - 60 * MIN, ttl: '1h', recacheTokens: 180000 } },
  });
  const hhmm = await page.evaluate((ms) => { const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }, until);
  r = await read(page);
  t(r.state === 'kept' && r.text === 'warm until ' + hhmm && r.disabled === 'false', 'kept warm: ' + JSON.stringify(r));
  await page.click('#cclock');
  const status = await page.evaluate(() => [...document.querySelectorAll('#ccMenu .cc-st')].map((p) => p.textContent).join(' | '));
  t(/Next ping/.test(status) && /178k tokens read/.test(status), 'kept warm: the menu does not say next and last ping: ' + status);
  t(await page.evaluate(() => [...document.querySelectorAll('#ccMenu [role=menuitem]')].some((b) => b.textContent === 'Turn off')), 'kept warm: no way to turn it off');
  await page.keyboard.press('Escape');
  r = await read(page);
  t(!r.menu && (await page.evaluate(() => document.activeElement.id)) === 'cclock', 'Escape does not close the menu back to the button');

  // Il menu, da tastiera: giu' una volta = 2h, Invio.
  await post({ k: 'cache', at: now - 18 * MIN, ttl: '1h', tokens: 180000, kw: null });
  await page.focus('#cclock');
  await page.keyboard.press('Enter');
  r = await read(page);
  t(r.menu && r.focused === 'Keep warm for 1h', 'the menu does not open on the first item: ' + JSON.stringify(r));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  r = await read(page);
  const sent = await page.evaluate(() => (window.__sent || []).filter((m) => m.cmd === 'send'));
  t(JSON.stringify(sent.at(-1)) === JSON.stringify({ cmd: 'send', text: '/keepwarm 2h' }), 'the menu did not send /keepwarm 2h: ' + JSON.stringify(sent));
  t(!r.menu && r.users === 0, 'after the choice the menu stays open, or a message of yours appeared: ' + JSON.stringify(r));
  // «Personalizza…»: un campo, 90m, Invio.
  await page.click('#cclock');
  await page.click('#ccMenu >> text=Custom…');
  await page.keyboard.type('90m');
  await page.keyboard.press('Enter');
  const custom = await page.evaluate(() => (window.__sent || []).at(-1));
  t(custom?.text === '/keepwarm 90m', 'custom duration not sent: ' + JSON.stringify(custom));
  // Mentre lavora si toglie: la fila serve alla pillola dello stato.
  await post({ k: 'busy', value: true });
  t(!(await read(page)).shown, 'the clock stays in the header while it works');
  await post({ k: 'busy', value: false });
  // Conversazione nuova: l'orologio era di quella di prima.
  await post({ k: 'reset' });
  t(!(await read(page)).shown, 'the clock survives a reset');
  t(errors.length === 0, 'JS errors: ' + errors.join(' | '));
  await page.close();

  // La testata a riposo con consumi e orologio, nelle tre facce, a ogni larghezza e in
  // tutte e due le lingue: niente deve sforare, ne' tagliare la percentuale o l'orologio.
  const bad = [];
  const kept = { k: 'cache', at: now - 5 * MIN, ttl: '1h', tokens: 180000, kw: { on: true, until } };
  const cold = { k: 'cache', at: now - 2 * 60 * MIN, ttl: '1h', tokens: 180000, kw: null };
  const faces = [
    ['view', '', 300, 1000, 10],
    ['panel', '', 300, 1700, 20],
    ['panel', '?office', 1001, 2900, 50],
  ];
  for (const [surface, q, from, to, step] of faces) {
    const x = await open(from, surface);
    if (q) {
      await x.page.goto(url + q);
      await x.page.waitForTimeout(900);
      for (const m of [{ k: 'hello', cwd: 'C:/x', project: 'x', cliVersion: '1', surface }, { k: 'sid', id: 'abc' }, { k: 'ctx', d: CTX }]) await x.post(m);
    }
    for (const lang of ['en', 'it']) {
      await x.post({ k: 'prefs', value: { lang } });
      for (const c of [kept, cold]) {
        await x.post(c);
        for (let w = from; w <= to; w += step) {
          await x.page.setViewportSize({ width: w, height: 600 });
          await x.page.waitForTimeout(25);
          const o = await x.page.evaluate(() => {
            const top = document.querySelector('.top');
            const b = document.getElementById('cclock');
            const tok = document.getElementById('tok');
            return { over: top.scrollWidth - top.clientWidth, cut: b.scrollWidth > b.clientWidth + 1, tok: tok.scrollWidth > tok.clientWidth + 1 };
          });
          const at = `${surface}${q} ${w}px ${lang} ${c.kw ? 'kept' : 'cold'}`;
          if (o.over > 1) bad.push(`${at}: the header overflows by ${o.over}px`);
          if (o.cut) bad.push(`${at}: the clock is clipped`);
          if (o.tok) bad.push(`${at}: the context percentage is clipped`);
        }
        if (surface === 'view' && lang === 'en') {
          for (const w of [340, 460]) {
            await x.page.setViewportSize({ width: w, height: 600 });
            await x.page.waitForTimeout(40);
            await x.page.locator('.top').screenshot({ path: path.join(outDir, `preview-cache-${w}-${c.kw ? 'kept' : 'cold'}.png`) });
          }
        }
      }
    }
    await x.page.close();
  }
  for (const b of bad.slice(0, 8)) fails.push('[cache widths] ' + b);
  if (bad.length > 8) fails.push(`[cache widths] …and ${bad.length - 8} more`);
  const wide = await open(1400, 'panel');
  await wide.post(cold);
  t((await read(wide.page)).extra === '· reread from scratch: 180k tokens', 'wide: the cold clock does not say the size');
  await wide.page.locator('.top').screenshot({ path: path.join(outDir, 'preview-cache-wide-cold.png') });
  await wide.post({ ...kept, at: Date.now() - 5 * MIN });
  await wide.page.click('#cclock');
  await wide.page.waitForTimeout(250);
  await wide.page.screenshot({ path: path.join(outDir, 'preview-cache-wide-menu.png'), clip: { x: 0, y: 0, width: 1400, height: 300 } });
  await wide.page.close();
  if (fails.length === fails0) console.log('ui-check: cache clock ok');
}

// ---- the header at every sidebar width ----
//
// The one check the two fixed viewports above cannot make. A sidebar is whatever
// width you dragged it to, and everything in that row has a fixed size except the
// activity pill — so the pill was the only thing that could give, and at 300px it
// gave everything: a dot with no words next to it, which is the same as not being
// there. The breakpoints in chat.css are the widths where the row stops fitting;
// this is what says so. If it fails, the numbers there are the thing to move.
{
  const bad = [];
  // Anche col bottone degli agenti in testata (dodici al lavoro: il numero piu' largo), ferma e al lavoro.
  const agents = { k: 'tasks', d: { S: { items: [], done: 0, total: 0, active: -1, busy: true, doing: '', agents: Array.from({ length: 12 }, (_, i) => ({ id: 'a' + i, toolUseId: 't' + i, parentId: null, depth: 1, title: 'x', type: 'Explore', status: 'in_progress', since: Date.now() })) } } };
  for (const v of ['busy', 'busy+agents', 'idle+agents'])
  for (let w = 260; w <= 560; w += v === 'busy' ? 5 : 10) {
    const page = await browser.newPage({ viewport: { width: w, height: 700 }, colorScheme: 'dark' });
    await page.goto(url);
    await page.evaluate(() =>
      window.postMessage({ k: 'hello', cwd: 'C:/x', project: 'x', cliVersion: '1', surface: 'view' }, '*')
    );
    await page.evaluate((busy) => window.postMessage({ k: 'busy', value: busy }, '*'), v !== 'idle+agents');
    if (v !== 'busy') {
      await page.evaluate(() => window.postMessage({ k: 'sid', id: 'S' }, '*'));
      await page.evaluate((m) => window.postMessage(m, '*'), agents);
    }
    await page.waitForTimeout(140);
    const r = await page.evaluate(() => {
      const top = document.querySelector('.top');
      const pill = document.getElementById('activity');
      const what = document.getElementById('actWhat');
      const time = document.getElementById('actTime');
      return {
        pill: Math.round(pill.getBoundingClientRect().width),
        cut: what.scrollWidth > what.clientWidth + 1,
        time: Math.round(time.getBoundingClientRect().width),
        overflow: top.scrollWidth - top.clientWidth,
      };
    });
    if (v !== 'idle+agents' && r.cut) bad.push(`${v} ${w}px: the state is clipped (pill ${r.pill}px)`);
    if (v !== 'idle+agents' && r.time < 20) bad.push(`${v} ${w}px: the clock has been squeezed away (${r.time}px)`);
    if (r.overflow > 1) bad.push(`${v} ${w}px: the header overflows by ${r.overflow}px`);
    await page.close();
  }
  for (const b of bad.slice(0, 8)) fails.push('[widths] ' + b);
  if (bad.length > 8) fails.push(`[widths] …and ${bad.length - 8} more`);
}

// ---- the office tab, from just past the split (1001px) to a 2900px monitor ----
// The office strip and the chat header sit side by side: neither may overflow,
// clip the state or a meter label, or be taller than the other (a step in the
// middle of the screen).
{
  const bad = [];
  const page = await browser.newPage({ viewport: { width: 1001, height: 500 }, colorScheme: 'dark' });
  await page.goto(url + '?office');
  await page.waitForTimeout(900);
  await page.evaluate(() => window.postMessage({ k: 'busy', value: true }, '*'));
  for (let w = 1001; w <= 2900; w += 63) {
    await page.setViewportSize({ width: w, height: 500 });
    await page.waitForTimeout(60);
    const r = await page.evaluate(() => {
      const bar = document.querySelector('.of-bar');
      const top = document.querySelector('.top');
      const what = document.getElementById('actWhat');
      const cut = (n) => n && n.offsetWidth > 0 && n.scrollWidth > n.clientWidth + 1;
      return {
        step: Math.abs(bar.getBoundingClientRect().height - top.getBoundingClientRect().height),
        barOver: bar.scrollWidth - bar.clientWidth,
        topOver: top.scrollWidth - top.clientWidth,
        state: cut(what),
        meter: [...document.querySelectorAll('.of-cell-lab, .of-cell-short')].some(cut),
      };
    });
    if (r.step > 1) bad.push(`${w}px: office strip and chat header differ by ${r.step}px`);
    if (r.barOver > 1 || r.topOver > 1) bad.push(`${w}px: the top bar overflows (${r.barOver}/${r.topOver})`);
    if (r.state) bad.push(`${w}px: the state beside the office is clipped`);
    if (r.meter) bad.push(`${w}px: a usage label is clipped`);
  }
  await page.close();
  for (const b of bad.slice(0, 8)) fails.push('[office bar] ' + b);
}

// ---- la mappa degli agenti, nella chat vera ----
//
// Il bottone in testata (nell'ufficio accanto al 2D/3D) dice chi lavora e chi aspetta;
// chi finisce a mappa chiusa non ha un avviso suo, il rapporto sta nella scheda; la
// riga "Agent · …" in chat apre la mappa su
// quell'agente; Consenti sulla riga risponde alla stessa domanda della scheda in chat;
// Ferma e Trascrizione chiedono all'estensione. Le foto: dist/preview-agentmap-*.png.
{
  const fails0 = fails.length;
  const t = (cond, msg) => !cond && fails.push('[mappa] ' + msg);
  const ago = (min) => Date.now() - min * 60000;
  const board = (agents) => ({ k: 'tasks', d: { S: { items: [], done: 0, total: 0, active: -1, busy: true, doing: '', agents } } });
  const AGENTS = [
    { id: 'a1', toolUseId: 'tu-1', parentId: null, depth: 1, title: 'Trova dove nasce il numero dei token', type: 'Explore', model: 'sonnet', status: 'in_progress', since: ago(4),
      brief: 'Nel pannello consumi il numero dei token non torna con quello della CLI. Trova dove viene calcolato e se viene sommato due volte.',
      steps: [{ tool: 'Grep', what: '"tokens" in src/' }, { tool: 'Read', what: 'meter.ts' }, { tool: 'Read', what: 'monitor.ts' }], stepsTotal: 3 },
    { id: 'a2', toolUseId: 'tu-2', parentId: null, depth: 1, title: 'Sistema il crash all’avvio senza git', type: 'general-purpose', model: 'opus', status: 'in_progress', since: ago(12),
      brief: 'All’avvio, se git manca dal PATH, l’estensione va in crash con ENOENT. Trova tutti i punti che lanciano git e aggiungi un test.',
      steps: [{ tool: 'Read', what: 'session.ts' }, { tool: 'Edit', what: 'session.ts', plus: 12, minus: 3 }, { tool: 'Write', what: 'git-missing.test.ts', plus: 38 }, { tool: 'Bash', what: 'Run the unit tests' }], stepsTotal: 41,
      files: [{ path: 'C:/x/src/engine/session.ts', plus: 12, minus: 3 }, { path: 'C:/x/test/git-missing.test.ts', plus: 38, minus: 0 }] },
    { id: 'a3', toolUseId: 'tu-3', parentId: 'a2', depth: 2, title: 'Cerca altri punti che lanciano git', type: 'Explore', status: 'in_progress', since: ago(2), steps: [{ tool: 'Grep', what: "spawn('git' in src/" }] },
    { id: 'a4', toolUseId: 'tu-4', parentId: null, depth: 1, title: 'Ripulisci i build vecchi', type: 'general-purpose', status: 'in_progress', since: ago(1), steps: [{ tool: 'Bash', what: 'ls dist out' }] },
    { id: 'a5', toolUseId: 'tu-5', parentId: null, depth: 1, title: 'Controlla come preview.mjs monta le pagine', type: 'Explore', status: 'completed', ms: 220000,
      summary: 'Monta le pagine.', report: 'preview.mjs legge **webview/chat.html** e sostituisce i segnaposto.\n\nNon c’e’ un server: le pagine si aprono da file://.' },
  ];
  for (const w of [340, 900]) {
    const page = await browser.newPage({ viewport: { width: w, height: 760 }, colorScheme: 'dark' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url);
    const post = async (m) => {
      await page.evaluate((x) => window.postMessage(x, '*'), m);
      await page.waitForTimeout(40);
    };
    const lastSent = () => page.evaluate(() => (window.__sent || []).at(-1));
    await post({ k: 'hello', cwd: 'C:/x', project: 'x', cliVersion: '1', surface: w > 600 ? 'panel' : 'view' });
    // Nella scheda la colonna del contesto si prende 300px: spenta, la chat e' larga e la mappa sta su due colonne.
    if (await page.evaluate(() => document.body.classList.contains('rail-on'))) await page.click('#btnCtx');
    await post({ k: 'prefs', value: { lang: 'it' } });
    await post({ k: 'sid', id: 'S' });
    await post({ k: 'busy', value: true });
    await post({ k: 'user', text: 'Il crash senza git e i token che non tornano: lancia degli agenti e sistemali.' });
    for (const a of AGENTS.filter((x) => !x.parentId)) await post({ k: 'tool_start', id: a.toolUseId, name: 'Agent', input: { description: a.title, prompt: a.brief || a.title, subagent_type: a.type } });
    t(await page.isHidden('.am-pill'), 'il bottone degli agenti c’e’ prima che ci sia un agente');
    await post(board(AGENTS));
    t((await page.textContent('.am-pill')).includes('4 al lavoro'), 'il bottone non dice quanti lavorano: ' + (await page.textContent('.am-pill')));
    // Un agente chiede un permesso: il bottone lo dice, la scheda in chat c'e' come sempre.
    await post({ k: 'ask', id: 'ask-a4', kind: 'tool', tool: 'Bash', title: 'Claude wants to run a command', detail: 'rm -rf dist out/', canAlways: false, agentId: 'a4' });
    t((await page.textContent('.am-pill')).includes('1 aspetta te'), 'il bottone non dice chi aspetta: ' + (await page.textContent('.am-pill')));
    t(await page.isVisible('.perm[data-kind="tool"]'), 'la scheda del permesso in chat non c’e’ piu’');
    // Il bottone sta in testata, non nel composer: la riga per scrivere e' tutta tua.
    const where = await page.evaluate(() => {
      const p = document.querySelector('.am-pill').getBoundingClientRect();
      const top = document.querySelector('.top').getBoundingClientRect();
      return { inTop: !!document.querySelector('.top > .am-pill'), inComposer: !!document.querySelector('#composer .am-pill'), fits: p.right <= top.right + 0.5 && p.left >= top.left && p.width > 20, over: document.querySelector('.top').scrollWidth - document.querySelector('.top').clientWidth };
    });
    t(where.inTop && !where.inComposer, 'il bottone degli agenti non sta in testata: ' + JSON.stringify(where));
    t(where.fits && where.over <= 0, 'il bottone degli agenti non ci sta in testata a ' + w + 'px: ' + JSON.stringify(where));
    // Uno finisce a mappa chiusa: lo dice il bottone e basta, nessun rapporto spinto davanti.
    await post(board(AGENTS.map((a) => (a.id === 'a1' ? { ...a, status: 'completed', ms: 260000, report: 'Il numero viene da result.modelUsage, sommato due volte in meter.ts:88.' } : a))));
    t(!(await page.locator('.am-toast').count()), 'l’avviso «Ha finito · Leggi il rapporto» c’e’ ancora');
    t(!/Leggi il rapporto|Ha finito/.test(await page.textContent('body')), 'il rapporto viene ancora annunciato fuori dalla mappa');
    await page.screenshot({ path: path.join(outDir, `preview-agentmap-${w}-closed.png`) });

    // La riga "Agent · …" in chat apre la mappa su quell'agente.
    await page.click('.msg.tool[data-tool="Agent"].on-map >> nth=1');
    await page.waitForTimeout(80);
    t(await page.isVisible('.am-sheet'), 'la riga Agent in chat non apre la mappa');
    t(/Sistema il crash/.test(await page.textContent('.am-cardview .am-title')), 'la riga Agent non apre la scheda di quell’agente');
    t(/ultimi 3 di 40/.test(await page.textContent('.am-cardview')), 'la scheda non dice quanti passi sono tenuti su quanti');
    await page.click('.am-cardview .am-fold[data-k="fold:steps:a2"]');
    await page.screenshot({ path: path.join(outDir, `preview-agentmap-${w}-card.png`) });
    // Ferma e Trascrizione chiedono all'estensione.
    await page.click('.am-cardview .am-stop');
    const stop = await lastSent();
    t(stop && stop.cmd === 'stopAgent' && stop.id === 'a2', 'Ferma non chiede di fermare quell’agente: ' + JSON.stringify(stop));
    await page.click('.am-cardview .am-transcript');
    const want = await lastSent();
    t(want && want.cmd === 'agentLog' && want.id === 'a2', 'la trascrizione non viene chiesta: ' + JSON.stringify(want));
    await post({ k: 'agent_log', id: 'a2', items: [{ text: 'Parto da **session.ts**: il crash viene dallo spawn di git.' }, { tool: 'Bash', what: 'npm test -- session', out: 'FAIL test/session.test.ts', bad: true }] });
    t((await page.locator('.am-tview .am-msg-agent strong').count()) === 1, 'la trascrizione non e’ scritta come la chat');
    t((await page.locator('.am-tview .am-out').count()) === 1, 'la trascrizione perde l’esito dello strumento');
    await page.screenshot({ path: path.join(outDir, `preview-agentmap-${w}-transcript.png`) });
    // Se ne tengono le ultime 5 aperte: la sesta si porta via la piu' vecchia.
    for (let i = 1; i <= 5; i++) await post({ k: 'agent_log', id: 'x' + i, items: [{ text: 'altro ' + i }] });
    t((await page.locator('.am-tview .am-msg-agent strong').count()) === 0, 'le trascrizioni aperte si tengono tutte, senza tetto');
    await post({ k: 'agent_log', id: 'a2', items: [{ text: 'Parto da **session.ts**.' }] });


    // Esc torna indietro fino a chiudere, e Esc non ferma il turno mentre la mappa e' aperta.
    // Stretto: trascrizione → scheda → mappa → chiusa. Largo la scheda sta di fianco alla mappa: un passo in meno.
    for (let i = 0; i < (w > 600 ? 2 : 3); i++) await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
    t(await page.isHidden('.am-sheet'), 'Esc non richiude la mappa');
    t(!((await page.evaluate(() => window.__sent || [])).some((m) => m.cmd === 'interrupt')), 'Esc sulla mappa ha fermato il turno');

    // Dal bottone: la mappa, l'albero, e Consenti sulla riga di chi aspetta.
    await page.click('.am-pill');
    await page.waitForTimeout(80);
    // Visti (la mappa e' gia' stata aperta dopo che a1 ha finito): stanno piegati con a5.
    t(/2 finiti prima/.test(await page.textContent('.am-maplist')), 'i finiti non stanno piegati sotto «finiti prima»: ' + (await page.textContent('.am-maplist')).slice(0, 200));
    t((await page.locator('.am-li .am-tree .am-row[data-id="a3"]').count()) === 1, 'l’agente di un agente non sta sotto chi l’ha lanciato');
    await page.screenshot({ path: path.join(outDir, `preview-agentmap-${w}-open.png`) });
    if (w > 600) await page.click('.am-row[data-id="a2"]'); // largo, la scheda di a4 e' gia' aperta di fianco: la domanda sta li'
    const before = await page.evaluate(() => [...document.querySelectorAll('.am-row')].map((r) => r.dataset.id).join());
    await page.click('.am-ask-row .am-allow');
    const allow = await lastSent();
    t(allow && allow.cmd === 'answer' && allow.id === 'ask-a4' && allow.choice === 'allow', 'Consenti sulla riga non risponde alla domanda della chat: ' + JSON.stringify(allow));
    await post({ k: 'ask_done', id: 'ask-a4', ok: true, label: 'Allowed' });
    t(await page.isVisible('.perm.resolved.ok .verdict'), 'la scheda in chat non si chiude quando risponde la mappa');
    t(!(await page.locator('.am-ask-row').count()), 'la riga chiede ancora dopo la risposta');
    // Mentre la mappa e' aperta le righe non cambiano posto, nemmeno se uno finisce.
    await post(board(AGENTS.map((a) => (a.id === 'a1' ? { ...a, status: 'completed', ms: 260000 } : a.id === 'a4' ? { ...a, status: 'completed', ms: 70000, summary: 'Fatto' } : a))));
    const after = await page.evaluate(() => [...document.querySelectorAll('.am-row')].map((r) => r.dataset.id).join());
    t(before === after, 'a mappa aperta le righe hanno cambiato posto: ' + before + ' → ' + after);
    // Il rosso: uno fallito a mappa chiusa.
    await page.keyboard.press('Escape');
    await post(board(AGENTS.map((a) => (a.id === 'a2' ? { ...a, status: 'failed', error: 'Chromium non è installato.' } : a))));
    t((await page.getAttribute('.am-pill', 'data-state')) === 'failed' || (await page.textContent('.am-pill')).includes('fallito'), 'un agente fallito non accende il bottone: ' + (await page.textContent('.am-pill')));
    // Nell'ufficio il bottone va accanto al 2D/3D, e tornando alla chat torna in testata.
    if (w > 600) {
      await post({ k: 'view', value: 'office' });
      await page.waitForTimeout(120);
      const office = await page.evaluate(() => {
        const v = document.querySelector('.of-vista');
        const p = document.querySelector('.am-pill');
        return { next: !!v && v.nextElementSibling === p, shown: !!p && p.getBoundingClientRect().width > 20 };
      });
      t(office.next && office.shown, 'nell’ufficio il bottone degli agenti non sta accanto al 2D/3D: ' + JSON.stringify(office));
      await page.screenshot({ path: path.join(outDir, `preview-agentmap-office.png`) });
      await post({ k: 'view', value: 'chat' });
      t(await page.evaluate(() => !!document.querySelector('.top > .am-pill')), 'uscendo dall’ufficio il bottone non torna in testata');
    }
    t(!errors.length, 'errori JS: ' + errors.join(' | '));
    await page.close();
  }
  if (fails.length === fails0) console.log('ui-check: la mappa degli agenti risponde, foto in dist/preview-agentmap-*.png');
}

// ---- il tuo ultimo messaggio, fissato in cima ----
//
// Due righe, si apre con la freccia, gli allegati in piccolo, un clic porta al messaggio.
// Viene dal discorso: dopo un reload (una pagina di storia che il messaggio non lo
// contiene, solo `pin`) torna uguale. E gli allegati della casella non ancora mandati
// restano dopo un reload.
{
  const fails0 = fails.length;
  const t = (cond, msg) => !cond && fails.push('[pin] ' + msg);
  const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const long = 'Sistema il crash all’avvio quando git manca dal PATH, e aggiungi un test che lo dimostri. '.repeat(5).trim();
  const mine = { k: 'user', text: long, images: [{ mime: 'image/png', data: PNG }], files: [{ path: 'C:/x/listino.pdf', name: 'listino.pdf', size: 2048 }] };
  for (const w of [340, 1180]) {
    const stateful = (st) => {
      window.__state = st;
      window.acquireVsCodeApi = () => ({ postMessage: (m) => (window.__sent ||= []).push(m), getState: () => window.__state, setState: (x) => (window.__state = x) });
    };
    const open = async (st) => {
      const page = await browser.newPage({ viewport: { width: w, height: 760 }, colorScheme: 'dark' });
      page.on('pageerror', (e) => fails.push('[pin] JS: ' + e));
      await page.addInitScript(stateful, st);
      await page.goto(url);
      return page;
    };
    const surface = w > 600 ? 'panel' : 'view';
    let page = await open({});
    const post = async (m) => {
      await page.evaluate((x) => window.postMessage(x, '*'), m);
      await page.waitForTimeout(40);
    };
    const pin = () =>
      page.evaluate(() => {
        const p = document.getElementById('pinned');
        const tx = p.querySelector('.pin-text');
        const more = p.querySelector('.pin-more');
        const log = document.getElementById('log').getBoundingClientRect();
        const r = p.getBoundingClientRect();
        return {
          shown: !p.hidden && r.height > 0,
          text: tx ? tx.textContent : '',
          clamped: tx ? tx.scrollHeight > tx.clientHeight + 1 : false,
          lines: tx ? Math.round(tx.clientHeight / parseFloat(getComputedStyle(tx).lineHeight)) : 0,
          imgs: p.querySelectorAll('.uimg').length,
          files: [...p.querySelectorAll('.att-name')].map((n) => n.textContent),
          expanded: more ? more.getAttribute('aria-expanded') : null,
          moreShown: !!more && !more.hidden,
          above: r.bottom <= log.top + 0.5,
          fits: r.left >= 0 && r.right <= window.innerWidth,
        };
      });

    // Dopo un reload: la coda della storia non arriva fino al tuo messaggio, che viene con `pin`.
    await post({ k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface, key: 'c1', sid: 'S1', past: true });
    await post({ k: 'prefs', value: { lang: 'it' } });

    if (await page.evaluate(() => document.body.classList.contains('rail-on'))) await page.click('#btnCtx');
    await post({ k: 'replay', key: 'c1', epoch: 1, first: 50, more: true, events: [{ k: 'block_final', id: 'b0', kind: 'text', text: 'Fatto.', parent: null }], pin: mine });
    let p = await pin();
    t(p.shown, w + 'px: dopo un reload il tuo ultimo messaggio non e’ fissato in cima');
    t(p.text === long, w + 'px: il messaggio fissato non e’ il tuo: ' + JSON.stringify(p.text.slice(0, 40)));
    t(p.clamped && p.lines === 2, w + 'px: il messaggio fissato non e’ tagliato a due righe: ' + JSON.stringify(p));
    t(p.imgs === 1 && p.files.join() === 'listino.pdf', w + 'px: gli allegati del messaggio fissato non ci sono: ' + JSON.stringify(p));
    t(p.above && p.fits, w + 'px: il messaggio fissato copre il discorso o esce dalla colonna: ' + JSON.stringify(p));
    t(p.moreShown && p.expanded === 'false', w + 'px: la freccia per aprirlo non c’e’ o non dice aria-expanded: ' + JSON.stringify(p));
    await page.screenshot({ path: path.join(outDir, `preview-pin-${w}-reload.png`) });
    await page.click('#pinned .pin-more');
    p = await pin();
    t(p.expanded === 'true' && !p.clamped, w + 'px: la freccia non apre il messaggio intero: ' + JSON.stringify(p));
    await page.click('#pinned .pin-more');

    // Dal vivo: il messaggio nuovo prende il posto, e un clic sulla fascia ci porta.
    await post({ k: 'replay', key: 'c1', epoch: 2, first: 1, more: false, events: [mine, { k: 'block_final', id: 'b1', kind: 'text', text: 'Fatto.', parent: null }] });
    t((await pin()).text === long, w + 'px: ridisegnando la storia col messaggio dentro, la fascia non lo riprende');
    await post({ k: 'user', text: 'E adesso il test.' });
    for (let i = 0; i < 25; i++) await page.evaluate((x) => window.postMessage(x, '*'), { k: 'block_final', id: 'r' + i, kind: 'text', text: 'Riga di risposta ' + i + '. '.repeat(30), parent: null });
    await page.waitForTimeout(100);
    p = await pin();
    t(p.text === 'E adesso il test.' && !p.imgs && !p.files.length, w + 'px: il messaggio nuovo non prende il posto di quello vecchio: ' + JSON.stringify(p));
    t(!p.moreShown, w + 'px: una riga sola ha la freccia per aprirsi');
    await page.screenshot({ path: path.join(outDir, `preview-pin-${w}.png`) });
    await page.click('#pinned .pin-go');
    await page.waitForTimeout(700);
    const seen = await page.evaluate(() => {
      const u = [...document.querySelectorAll('.msg.user')].at(-1).getBoundingClientRect();
      const l = document.getElementById('log').getBoundingClientRect();
      return u.top >= l.top - 1 && u.top < l.bottom;
    });
    t(seen, w + 'px: il clic sulla fascia non porta al messaggio');

    // La casella: un file e una foto non ancora mandati restano dopo un reload.
    await post({ k: 'sid', id: 'S1' });
    await post({ k: 'attached', items: [{ path: 'C:/x/dati.csv', name: 'dati.csv', size: 10 }, { kind: 'image', mime: 'image/png', data: PNG, name: 'x.png' }] });
    await page.waitForTimeout(400);
    const st = await page.evaluate(() => window.__state);
    await page.close();
    page = await open(st);
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface, key: 'c9', sid: 'S1' });
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'sid', id: 'S1' });
    await page.waitForTimeout(80);
    const chips = await page.evaluate(() => document.querySelectorAll('#attach .att').length);
    t(chips === 2, w + 'px: dopo un reload gli allegati della casella non ci sono piu’: ' + chips);

    // Una foto salvata su disco (incollata o trascinata passa da stashFile): nello stato
    // va solo il percorso, e tornando la pagina chiede di rileggerla. Nessun tetto di MB.
    const big = 'A'.repeat(2_000_000);
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'attached', items: [{ kind: 'image', mime: 'image/png', data: big, path: 'C:/s/incollata.png', name: 'incollata.png' }] });
    await page.waitForTimeout(400);
    const st2 = await page.evaluate(() => window.__state);
    const saved = (st2.atts?.S1?.images || []).find((im) => im.path === 'C:/s/incollata.png');
    t(saved && !saved.data, w + 'px: la foto con percorso finisce in base64 nello stato: ' + JSON.stringify(saved && Object.keys(saved)));
    await page.close();
    page = await open(st2);
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface, key: 'c10', sid: 'S1' });
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'sid', id: 'S1' });
    await page.waitForTimeout(80);
    const asked = await page.evaluate(() => (window.__sent || []).filter((m) => m?.cmd === 'reattach').flatMap((m) => m.paths));
    t(asked.includes('C:/s/incollata.png'), w + 'px: tornando, la foto salvata non viene riletta: ' + JSON.stringify(asked));
    const reg = await page.evaluate(() => (window.__sent || []).filter((m) => m?.cmd === 'draftFiles').at(-1));
    t(reg && reg.face && reg.paths.includes('C:/s/incollata.png'), w + 'px: la pulizia non sa che la foto serve a una bozza: ' + JSON.stringify(reg));
    // Mentre si rilegge, il segnaposto resta: un salvataggio adesso non la perde.
    await page.waitForTimeout(400);
    const mid = await page.evaluate(() => window.__state);
    t((mid.atts?.S1?.images || []).some((im) => im.path === 'C:/s/incollata.png'), w + 'px: la foto in rilettura sparisce dalla bozza salvata');
    // Cambi conversazione prima che i byte tornino: non finiscono nella bozza nuova.
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'reset' }); // come la striscia dell'ufficio
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface, key: 'c11', sid: 'S2' });
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'sid', id: 'S2' });
    await page.waitForTimeout(80);
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'attached', reread: true, items: [{ kind: 'image', mime: 'image/png', data: PNG, path: 'C:/s/incollata.png', name: 'incollata.png' }] });
    await page.waitForTimeout(80);
    t((await page.evaluate(() => document.querySelectorAll('#attach .att .thumb').length)) === 0, w + 'px: la foto riletta per S1 e’ finita nella bozza di S2');
    // Tornando su S1 la foto c'e' ancora, e coi byte quando arrivano.
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'reset' }); // come la striscia dell'ufficio
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'hello', cwd: '/x', project: 'x', cliVersion: '1', surface, key: 'c12', sid: 'S1' });
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'sid', id: 'S1' });
    await page.waitForTimeout(80);
    await page.evaluate((x) => window.postMessage(x, '*'), { k: 'attached', reread: true, items: [{ kind: 'image', mime: 'image/png', data: PNG, path: 'C:/s/incollata.png', name: 'incollata.png' }] });
    await page.waitForTimeout(80);
    const filled = await page.evaluate(() => [...document.querySelectorAll('#attach .att .thumb')].filter((i) => i.src.startsWith('data:')).length);
    t(filled >= 1, w + 'px: tornando su S1 la foto non si riempie coi suoi byte: ' + filled);
    await page.close();
  }
  if (fails.length === fails0) console.log('ui-check: il tuo ultimo messaggio resta in cima, foto in dist/preview-pin-*.png');
}

await browser.close();

if (fails.length) {
  console.error('FAILED:\n- ' + fails.join('\n- '));
  process.exit(1);
}
console.log('ui-check ok — panel and tab, screenshots in dist/preview-*.png');

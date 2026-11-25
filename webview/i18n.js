/* Claude Studio — the two languages the interface speaks.
 *
 * One dictionary, two columns. English is the source of truth: every key exists in
 * EN, and IT is allowed to be missing one — you get the English back rather than an
 * empty label or a raw key on screen.
 *
 * Nothing here reloads the page. `I18N.set()` swaps the language and calls back;
 * chat.js redraws the parts it builds by hand and `I18N.apply()` rewrites the ones
 * that sit in the HTML. That's what makes the switch instant.
 *
 * Markup contract, all three optional and combinable on one element:
 *   data-i18n="key"        -> textContent
 *   data-i18n-title="key"  -> title attribute
 *   data-i18n-ph="key"     -> placeholder attribute
 *   data-i18n-label="key"  -> aria-label attribute
 *
 * One more thing every string can ask for: {alt}. The key next to the spacebar is
 * called Alt on a PC and Option on a Mac, and a Mac writes it ⌥ with the letter
 * stuck straight onto it — "⌥N", never "Option+N". A label that hard-codes "Alt+N"
 * is wrong on half the machines that read it, so no label hard-codes it: they
 * write "{alt}N" and get back the one this computer uses.
 */
(() => {
  const IS_MAC = /mac|iphone|ipad/i.test(
    (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || navigator.userAgent || ''
  );
  const ALT = IS_MAC ? '⌥' : 'Alt+';
  const EN = {
    // ---- header ----
    'top.mode': 'How it handles permissions ({alt}M)',
    'top.mode.plan': 'Plan only: it thinks but touches nothing',
    'top.mode.plan.label': 'Plan',
    'top.mode.ask': 'Asks before acting',
    'top.mode.ask.label': 'Ask',
    'top.mode.yolo': 'Never asks: does everything on its own',
    'top.mode.yolo.label': 'Yolo',
    'top.settings': 'Model, thinking and notifications ({alt}I)',
    'top.history': 'Conversations in this project ({alt}H)',
    'top.context': 'Show or hide the context ({alt}C)',
    'top.office': 'THE OFFICE',
    'top.tab': 'Open as a tab',
    'top.new': 'New session in a new tab ({alt}N)',
    'top.tokens': '{tokens} of {limit} of context used — {pct}%',
    'tabs.fresh': 'New',
    'tabs.new': 'Another conversation, in this same tab',
    'tabs.close': 'Close this conversation',

    // ---- history drawer ----
    'drawer.title': 'Conversations',
    'drawer.empty': 'No saved conversations for this project.',
    'common.close': 'Close',

    // ---- settings panel ----
    'cfg.title': 'Settings',
    'cfg.model': 'Model',
    'cfg.effort': 'Effort',
    'cfg.thinking': 'Thinking',
    'cfg.auto': 'While it works',
    'cfg.autofix': 'Fix on its own the errors it introduces (at most twice)',
    'cfg.recall': 'Bring up on its own the memory notes that fit what you write',
    'cfg.done': "When it's done",
    'cfg.language': 'Language',
    'cfg.language.hint': 'Changes the whole interface straight away',
    'cfg.sound': 'Sound',
    'cfg.volume': 'Volume',
    'cfg.away': "Only when VS Code isn't in front",
    'cfg.onAsk': 'Also chime when a permission is needed',
    'cfg.toast': "VS Code notification when you're away",
    'cfg.test': 'Test the sound',
    'cfg.models.waiting': 'The models will appear after the first message',

    'sound.cozy': 'Cozy',
    'sound.harvest': 'Harvest',
    'sound.levelup': 'Level up',
    'sound.starlit': 'Starlit',
    'sound.chest': 'Chest',
    'sound.off': 'Mute',

    // ---- effort ----
    // Claude Code's own words, verbatim: the names from its extension, the
    // explanations from its /effort command.
    'effort.low': 'Low',
    'effort.low.desc': 'Quick, straightforward implementation',
    'effort.medium': 'Medium',
    'effort.medium.desc': 'Balanced approach with standard testing',
    'effort.high': 'High',
    'effort.high.desc': 'Comprehensive implementation with extensive testing',
    'effort.xhigh': 'Extra high',
    'effort.xhigh.desc': 'Extended reasoning with thorough analysis (on supported models)',
    'effort.max': 'Max',
    'effort.max.desc': 'Maximum capability with deepest reasoning (on supported models)',
    'effort.none': "This model doesn't take effort levels: there is nothing to set here",
    'effort.needsThink': ' — from here up, thinking has to be on',

    // ---- thinking ----
    'think.on': 'On',
    'think.on.desc': 'Reasons step by step before every answer',
    'think.off': 'Off',
    'think.off.desc': 'Answers directly, with no intermediate reasoning',
    'think.capped': ' — on this model it means a fixed token ceiling',
    'think.forced': 'Turned on by "{level}": above that, the engine refuses to work without it',

    // ---- what each model is for (the CLI always words these the same way) ----
    'model.everyday': 'For every day, complex ones too',
    'model.hardest': 'The most capable, for the tough jobs',
    'model.routine': 'Efficient for routine things',
    'model.fastest': 'The fastest, answers on the fly',

    // ---- composer ----
    'composer.placeholder': 'Message Claude…',
    'composer.send': 'Send',
    'composer.stop': 'Stop',
    'composer.dropSelection': "Don't attach the selection",
    'composer.removeImage': 'Remove',
    'composer.removeFile': 'Remove this attachment',
    'composer.previewFile': 'Open {name}',
    'queue.sent': 'gone out',
    'queue.head': '{n} waiting — a few seconds to change them, then they go in',
    'queue.title': 'Messages waiting to be sent',
    'queue.edit': 'Change what it says — Enter to keep it, Esc to leave it as it was. It keeps its place in the queue.',
    'queue.drop': 'Take it back — what you wrote returns to the box below',
    'fix.on': '{n} new errors in what it just changed — fixing them ({round}/{max})',
    'fix.gaveup': '{n} errors still there after {max} tries: this one is yours',
    'composer.attachedImage': 'Attached image',
    'composer.attach':
      'Attach any file — PDF, Word, Excel, PowerPoint, CSV, JSON, zip, video, audio, logs, source code. Images too.',
    'composer.attachedFiles': '{n} attached',

    // ---- the "@" and "/" menu ----
    'menu.commands': ' Commands',
    'menu.search': 'Search for a command…',
    'menu.needSession': ' Send a message to load the commands',
    'menu.general': 'General',
    'menu.claude': 'Claude commands',
    'menu.skills': 'Skills',

    // ---- empty state ----
    'empty.title': 'Ready.',
    'empty.didyouknow': 'Did you know?',
    // One of these is drawn at random on every new session. They are the things people
    // never find on their own — not a description of the product, which whoever is
    // reading this has already installed.
    'empty.tips': [
      'You can drop a PDF, a spreadsheet, a zip or a video straight into the box — Claude opens it with its own tools, and it stays attached to your message.',
      'Select some code in the editor before you write: it travels with the message, and it never clogs up the chat.',
      'A CLAUDE.md at the root of the project is read at every session. It is the shortest way to stop repeating yourself.',
      'Esc stops it mid-run. Nothing is lost: what was already done stays done.',
      'This panel keeps the Claude Code CLI updated on its own, so a model released today is here today.',
      'Plan mode reasons the work through without touching a single file. Handy before a large refactor.',
      'Every file change arrives as a diff that stays shut until you open it — nothing gets past you, and nothing takes over the screen.',
      'Skills, MCP servers and permissions are the ones from your terminal: whatever you set up there already works here.',
      'Ask it to explain a stack trace by pasting it in whole — including the lines you think are irrelevant.',
      'Your conversations stay on disk: {alt}H reopens them, even after closing VS Code.',
    ],
    'empty.key.file': 'a file',
    'empty.key.command': 'a command',
    'empty.key.new': 'new',
    'empty.key.history': 'history',
    'empty.key.stop': 'stop',
    'empty.commands.wait': 'Loading the commands…',

    // ---- the task panel ----
    'tasks.none': 'Nothing on the list right now.',
    'tasks.thinking': 'Working…',
    'tasks.count': '{done} of {total} done',
    'tasks.left': '{n} to go',
    'tasks.working': 'working',
    'tasks.paused': 'paused',
    'tasks.finished': 'finished',
    'tasks.about': '~{n}%',
    'tasks.aboutHint':
      'An estimate, not a measurement: how long this step has been running against how long the steps already finished here took. It stops at 95% and waits.',
    'tasks.crew': 'Helpers',
    'tasks.tools': '{n} tools',
    'tasks.stalled': 'no file written for {m} min',
    'tasks.crewBusy': 'Helpers · {n} at work',

    // ---- the conversation ----
    'msg.reasoning': 'Reasoning',
    'msg.thinking': 'Claude is thinking…',
    'msg.openInEditor': 'Open in the editor',
    'msg.lines': '{n} lines',
    'msg.moreLines': '… {n} more lines — click to see them',
    'log.older': 'Earlier messages',
    'log.olderLoading': 'Loading earlier messages…',
    'msg.rewind': 'Go back to just before this message',
    'msg.replaceAll': 'all occurrences replaced',
    'msg.item': '1 item',
    'msg.items': '{n} items',
    'code.copy': 'Copy',
    'code.copied': 'Copied',

    // ---- what it's doing right now (the pill in the header) ----
    // One word each: the pill sits beside the mode switch and has to stay short.
    'act.working': 'Working…',
    'act.thinking': 'Thinking…',
    'act.reasoning': 'Reasoning…',
    'act.writing': 'Writing…',
    'act.tool': '{tool}…',
    'act.asking': 'Your turn',
    'act.step': '1 step',
    'act.steps': '{n} steps',
    'act.quiet': 'still on it · {n}s with no news',

    // ---- the line that closes a turn ----
    'recap.done': 'Done',
    'recap.stopped': 'Stopped',
    'recap.context': '{n} context',
    'recap.file': '1 file changed',
    'recap.files': '{n} files changed',
    'recap.more': '+{n} more',
    'nb.one': '1 other session in this project',
    'nb.many': '{n} other sessions in this project',
    'nb.here': '• {name} — same folder',
    'nb.inWorktree': '• {name} — worktree {wt}',
    'recap.tested': 'Tested ✓',
    'recap.testFailed': 'Checks failed ✗',
    'recap.untested': 'Not tested',
    'recap.untestedWhy': 'No test, build or check ran after the last edit',
    'recap.review': 'Get it reviewed',
    'recap.reviewWhy': 'An independent Opus reviewer checks these changes with a clean context',

    // ---- permissions ----
    'perm.title': 'Your permission is needed',
    'perm.wants': 'Claude wants to use {tool}',
    'perm.approve': 'Approve and run',
    'perm.approveAuto': "Approve, don't ask about edits",
    'perm.keepPlanning': 'Keep planning',
    'perm.allow': 'Allow',
    'perm.always': 'Always allow',
    'perm.alwaysHint': "The rule stays written in the project's permissions (.claude/settings.local.json).",
    'perm.deny': 'Deny',
    'perm.send': 'Send',
    'perm.orWrite': 'or write your own answer…',
    'perm.alsoWrite': 'and/or write your own answer…',

    // Labels the extension sends back once a card is answered. They arrive already
    // written, and get looked up here so the card reads in your language too.
    'label.Allowed': 'Allowed',
    'label.Always allowed': 'Always allowed',
    'label.Allowed (Yolo)': 'Allowed (Yolo)',
    'label.Rejected': 'Rejected',
    'label.Cancelled': 'Cancelled',
    'label.Plan approved': 'Plan approved',
    'label.Approved, automatic edits': 'Approved, automatic edits',
    'label.Keep planning': 'Keep planning',
    'label.Answered': 'Answered',
    'label.Allowed (plan mode)': 'Allowed (plan mode)',
    'label.Refused (plan mode)': 'Refused (plan mode)',
    'label.Plan ready': 'Plan ready',

    // ---- the plan, once plan mode has written it ----
    // Nobody approves it here: it gets run later, in a new conversation, and the card
    // hands over the sentence that starts it.
    'plan.ready': 'Plan ready',
    'plan.open': 'Open',
    'plan.copy': 'Copy',
    'plan.copied': 'Copied',
    'plan.run': 'Run the plan {path}',
    'plan.hint': 'Paste it into a new conversation to run it.',

    // ---- the project's memory: only names and dates on screen, never the notes ----
    'mem.title': 'Memory',
    'mem.one': '1 note',
    'mem.many': '{n} notes',
    'mem.none': 'nothing',
    'mem.recalled': 'Recalled:',

    // ---- errors ----
    'err.cli.title': "Can't find the Claude Code CLI on this computer.",
    'err.cli.hint':
      'Install it with "npm i -g @anthropic-ai/claude-code", or point to the path of cli.js in Settings → Claude Studio → Cli Path.',
    'err.rate.title': "You've hit the account's usage limit.",
    'err.rate.hint': 'The context panel shows how long until the next reset.',
    'err.auth.title': 'Claude Code is not authenticated.',
    'err.auth.hint': 'Open a terminal, run "claude" and sign in again: the chat uses the same authentication.',
    'err.credit.title': "The account doesn't have the credit to answer.",
    'err.credit.hint': 'The context panel shows how much has been spent so far.',
    'err.context.title': 'The conversation has filled up the context window.',
    'err.context.hint': 'Open a new one ({alt}N) and start again from a summary: nothing else fits in here.',
    'err.net.title': 'The connection dropped.',
    'err.net.hint': "Check the network and send the message again: the conversation wasn't lost.",
    'err.stopped.title': 'Turn interrupted.',
    'err.stopped.hint': 'The next message picks up from here.',
    'err.exit.title': 'The Claude process shut itself down.',
    'err.exit.hint': 'Send the message again: the session restarts automatically.',
    'err.generic.title': 'Something went wrong.',
    'err.generic.hint': 'Usually sending the message again is enough. Below is what the engine said.',
    'err.none': 'Error with no description.',
    'err.details': 'Technical details',

    // ---- how long ago ----
    'ago.now': 'just now',
    'ago.min': '{n} min ago',
    'ago.hour': 'an hour ago',
    'ago.hours': '{n} hours ago',
    'ago.yesterday': 'yesterday',
    'ago.days': '{n} days ago',

    // ---- lightbox ----
    'lightbox.close': 'Close (Esc)',
    'lightbox.clipped': 'first 200 KB',

    // ---- the context panel (sidebar, and the column inside the tab) ----
    'ctx.account': 'Account',
    'ctx.session': 'Session · 5h',
    'ctx.week': 'Week · 7d',
    'ctx.resets': 'resets {when}',
    'usage.title': 'Account usage',
    'usage.open': 'Account usage: click for the details',
    'usage.fiveIdle': 'nothing used in the last 5 hours',
    'usage.scoped': '{name} · week',
    'ctx.stale': 'updated {age} ago',
    'ctx.rename': 'Rename',
    'ctx.close': 'Close this conversation',
    'ctx.here': 'here',
    'ctx.done': 'done',
    'ctx.doneHint': 'This one finished while you were looking somewhere else',
    'ctx.busy': 'active now',
    'ctx.recent': 'recently active',
    'ctx.idle': 'idle',
    'ctx.own': 'Claude Studio conversation',
    'ctx.foreign': 'Tab from the official extension',
    'ctx.ownPill': 'opened by Claude Studio · id {id}',
    'ctx.foreignPill': 'tab "{tab}" · id {id}',
    'ctx.estimated': ' · estimated',
    'ctx.lastActive': ' · last active',
    'ctx.activeNow': ' · active now',
    'ctx.empty': 'No conversations open in this project.',
    // ---- l'ufficio ----
    'office.title': 'The office',
    'office.empty': 'Nobody in yet. Open a conversation and someone sits down.',
    'office.who': '{name} — {state} · {pct} of the context used',
    'office.toChat': 'Back to the chat',
    'office.skin': 'The office style',
    'office.skin.classico': 'Classic',
    'office.skin.notte': 'Miami nights',
    'office.skin.bali': 'Bali',
    'office.view': 'The office view',
    'office.view.2d': 'Flat, from above',
    'office.view.3d': '3D, from the front',
    'office.view.no3d': '3D is not available here (no WebGL): staying flat',
    'office.board': 'The board: everything there is to do',
    'office.boardTitle': 'On the board',
    'office.boardEmpty': 'Nothing on the board: no conversation has a plan open.',
    'office.boardClose': 'Close',
    'office.asking': 'waiting for an answer',
    'office.ctxUsed': 'context used',
    'office.askTitle': '{name} is asking you',
    'office.askAllow': 'Allow',
    'office.askDeny': 'Deny',
    'office.askOpen': 'Open the conversation',
    'office.askEmpty': 'Nothing waiting for an answer any more.',
    'office.brief': 'Asked to: {text}',
    'office.helperOf': 'Helper of {name}',
    'office.conversation': 'Conversation',
    'office.lab.doing': 'Doing',
    'office.lab.task': 'Task',
    'office.lab.on': 'Working on',
    'office.lab.asks': 'Asks you',
    'office.do.run': 'Runs a command: {what}',
    'office.do.read': 'Reads {what}',
    'office.do.edit': 'Edits {what}',
    'office.do.write': 'Writes {what}',
    'office.do.search': 'Searches for {what}',
    'office.do.web': 'Searches the web: {what}',
    'office.do.fetch': 'Opens the page {what}',
    'office.do.agent': 'Launched a helper: {what}',
    'office.do.memory': 'Checks the memory: {what}',
    'office.do.plan': 'Updates the plan',
    'office.do.tool': 'Uses {what}',
    'office.since': 'At work for {time}',
    'office.tools1': '1 tool',
    'office.toolsN': '{n} tools',
    'office.edited': 'last edit {time} ago',
    'office.took': 'took {time}',
    'office.helpers1': '1 helper at work',
    'office.helpersN': '{n} helpers at work',
    'office.stepFor': 'Plan step · works for {name}',
    'office.stepN': 'Step {n} of {total}',
    'office.tree': 'Who works for whom',
    'office.treeIntro': 'Each conversation with the helpers it sent to work. Whoever is working now is on top; the ones that finished are folded underneath.',
    'office.treeLive': '{n} at work',
    'office.treeOk': '{n} done',
    'office.treeKo': '{n} failed',
    'office.treeNone': 'Nobody at work right now.',
    'office.treeFinished': 'Finished · {n}',
    'office.consulted': 'Consulted: {notes}',
    'office.pingPong': '{n} letters back and forth with {name}',
    'office.pingPongTree': '{a} and {b}: {n} letters in two minutes',
  };

  const IT = {
    'top.mode': 'Come gestisce i permessi ({alt}M)',
    'top.mode.plan': 'Solo piano: ragiona ma non tocca niente',
    'top.mode.plan.label': 'Piano',
    'top.mode.ask': 'Chiede prima di agire',
    'top.mode.ask.label': 'Chiedi',
    'top.mode.yolo': 'Non chiede mai: fa tutto da solo',
    'top.mode.yolo.label': 'Yolo',
    'top.settings': 'Modello, ragionamento e notifiche ({alt}I)',
    'top.history': 'Conversazioni di questo progetto ({alt}H)',
    'top.context': 'Mostra o nascondi il contesto ({alt}C)',
    'top.office': 'THE OFFICE',
    'top.tab': 'Apri come scheda',
    'top.new': 'Nuova sessione in una nuova scheda ({alt}N)',
    'top.tokens': '{tokens} di {limit} di contesto usato — {pct}%',
    'tabs.fresh': 'Nuova',
    'tabs.new': 'Un’altra conversazione, in questa stessa scheda',
    'tabs.close': 'Chiudi questa conversazione',

    'drawer.title': 'Conversazioni',
    'drawer.empty': 'Nessuna conversazione salvata per questo progetto.',
    'common.close': 'Chiudi',

    'cfg.title': 'Impostazioni',
    'cfg.model': 'Modello',
    'cfg.effort': 'Impegno',
    'cfg.thinking': 'Ragionamento',
    'cfg.auto': 'Mentre lavora',
    'cfg.autofix': 'Sistema da solo gli errori che introduce (al massimo due volte)',
    'cfg.recall': "Tira fuori da solo le note della memoria che c'entrano con quello che scrivi",
    'cfg.done': 'Quando ha finito',
    'cfg.language': 'Lingua',
    'cfg.language.hint': "Cambia subito tutta l'interfaccia",
    'cfg.sound': 'Suono',
    'cfg.volume': 'Volume',
    'cfg.away': 'Solo quando VS Code non è in primo piano',
    'cfg.onAsk': 'Suona anche quando serve un permesso',
    'cfg.toast': 'Notifica di VS Code quando non sei al computer',
    'cfg.test': 'Prova il suono',
    'cfg.models.waiting': 'I modelli compaiono dopo il primo messaggio',

    'sound.cozy': 'Coccola',
    'sound.harvest': 'Raccolto',
    'sound.levelup': 'Livello su',
    'sound.starlit': 'Stellato',
    'sound.chest': 'Scrigno',
    'sound.off': 'Muto',

    'effort.low': 'Basso',
    'effort.low.desc': 'Implementazione rapida e diretta',
    'effort.medium': 'Medio',
    'effort.medium.desc': 'Approccio bilanciato con test standard',
    'effort.high': 'Alto',
    'effort.high.desc': 'Implementazione completa con test approfonditi',
    'effort.xhigh': 'Molto alto',
    'effort.xhigh.desc': 'Ragionamento esteso con analisi approfondita (sui modelli che lo supportano)',
    'effort.max': 'Massimo',
    'effort.max.desc': 'Massima capacità con il ragionamento più profondo (sui modelli che lo supportano)',
    'effort.none': 'Questo modello non prende livelli di impegno: qui non c\'è niente da scegliere',
    'effort.needsThink': ' — da qui in su il ragionamento deve stare acceso',

    'think.on': 'Sì',
    'think.on.desc': 'Ragiona passo per passo prima di ogni risposta',
    'think.off': 'No',
    'think.off.desc': 'Risponde diretto, senza ragionamento intermedio',
    'think.capped': ' — su questo modello vuol dire un tetto fisso di token',
    'think.forced': 'Acceso da «{level}»: più su di lì il motore si rifiuta di lavorare senza',

    'model.everyday': 'Per ogni giorno, anche le cose complesse',
    'model.hardest': 'Il più capace, per i lavori tosti',
    'model.routine': 'Efficiente per le cose di routine',
    'model.fastest': 'Il più veloce, risponde al volo',

    'composer.placeholder': 'Scrivi a Claude…',
    'composer.send': 'Manda',
    'composer.stop': 'Ferma',
    'composer.dropSelection': 'Non allegare la selezione',
    'composer.removeImage': 'Togli',
    'composer.removeFile': 'Togli questo allegato',
    'composer.previewFile': 'Apri {name}',
    'queue.sent': 'partito',
    'queue.head': '{n} in attesa — pochi secondi per cambiarli, poi entrano',
    'queue.title': 'Messaggi in attesa di partire',
    'queue.edit': 'Cambia quello che dice — Invio per tenerlo, Esc per lasciarlo com’era. Resta al suo posto in fila.',
    'queue.drop': 'Ritiralo — quello che hai scritto torna nel campo qui sotto',
    'fix.on': '{n} errori nuovi in quello che ha appena cambiato — li sta sistemando ({round}/{max})',
    'fix.gaveup': 'Dopo {max} tentativi restano {n} errori: questo tocca a te',
    'composer.attachedImage': 'Immagine allegata',
    'composer.attach':
      'Allega qualunque file — PDF, Word, Excel, PowerPoint, CSV, JSON, zip, video, audio, log, codice. Anche immagini.',
    'composer.attachedFiles': '{n} allegati',

    'menu.commands': ' Comandi',
    'menu.search': 'Cerca un comando…',
    'menu.needSession': ' Manda un messaggio per caricare i comandi',
    'menu.general': 'Generali',
    'menu.claude': 'Comandi di Claude',
    'menu.skills': 'Skill',

    'empty.title': 'Pronto.',
    'empty.didyouknow': 'Lo sapevi?',
    'empty.tips': [
      'Puoi trascinare un PDF, un foglio di calcolo, uno zip o un video dentro la casella: Claude lo apre con i suoi strumenti, e resta attaccato al messaggio.',
      'Seleziona del codice nell’editor prima di scrivere: parte insieme al messaggio, e non intasa la chat.',
      'Un CLAUDE.md nella radice del progetto viene letto a ogni sessione. È la via più corta per non ripeterti.',
      'Esc lo ferma a metà. Non si perde niente: quello che ha già fatto resta fatto.',
      'Questo pannello tiene aggiornata da solo la CLI di Claude Code: un modello uscito oggi è qui oggi.',
      'La modalità Plan ragiona sul lavoro senza toccare un file. Comoda prima di un refactor grosso.',
      'Ogni modifica arriva come un diff che resta chiuso finché non lo apri: non ti sfugge niente e niente ti invade lo schermo.',
      'Skill, server MCP e permessi sono quelli del tuo terminale: quello che hai già configurato lì funziona qui.',
      'Fatti spiegare uno stack trace incollandolo per intero, comprese le righe che credi inutili.',
      'Le conversazioni restano su disco: {alt}H le riapre, anche dopo aver chiuso VS Code.',
    ],
    'empty.key.file': 'un file',
    'empty.key.command': 'un comando',
    'empty.key.new': 'nuova',
    'empty.key.history': 'cronologia',
    'empty.key.stop': 'ferma',
    'empty.commands.wait': 'Carico i comandi…',

    // ---- il pannello delle task ----
    'tasks.none': 'Per ora niente in lista.',
    'tasks.thinking': 'Al lavoro…',
    'tasks.count': '{done} di {total} fatte',
    'tasks.left': 'ne restano {n}',
    'tasks.working': 'in corso',
    'tasks.paused': 'in pausa',
    'tasks.finished': 'finito',
    'tasks.about': '~{n}%',
    'tasks.aboutHint':
      'E’ una stima, non una misura: da quanto va questo passo rispetto a quanto ci hanno messo quelli gia’ finiti qui. Si ferma al 95% e aspetta.',
    'tasks.crew': 'Aiutanti',
    'tasks.tools': '{n} strumenti',
    'tasks.stalled': 'nessun file scritto da {m} min',
    'tasks.crewBusy': 'Aiutanti · {n} al lavoro',

    'msg.reasoning': 'Ragionamento',
    'msg.thinking': 'Claude sta pensando…',
    'msg.openInEditor': "Apri nell'editor",
    'msg.lines': '{n} righe',
    'msg.moreLines': '… altre {n} righe — clicca per vederle',
    'log.older': 'Messaggi precedenti',
    'log.olderLoading': 'Carico i messaggi precedenti…',
    'msg.rewind': 'Torna a un attimo prima di questo messaggio',
    'msg.replaceAll': 'sostituite tutte le occorrenze',
    'msg.item': '1 voce',
    'msg.items': '{n} voci',
    'code.copy': 'Copia',
    'code.copied': 'Copiato',

    'act.working': 'Al lavoro…',
    'act.thinking': 'Pensa…',
    'act.reasoning': 'Ragiona…',
    'act.writing': 'Scrive…',
    'act.tool': '{tool}…',
    'act.asking': 'Tocca a te',
    'act.step': '1 passo',
    'act.steps': '{n} passi',
    'act.quiet': 'ci sta ancora lavorando · {n}s senza novità',

    'recap.done': 'Fatto',
    'recap.stopped': 'Interrotto',
    'recap.context': '{n} di contesto',
    'recap.file': '1 file modificato',
    'recap.files': '{n} file modificati',
    'recap.more': '+altri {n}',
    'nb.one': "Un'altra sessione in questo progetto",
    'nb.many': 'Altre {n} sessioni in questo progetto',
    'nb.here': '• {name} — stessa cartella',
    'nb.inWorktree': '• {name} — worktree {wt}',
    'recap.tested': 'Testato ✓',
    'recap.testFailed': 'Controlli falliti ✗',
    'recap.untested': 'Non testato',
    'recap.untestedWhy': "Dopo l'ultima modifica non è girato nessun test, build o controllo",
    'recap.review': 'Fai controllare',
    'recap.reviewWhy': 'Un revisore Opus indipendente controlla queste modifiche con un contesto pulito',

    'perm.title': 'Serve il tuo permesso',
    'perm.wants': 'Claude vuole usare {tool}',
    'perm.approve': 'Approva ed esegui',
    'perm.approveAuto': 'Approva, non chiedere per le modifiche',
    'perm.keepPlanning': 'Continua a pianificare',
    'perm.allow': 'Consenti',
    'perm.always': 'Consenti sempre',
    'perm.alwaysHint': 'La regola resta scritta nei permessi del progetto (.claude/settings.local.json).',
    'perm.deny': 'Nega',
    'perm.send': 'Manda',
    'perm.orWrite': 'oppure scrivi la tua risposta…',
    'perm.alsoWrite': 'e/o scrivi la tua risposta…',

    'label.Allowed': 'Consentito',
    'label.Always allowed': 'Consentito sempre',
    'label.Allowed (Yolo)': 'Consentito (Yolo)',
    'label.Rejected': 'Rifiutato',
    'label.Cancelled': 'Annullato',
    'label.Plan approved': 'Piano approvato',
    'label.Approved, automatic edits': 'Approvato, modifiche automatiche',
    'label.Keep planning': 'Continua a pianificare',
    'label.Answered': 'Risposto',
    'label.Allowed (plan mode)': 'Consentito (plan mode)',
    'label.Refused (plan mode)': 'Rifiutato (plan mode)',
    'label.Plan ready': 'Piano pronto',

    'plan.ready': 'Piano pronto',
    'plan.open': 'Apri',
    'plan.copy': 'Copia',
    'plan.copied': 'Copiata',
    'plan.run': 'Esegui il piano {path}',
    'plan.hint': 'Incollala in una conversazione nuova per eseguirlo.',

    'mem.title': 'Memoria',
    'mem.one': '1 nota',
    'mem.many': '{n} note',
    'mem.none': 'niente',
    'mem.recalled': 'Ricordate:',

    'err.cli.title': 'Non trovo la CLI di Claude Code su questo computer.',
    'err.cli.hint':
      'Installala con "npm i -g @anthropic-ai/claude-code", oppure indica il percorso di cli.js in Impostazioni → Claude Studio → Cli Path.',
    'err.rate.title': "Hai raggiunto il limite d'uso dell'account.",
    'err.rate.hint': 'Il pannello del contesto dice quanto manca al prossimo azzeramento.',
    'err.auth.title': 'Claude Code non è autenticato.',
    'err.auth.hint': 'Apri un terminale, lancia "claude" e rientra: la chat usa la stessa autenticazione.',
    'err.credit.title': "L'account non ha il credito per rispondere.",
    'err.credit.hint': 'Il pannello del contesto dice quanto è stato speso finora.',
    'err.context.title': 'La conversazione ha riempito la finestra di contesto.',
    'err.context.hint': 'Aprine una nuova ({alt}N) e riparti da un riassunto: qui dentro non ci sta altro.',
    'err.net.title': 'La connessione è caduta.',
    'err.net.hint': 'Controlla la rete e rimanda il messaggio: la conversazione non è andata persa.',
    'err.stopped.title': 'Turno interrotto.',
    'err.stopped.hint': 'Il prossimo messaggio riprende da qui.',
    'err.exit.title': 'Il processo di Claude si è spento da solo.',
    'err.exit.hint': 'Rimanda il messaggio: la sessione riparte da sola.',
    'err.generic.title': 'Qualcosa è andato storto.',
    'err.generic.hint': 'Di solito basta rimandare il messaggio. Qui sotto c\'è quello che ha detto il motore.',
    'err.none': 'Errore senza descrizione.',
    'err.details': 'Dettagli tecnici',

    'ago.now': 'adesso',
    'ago.min': '{n} min fa',
    'ago.hour': "un'ora fa",
    'ago.hours': '{n} ore fa',
    'ago.yesterday': 'ieri',
    'ago.days': '{n} giorni fa',

    'lightbox.close': 'Chiudi (Esc)',
    'lightbox.clipped': 'primi 200 KB',

    'ctx.account': 'Account',
    'ctx.session': 'Sessione · 5h',
    'ctx.week': 'Settimana · 7g',
    'ctx.resets': 'si azzera {when}',
    'usage.title': 'Consumi dell’account',
    'usage.open': 'Consumi dell’account: clicca per il dettaglio',
    'usage.fiveIdle': 'nessun uso nelle ultime 5h',
    'usage.scoped': '{name} · settimana',
    'ctx.stale': 'aggiornato {age} fa',
    'ctx.rename': 'Rinomina',
    'ctx.close': 'Chiudi questa conversazione',
    'ctx.here': 'qui',
    'ctx.done': 'ha finito',
    'ctx.doneHint': 'Questa ha finito mentre guardavi da un’altra parte',
    'ctx.busy': 'attiva adesso',
    'ctx.recent': 'attiva di recente',
    'ctx.idle': 'ferma',
    'ctx.own': 'Conversazione di Claude Studio',
    'ctx.foreign': "Scheda dell'estensione ufficiale",
    'ctx.ownPill': 'aperta da Claude Studio · id {id}',
    'ctx.foreignPill': 'scheda "{tab}" · id {id}',
    'ctx.estimated': ' · stimata',
    'ctx.lastActive': ' · ultima attiva',
    'ctx.activeNow': ' · attiva adesso',
    'ctx.empty': 'Nessuna conversazione aperta in questo progetto.',
    // ---- l'ufficio ----
    'office.title': 'The office',
    'office.empty': 'Non c’e’ ancora nessuno. Apri una conversazione e qualcuno si siede.',
    'office.who': '{name} — {state} · {pct} di contesto usato',
    'office.toChat': 'Torna alla chat',
    'office.skin': 'Lo stile dell’ufficio',
    'office.skin.classico': 'Classico',
    'office.skin.notte': 'Miami di notte',
    'office.skin.bali': 'Bali',
    'office.view': 'La vista dell’ufficio',
    'office.view.2d': 'Piatta, dall’alto',
    'office.view.3d': '3D, di fronte',
    'office.view.no3d': 'Qui il 3D non c’e’ (manca WebGL): si resta sulla stanza piatta',
    'office.board': 'La bacheca: tutto quello che c’e’ da fare',
    'office.boardTitle': 'Sulla bacheca',
    'office.boardEmpty': 'Sulla bacheca non c’e’ niente: nessuna conversazione ha un piano aperto.',
    'office.boardClose': 'Chiudi',
    'office.asking': 'aspetta una risposta',
    'office.ctxUsed': 'contesto usato',
    'office.askTitle': '{name} ti sta chiedendo',
    'office.askAllow': 'Consenti',
    'office.askDeny': 'Nega',
    'office.askOpen': 'Apri la conversazione',
    'office.askEmpty': 'Non c’e’ piu’ niente in attesa di risposta.',
    'office.brief': 'Compito: {text}',
    'office.helperOf': 'Aiutante di {name}',
    'office.conversation': 'Conversazione',
    'office.lab.doing': 'Sta facendo',
    'office.lab.task': 'Compito',
    'office.lab.on': 'Lavora a',
    'office.lab.asks': 'Ti chiede',
    'office.do.run': 'Esegue un comando: {what}',
    'office.do.read': 'Legge {what}',
    'office.do.edit': 'Modifica {what}',
    'office.do.write': 'Scrive {what}',
    'office.do.search': 'Cerca {what}',
    'office.do.web': 'Cerca sul web: {what}',
    'office.do.fetch': 'Apre la pagina {what}',
    'office.do.agent': 'Ha lanciato un aiutante: {what}',
    'office.do.memory': 'Consulta la memoria: {what}',
    'office.do.plan': 'Aggiorna il piano',
    'office.do.tool': 'Usa {what}',
    'office.since': 'Al lavoro da {time}',
    'office.tools1': '1 strumento',
    'office.toolsN': '{n} strumenti',
    'office.edited': 'ultima modifica {time} fa',
    'office.took': 'ci ha messo {time}',
    'office.helpers1': '1 aiutante al lavoro',
    'office.helpersN': '{n} aiutanti al lavoro',
    'office.stepFor': 'Passo del piano · lavora per {name}',
    'office.stepN': 'Passo {n} di {total}',
    'office.tree': 'Chi lavora per chi',
    'office.treeIntro': 'Ogni conversazione con gli aiutanti che ha mandato a lavorare. Chi lavora adesso sta in alto; chi ha finito è raccolto sotto.',
    'office.treeLive': '{n} al lavoro',
    'office.treeOk': '{n} finiti',
    'office.treeKo': '{n} non riusciti',
    'office.treeNone': 'Nessuno al lavoro adesso.',
    'office.treeFinished': 'Hanno finito · {n}',
    'office.consulted': 'Ha consultato: {notes}',
    'office.pingPong': '{n} buste scambiate con {name}',
    'office.pingPongTree': '{a} e {b} si sono scritti {n} volte in due minuti',
  };

  const DICT = { en: EN, it: IT };
  let lang = 'en';
  const listeners = [];

  /** Missing key or missing translation both fall back to English, then to the key
   *  itself — a visible label beats a blank one. */
  function t(key, vars) {
    const s = (DICT[lang] && DICT[lang][key]) ?? EN[key] ?? key;
    // {alt} is always available, even when the caller passed nothing: it belongs to
    // the machine, not to the sentence.
    const all = vars ? { alt: ALT, ...vars } : { alt: ALT };
    return s.replace(/\{(\w+)\}/g, (m, k) => (all[k] == null ? m : String(all[k])));
  }

  /**
   * A list-valued entry (the tips on the empty screen). Kept apart from t(): that one
   * substitutes {vars} on a string and would throw on an array. Falls back to English
   * so a language that hasn't translated the list still shows something.
   */
  function list(key) {
    const v = (DICT[lang] && DICT[lang][key]) ?? EN[key];
    return Array.isArray(v) ? v : [];
  }

  /** Rewrites everything the HTML declared. Safe to call as often as you like. */
  function apply(root) {
    const r = root || document;
    for (const n of r.querySelectorAll('[data-i18n]')) n.textContent = t(n.dataset.i18n);
    for (const n of r.querySelectorAll('[data-i18n-title]')) n.title = t(n.dataset.i18nTitle);
    for (const n of r.querySelectorAll('[data-i18n-ph]')) n.placeholder = t(n.dataset.i18nPh);
    for (const n of r.querySelectorAll('[data-i18n-label]'))
      n.setAttribute('aria-label', t(n.dataset.i18nLabel));
  }

  window.I18N = {
    get lang() {
      return lang;
    },
    /** "Alt+" or "⌥", ready to have a letter stuck on the end of it. */
    alt: ALT,
    isMac: IS_MAC,
    t,
    list,
    apply,
    /**
     * The keys a language actually has. Only `lang-check` asks: a key that exists in
     * one column and not the other fails nothing on its own — in Italian you get the
     * English back, in English you get the bare key — so the two sets have to be
     * compared by somebody, and nobody was.
     */
    keys: (l) => Object.keys(DICT[l] || {}),
    /** Switches language and tells whoever draws by hand to draw again. */
    set(next) {
      const v = DICT[next] ? next : 'en';
      if (v === lang) return;
      lang = v;
      document.documentElement.lang = v;
      apply();
      for (const fn of listeners) fn(v);
    },
    /** Called after every switch: that's where the hand-built parts redraw. */
    onChange(fn) {
      listeners.push(fn);
    },
  };
})();

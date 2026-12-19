# Changelog

## 0.42.1

- Gli uffici nuovi si possono scegliere davvero: prima il menu tornava al classico.

## 0.42.0

- **Cinque uffici nuovi**: Rifugio d'inverno, Primavera a Kyoto, Dirigibile,
  Barriera corallina e Stazione orbitale, in 2D e 3D, ognuno col suo panorama vivo.
- **Tutto l'ufficio si usa**: chi arriva si siede anche al piano di sopra; chi lavora
  ogni tanto si alza (un collega, la lavagna, il caffe', l'acqua, la vetrata,
  ping-pong o calcetto) e torna al posto; piu' aiutanti lanciati insieme fanno il
  punto in sala riunioni, i piani si scrivono alla lavagna con la squadra al tavolo,
  le revisioni si fanno in piedi al tavolo tondo; cane e gatto cambiano piano.
- **L'ultimo prompt resta fissato in alto** con i suoi allegati, anche dopo un riavvio.
- **Le chat riaperte sono quelle originali**: niente piu' messaggi interni della CLI
  mostrati come se li avessi scritti tu.
- **Allegati della bozza senza tetto**: le immagini stanno su disco, restano dopo un
  riavvio e la pulizia settimanale non tocca quelle di una bozza.
- La pillola degli agenti sta accanto a 2D/3D, e niente piu' avvisi dei rapporti.
- L'orologio della cache c'e' anche nelle conversazioni riaperte dalla cronologia.

## 0.41.0

- **Mappa degli agenti**, al posto della lista di una riga per agente. Il bottone nel
  box di scrittura dice cosa succede ("2 al lavoro", "1 aspetta te", rosso se uno
  fallisce) e apre la mappa: chi ha lanciato chi, cosa sta facendo adesso, i passi
  prima, i file toccati con +/−, il resoconto intero e copiabile, il motivo se
  fallisce. Consenti e Nega direttamente sulla riga di chi aspetta, Ferma per il
  singolo agente, la sua trascrizione. Le righe "Agent" in chat aprono la mappa su
  quell'agente, e chi finisce mentre guardi altro lo dice sopra il box.
- **Orologio della cache** nella testata: quanti minuti restano, fredda, e quanto
  si rilegge da capo se lo e'.
- **Tieni calda la cache oltre l'ora**, solo se lo accendi tu: 1, 2, 4, 8 ore o un
  tempo tuo, dal menu dell'orologio o con `/keepwarm 2h`. Poco prima della scadenza
  un ping rilegge la conversazione senza scriverci niente; costa una lettura dalla
  cache (pochi centesimi su una conversazione grossa) e pesa sui limiti
  dell'abbonamento. Si ferma da solo all'ora scelta e non riparte a cache fredda.
- **Yolo non chiede piu' niente**: anche le richieste che Claude Code fa in bypass
  (PowerShell, letture fuori cartella, login MCP, sub-agent) passano da sole.
  Restano le domande vere di Claude e il blocco della CLI sui comandi catastrofici.
- **Barra del contesto vera**: il 100% e' dove Claude Code compatta davvero, non
  1M fisso.
- La modalita' dei permessi mostrata e' quella che la CLI ha applicato, e un turno
  finito in errore non passa piu' per riuscito.
- Plan mode: chiusi `find` con le graffe, `sort --compress-program` e `date --set`,
  che passavano per comandi di sola lettura.

## 0.40.3

- **Impegno coi testi di Claude Code**: Low, Medium, High, Extra high, Max, con le
  stesse spiegazioni di `/effort` (in italiano tradotte alla lettera).
- **Via "l'editor segue Claude"**: impostazione, levetta e codice.
- **Correzione automatica degli errori che introduce, davvero**: su Windows gli
  errori vecchi tornavano come nuovi (percorsi `c:\` contro `C:\`), TypeScript a
  schede chiuse non si vedeva, e le modifiche dei sub-agent erano ignorate.
- **Sala riunioni tutta di vetro**, fino al soffitto e col tetto trasparente; la
  porta e' chiusa e scorre quando qualcuno passa.
- **Porta d'ingresso centrata** fra la scala e il bar, e chi entra o esce passa
  davvero dalla porta aperta, dritto, senza sparire a meta' stanza.
- **Visuale piu' vicina**, circa un ottavo.
- **Pelli rifatte**: Classico salvia, noce e ottone; Bali teak, sabbia e cementine;
  Notte diventa «Miami di notte», neon rosa e ciano. I panorami si muovono tutti.
- **Consumi dell'account fino a 10 secondi prima dopo il login**: un giro senza
  token non conta piu' come chiamata fatta.

## 0.40.0

- **Ufficio fermo.** Aprire la barra laterale (Esplora, Estensioni) non sposta piu'
  niente: la stanza si ridimensiona e basta, nessuno si alza. E tornando
  sull'ufficio dopo tanto tempo non si vede la processione di chi e' entrato e
  uscito: la stanza e' gia' com'e' adesso.
- **Il 3D che si apriva rotto** (pavimento corallo, scrivanie a puntini) e' sparito:
  una misura finta della scheda che si apriva faceva crescere la stanza a dismisura.
- **Pianta nuova.** La sala svago si chiama Giochi, il bagno non c'e' piu', l'angolo
  dei faldoni ha il suo muro con la porta, la sala riunioni e' tutta a vetri, al bar
  c'e' un bancone con gli sgabelli, e di sopra le scrivanie sono sei.
- **Il bancone.** Chi va dietro a farsi il caffe' lo fa anche per chi aspetta sugli
  sgabelli. Chi resta senza scrivania lavora su uno sgabello o sul divano col
  portatile. Anche gli aiutanti usano bar, giochi e riunioni; i dialoghi parlano
  del nuovo ufficio.
- **Colori.** Classico e Notte rifatti con la stessa cura di Bali, le tre pelli con
  lo stesso schema; nuova icona della tavolozza.
- **La scheda di un agente** dice in chiaro cosa sta facendo ("Legge store.ts",
  "Esegue un comando: ..."), niente testi grigi e niente prompt intero.
- **Consumi.** La pillola si clicca: finestra delle 5 ore (Max e Pro), settimana, e
  i limiti settimanali di un modello solo, come Fable. Il titolo The Office resta
  sempre visibile.
- **Chat.** Il ritorno alla chat e' solo l'icona, le impostazioni non vengono piu'
  tagliate, e fra i modelli c'e' solo l'ultimo di ogni famiglia. La X di una
  sessione la chiude davvero: la seconda diventa la prima.

## 0.39.2

- **Il modello e' di ogni conversazione.** Con due sessioni aperte, cambiare il
  modello (o l'impegno, o il ragionamento) in una lo cambiava anche nell'altra.
  Adesso ognuna tiene il suo; l'ultima scelta fatta resta solo come punto di
  partenza per le conversazioni nuove.

- **Niente piu' popup a fine lavoro.** La notifica di VS Code «Claude ha finito» e
  il relativo interruttore nelle impostazioni sono spariti. Restano il suono e il
  bollino sull'icona.

## 0.39.1

- **Si cammina come in un cartone animato.** La gamba e' un pezzo solo, senza
  ginocchio: un tubo morbido dall'anca alla scarpa, che si piega quando il piede
  passa avanti e torna dritto quando appoggia. Il bacino non resta piu' basso, la
  scarpa rotola dal tallone alla punta, le braccia vanno a tempo coi passi, e il
  passo e' piu' lungo e piu' calmo. Si parte in due passi, ci si ferma coi piedi
  accanto, si gira ad arco, e due che si incrociano nel corridoio si scansano
  invece di passarsi attraverso. Seduti, le gambe scendono morbide sotto la
  scrivania.

- **Le nuvolette stanno ferme.** Quelle di chi siede nella fila dietro tremavano e
  finivano sopra i nomi: adesso una nuvoletta nasce gia' al suo posto, mai sopra un
  nome, e da li' non si muove finche' non sparisce. Chi se ne va mentre parla non se
  la porta dietro: resta dov'e' e sfuma.

- **Le tazze sono quattro, e si lavano.** Nessuno entra piu' con una tazza sua in
  mano. Chi vuole un caffe' e trova la rastrelliera vuota lava tutte quelle del
  lavandino, le rimette a posto e poi si fa il caffe'.

- **La bacheca non torna in cima.** Mentre Claude va avanti di un passo, il foglio
  resta dove lo stavi leggendo, e «chi lavora per chi» non si rifa' a ogni
  aggiornamento: il fumetto sotto il mouse e la selezione restano.

## 0.39.0

- **L'ufficio in 3D, ridisegnato.** Quello a scatole sembrava un videogioco a cubetti:
  adesso e' un'illustrazione che si muove — forme tonde, tinte piatte, un contorno a
  inchiostro, e dietro la vetrata un paesaggio da libro illustrato (il paese, la citta'
  di notte, il mare di Bali). Riempie tutta la scheda, senza bordi attorno alla stanza,
  a qualunque misura. Le scrivanie sono girate, quattro verso sinistra e quattro verso
  destra, e chi lavora guarda sempre il davanti del suo schermo. Le tre pelli ci sono
  tutte e tre, e la gente e' la stessa della stanza piatta: stessi capelli, stessa
  barba, stessi occhiali, stessa camicia.

- **La gente fa le cose per davvero.** Al bar prende la tazza dalla rastrelliera, la
  mette sotto il beccuccio, preme, aspetta e la riprende mentre la macchina versa.
  Annaffia, indica i foglietti sulla bacheca, sfila un faldone, butta la carta; in due
  si parlano guardandosi, e chi ascolta annuisce. Ci si siede e ci si alza girando la
  sedia, si cammina coi piedi che non scivolano. Chi lavora allo stesso compito da piu'
  di dieci minuti si appoggia allo schienale e legge un libro, con un'occhiata allo
  schermo ogni tanto.

- **Le tazze si lavano.** Chi riporta la tazza al bar e non la ricarica la lascia nel
  lavandino. Quando sulla rastrelliera non ce n'e' piu' una, chi arriva lava quelle del
  lavandino, le rimette a posto e poi si fa il caffe'; se sono tutte in giro sulle
  scrivanie, torna a mani vuote come prima. Vale anche nella stanza piatta.

- **Un gatto e un cane.** Girano per l'ufficio senza uno scopo. Il gatto sale sulle
  scrivanie e ci dorme, o si strofina a chi ci lavora; il cane annusa, segue qualcuno per
  due passi, va a chiedere le coccole — e chi le riceve si gira e lo accarezza — o dorme
  per terra. Stanno fermi piu' o meno meta' del tempo, non chiedono mai in due insieme e
  mai a chi sta parlando o ti sta aspettando. Ci sono solo in 3D.

## 0.38.1

- Agent SDK 0.3.296.

- Per chi sviluppa Studio: il pacchetto che l'aggiornamento automatico ricostruisce per
  un SDK nuovo ha una versione sua (`0.38.1-sdk.0.3.296`) che il Marketplace rifiuta, e
  finiva in `claude-studio.vsix` — lo stesso file che un rilascio carica sullo store.
  Adesso si chiama `claude-studio-local.vsix`, e quello del rilascio non lo tocca nessuno.

## 0.38.0

- **L'ufficio in 3D.** Nella fascia in cima, accanto alle pelli, c'e' un interruttore
  «2D | 3D»: lo stesso ufficio visto di fronte e dal basso, a volumi, con le ombre e
  la luce degli schermi. Non e' un'altra stanza e non sono altre pelli: la gente, le
  scrivanie, le nuvolette, le targhette e i clic sono quelli di sempre, e le tre pelli
  — il legno, Notte in città, Bali — ci sono in tutti e due i modi. Il muro di fondo
  e' una vetrata: il paese di giorno, la citta' di notte, il mare. Chi lavora siede
  dal lato giusto della scrivania e guarda il davanti del suo schermo. La scelta si
  ricorda con le altre preferenze; si parte in 2D.

- Il 3D arriva nella pagina solo quando lo accendi, e si ferma quando l'ufficio non si
  vede. Se sulla macchina non parte (niente WebGL) si resta nella stanza di sempre, e
  l'interruttore lo dice.

## 0.37.2

- **Immagini, gif e video si aprono.** Un file che non e' testo — chiesto da Claude o
  cliccato nella chat — finiva in «File seems to be binary and cannot be opened as
  text». Adesso si apre nel visualizzatore dell'editor. E quando un file non si apre
  davvero, Claude lo viene a sapere: prima gli si rispondeva «aperto» comunque, e ti
  diceva di guardare una scheda che non c'era.

## 0.37.1

- **Studio si apre nell'ufficio.** Aprendolo — dall'icona, dalla scorciatoia o dal
  comando — la scheda nasce gia' girata sulla pianta, con la sua chat accanto. Chiesto
  una seconda volta, la conversazione nuova nasce li' dentro invece che in un'altra
  scheda: l'ufficio resta uno.

- **Il bottone dell'ufficio gira la scheda su cui stai.** Prima ne apriva un'altra, con
  una conversazione vuota, e quella su cui stavi lavorando restava di la'. Adesso e' la
  tua scheda a diventare l'ufficio, con la conversazione che avevi davanti. Se un
  ufficio e' gia' aperto, ti ci porta.

- Nell'ufficio, tornando sulla scheda dopo aver guardato altrove, il «sei qui» finiva
  sulla conversazione con cui la scheda era nata invece che su quella aperta.

## 0.37.0

- **Due uffici in piu'.** «Notte in città»: moquette blu, muri scuri col filo al
  neon, lo skyline acceso dietro le vetrate, e la luce che viene dagli schermi — una
  pozza azzurra sotto ogni scrivania. «Bali»: teak chiaro, muri di bambu', il mare
  dalle vetrate, un tappeto di rattan sotto le scrivanie e mobili color miele. Si
  sceglie dalla tavolozza nella fascia in cima, accanto ai consumi: la stanza cambia
  sul momento, nessuno si alza e nessun mobile si sposta. La scelta si ricorda con le
  altre preferenze, fra una finestra e l'altra.

- **Cambiare conversazione e' istantaneo.** Entrando in una chat si rimandava tutta
  la storia, un pezzo alla volta, e ogni pezzo si disegnava, faceva la sua entrata e
  faceva scorrere la pagina: una conversazione lunga ci metteva secondi a tornare (su
  1.488 eventi, 12 secondi). Adesso torna l'ultima pagina, disegnata in un colpo solo
  (gli stessi 1.488 eventi: un quarto di secondo), e il resto arriva da solo quando
  scorri in su, sopra quello che stai leggendo senza spostarlo di un pixel. Una pagina
  non si taglia mai a meta' di qualcosa: nessun risultato lontano dalla sua card, e la
  riga di fine turno conta tutto il turno anche quando comincia nella pagina prima.

- **Meno peso.** Il risultato enorme di uno strumento — un file intero letto, un log —
  arrivava alla chat intero ogni volta che ci si rientrava, anche se la card ne mostra
  quattrocento righe: adesso parte accorciato, col conto vero delle righe accanto al
  nome. E riaprendo una conversazione dalla cronologia non si rifa' piu' lavoro per
  niente: i messaggi vecchi non entrano in scena, le spunte non si ridisegnano, e lo
  screen reader non legge ad alta voce cento passi di ieri.

- **Tornando su un turno in corso** l'orologio della testata riparte da quando il turno
  e' cominciato, non da zero, e i passi gia' fatti restano contati.

- **Niente esce piu' dallo schermo.** La scheda di chi sta nell'ultima fila di
  scrivanie si apriva sotto di lui e finiva tagliata dal bordo: adesso, se sotto non ci
  sta, si apre sopra. E chi parla col naso contro il muro di sopra ha la nuvoletta
  sotto i piedi invece che fuori dalla stanza.

- Riaprendo una conversazione dalla cronologia, con «l'editor lo segue» acceso, l'editor
  riapriva uno dopo l'altro tutti i file che quella conversazione aveva scritto.
  Sistemato: una conversazione riletta non muove l'editor.

- Nell'ufficio una scelta fatta in una conversazione (la lingua, il modello) poteva
  tornare indietro passando a un'altra: ognuna teneva la sua copia delle preferenze.
  Adesso si rileggono a ogni cambio.

- Esc per chiudere la scheda di una persona dell'ufficio fermava anche il turno di
  Claude, se stava lavorando. Adesso chiude la scheda e basta.

## 0.36.0

- **L'ufficio si riempie di nuovo.** Dalla 0.34 nella stanza entravano solo i
  sub-agent, che sono rari: i passi del piano non facevano piu' entrare nessuno, e
  l'ufficio restava quasi vuoto. Adesso il passo in corso torna a essere una persona:
  entra dalla porta quando il passo comincia, stacca il suo foglietto dalla bacheca, si
  siede accanto alla sua conversazione, e quando il passo e' fatto lo riappende verde e
  se ne va. Solo mentre la conversazione lavora davvero. Nella fila in cima non c'e' —
  il passo e' gia' la riga «cosa sta facendo» della sua conversazione — ma cliccandolo
  nella stanza la scheda dice di chi e' il piano, a che passo siamo e da quanto.

- **Gli agenti si parlano.** Prima ognuno diceva da solo una frase pescata da un
  mucchio fisso. Adesso due che stanno vicini si fanno una domanda e si rispondono, e
  parlano di cose vere: il passo che stanno facendo, il file che hanno aperto, quanti
  passi mancano, il contesto che sta finendo, il branch, l'ora e il giorno. La
  nuvoletta si allunga verso chi ascolta, va a capo su due righe e non si appoggia mai
  su quella di un vicino.

- **E parlano quando succede qualcosa.** Chi arriva al suo posto si presenta al capo;
  chi finisce gli dice com'e' andata; un aiutante che scrive a un altro dice ad alta
  voce il messaggio vero (accorciato, con chiavi e password coperte) e l'altro risponde;
  chi torna dall'archivio dice cosa ha ripescato; la conversazione che apri ti saluta;
  chi aspetta una tua risposta lo dice, e il vicino rincara; chi ha il contesto quasi
  pieno se lo sente dire. Fra un'occasione e l'altra si chiacchiera al bar, in
  riunione e fra vicini di scrivania, e ogni tanto qualcuno si alza e va a trovare un
  collega che sta lavorando. Le battute al capo di sempre adesso hanno una risposta.

- **«Chi lavora per chi» si legge anche con tanta gente.** Era un elenco unico di righe
  rientrate, e con una dozzina di aiutanti non si capiva piu' niente. Adesso ogni
  conversazione ha la sua scheda: la faccia e il nome in testa, con quanti sono al
  lavoro, quanti hanno finito e quanti non ce l'hanno fatta; sotto, chi lavora adesso,
  con la stessa faccia che ha nella stanza, cosa sta facendo e da quanto, ad albero coi
  fili che dicono chi ha lanciato chi; in fondo, chiusi, quelli che hanno finito.

- Nel foglio della bacheca un clic su qualcosa che si apre (una sezione chiusa, per
  esempio) non faceva niente: il gestore che chiude il foglio cliccando sul fondo
  annullava anche tutti gli altri clic. Sistemato.

## 0.35.0

- **Nell'ufficio il lavoro passa di mano con una busta.** Quando una conversazione
  lancia un aiutante, una busta gialla vola dalla sua scrivania alla bacheca, dove
  l'aiutante appena entrato va a staccarla. Quando ha finito, dalla bacheca ne torna
  una verde, o rossa se e' andata male, alla scrivania di chi gli aveva dato il
  lavoro. Solo a lavoro finito davvero: un aiutante che se ne va perche' la sua
  conversazione e' stata chiusa non manda niente.

- **I messaggi fra aiutanti sono buste lilla**, da una scrivania all'altra; chi non e'
  nella stanza riceve dalla porta. In chat lo stesso messaggio (SendMessage) e' una
  riga stretta con l'icona della busta: a chi, e cosa.

- **Due che si scrivono di continuo si vedono.** Quattro buste fra la stessa coppia in
  due minuti: le due pedine in cima si segnano «⇄ 4», la scheda dice con chi, e il
  foglio della bacheca lo scrive sotto «Chi lavora per chi». E' solo da vedere: non
  ferma niente.

- **Chi cerca nella memoria va in archivio.** Si alza, va a passo svelto allo scaffale
  dei faldoni in sala riunioni, ne prende uno e lo lascia sulla scrivania fino a fine
  lavoro; la sua scheda dice «Ha consultato: …», solo i nomi delle note. Al massimo un
  giro ogni 45 secondi per persona, ed e' l'unica eccezione al «chi lavora resta
  seduto». Riaprendo una conversazione dalla cronologia, le ricerche e i messaggi di
  allora non fanno alzare nessuno e non fanno volare niente.

- **Il testo non ancora mandato resta alla sua conversazione.** Nell'ufficio la
  casella per scrivere e' una per tutte, e passando a un'altra conversazione dalla
  striscia (o cliccando una persona nella stanza) quello che avevi scritto restava
  li', pronto a partire verso chi non c'entrava. Adesso ognuna ha la sua bozza,
  allegati compresi: cambiando conversazione la tua resta dov'era, e tornandoci la
  ritrovi — anche dopo un reload della finestra.

## 0.34.0

- **Nell'ufficio si vede chi lavora per chi.** Nella fila in cima ogni conversazione
  ha subito dopo i suoi aiutanti, e un aiutante lanciato da un altro aiutante sta un
  passo piu' in la', attaccato con un raccordo. Ci sono tutti: anche quelli di una
  conversazione rimasta senza scrivania, e anche quando sono piu' di quattro — prima
  sparivano dalla fila, che leggeva solo chi era seduto nella stanza.

- **Cliccando un aiutante si legge il suo lavoro.** Che tipo e' («Explore»), per chi
  lavora, il compito che ha ricevuto, cosa sta facendo adesso e da quanto, con
  l'orologio che gira. Cliccando una conversazione, oltre al passo del piano, c'e'
  cosa sta facendo il suo filo e quanti aiutanti ha al lavoro.

- **Il piano non sparisce piu' quando parte un sub-agent.** Passi del piano e
  aiutanti stavano nella stessa lista e si cancellavano a vicenda: il primo sub-agent
  svuotava il piano, e un passo del piano in corso diventava una persona finta che
  entrava dalla porta. Adesso sono due elenchi: i passi restano passi, e nella stanza
  entra solo chi lavora davvero. Chi lavora per un aiutante si siede vicino a lui.

- **La bacheca racconta anche gli aiutanti.** Sul muro, accanto ai passi del piano,
  il foglietto di ogni aiutante finito: verde se e' andata bene, rosso se no. E
  aprendola c'e' una sezione nuova, «Chi lavora per chi», con l'albero di ogni
  conversazione: tipo, stato e quanto ci ha messo ciascuno.

- **Gli aiutanti anche nella colonna del contesto**, sotto i passi della loro
  conversazione e rientrati come nell'albero. Quelli lanciati in sottofondo restano
  finche' lavorano, anche a turno finito; quelli finiti se ne vanno al messaggio dopo.

## 0.33.0

- **Claude cerca nella memoria per argomento.** Le note della memoria del progetto
  si potevano raggiungere solo se l'indice (`MEMORY.md`) le nominava, e l'indice
  cresce e si legge tutto a ogni sessione. Adesso Claude — e i suoi aiutanti — ha
  due strumenti suoi: cerca per argomento («stampanti fuoricitta» trova la nota
  scritta «Fuoricittà» e «stampante») e legge una nota intera. Ogni nota arriva con
  la sua data e le sue ⚠️, cosi' una cosa vecchia non passa per nuova. Niente da
  scaricare, niente rete: le note restano dove sono, Studio le legge e basta.

- **Le note giuste arrivano da sole.** A ogni tuo messaggio Studio guarda nella
  memoria e, se ci sono note che fanno davvero centro — al massimo tre — le mette
  accanto al messaggio: solo nome, descrizione e data, il resto Claude lo legge se
  serve. Sotto il messaggio compare «Ricordate: …». Si spegne dalle impostazioni.

- **In chat solo nomi e date, mai il contenuto delle note.** Fra le note ci sono
  credenziali: la card della memoria dice cosa ha cercato e quali note ha trovato,
  cliccabili per aprirle nell'editor, e i segreti — chiavi, token, password — non
  escono nemmeno verso Claude.

- **Gli strumenti di Studio non chiedono mai il permesso**, in nessuna modalita': il
  ponte con l'editor e la memoria leggono o mostrano qualcosa a te.

- **Senza un modello scelto, Studio prende davvero quello consigliato.** Prendeva
  Opus 5 al posto di Opus 5.5, perche' «claude-opus-5-5» comincia con
  «claude-opus-5». Chi aveva gia' scelto un modello non e' toccato.

- Il pacchetto non si porta piu' dietro i registri del banco di prova (`.bench/`):
  stavano fuori da git ma dentro l'estensione installata.

- Dipendenza dell'SDK del CLI aggiornata alla 0.3.286.

## 0.32.0

- **In plan mode non ti viene chiesto niente.** Prima ogni lettura che la CLI non
  sapeva da se' innocua diventava una scheda — «Claude vuole usare Bash» — mentre tu
  volevi solo un piano. Adesso le risposte le da' Studio: leggere file, cercare,
  lanciare un `ls`, un `git log` o un `grep` passa; tutto quello che cambierebbe
  qualcosa — scrivere fuori dal file del piano, `rm`, `git push`, `npm install`, un
  `> file` — viene rifiutato da solo, e Claude lo scrive nel piano invece di farlo.
  Le domande a scelta (quelle che solo tu sai) restano.

- **Alla fine niente «approvi il piano?»: compare «Piano pronto».** Col nome del
  piano in grande, il percorso sotto, il testo, «Apri» e «Copia» — che copia
  «Esegui il piano <percorso>», la frase da incollare in una conversazione nuova.
  Riaprendo la conversazione dalla cronologia la scheda torna com'era.

- **Il bottone della modalita' segue quella vera.** La modalita' la dice la CLI a ogni
  turno: se Claude entra in plan mode da solo, la testata lo mostra e le regole qui
  sopra valgono anche li'. Entrando in plan mode, le richieste gia' aperte si
  risolvono con le stesse regole invece di restare ad aspettarti.

## 0.31.5

- **Un link nella chat si apre una volta sola, e senza popup.** Cliccandolo si
  apriva il browser *e* compariva «Aprire il sito esterno?» di VS Code; dicendo
  «Apri», la pagina si apriva una seconda volta. Il clic lo raccoglievano in due:
  VS Code stesso — che lo apre per conto suo e, in un progetto fidato, senza
  chiedere niente — e la chat, che lo passava all'estensione per una strada che il
  popup lo mostra sempre. Adesso la chat lascia fare a VS Code e si limita a non
  andarsene dalla pagina.

- **Lo stesso per i comandi che aprono una pagina.** `/help`, `/upgrade`,
  `/logout`, `/privacy-settings`, `/release-notes`, `/feedback` e `/bug` aprono il
  browser direttamente, col comando del sistema: la pagina l'hai appena chiesta tu,
  non serve confermarla. Su una macchina remota (SSH, WSL, container), dove il
  browser sta dall'altra parte del collegamento, resta la strada di VS Code.

## 0.31.4

- **Le carte dei modelli dicono quello che offre la CLI di adesso.** Il 23/09 la
  CLI si e' aggiornata da sola alla versione in cui «opus» e' Opus 5.5, e le
  impostazioni hanno continuato a dire «Opus 5» fino al primo messaggio: l'elenco
  mostrato prima di scrivere era quello messo da parte dalla CLI precedente. Il
  motore lavorava gia' col 5.5, il pannello diceva un'altra cosa. Adesso l'elenco
  si ricorda da quale versione della CLI arriva: se sul disco ce n'e' un'altra non
  si mostra, e aprendo le impostazioni — o appena l'aggiornamento automatico cambia
  la CLI — si chiede quello vero. Basta la stretta di mano iniziale della CLI:
  nessun messaggio, nessuna conversazione, nessun costo, un paio di secondi una
  volta per versione.

- **Il numero del modello lo dice la CLI, anche quello dopo il punto.** Un «Opus»
  senza numero lo completava una riga scritta a mano qui dentro, ferma a «5».
  Tolta: il numero si legge dal modello risolto (`claude-opus-5-5` → 5.5) o, se
  li' non c'e', dalla descrizione della CLI. E la data in fondo a un id
  (`-20250514`) non diventa piu' un pezzo di versione.

- Dipendenza dell'SDK del CLI aggiornata alla 0.3.280.

## 0.31.3

- **L'aggiornamento automatico non si blocca piu' da solo.** Quando usciva un
  Agent SDK nuovo, l'updater lo installava nel sorgente, alzava la versione in
  `package.json` e lasciava le due modifiche li', da committare. Al giro dopo
  trovava il sorgente con delle modifiche dentro — le sue — e si fermava su
  «source has uncommitted changes: we wait for it to be in order». Per sempre,
  sulle macchine dove nessuno fa rilasci: niente piu' `git pull`, niente piu'
  aggiornamenti. Adesso l'SDK va solo in `node_modules` e la versione della build
  sta in `package.json` solo finche' la build gira: il sorgente resta com'e' in
  git. Se VS Code si chiude a meta' build, il giro dopo rimette a posto il file
  prima di guardare.

- **Le build per l'SDK non rubano piu' il numero al rilascio vero.** Si chiamano
  `0.31.4-sdk.0.3.276`: sopra la versione installata, sotto la 0.31.4 vera, che
  quindi quando arriva entra. Prima si chiamavano 0.31.2 e basta, e la 0.31.2
  vera avrebbe trovato il posto gia' preso: per questo si salta a 0.31.3.

- Dipendenza dell'SDK del CLI aggiornata alla 0.3.270.

## 0.31.1

- Stessa 0.31.0 di qui sotto — che sullo store non c'e' mai arrivata — con la
  dipendenza dell'SDK del CLI aggiornata alla 0.3.267.

## 0.31.0

- **Otto scrivanie invece di sei, quattro per fila.** Il salone e' lo stesso: i
  centosessanta pixel che restano fra le quattro scrivanie si dividono in cinque
  passaggi da trentadue, i due margini e le tre corsie. Trentadue e' due persone
  di larghezza, che e' il minimo perche' una corsia resti una corsia — e
  guarda caso e' anche il punto esatto dove si mettono in piedi gli impiegati
  accanto al capo.

- **In mezzo all'atrio, davanti alla porta, c'e' una fontanella.** Di pietra,
  dentro un anello di sassi bianchi interrato nel pavimento. L'acqua nella vasca
  si muove: tre fotogrammi che girano, ed e' l'unica cosa di questa stanza che si
  anima anche quando non c'e' nessuno. Quel pezzo di pavimento e' il primo che si
  vede entrando ed era vuoto da sempre.

- **Sei piante diverse invece della stessa due volte.** C'erano due soli
  cespugli in vaso — quello viola e quello azzurro — ripetuti in tutti e sei gli
  angoli: in una stanza dove ogni persona nasce diversa dalla sua vicina, la
  pianta era l'unica cosa che si vedeva tre volte uguale. Adesso ci sono anche
  l'aloe, i fiori nel vaso alto, la ciotola di foglie larghe e quella d'erba.

- **Fra la bacheca e il tavolo delle riunioni non c'e' piu' niente.** Ci stava
  uno sgabello, e chi ci si sedeva dava le spalle al muro coprendo per meta'
  l'unica cosa di quella stanza che si guarda da lontano. Un posto a sedere
  davanti a un pannello non e' un posto a sedere, e' una tenda.

- **E in ufficio si parla molto di piu'.** I mucchi di frasi erano da sei o sette
  per posto: chi guardava la stanza per qualche minuto le sentiva tutte e poi le
  risentiva, e da li' in poi non e' piu' un ufficio — e' un carillon. Adesso sono
  venticinque a testa al bar, in riunione e alla scrivania, e hanno un mucchio
  loro anche le commissioni, il giro del caffe', le battute al capo e quelle
  dette alle sue spalle.

## 0.30.0

- **L'ufficio non e' piu' un disegno in mezzo a due bande nere: e' una stanza che
  cresce.** La pianta resta disegnata 384 per 320, ma quella e' la misura del
  disegno: quella vera si allarga fino a riempire la scheda. Il pavimento in
  piu' non finisce a caso — in larghezza va tutto nel corridoio in mezzo, cosi'
  le due stanze di sopra restano nei loro angoli coi loro scaffali contro i
  loro muri; in altezza va tutto nel salone, che e' l'unica stanza senza niente
  addosso ai muri. Le scrivanie restano in mezzo, le piante negli angoli, e i
  muri di fuori si spostano con loro.

- **E ci si cammina davvero, nella parte nuova.** Non e' uno sfondo allargato: la
  griglia dei passi si rifa' con la stanza, quindi chi si alza gira anche nel
  pezzo che prima non c'era, e la porta resta in mezzo al corridoio anche quando
  il corridoio e' largo il doppio. Tirando la finestra la stanza si allarga sotto
  gli occhi senza che nessuno rientri dalla porta.

- Via il muro esteso della 0.29: riempiva lo stesso, ma era una cornice di legno
  attorno a una stanza piccola, non una stanza piu' grande.

## 0.29.0

- **L'ufficio riempie tutta la scheda.** La stanza si ingrandiva a scatti di un
  quarto, e arrotondava per difetto: dove ci stava due volte e settanta veniva
  disegnata due volte e mezzo, cioe' ottanta pixel di nero per lato in una scheda
  che li aveva liberi. Adesso si prende tutto lo spazio che trova. E quello che
  avanza — una scheda non ha quasi mai le proporzioni esatte della stanza — non
  e' piu' nero: e' muro, lo stesso assito delle travi vere, con lo stesso passo e
  a filo, cosi' dove finisce la stanza non si vede la giunta.

- **Nel salone restano le piante, e basta.** L'archivio contro la parete lunga, la
  stampante e il boccione dell'acqua sono durati una versione: nella stanza
  grande — quella che si guarda per prima — i muri devono restare liberi, e
  quello che ci sta contro la stringe. Se ne vanno con loro le due commissioni
  che ci portavano. Restano invece i due mobili ai lati della lavagna, in sala
  riunioni, dove il muro era davvero nudo.

## 0.28.0

- **Il bottone delle impostazioni non spariva a caso: spariva mentre la
  conversazione lavorava.** Nell'ufficio la fila dei comandi si stringeva e
  pagava con quello, e siccome li' dentro le conversazioni si vedono una accanto
  all'altra il risultato era un bottone presente su quella ferma e assente su
  quella che lavora — che non si legge come una fila stretta, si legge come un
  guasto. Adesso resta sempre. Il posto lo pagano due comandi che nell'ufficio
  erano una ripetizione: "apri come scheda" (l'ufficio *e'* una scheda, ci sei
  dentro) e il "+" della testata, che manda lo stesso identico comando del "+"
  della striscia delle conversazioni dodici pixel piu' sotto. Quando la striscia
  non c'e' — ufficio vuoto — il "+" della testata resta dov'era.

- **L'ufficio si arreda.** Tre pareti su quattro erano nude: la piu' lunga del
  salone non aveva niente addosso per centotrenta pixel di fila, e la sala
  riunioni aveva la lavagna e due mezze pareti vuote ai lati. Adesso c'e'
  l'archivio — armadio e scaffale, di qua e di la' — e contro la parete destra
  del salone due mobili che la stanza dava per esistenti da un pezzo senza
  averli: **la stampante** ("la stampante s'e' inceppata" e' una delle frasi che
  si dicono alla scrivania, e la si diceva di un mobile che non c'era) e **il
  boccione dell'acqua**.

- **E ci si va davvero.** Un mobile dove non va mai nessuno e' arredamento:
  quindi le commissioni dell'ufficio adesso sono sei tipi e non quattro. Chi si
  alza puo' andare ad aspettare in piedi che la stampante finisca — e vedere il
  foglio che esce — o a riempirsi la borraccia al boccione.

## 0.27.0

- **Torna la fila di chi c'e', in cima all'ufficio.** Le conversazioni e i
  sub-agent che hanno aperto, uno per uno, con la loro faccia e il loro nome — i
  sub-agent subito dopo il capo che li ha chiamati, cosi' si legge chi lavora per
  chi. Cliccandone uno esce cosa sta facendo adesso: per una conversazione il
  passo del piano che ha in corso, per un sub-agent il suo lavoro. Era stata
  tolta nella 0.24 perche' "chi c'e' si vede nella stanza": ma nella stanza si
  vede *che* c'e' qualcuno, non chi e' ne' cosa sta facendo.

- **E gli impiegati si cliccano anche nella stanza.** Dietro un sub-agent non c'e'
  nessuna conversazione dove andare: cliccarlo apre la stessa scheda della fila.

- **La striscia delle conversazioni torna sotto la testata della chat**, dov'era:
  in cima ci va la gente, non le linguette.

## 0.26.1

- **La striscia delle conversazioni non arrivava mai.** Partiva alla nascita della
  scheda, cioe' prima che la pagina fosse in piedi: un messaggio mandato a una
  webview che non ha ancora caricato si perde, e da li' in poi non c'era piu'
  niente di nuovo da ridire, quindi non ripartiva. Ora la si rimanda quando e' la
  pagina a dire che sta ascoltando.

- **E adesso sta nella fascia dell'ufficio**, in mezzo, dove c'era il vuoto: la
  pianta e' larga e i nomi ci stanno per esteso. Tornando alla chat la striscia
  torna sotto la testata — e' sempre la stessa, si sposta.

## 0.26.0

- **Un ufficio solo, con dentro tutte le conversazioni.** Il "+" non apre piu' una
  seconda stanza: apre una conversazione qui dentro, e sotto la testata c'e' la
  striscia delle linguette per passare dall'una all'altra. Ogni linguetta ha il
  suo pallino — sta lavorando, ha finito, ti aspetta — cosi' sai cosa succede
  nelle altre mentre ne guardi una. Cliccando una persona nella stanza ci si va
  allo stesso modo, senza cambiare scheda. E l'ufficio torna tale anche dopo un
  reload della finestra, con dentro le conversazioni che teneva.

- **Quanto contesto hai consumato, sempre in vista.** Nella testata, accanto al
  nome: percentuale e token, col semaforo delle barre. Il numero c'era gia' ma
  stava nella colonna delle conversazioni, che nell'ufficio e' spenta per scelta:
  per sapere a che punto eri dovevi andartelo a cercare.

## 0.25.0

- **L'ufficio non si chiude piu' alle tue spalle.** Aprendo una conversazione
  nuova da dentro la stanza, la scheda che nasce e' anche lei nella stanza: prima
  ti ritrovavi in una scheda vuota e senza ufficio, e per scrivere a chiunque non
  fosse la prima conversazione toccava tornare alla chat normale. Lo stesso vale
  per il clic su una persona: la sua conversazione si apre in ufficio, non fuori.

- **Chi ti sta aspettando adesso si vede.** Una conversazione ferma su un
  permesso sta seduta identica a una che ha finito, e quella domanda poteva
  restare li' un'ora. Ora sopra la testa lampeggia un punto esclamativo e la
  targhetta sulla scrivania si accende; cliccando la persona esce il foglio con
  quello che ti sta chiedendo, e da li' si risponde — consenti o nega — senza
  passare dalla sua chat. Alle domande a scelta multipla si risponde di la',
  dove ci sono le scelte: il foglio ti ci porta.

- **Le conversazioni sotto la sesta esistevano ma non si potevano raggiungere.**
  Nella scheda a tutto schermo la colonna delle conversazioni era `display:
  block`, e l'elenco dentro cresceva oltre il fondo della colonna, che lo
  tagliava: niente barra di scorrimento e nessun modo di arrivarci. Adesso scorre,
  e la barra si prende il suo posto invece di comparire e sparire.

- **Le barre di contesto hanno una cornice**, e il cursore della barra di
  scorrimento un colore che si vede: era il grigio delle righine di separazione,
  ridotto a quattro pixel.

- **L'aggiornamento della CLI non si incaglia piu'** su quello che un `npm i -g`
  interrotto si lascia dietro: i suoi resti si spazzano via e l'installazione si
  riprova una volta sola.

## 0.24.0

- **THE OFFICE.** La fascia in cima dice solo dove sei e quanto contesto resta:
  chi c'è si vede nella stanza, ripeterlo per nome era dirlo due volte. Il "Chat"
  per uscire è passato nella testata, al posto del marchio.

- **Tre sgabelli in più, a capotavola.** Due ai lati corti del tavolo della sala
  riunioni, uno a quello del bar: sette posti oltre alle sei scrivanie, e li
  prendono i sub-agent quando le scrivanie finiscono.

- **In ufficio si lavora.** Alla scrivania si batte a macchina anche fra un turno
  e l'altro, e ci si alza ogni due minuti invece che ogni cinque secondi. Che
  Claude stia macinando *adesso* lo dicono l'anello verde, i puntini e lo schermo.

- **Una bacheca sola.** Anche quello che è fatto sta sul muro con il resto: la
  pila sul tavolo era un secondo posto dove andare a controllare le stesse cose.

- **Quello che scrivi mentre lavora cambia il piano.** Un messaggio in coda resta
  quindici secondi a portata di mano — si corregge, si ritira — e poi entra nel
  turno *in corso* invece di aspettarne la fine. Aspettare la fine voleva dire
  cambiare un piano quando non c'era più niente da cambiare.

- **Le foto e il filmato del negozio sono rifatti**, con THE OFFICE dentro. E il
  README è la metà: più immagini, meno righe.

## 0.23.0

- **L’ufficio è diventato un posto dove si lavora davvero.** La stanza non è più
  otto rettangoli con dentro dei cerchi: pavimento e muri di assito, sei scrivanie
  in due file, il bar col bancone e il tavolino, la sala riunioni, le piante negli
  angoli. I mobili sono ritagliati dal foglio di SeasonVale; quelli che una fattoria
  medievale non ha — il cestino della carta, la macchina del caffè, il lavandino —
  sono disegnati in CSS a colori pieni, perché un mobile che la scena dà per
  esistente e a guardarlo è un altro mobile è peggio che non averlo. La pianta, la
  griglia dei passi e il giro di chi si alza stanno in un file solo (`webview/room.js`)
  che si prendono sia l’ufficio sia la pagina di prova: due copie della stessa stanza
  si scollano al primo mobile spostato.

- **Ogni conversazione è un capo, e i suoi sub-agent vengono a lavorare.** I sub-agent
  che una conversazione apre entrano dalla porta, si siedono alla scrivania libera più
  vicina al loro capo — così il gruppetto resta un gruppetto — e riescono dalla porta
  quando hanno finito. Due schede aperte sono due capi, ognuno coi suoi: è la gerarchia
  vera, non una inventata per fare scena. Il legame era già sul filo e non lo sapeva
  nessuno, il quadro delle task viaggia sotto lo stesso id della card.

- **La bacheca, e i foglietti che se li porta chi lavora.** Al muro della sala riunioni
  una bacheca, sul tavolo la pila di quello che è fatto. Un foglietto è cinque pixel per
  quattro con la puntina: giallo da fare, rosso andato storto, verde archiviato, azzurro
  in mano a chi lo sta facendo. Non si spostano da soli — un sub-agent stacca il suo, se
  lo porta accanto al capo, e alla fine lo va a posare sull’archivio o lo riappende rosso.
  Il foglio è uno solo e sta dove sta la persona che lo porta, quindi la bacheca non può
  contare due volte lo stesso lavoro. Cliccandola esce il piano di ogni conversazione
  aperta, la stessa lista di passi della colonna del contesto.

- **Quattro tazze, e sono quelle.** Al bar la rastrelliera ne ha quattro. Chi va a
  prendersi un caffè ne prende una, la porta alla macchina, e torna alla scrivania dove
  la tazza resta a fumare accanto al monitor; al giro dopo se la riporta indietro e sei
  volte su dieci la ricarica e basta. Quando le tazze finiscono la rastrelliera è vuota
  davvero e chi arriva torna a mani vuote. Se una conversazione si chiude, la sua tazza
  rientra nel conto.

- **Le commissioni.** Annaffiare le piante, guardare in dispensa, leggere la bacheca,
  buttare la carta nel cestino. Una ogni venti secondi scarsi e nemmeno sempre: sono le
  cose che fanno sembrare abitato un ufficio proprio perché non succedono spesso. Solo
  quattro, e solo quelle che hanno il loro mobile in questa pianta — una commissione
  senza il suo mobile è una persona che mima.

- **Chi lavora per qualcuno gli tira le battute, e alle spalle ne dice altre.** Un
  impiegato fermo accanto al suo capo ogni tanto lo adula, e col numero vero dentro:
  «già otto cose fatte, capo» lo dice solo se il quadro delle task ne conta otto chiuse
  per quel capo lì. Se il capo è dall’altra parte della stanza — al bar, di solito — la
  battuta diventa un’altra: è l’unico modo in cui un ufficio dice che il capo non c’è.

- **Quello che succede si vede dall’altra parte della stanza.** Una busta parte dalla
  porta verso una scrivania quando comincia un turno e torna indietro quando finisce:
  uno schermo acceso dice com’è adesso, la busta dice il momento in cui è cambiato. Il
  monitor di chi lavora adesso scrive per davvero, con due righe che salgono e il cursore
  che lampeggia, e sotto la sedia c’è un alone che respira. Quando al contesto resta poco
  compare la scatoletta viola: una barra rossa fra sei barre non si vede.

- **Le persone nascono da un seme.** Non sono più tre caselle di un foglio uguali per
  tutti: le disegna `npc.js` dall’id della conversazione, quindi la stessa conversazione
  ritrova sempre la sua faccia anche fra una sessione e l’altra. Camicia e cravatta,
  cardigan, giacca, polo, occhiali, barba, cuffie da call center, badge, sei toni di pelle
  e otto pettinature. E tre andature invece di una posa sola — ferma, che digita, che
  cammina — consegnate come strisce di fotogrammi che fa girare il CSS con `steps()`:
  zero JavaScript per fotogramma, che con otto persone in una stanza vorrebbe dire otto
  timer.

- **Una fascia sola in cima.** Con l’ufficio aperto la scheda aveva due testate appaiate
  che si ripetevano. Adesso la fascia dell’ufficio è due gruppi — a sinistra dove sei e
  chi hai davanti, a destra i consumi e la via d’uscita — sullo stesso fondo dell’altra,
  e la testata della chat lascia cadere i tre bottoni che di là ci sono già.

- **Le foto di prova non vanno più dentro il pacchetto.** `dist/` è la cartella del build
  ma è anche dove finiscono gli screenshot che si fanno mentre si lavora: quattro PNG di
  lavoro viaggiavano dentro il `.vsix`.

## 0.22.2

- **Il bottone dell’ufficio non si vedeva a tutto schermo.** Stava sulla testata che
  disegna VS Code sopra i pannelli della barra laterale, e sopra una scheda quella
  testata non esiste: chi lavora a tutto schermo — cioè esattamente chi guarderebbe
  l’ufficio — non aveva modo di aprirlo se non dalla tavolozza dei comandi. Adesso
  nella scheda il bottone sta nella testata della chat, accanto a quello del contesto;
  nella barra laterale resta dov’era, che lì lo spazio per un’icona in più non c’è e la
  pillola dello stato ci rimetteva le parole.

## 0.22.1

- **L’ufficio non si trovava.** Stava solo nella testata del pannello del contesto, che
  e’ la meta’ di sotto della barra laterale: chi guarda la chat non lo vedeva mai. Adesso
  il bottone c’e’ anche sopra la chat, accanto a “apri come scheda”, e la scheda torna da
  sola dopo un riavvio della finestra anche se l’estensione non era ancora sveglia.

## 0.22.0

- **L'ufficio.** Un comando nuovo — *Claude Studio: The Office*, e il bottone in cima al
  pannello del contesto — apre una scheda a tutto schermo con la pianta di un ufficio
  visto dall'alto: moquette, finestre sul muro in fondo, reception, contabilita', la
  sala riunioni coi vetri, l'ufficio del capo, la cucina, la fotocopiatrice che
  lampeggia in fondo all'annesso. Dentro c'e' una persona per ogni conversazione
  aperta, seduta alla sua scrivania, con la targhetta davanti che dice il nome e quanto
  contesto le resta. Chi sta lavorando batte a macchina e ha il monitor acceso — che e'
  la cosa che si vede per prima da dall'altra parte della stanza; chi ha finito mentre
  guardavi altrove alza una spunta verde; chi e' ferma da un pezzo sbiadisce; quella
  dove sei ha il faretto sotto la sedia. Le nostre sono color creta e le schede
  dell'estensione ufficiale azzurre, come sulle card. Cliccare una persona porta alla
  sua conversazione, esattamente come cliccare la sua card; quando una conversazione si
  chiude la sua scrivania si libera, e la prossima che arriva ci si siede.
- **Via la striscia nel pannello laterale.** Era la stessa idea in trecento pixel di
  larghezza, ed era il difetto: un ufficio in trecento pixel e' una fila di sagome. Il
  pannello torna com'era — le card, i numeri, i passi — e l'ufficio ha una scheda tutta
  sua, che e' la misura in cui si guarda una stanza.

## 0.21.0

- **L'ufficio.** Sopra le card del contesto adesso c'e' una stanza, e dentro una
  persona per ogni conversazione aperta, con il pavimento che le scorre piano sotto i
  piedi. Chi sta lavorando batte a macchina e ha tre puntini sulla testa; chi ha finito
  mentre guardavi altrove alza una spunta verde; chi e' fermo da un pezzo sbiadisce.
  Quella dove sei ha il faretto sotto i piedi e il cartellino col nome sempre acceso,
  le altre lo dicono passandoci sopra. Le nostre sono color creta e le schede
  dell'estensione ufficiale azzurre — la stessa distinzione che fanno gia' l'icona e la
  pillola sulla card, detta senza parole. Cliccare una persona porta alla sua
  conversazione esattamente come cliccare la sua card, e quando una conversazione si
  chiude le altre camminano nel posto che ha lasciato invece di saltarci dentro. Le
  card non cambiano di una riga: i numeri sono da leggere, la stanza si guarda e basta,
  ed e' la risposta a "chi c'e' e chi sta lavorando" senza leggere niente. Sparisce da
  sola quando il pannello e' troppo basso per tenerla senza mangiarsi le card, e sta
  ferma se al sistema hai chiesto meno animazioni.

## 0.20.1

- **I messaggi in attesa vanno in alto a sinistra.** Stavano appoggiati sopra la barra
  di scrittura, cioe' fra le cose gia' dette e quella che stai scrivendo: due o tre in
  fila spingevano il campo verso il basso e si leggevano come pezzi del discorso, che
  e' l'unica cosa che non sono — non sono ancora successi. Adesso sono un riquadro suo
  in cima alla colonna, ancorato a sinistra e largo quanto gli basta, sopra il discorso
  e non dentro. Resta tutto il resto: la frase che dice quanti sono e quando partono,
  il numero d'ordine, la matita, la ×.

## 0.20.0

- **Via la mappa del turno.** La colonna di bande colorate lungo il bordo sinistro del
  discorso non c'e' piu': come si usava non convinceva, e una barra che sta li' sempre
  e si apre addosso alle carte quando ci passi accanto costa piu' attenzione di quanta
  ne facesse risparmiare. Restano lo scorrimento e la barra di sistema, che dicono la
  stessa cosa senza chiedere niente. Se ne vanno con lei anche Alt+Su e Alt+Giu, che
  saltavano da un gruppo di passi al successivo.

## 0.19.3

- **I passi finivano prima della barra sopra di loro.** La lista dentro la card si
  rimetteva la gutter che la card gia' le dava, e la barra di scorrimento si mangiava
  gli ultimi dieci pixel di ogni riga: i passi partivano dodici pixel piu' in dentro
  dei numeri del contesto e finivano venti prima. Adesso righe, barra dei passi e barra
  del contesto cominciano e finiscono sulle stesse due linee, con o senza scorrimento.

## 0.19.2

- **Partito e ritirato erano indistinguibili.** Un messaggio usciva dalla coda con la
  stessa animazione tutte e due le volte: che fosse stato preso in carico o che
  l'avessi buttato via, la riga scivolava via uguale. Guardando non c'era modo di
  sapere quale delle due — con la × li' accanto, che e' il posto peggiore in cui avere
  un dubbio del genere. Adesso il motore dice quale delle due e' successa, e chi parte
  lo dice: la riga diventa verde, si spunta, e i suoi bottoni spariscono subito, che
  da li' non si torna indietro. La frase in testa smette di contarlo nello stesso
  istante — se e' partito non e' piu' in attesa.

- **I passi non sono piu' incollati uno all'altro.** Un pixel di distacco fra righe
  che hanno tutte un fondo colorato non e' distacco: otto passi diventavano un blocco
  unico in cui bisognava cercare dove finiva uno e cominciava l'altro. Quattro pixel,
  un po' piu' di respiro dentro, e un letto appena accennato anche sotto i passi che
  devono ancora arrivare — senza, in un elenco misto le righe col fondo sembravano
  schede e quelle senza sembravano il vuoto in mezzo.

- **Uno in corso, non quattro.** Il piano lo riscrive il modello intero a ogni giro, e
  gliene sfugge facilmente piu' d'uno acceso insieme: quattro righe si accendevano
  tutte e la lista diventava un muro d'arancione in cui non si capiva piu' dove fosse
  arrivato. Tutta la grammatica del pannello dice "uno" — una riga accesa, una stima —
  quindi vale il primo e gli altri tornano a essere quello che sono, cioe' da fare. E
  l'orologio della stima parte solo su quello vero: uno degli scartati che lo prendesse
  adesso, quando poi tocca a lui davvero, ripartirebbe da mezz'ora fa.

## 0.19.1

- **Un messaggio in attesa si puo' correggere.** C'era la ×, che lo ritira, e da li'
  lo riscrivi da capo — ma riscriverlo lo manda in fondo, e con due in attesa
  correggere un refuso nel primo vorrebbe dire spedirlo dopo il secondo, che e'
  l'unica cosa che una coda deve garantire. Adesso c'e' la matita: il campo prende il
  posto della riga, Invio tiene, Esc lascia com'era, e il messaggio non si muove dal
  suo posto. Si clicca anche sul testo, che e' dove guardi.

  Solo le parole. Gli allegati non si toccano da li' e restano attaccati: il messaggio
  vero si porta dietro il codice selezionato e l'elenco dei percorsi, appesi in coda al
  testo, e riscrivere il testo e basta avrebbe staccato il PDF senza dire niente. La
  coda si ritrova per differenza e si riattacca alle parole nuove. Il controllo lo
  prova sul serio, con la CLI vera: un file con dentro una parola inventata, il
  messaggio modificato mentre e' in fila, e quella parola deve comparire nella
  risposta — se l'allegato si fosse staccato, non avrebbe modo di saperla.

## 0.19.0

- **La lista dei passi, e non piu' solo quello in corso.** La CLI non ha piu' uno
  strumento per scrivere una lista di cose da fare — TodoWrite non esiste, e quelle
  che oggi chiama task sono i sub-agent, che un turno normale non apre mai. Il
  pannello quindi aveva da disegnare una riga sola: *"Edit chat.css"*. Dice cosa sta
  succedendo adesso e nient'altro; quanti passi ci sono e a che punto siamo non
  aveva risposta da nessuna parte. Lo strumento mancante adesso ce lo mette
  l'estensione: ospita gia' un server MCP suo — quello del diff nativo e degli errori
  dell'editor — e ci ha aggiunto `plan`. Claude ci scrive il piano intero prima di
  cominciare e lo riscrive a ogni passo che parte o finisce, e la lista compare nella
  card della sua conversazione, con la spunta che si muove in tempo reale.

- **Quanto manca a *questo* passo.** "2 di 5 fatte" dice quanto manca alla lista, non
  al passo che sta correndo, e quella e' la domanda che ci si fa. Non e' una cosa che
  si sappia — nessuno sa quanto ci vuole a "sistemare i test" finche' non e'
  sistemato — quindi non e' una misura e non si presenta come tale: la tilde davanti
  al numero e' la differenza fra una misura e un'ipotesi. La stima e' il tempo che
  questo passo sta impiegando rispetto alla **mediana** di quelli gia' finiti nella
  stessa lista; la mediana e non la media, perche' in ogni elenco c'e' un `npm
  install` che e' durato dieci volte gli altri e con la media sposterebbe la stima di
  tutti. Si ferma al 95% e aspetta: un passo che segna 100% ed e' ancora li' ha detto
  una bugia, uno fermo al 95% ha detto "ci sta mettendo piu' degli altri", che e'
  vero. L'estensione manda due numeri crudi e l'orologio gira nella pagina, cosi' la
  barra cammina da sola senza far battere il filo una volta al secondo.

- **E quando il piano non c'e', i passi che ha fatto davvero.** Questa e' la parte
  onesta: il piano lo scrive Claude, e "lo scrive" e' una cosa che si spera. Provato
  dal vivo tre volte con la stessa istruzione — due volte l'ha scritto, una no. Un
  pannello che dipende da quella scelta e' vuoto un turno su tre, cioe' il difetto da
  cui si e' partiti. Adesso, senza piano, la card elenca gli ultimi sei passi del
  turno con l'ultimo che pulsa: `Read store.ts` · `Grep activeForm` · **`Edit
  chat.css`**. Non e' una previsione e non si atteggia a tale — niente totale, niente
  percentuale — ma non chiede niente a nessuno, quindi c'e' sempre.

- **Gli strumenti del ponte con l'editor hanno un nome che si legge.** Si annunciavano
  come `mcp__editor__open_files` in mezzo a `Read` e `Bash`, che sembra un errore di
  stampa. Il server e' uno solo, quindi il prefisso non distingueva niente.

- **L'argilla quando fa da testo.** Su fondo nero il pesca legge benissimo; su carta
  bianca sta a due a uno, cioe' non legge affatto. Adesso e' un token suo (`--accent`)
  che si scurisce sui temi chiari senza toccare fondi, bordi e gradienti, e il
  controllo di contrasto verifica il token invece dei venti posti che lo useranno.

## 0.18.0

- **La coda dei messaggi era tre cose che nessuno puo' indovinare.** Un riquadro
  tratteggiato, un orologio che gira, quello che avevi scritto su una riga troncata,
  e una ×. Niente diceva *perche'* stesse li', niente diceva *quando* sarebbe
  partito — un orologio dice "aspetta", non "parte a turno finito" — e con due in
  fila non si capiva quale dei due andasse prima. Adesso e' un posto, non una
  pastiglia: un riquadro con una frase in testa che dice cosa sta succedendo e
  quando smette (`2 in attesa — partono appena finisce questo turno`), e le righe si
  numerano da due in su.

- **Quello che alleghi a un messaggio in coda si vede.** Era il difetto piu' facile
  da pagare: attacchi una foto e un foglio di calcolo, il messaggio si mette in fila,
  e da quel momento e' una riga di testo senza nessun modo di ricordarti cosa si sta
  portando dietro. Ora la miniatura e le pastiglie stanno li' dentro — le stesse
  identiche che vedrai nel discorso quando sara' partito, cliccabili allo stesso
  modo per riaprire il file. Il testo si legge su due righe invece di una troncata,
  perche' un messaggio in attesa lo rileggi per decidere se tenerlo.

- **Ritirarlo non vuol dire perderlo.** La × toglieva il messaggio dalla coda e
  buttava via quello che avevi scritto. Adesso il testo torna nel campo di scrittura
  — a meno che nel frattempo tu non abbia cominciato a scrivere altro li' dentro, e
  allora quello che vale e' l'altro. La coda ha anche un tetto d'altezza: quattro
  messaggi con le foto spingevano la barra di scrittura fuori dalla finestra, e
  adesso scorre invece di schiacciare la cosa che serve per svuotarla.

## 0.17.1

- **La mappa del turno era ancora un codice a barre, e l'idea sbagliata era la
  stessa di prima: il passo non e' l'unita'.** La 0.17.0 raggruppava i passi *dello
  stesso tipo consecutivi*, e sulla carta bastava. Su un turno vero no: un turno
  alterna — testo, tool, testo, tool — quindi non si fondeva quasi niente e a
  ottanta passi la colonna tornava ad essere confetti. E sotto tutte e due le
  versioni la posizione di una tacca voleva dire "quanti passi sono venuti prima di
  me", che non ha niente a che vedere con dove quel passo sta davvero in quello che
  stai scorrendo: un recap di quaranta righe era una tacca, e quaranta letture da
  una riga erano quaranta. La mappa e la barra di scorrimento accanto non erano
  d'accordo su dove fosse niente.

  Adesso non e' un elenco di passi disegnato sul bordo, e' un **righello del
  documento**: ogni tacca sta dove sta davvero la sua carta ed e' alta quanto e'
  alta davvero, misurate sulla stessa altezza che usa la barra di scorrimento. Da
  li' vengono due cose da sole. Le parti tranquille — leggere, ragionare, scrivere
  una risposta — si toccano e si leggono come un nastro solo, senza nessuna logica
  di raggruppamento; e quello a cui torneresti (un tuo messaggio, un file scritto,
  un comando, una domanda, un guasto) e' disegnato piu' spesso e esce dal nastro,
  esattamente all'altezza a cui scorreresti. Un riquadro segna la fetta che hai
  davanti, cosi' la colonna si legge per quello che e'. Il pannello che si apre col
  puntatore sopra — icona, nome, conteggio — resta com'era, perche' quella meta'
  funzionava.

  C'e' anche `npm run map-shot`: recita un turno da ottanta passi e ne salva lo
  scatto, stretto e largo, chiuso e aperto. I controlli girano su una quindicina di
  passi, ed e' con quindici passi che questa colonna e' sembrata a posto due volte
  di fila.

## 0.17.0

- **La mappa del turno dice a parole quello che diceva a colori.** Era una tacca per
  passo lungo il bordo, colorata per tipo: grigio, arancione, blu e rosso senza una
  legenda da nessuna parte, cioe' un codice che nessuno ti ha mai insegnato e che si
  impara a ignorare. E una tacca per passo non reggeva un turno vero: col minimo di
  tre pixel e due di distacco, oltre i centoquaranta passi la colonna era piena e
  tutto il resto veniva tagliato via — la mappa perdeva esattamente il pezzo che
  stavi guardando. Adesso l'unita' non e' il passo, e' il **gruppo**: le letture di
  fila sono una banda sola, alta quanti passi tiene. Quindici bande invece di
  duecento tacche, e le differenze d'altezza sono la forma. Col puntatore sopra (o
  entrandoci col Tab) la colonna si apre in un elenco che dice le stesse cose
  scritte: icona, nome, quanti — "Letto ×12", "Eseguito git status", "Andato storto
  out.txt". Il colore smette di essere qualcosa da decifrare, perche' la legenda e'
  la cosa stessa. `Alt+↑` e `Alt+↓` saltano da un gruppo all'altro senza mouse.

- **Il tema chiaro non e' piu' un tema al buio.** Il pannello e' nato su fondo scuro,
  dove "massimo contrasto" vuol dire bianco: testo bianco, bordi bianchi al 14%,
  hover bianchi al 4%. Su un tema chiaro ognuna di quelle e' della tinta della carta
  — cioe' non c'e': i bordi sparivano, le etichette sparivano, la barra della
  modalita' diventava una pastiglia vuota. Il neutro adesso e' un token solo
  (`--ink`), e un tema chiaro e' quattro righe che lo ribaltano invece di un secondo
  foglio di stile da tenere al passo. Verde, giallo e rosso hanno il loro valore
  chiaro: un `#e3b341` che su nero legge come un avviso, su bianco e' una
  scarabocchiata di evidenziatore.

- **La richiesta di permesso prende la tastiera.** Era una carta che compariva e
  basta: per rispondere senza mouse dovevi tabulare tutta la conversazione, e uno
  screen reader la incontrava come un paragrafo qualsiasi che scorreva via mentre il
  turno restava fermo per motivi che nessuno aveva annunciato. Ora si annuncia
  (`alertdialog`) e il fuoco ci va sopra — ma **non mentre stai scrivendo**: rubare
  il cursore a meta' frase e' come si finisce a scrivere mezzo messaggio dentro un
  bottone. Risposta data, il fuoco torna alla barra di scrittura invece di restare
  parcheggiato su un bottone spento. E c'e' una riga sola, invisibile, che dice a voce
  quello che dice la pastiglia in testata — non il discorso intero, che vorrebbe dire
  leggere ad alta voce ogni singolo token in arrivo.

- **Quello che avevi scritto e' ancora li'.** Mezzo paragrafo battuto, poi un
  "Reload Window", un cambio di scheda, un cambio di tema — e la bozza spariva. Ora
  sta nella stessa memoria che gia' si ricorda quale conversazione e' in questa
  scheda, ed e' l'unica che sopravvive a un ricaricamento.

- **Il resto di un diff lungo si apre.** La carta si ferma a sessanta righe, che e'
  giusto — mille righe versate nel discorso ti fanno perdere il messaggio sopra — ma
  "+840 righe" era un punto fermo con niente dietro: la coda di una modifica che ti
  stavano chiedendo di approvare non si poteva proprio leggere. Adesso e' un bottone.

- **La freccia per tornare indietro sta accanto al messaggio.** I checkpoint — com'era
  ogni file un attimo prima che Claude lo toccasse — c'erano da sempre, ma l'unica
  porta era `/rewind` e un elenco a scelta rapida in cui riconoscere il proprio
  messaggio da settanta caratteri. Il punto pero' e' esattamente li', accanto al
  messaggio che l'ha aperto, ed e' li' che lo cerchi guardando. Cosa rimettere a posto
  — codice, conversazione o tutti e due — lo chiede ancora l'estensione: riscrivere
  dei file e' roba che si conferma. E ogni punto adesso ha un id suo invece della sua
  posizione nell'elenco: tornare indietro butta via i punti successivi, i messaggi
  dopo ne aprono di nuovi, e con le posizioni la freccia di un messaggio del ramo
  abbandonato avrebbe rimesso a posto i file di qualcun altro.

- **`@` trova anche i simboli.** Cercava solo fra i percorsi, quindi allegare la
  funzione che stai guardando voleva dire ricordarsi in quale file vive — e se te lo
  ricordassi non la staresti cercando. I simboli VS Code li ha gia' indicizzati: sono
  quelli di `Ctrl+T`, li calcola il language server del progetto, e chiederli non
  costa niente. `@needsThinking` adesso trova `needsThinking — function —
  src/engine/protocol.ts:60`. Nel messaggio entra sempre il percorso, che e' l'unica
  cosa che `@` sa espandere: il simbolo e' come l'hai trovato, non cosa gli mandi.


## 0.16.0

- **Il pannello delle task era agganciato a tre strumenti che non esistono piu'.**
  Ascoltava `TodoWrite`, `TaskCreate` e `TaskUpdate`. La CLI di oggi non ne ha
  nessuno dei tre: chiedendoglieli, il modello risponde per iscritto che non li ha —
  provato, non dedotto. Per questo la card diceva "sto capendo cosa fare" per
  sessioni intere: non c'era niente da ascoltare. Quelle che la CLI chiama task
  adesso sono i sub-agent, e non passano da nessuna chiamata a un tool: li annuncia
  lei con dei messaggi di sistema suoi (`task_started`, `task_progress`,
  `task_updated`), che e' la sorgente che usa il suo pannello e che qui non ascoltava
  nessuno. Ora si ascolta quella. I due dialetti vecchi restano per chi gira una CLI
  di prima.

- **La card dice sempre cosa sta facendo.** Le task esistono solo quando apre un
  sub-agent, e un turno normale — legge, modifica, lancia i test — non ne apre
  nessuno: anche riparato il pannello, la card sarebbe rimasta muta quasi sempre.
  Adesso quando non c'e' una lista c'e' il passo in corso, per nome — `Read
  tax.ts`, `Bash npm test` — con un pallino che pulsa. E' la sola domanda che si fa
  guardando quella card, e per la prima volta ha una risposta.

- **Fallita non e' fatta.** Un sub-agent che non arriva in fondo aveva la stessa
  spunta verde di uno riuscito. Adesso ha il suo colore e il suo segno.

- **Un turno si legge a colpo d'occhio.** Sette carte identiche alte 64 pixel per
  dire "ha letto due file e ne ha scritto uno": una `Read` che non ha cambiato
  niente occupava esattamente lo spazio di un `Edit` che ti ha riscritto un modulo, e
  trovare i due passi che contano voleva dire leggerli tutti e quaranta. I passi che
  non lasciano niente dietro (letture, ricerche, sguardi in rete) ora sono una riga
  alta un terzo, e quelli di fila si stringono in un blocco solo. I nomi dei file
  restano tutti — "Read ×4" sarebbe stato piu' corto e avrebbe buttato via proprio
  la cosa che si cerca. Chi scrive tiene la sua carta piena, e una lettura andata
  storta se la riprende all'istante.

- **La mappa del turno.** Una tacca per passo lungo il bordo sinistro, colorata per
  tipo: letture grigie, scritture arancioni, comandi blu, errori rossi, permessi
  gialli. Si vede la forma di una risposta lunga senza scorrerla — "ha letto per due
  minuti, poi ha scritto tre file, poi si e' impantanato su un comando rosso" — e un
  click ti porta a quel passo. Sta nella gutter che la colonna aveva gia': non ha
  tolto un pixel a niente.

- **Quello che scrivi mentre lavora si vede che sta aspettando.** Il motore li
  metteva in fila da sempre, ma la chat li disegnava come gia' spediti: non capivi che
  aspettavano, non li potevi ritirare, e due erano indistinguibili da due partiti. Ora
  stanno sopra la barra di scrittura, con la ×. E la fila e' davvero nostra: l'SDK
  tirava il messaggio successivo nello stesso istante in cui lo scrivevi, quindi a
  fare la coda era la CLI e la pastiglia sarebbe durata mezzo secondo. Adesso il
  prossimo parte a turno finito, non prima.

- **L'editor segue Claude.** Ogni file che tocca si apre di fianco, scorre alle righe
  appena scritte e le illumina per un paio di secondi. Il fuoco non si sposta mai:
  continui a scrivere nella chat mentre il codice si muove nell'editor, che e' l'unico
  motivo per cui questa cosa puo' stare accesa di serie. Si spegne dalle impostazioni.

- **Gli errori che introduce se li sistema da solo.** A fine turno l'estensione
  guarda le sottolineature rosse che l'editor ha gia' calcolato — TypeScript, il
  linter, quello che c'e' — sui **soli file che quel turno ha toccato, e solo quelle
  che prima non c'erano. Se ce ne sono, il turno riparte da solo per chiuderle, con
  una card che lo dice: un turno che riparte in silenzio sarebbe la cosa piu'
  inquietante che un pannello possa fare. Il guinzaglio e' la meta' importante della
  funzione: due giri al massimo, mai sopra un turno che hai fermato tu, mai davanti a
  un messaggio che hai gia' scritto, mai su errori che non sono nati adesso. Finiti i
  tentativi si ferma e ti dice quanti ne restano, invece di riprovare la stessa
  correzione a spese tue. C'e' un controllo apposta che prova tutte queste regole
  contro la CLI vera (`npm run autofix-check`), ed e' in `npm run verify`.

- **L'anteprima e la chiusura dei turni** sono quelle della 0.15.6, che non e' mai
  stata pubblicata: sono qui dentro.

## 0.15.6

- **Ogni allegato si guarda prima di mandarlo, non solo le immagini.** Una foto aveva
  la sua miniatura da cliccare; tutto il resto era un nome e un peso, quindi l'unica
  domanda che ti fai davvero — "e' questo il contratto giusto?" — si risolveva
  mandandolo e sperando. Ora la pastiglia si apre: un'immagine si vede grande, un file
  di testo (un log, un .csv, un .env, del codice — qualunque cosa non abbia un byte
  zero in testa) si legge li' dentro col suo nome sopra, e un PDF, un foglio di
  calcolo o un video li apre il programma che sul computer li apre gia', che e' un
  lettore migliore di qualunque cosa una webview abbia il permesso di disegnare. Vale
  anche per gli allegati dei messaggi gia' spediti: tre messaggi dopo il file si
  riapre da li'.

- **Esc chiude l'anteprima e basta.** Chiudeva l'anteprima *e* fermava il turno: la
  scorciatoia di pagina era registrata per prima, quindi leggeva il tasto prima di
  tutti e lo prendeva per "ferma tutto". Uscivi da un'occhiata a un file e ammazzavi
  il lavoro che stavi guardando. Adesso l'anteprima intercetta Esc in cattura, prima
  di chiunque altro; con niente di aperto Esc ferma il turno come sempre.

- **La chiusura di un turno e' un riassunto, non un tema.** Il muro di testo alla fine
  — il codice ricapitolato file per file, il resoconto del ragionamento, e in fondo,
  se c'era, la riga che volevi — arrivava perche' nessuno aveva mai detto il
  contrario. Ora le istruzioni di sistema lo dicono: al massimo cinque righe, cosa e'
  cambiato e cosa manca, niente altro. Le risposte lunghe che chiedi apposta (una
  spiegazione, un piano, una revisione) restano lunghe: la regola vale solo per la
  chiusura.

- **I passi non si perdono piu' per strada.** Una task creata e avviata dentro lo
  stesso messaggio — cioe' ogni volta che Claude sa gia' da dove comincia — restava
  disegnata come "da fare": il numero glielo dava la risposta del tool, che arriva
  dopo, e la TaskUpdate che nel frattempo la nominava non trovava nessuno e spariva
  senza dire niente. Adesso il numero se lo prende alla nascita, contando, e la
  risposta del tool semmai lo corregge. E quando Claude chiede l'elenco (TaskList) —
  l'unico momento in cui la CLI dice tutte le task insieme — quello che risponde
  vince: se il pannello si era sfasato per qualsiasi altro motivo, li' torna a posto.

- **Fatto e in corso si vedono da lontano.** Le task finite hanno la riga sopra le
  parole piu' marcata e un letto verde appena accennato, cosi' in una colonna stretta
  si contano con un'occhiata invece di leggerle una per una; quella al lavoro ha una
  barra sul bordo sinistro, che e' la sola cosa che sopravvive quando la lista e' piu'
  lunga del pannello.

## 0.15.5

- **Le tre manopole le giri tu.** Modello, impegno e ragionamento avevano tutti e tre
  un "automatico" che non decideva niente. Sull'impegno voleva dire non dire niente
  al motore, e la CLI resta al livello fisso che ha: un livello chiamato "auto", nel
  motore, non esiste proprio. Sul ragionamento voleva dire la stessa identica cosa di
  "acceso", perche' a una CLI che non sente niente il ragionamento lo accende lei.
  Erano due bottoni per la stessa cosa, tutti e due scritti come se passassero la
  scelta a qualcun altro. Adesso ci sono solo scelte vere, e sono tue.

- **Alzando l'impegno, il ragionamento si accende da solo.** Da "molto accurato" in
  su il motore si rifiuta di lavorare col ragionamento spento — e quel rifiuto
  arrivava addosso a te, come turno fallito, al messaggio dopo aver toccato la
  manopola sbagliata. Ora scegliendo quel livello il ragionamento si accende **nel
  pannello, dove lo vedi**, e finche' resti lassu' il "No" e' fuori portata, con
  scritto sotto chi l'ha acceso. Nessuna correzione fatta di nascosto un attimo prima
  di partire: quello che leggi e' quello che parte.

- **La riga di fine turno dice quale modello ha risposto.** Nel colore del suo, lo
  stesso della sua carta, con accanto l'impegno di quel turno. C'era gia' tutto per
  saperlo e non veniva detto: aprivi il pannello per ricordarti con che cosa stavi
  parlando.

- **I conti del turno erano sbagliati, e adesso ci sono.** Il costo che arrivava a
  fine turno e' il totale della *sessione*, non del turno — la chat lo sommava a ogni
  giro, contando il primo turno tante volte quanti ne erano passati. Ora si tiene il
  totale per quello che e' e si misura a parte quanto e' costato davvero quel turno,
  sub-agent compresi, insieme a quanto contesto e' stato riletto dalla cache e quanto
  riscritto da zero: e' l'unico modo per vedere quando una scelta manda all'aria il
  lavoro gia' pagato.

## 0.15.3

- **The CLI gets updated the way you installed it.** Only an npm installation was
  kept up to date; installed with the native installer it was left alone, on the
  assumption it would see to itself. Now it is `claude update` that gets called
  there — its own command for this, which knows where it put itself and doesn't need
  npm, which on those machines may not be installed at all. Claude Code is what
  brings the new models and the fixes: falling behind on it is the one thing this
  extension must not let happen.
- **An update that fails now says so.** It went into a log nobody opens, so the only
  visible outcome was staying a version behind, quietly, forever.

## 0.15.2

- **Updating the extension is VS Code's job.** Every build carried inside it the path
  of the folder it was compiled in, and on startup it went looking there to rebuild
  itself — a path that on anybody else's computer leads nowhere, and on a second
  computer of your own leads to the wrong place. Now there is nothing to look for:
  installed from the Marketplace the extension is updated by VS Code, as it should be.
  Whoever works on the source says so in **Claude Studio: Update Source Path**, and
  only that folder gets rebuilt — `~/claude-studio` holds on every machine you have.
  The CLI keeps being updated as before: it's the one that brings the new models.

## 0.15.1

- **The update works on the other machine too.** A build carries inside it the path of
  the folder it came out of, and that path only exists on the machine that made it: on
  the second one the extension looked for its own source, did not find it, and quietly
  stopped updating itself — whatever folder you had open. Now, when that path leads
  nowhere, it looks for the source under your home folder, which is where it is.

## 0.15.0

- **Opening Studio opens something new.** It used to read the last conversation of the
  project back off the disk the moment the extension woke up, so every session you
  "started" was already full of one you had not asked for — and the shortcut, the
  command and the icon all landed you back in yesterday. Now they open a new
  conversation, every time. Nothing is lost: the old ones are all in the context bar,
  a click away. Reloading the window is the one case that still restores, because there
  you are not opening a conversation, you are finding the one you were already in — and
  each tab comes back on its own, which is what that has always meant.

- **Clicking the Claude Studio icon with a session already open no longer flickers.**
  It brought the tab forward and closed the sidebar in the same breath, and from the
  outside that was a conversation opening and shutting again for no reason. Now the
  click does nothing, which is what there was to do.

- **Clicking a card opens that conversation in a tab.** It used to load it into the
  sidebar chat, or into the main tab on top of whatever you were reading — in one case
  you could not see it, in the other you lost the one you had. A conversation you open
  is a tab. If it already has one, that tab comes forward instead: one face per
  conversation, never two.

- **A long list of steps no longer pushes the other cards out of the panel.** With two
  or three conversations working at once the steps are the part that grows, and to
  reach the third card you had to scroll past dozens of lines you were not looking for.
  Each list keeps its own height and scrolls inside itself; the step being worked on
  still brings itself into view.

- **The task list is tested against the real CLI, and now the test can fail.** The
  offline check wrote its transcripts under `/var` and the SDK looked under
  `/private/var` — the same folder by two names, on every Mac — so it found nothing and
  reported the panel broken when it was fine. The live check asked Claude to "write
  yourself a list", which it did, in prose, in the message: a passing thought and an
  empty panel. It now names `TaskCreate` and `TaskUpdate`, and what it proves is the
  wire.

## 0.14.1

- **Each conversation's steps now live inside its own card.** With three tabs open the
  list was a mess, and the reason was on the wire: the lists were already kept apart,
  one per conversation, but only one of them was sent out and it travelled with no name
  on it. The panel drew whoever had moved last — so while you were reading one
  conversation's steps another one moved and swapped them under your eyes, with nothing
  saying it had happened. Now they all travel, each under the id of the conversation
  that wrote it, and the panel puts each list inside that conversation's card. "Whose
  steps are these" is not a question any more: they sit under the name of whoever wrote
  them down. A conversation with no steps stays a card and nothing else. The STEPS
  heading goes too — it was there to say what that box at the bottom of the column was,
  and inside a card that already carries its own name it would be the same word
  repeated once per conversation.

- **The account percentages follow the turn, instead of a clock.** They said "updated
  6m ago" and they were telling the truth: the panel was serving numbers from a
  quarter of an hour ago. Not because the timer was slow — because every "ask now"
  (panel opened, panel back in sight, session born) went straight out to an endpoint
  that is rate limited, and a handful of them in a row earned a 429, whose price was
  ten minutes of silence. One unlucky burst froze the numbers for the rest of the
  coffee. Now there is a floor of ten seconds between two calls that nothing skips,
  the 429 costs a minute (then two, then four, up to ten, and it forgets as soon as an
  answer comes back), and above all the numbers are asked for while a turn is running
  — which is the only moment they move. You watch them climb as you spend, and they
  settle the second Claude stops. Idle, when nothing can change, it goes back to
  asking twice a minute.

- **The engine now asks for Claude Code's instructions by name.** Not asking did not
  mean "use the default": the SDK, with that line missing, sends the CLI an *empty*
  system prompt — it explicitly says "you have no instructions". That today's CLI
  shrugs and behaves like Claude Code anyway is a detail of how it happens to be
  written, not a promise; a custom system prompt is honoured to the letter, so the
  empty one was living on clemency alone. The day it were taken at face value this
  panel would be talking to a model with the tools of Claude Code and none of its
  trade, without a line changing here. It is asked for properly now. The prompt rides
  at the head of the request, inside the prompt cache: paid for once a session, reread
  for a fraction after that.

- **Nothing the panel says is written in grey any more — anywhere.** tokens.css has
  said it from the first line since 0.0.6: text is full white, hierarchy comes from
  size and weight. Forty-nine rules across the chat and the context panel were quietly
  ignoring it, each carrying an `opacity` between 0.5 and 0.95 on plain words — the
  language beside a code block, the file names in a recap, "8 steps · 18k context", the
  size of an attachment, the description under every command in the menu, the timestamp
  in the history list, the numbers on a conversation card. On its own each looked like
  a tasteful half-tone. Together they meant most of what this thing says was grey on
  near-black, which you decipher rather than read. Hierarchy is still there — it is
  made of size, weight, spacing and the boxes things sit in, which is what those were
  supposed to be doing all along. Three things still sit back, because being dimmed is
  what they *mean*: disabled controls, the placeholder in an empty field (raised, but
  not to full, or it reads as text you already typed) and decoration that is not a
  word.

- **The STEPS section was reading a tool the CLI no longer has.** It listened for
  `TodoWrite` — one call carrying the whole list — and Claude Code stopped writing its
  steps that way: it now creates them one at a time with `TaskCreate` and moves them
  with `TaskUpdate`, and the number a task goes under ("#2") is not even in the call
  that creates it, it comes back in the tool's answer. So the section sat on "Working
  out what to do…" for entire sessions while the list existed the whole time, three
  feet away. Both dialects are now understood, and the list is built here as the calls
  arrive rather than waiting for one that never comes. Steps written the new way also
  survive the next message, because the CLI keeps them across a whole conversation and
  what you asked for two messages ago and has not been done yet is exactly what this
  section is for. Steps a sub-agent writes for itself stay out of it.

- **Nothing in that section is grey any more.** The house rule is written at the top of
  tokens.css — text is full white, hierarchy comes from size and weight — and this was
  breaking it in five places at once: the waiting line, the "2 to go", the state word
  and every row that was not the one in progress, all between 50% and 70%. On the
  sidebar's background that is the difference between reading a sentence and guessing
  it. The order still reads: the step being worked on has weight, a tinted bed and a
  beating icon; the finished ones have a green check and a rule through the words.
  The panel's own test now fails if any of it goes back to grey.

- **"Developer: Reload Window" no longer costs you every conversation but one.** The
  extension host dies at every reload and the conversations die with it; the
  transcripts stay on disk, so all that has to survive is knowing *which* transcript
  belonged to *which* tab. Nothing did. The deserializer threw away every tab after
  the first — `panel.dispose()`, written when there was one chat and one tab — so a
  window with four conversations came back with one, and reloading became something
  you learnt not to do. Each tab now puts its conversation id aside in its own
  webview state, the only memory that survives a reload still attached to the single
  tab, and comes back on it.

- **And the tab that came back first stopped being handed somebody else's
  conversation.** VS Code wakes a tab when it needs to draw it, so the one you were
  looking at returns first and the rest follow when you click them. Meanwhile the
  project kept a note of its own — the last conversation of the window, there for the
  sidebar chat, which has no tab to be woken from — and that note was read at startup,
  before any tab had spoken. It won by being first: whichever tab came back first was
  filled with the note's conversation instead of its own, and with three tabs open you
  got the same conversation twice and lost one. A tab now speaks for itself, including
  to say it had nothing open, and the note only talks when no tab does.

- **The steps Claude is working through now sit under the last card.** They had a
  panel of their own in the sidebar, which was a third box to open in order to read
  something about a conversation whose card you already had in front of you — and
  that panel could never say *which* conversation it was showing. They are now a
  section of the account panel, below the cards, in the same scroll: ticked-off steps
  strike themselves through, the one in progress pulses, and the section disappears
  entirely when there is nothing to tick, rather than sitting there saying "no tasks
  yet" for most of the day. The full-screen tab draws them in its column too.

- **Tasks in a tab opened with "+" were never recorded at all.** Only the primary
  chat was allowed to fill the list, and every conversation started from "+" — which
  is the normal way to start one — wrote its steps into nothing. The panel stayed
  empty for the whole life of that tab. Each conversation now keeps its own list and
  the panel shows the one you are looking at, so switching tab switches the steps.

- **A card you are done with can be closed.** There was no way to say so: a card left
  only when its conversation died of its own accord, so closing the primary tab left
  its card in the list saying "here" about a conversation that was nowhere, and a CLI
  session abandoned half-way could not be got rid of at all. Every card now has a ×.
  On a tab from "+" it closes the tab; on the sidebar chat it clears the conversation,
  card included; on somebody else's session it removes the announcement it left in
  ~/.claude/sessions. Closing the last face of a conversation also takes its card
  down on its own, and reopening the tab brings it back.

- **The mark carries more ink.** In the extensions list VS Code draws the icon at
  24px, where a stroke of 15.36/512 is two thirds of a pixel and antialiasing eats
  most of it: beside Claude Code — a solid disc that inks every pixel of its box —
  the starburst read as the smaller product although both filled the same square.
  The rays are drawn 45% thicker for the store tile, which is as much weight as the
  drawing can carry before the 24 of them close up into a blob.

- **Four checks that had been failing for months.** The panel's own test suite claimed
  a session belonged to a process born a minute ago while lending it the pid of a node
  started three seconds earlier; the guard against recycled pids did exactly its job,
  declared the file stale and threw it away, and the assertions further down found no
  cards. It failed depending on how long PowerShell took to answer, which is not a
  test. The fixtures now say when their processes really started, and the
  match-by-position case — which had been quietly skipping itself — runs.

## 0.12.0

- **Two thousand things worth knowing.** The new-session screen used to draw one of
  ten tips, all of them about this panel — useful once, then wallpaper. There are now
  2030, in fifty subjects: what the tilt of Uranus does to its poles, why honey found
  in a tomb was still edible, what Rembrandt lost when the Night Watch was trimmed to
  fit a wall. Both languages, written rather than translated. They are drawn from a
  shuffled bag kept between sessions, so you get a new one every time until you have
  seen them all — not a coin flip that shows you the same line twice in an evening.
  The library is picked from in the extension and only the chosen line is sent to the
  panel, so half a megabyte of facts never has to be parsed to read one sentence.

- **/clear and /rewind are in the menu again.** They had never actually been missing
  from the data: the menu cut the list at forty entries, and the built-in commands
  were added after the ones the CLI reports. Install enough skills and the two you
  reach for most fell off the end, present and invisible. The cap is gone — the list
  has a search box and scrolls — and the menu is now in two sections, Claude's own
  commands first and the project's skills below, because they come from different
  places and you go looking for them for different reasons. A command that wants an
  argument shows it, and searching an alias finds the command it belongs to.

- **The mark is the size of its neighbours.** On the Marketplace shelf Claude Studio
  sat visibly smaller than Claude Code next to it. Two paddings were stacked: the rays
  reach 481 of the 512 they are drawn in, and the tile then shrank that to 78%, so the
  mark filled 73% of a square that a circle icon fills entirely. It is now measured
  from the rays themselves and drawn edge to edge. Same file the editor tab uses, so
  the tab grew with it.

- **The account numbers are true the moment you look.** Opening the context panel
  scheduled a redraw that a sixty-second cache then discarded, so what you saw first
  was whatever was left over — and that cache outlives a restart, so it could be hours
  old with nothing saying so. Opening the panel, bringing it back to the front and
  starting a conversation now ask outright. One request at a time and the ten-minute
  cooldown after a refusal both still hold. When the figures cannot be vouched for
  they say how old they are, which is what matters when an account is shared between
  machines and people.

- **The step being worked on stops hiding.** The task panel was told which row was
  active and never used it: a dozen tasks in a sidebar that narrow is taller than the
  panel, so the one row you wanted was the one off screen. It follows the work now,
  and only when the work moves, so it never fights the wheel. Beside "3 of 7 done" it
  also says "4 to go" — the subtraction was yours to do, and it should not have been.

- **The recap says what it did, not just what it cost.** It listed time, steps and
  context: a receipt. Now the result, the number of files changed and the time come
  first, the filenames follow as buttons that open them, and steps and context drop to
  a quiet last line. After ten minutes away the question is what moved, and the answer
  was scattered across a dozen collapsed cards.

## 0.11.1

- The updater pulled in a newer agent SDK, and the lockfile went with it.

## 0.11.0

- **The steps Claude is working through, in the sidebar.** A third panel that holds
  the task list and ticks it off as the work happens, instead of leaving it folded
  inside a card in the middle of the thread. A new prompt clears it, so you are never
  reading the previous turn's plan next to the current question.
- **A PDF you attached no longer vanishes when you press Enter.** The attachment was
  being cleared before it had been read.
- **The five pills are back, and the new tab types itself in.**
- **The mark is pink and azure**, and it has no background to sit on.
- The screenshots were being taken of a screen that had not finished drawing.

## 0.10.0

- **The new tab shows the commands.** The empty screen used to explain the
  product to somebody who had already installed it, and teach five shortcuts.
  Now it lists the commands you can actually run: click one and it lands in the
  composer, ready to send.
- **The mark is ours.** The starburst from the logo sheet, redrawn as a vector so
  it holds at any size — 22 rays around a four-point star. It's on the editor
  tab, in the activity bar and on the new-tab screen.
- **The paperclip got warmer.** A white ring and an orange clip; on hover the
  orange floods the button and it lifts on a soft glow. It used to tilt, which
  read as the clip coming loose.
- **Reloading the window keeps the conversation.** "Developer: Reload Window"
  restarts the extension host and the chat went with it, even though the
  transcript was on disk the whole time — what was missing was remembering which
  one. The last conversation of the project is replayed on startup, so you come
  back to your work instead of an empty screen.
- **Picking a setting slides.** Same movement as the mode control up top. The
  row rebuilt every button on each repaint, so the slider reappeared already
  under the new choice and the move happened in the dark.
- **Publishing works from a Mac.** The release script only knew where to find a
  browser on Windows.

## 0.9.0

- **The shortcuts work on a Mac.** They never had: Option is a compose key over
  there, so Option+N doesn't report "n" — it reports "˜", the dead key for a
  tilde. Option+M reports "µ", Option+C reports "ç". The chat was reading the
  character instead of the key, so on macOS every single one of these did
  nothing. It now reads the key you physically pressed, which says the same
  thing on a Mac, on a PC, and on a French keyboard. New session, mode,
  conversations, settings, context, close tab — all of them answer now.
- **And they're written the way your keyboard writes them.** Every label that
  names a shortcut used to say "Alt+N" to everybody, which is the wrong name for
  that key on half the machines reading it. The tooltips, the hints on the empty
  screen and the "open a new one" in the full-context error now say `Alt+N` on
  Windows and Linux and `⌥N` on a Mac. Same shortcuts, same interface, same
  everywhere — only the name of the modifier changes.
- **The shop window shows the models you actually have.** The screenshots and the
  film were still full of last year's names. They now show Opus 5, Fable 5,
  Sonnet 5 and Haiku 4.5, each with its own colour and its own effect.
- **The attachments say what they mean.** The paperclip's tooltip, the text on
  the empty screen, the README and the marketplace description now spell out what
  can go into a message — PDF, Word, Excel, PowerPoint, CSV, JSON, zip, video,
  audio, logs, source code, images — instead of leaving "any kind" to be taken on
  trust. The picture and the film show six of them at once, and not one is an
  image.
- One shop only: the VS Code Marketplace. Open VSX and the rest are gone from the
  release script, the package and the login setup.

## 0.8.0

- **Attach any file at all — this is the big one.** There's a paperclip in the
  box you type in, and behind it VS Code's own picker with no filter on it
  whatsoever: a PDF, a spreadsheet, a log, a zip, a video, a font. You can drop
  them on the message too — from the explorer beside you, or from a browser
  window. Images travel as images, the way a pasted screenshot always has;
  everything else travels as a path Claude opens with its own tools, which is
  both the only thing that works for every format and the only thing that
  doesn't put a forty-megabyte file through the chat. Each attachment is a chip
  with the icon for its kind, its name and its size — because "18.0 MB" is worth
  reading before you send it.
- **You can see which conversation finished.** With three open, the chime said
  *something* was ready and left you to work out which: you went through the tabs
  one at a time. Now the one that finished says so — a dot in front of its name on
  the tab, a green *done* on its card in the context panel — and it goes out the
  moment you look at that conversation. If you were already looking at it when it
  finished, nothing lights up: you watched it happen. The number on the activity
  bar icon is now how many are waiting, not a permanent 1.
- **Every switch in the settings answers back.** The three checkboxes are real
  switches now: the knob slides across on a spring, stretches while you hold it
  down and throws a halo the moment it comes on. The list of sounds isn't a
  `<select>` any more — that one opened a menu drawn by the operating system, in
  the middle of a panel where everything else slides — but a list of ours that
  unrolls from its button, one option at a time, each with its own icon and a tick
  on the one in force. The volume bar fills up to the handle as you drag it, and
  the handle grows under the mouse. The model you pick takes a tick in its corner,
  drawn on the spot. And the panel deals itself out when it opens, a row at a time,
  top to bottom.
- **The pill in the header has its light all the way round.** It used to run along
  the bottom edge only, which read as an underline that had come loose rather than
  as something working. Now the whole border is the light, and it goes round —
  slower and warmer when a long silence sets in.
- Everything above is off when the system asks for less motion: what's left is the
  knob sliding, because that's the part that says the click landed.

## 0.7.0

- **What it's doing is now in the header**, next to the mode switch: the state and
  a clock, nothing else. It used to be a full-width strip above the writing field
  repeating the command it was running — a second line of log in the one place
  your eye should find the thread. The step count is still kept; you read it once
  at the end, in the recap. In a narrow sidebar the row gives way in order: the
  wordmark folds, then the switch goes to icons, then history and "open as tab"
  step aside until the turn ends.
- **One column, to the pixel — on both sides.** The right edge was off and it was
  hard to say why: the scrollbar lives inside the thread and was taking ten pixels
  off every card on that side. The gutter is now always reserved and the padding
  docked by the same amount, so the cards end where the writing field ends.
- **Your messages take the full column** like everything else, instead of hugging
  the right edge as bubbles, and **attached images sit above the text** — where
  they sat in the composer while you were writing it.
- **Links are clickable wherever they appear**, bare or in brackets, code blocks
  included, and they open in the browser. **Every code block has a copy button.**
- **The chime is heard again.** It used to go to "this conversation's page", which
  with several sessions open is often a tab you have never clicked in — and a page
  that has never been touched isn't allowed to make a sound. Now every page says
  whether its audio is awake and the chime goes to one that can be heard.
- **The context panel sees every conversation**, not just the first. With three
  tabs open it drew one card, the "you are here" badge never moved and the tokens
  you were spending in the other two belonged to nobody.
- **Tabs are named after their conversation** instead of "Claude Studio #2".
  Renaming the card in the context panel renames the tab; there's a command too
  (*Claude Studio: Rename This Conversation*).
- **Clicking a card takes you to the tab that holds it** — not to "Studio", which
  with several tabs open was the first one, hardly ever the one you clicked. And
  reopening a conversation from the history is known to the panel straight away,
  instead of at the next message.
- **The send arrow is a paper plane**, and Stop is the same black as the arrow.
- Fixed: the mode slider drifted a pixel at a time and never came back — it was
  measuring from the container's border instead of its padding.

## 0.6.0

- **No more ghost sessions.** A card could stay lit for hours on a conversation
  nobody had open any more: the CLI leaves a file per process in
  `~/.claude/sessions`, and when a process is killed rather than closed that file
  stays behind — then Windows hands the same PID to something else and "is it
  alive?" answers yes about a stranger. Now the process start time is checked
  against the one written in the file, two files for the same conversation become
  one card, and whatever is certainly dead is swept away — our own included, when
  the chat closes it.
- **A strip that says what it's doing, right now.** Above the writing field:
  the current step (*Reading store.ts*, *Reasoning…*), the number of steps and a
  clock that ticks every second. If nothing happens for a while it says that too,
  instead of leaving you to wonder whether it has crashed.
- **The reasoning has a light going round its border** while it's thinking,
  instead of a dashed outline that said nothing.
- **Nothing opens by itself any more.** Diffs, to-do lists and results stay shut
  until you open them: three diffs unfolding on their own used to push what you
  were reading off the screen.
- **The final recap is laid out.** Headings, lists, tables, quotes and code
  blocks are rendered — before, everything but code came out as raw text, hashes
  and hyphens included. And the turn closes with a line saying how it went, how
  long it took, how many steps and how much context it's carrying.
- **Multiple-choice questions have a line to write on.** What Claude offers isn't
  always what you want; now you can answer in your own words, or add to the
  options you ticked.
- **Composer.** The send arrow is black and centred by construction; Stop is the
  bare square, bigger, without the ring that read like a border drawn by mistake.
- **The thread lines up with the box you type in**, to the pixel.
- **The Sonnet card** has an effect of its own — violet ink and a light going the
  other way round from Opus's — instead of a halo that just breathed.
- **Tidier sidebar**: one gutter for the whole panel, account figures in two
  boxes of their own, everything centred on the number.
- **History up to 24 conversations** (it was 20).

## 0.5.1

- **Fixed the token count on sessions.** The percentage could go past 100% —
  241% on a 1M window — because the count came from the `result` message, whose
  usage is cumulative over the whole turn: every API call re-reads the cache, so
  a turn with ten tool calls added up its cached tokens ten times. The context is
  now measured on the last API call, which is what actually occupies the window.
- **Removed the dollar figure** from the context panel, from the chat and from
  the status bar tooltip: next to the context percentage it was only noise.

## 0.5.0

First public release.

- **Claude Code chat** inside VS Code: sidebar panel or full-screen tab, same
  conversation on both sides.
- **One-click permissions**: commands before they run, file edits as colored
  diffs, plans to approve, multiple-choice questions.
- **Three modes**: Plan (thinks only), Ask (checks before acting), Yolo (gets on
  with it). Switch any time, even mid-conversation.
- **Context bar**: what you've spent, what's left, and how long until your
  account resets.
- **Model picker**, each model with its own color, and the effort levels that
  model actually accepts.
- **`@` for files, `/` for commands**, paste images, a chime when the work is
  done, and history of earlier conversations.

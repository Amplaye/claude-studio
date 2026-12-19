// Gli allegati: il fermaglio nella barra di scrittura, e cosa succede a un file
// lasciato cadere sopra.
//
// Il CLI di Claude, da solo, guarda solo quello che gli passi come immagine. Qui
// invece qualunque file puo' entrare nel messaggio, e la strada e' una delle due:
//
//   immagine  -> viaggia in byte, diventa un blocco immagine, si vede in chat
//   tutto il resto -> viaggia come percorso, e lo apre Claude con i suoi strumenti
//
// La seconda e' l'unica che regge ogni formato (un PDF, un foglio di calcolo, uno
// zip, un video) e l'unica che non fa passare quaranta megabyte dentro un JSON.
import * as vscode from 'vscode';
import * as path from 'node:path';
import { open, readdir, rm, stat } from 'node:fs/promises';
import type { Attachment, Lang } from '../engine/protocol';
import { t } from '../shared/i18n';

/** Le estensioni che il modello guarda davvero come immagini. */
const IMG: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

/**
 * Oltre questa soglia un'immagine non viaggia piu' in byte: diventa un percorso
 * come tutti gli altri file. Venti megabyte di base64 dentro un postMessage
 * bloccano la finestra per qualche secondo, e il risultato sarebbe comunque
 * rifiutato dall'API.
 */
const MAX_INLINE = 5 * 1024 * 1024;

/** Il file com'e' sul disco: se e' un'immagine piccola, byte compresi. */
export async function readAttachment(uri: vscode.Uri): Promise<Attachment> {
  const name = path.basename(uri.fsPath);
  const ext = path.extname(name).toLowerCase();
  let size = 0;
  try {
    size = (await vscode.workspace.fs.stat(uri)).size;
  } catch {
    /* un file che non si riesce a misurare si allega lo stesso: lo aprira' Claude */
  }
  const mime = IMG[ext];
  if (mime && size > 0 && size <= MAX_INLINE) {
    try {
      const bytes = await vscode.workspace.fs.readFile(uri);
      return {
        kind: 'image',
        path: uri.fsPath,
        name,
        size,
        mime,
        data: Buffer.from(bytes).toString('base64'),
      };
    } catch {
      /* illeggibile: resta un percorso, ed e' comunque meglio di un errore */
    }
  }
  return { kind: 'file', path: uri.fsPath, name, size };
}

/** Il selettore di VS Code, senza nessun filtro: qualunque cosa ci sia sul disco. */
export async function pickFiles(lang: Lang = 'en'): Promise<Attachment[]> {
  const picked = await vscode.window.showOpenDialog({
    canSelectMany: true,
    canSelectFiles: true,
    canSelectFolders: false,
    openLabel: t(lang, 'attach.open'),
    title: t(lang, 'attach.title'),
    // Nessun `filters`: e' esattamente il punto. Il limite dell'estensione
    // originale e' che ti lascia allegare solo immagini.
  });
  if (!picked?.length) return [];
  return Promise.all(picked.map(readAttachment));
}

/**
 * Un file arrivato da fuori dal disco (trascinato da un browser, da una mail):
 * i byte li ha solo la pagina. Li scriviamo in una cartella nostra e da li' in
 * poi e' un file come tutti gli altri, con un percorso vero.
 */
export async function stashFile(
  ctx: vscode.ExtensionContext,
  name: string,
  base64: string
): Promise<Attachment | undefined> {
  try {
    const dir = vscode.Uri.joinPath(ctx.globalStorageUri, 'attachments');
    await vscode.workspace.fs.createDirectory(dir);
    // Il nome lo sceglie chi trascina, quindi non finisce mai crudo in un percorso:
    // via tutto quello che non e' una lettera, una cifra, un punto o un trattino.
    const safe = path.basename(name).replace(/[^\w.\-]+/g, '_').slice(-80) || 'file';
    const target = vscode.Uri.joinPath(dir, `${Date.now().toString(36)}-${safe}`);
    await vscode.workspace.fs.writeFile(target, Buffer.from(base64, 'base64'));
    return readAttachment(target);
  } catch {
    return undefined;
  }
}

const DRAFT_FILES = 'claudeStudio.draftFiles';
/** Una faccia che non si fa sentire da tanto e' stata chiusa: le sue bozze non ci sono piu'. */
const FACE_GONE_MS = 180 * 24 * 60 * 60 * 1000;
const norm = (p: string) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));

type DraftFiles = Record<string, { paths: string[]; at: number }>;
function draftFiles(ctx: vscode.ExtensionContext): DraftFiles {
  return ctx.globalState.get<DraftFiles>(DRAFT_FILES) ?? {};
}

/** Ogni faccia dice quali foto su disco usano le sue bozze: la pulizia le salta. */
export async function keepDraftFiles(ctx: vscode.ExtensionContext, face: string, paths: string[]) {
  if (!face) return;
  const all = draftFiles(ctx);
  const now = Date.now();
  for (const k of Object.keys(all)) if (now - all[k].at > FACE_GONE_MS) delete all[k];
  if (paths.length) all[face] = { paths: paths.slice(0, 200), at: now };
  else delete all[face];
  await ctx.globalState.update(DRAFT_FILES, all);
}

/** Quanto resta un file lasciato cadere: il messaggio che lo citava e' passato da un pezzo. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * All'avvio si butta quello che `stashFile` ha scritto piu' di una settimana fa:
 * senza, la cartella cresceva per sempre. Mai un errore: e' solo pulizia.
 */
export async function sweepAttachments(ctx: vscode.ExtensionContext) {
  if (!ctx.globalStorageUri) return;
  const dir = path.join(ctx.globalStorageUri.fsPath, 'attachments');
  // Le foto di una bozza non ancora mandata restano, vecchie quanto vuoi.
  const used = new Set(Object.values(draftFiles(ctx)).flatMap((f) => f.paths.map(norm)));
  try {
    const old = Date.now() - KEEP_MS;
    for (const name of await readdir(dir)) {
      const file = path.join(dir, name);
      if (used.has(norm(file))) continue;
      const st = await stat(file).catch(() => null);
      if (st?.isFile() && st.mtimeMs < old) await rm(file, { force: true }).catch(() => {});
    }
  } catch {
    /* la cartella non c'e' ancora */
  }
}

/**
 * Quanto testo si guarda in anteprima. Non e' un limite di sicurezza, e' un limite
 * di utilita': di un log da ottanta megabyte si legge l'inizio, e mandarlo intero
 * dentro un postMessage bloccherebbe la finestra per il gusto di riempire una
 * barra di scorrimento che nessuno trascina fino in fondo.
 */
const MAX_TEXT = 200 * 1024;

/**
 * L'anteprima di un allegato, qualunque cosa sia.
 *
 * Tre strade, in ordine di quanto la pagina sa fare da se':
 *
 *   immagine -> torna in byte, e si apre grande sopra la chat
 *   testo    -> torna il testo (l'inizio, se e' lungo), e si legge li' dentro
 *   il resto -> non torna niente: lo apre il programma che sul computer lo apre
 *               gia'. Un PDF, un .docx, un foglio di calcolo, un video: sono
 *               esattamente i formati per cui esiste gia' un lettore migliore di
 *               qualunque cosa si possa disegnare dentro una webview, e la CSP
 *               della pagina non lascia passare ne' un <video> ne' un iframe.
 *
 * "Testo" non si decide dall'estensione: un `.env`, un `.log`, un `Makefile` e un
 * `.ts` non hanno niente in comune tranne l'essere leggibili. Si guarda dentro —
 * un byte zero nei primi ottomila e' binario — che e' la stessa regola che usa
 * `git diff` per decidere se un file si puo' mostrare.
 */
export async function previewFile(
  fsPath: string
): Promise<
  | { name: string; path: string; kind: 'image'; mime: string; data: string }
  | { name: string; path: string; kind: 'text'; text: string; clipped: boolean }
  | undefined
> {
  const uri = vscode.Uri.file(fsPath);
  const name = path.basename(fsPath);
  let size = 0;
  try {
    size = (await vscode.workspace.fs.stat(uri)).size;
  } catch {
    return undefined; // sparito, o su un disco che non risponde: non c'e' niente da vedere
  }

  const mime = IMG[path.extname(name).toLowerCase()];
  if (mime && size <= MAX_INLINE) {
    const bytes = await vscode.workspace.fs.readFile(uri);
    return { name, path: fsPath, kind: 'image', mime, data: Buffer.from(bytes).toString('base64') };
  }

  // Solo la testa, e con open/read invece di leggere il file intero: e' la stessa
  // chiamata che decide se il file e' testo, e su un video da due gigabyte
  // `readFile` lo tirerebbe tutto in memoria per poi buttarlo via un rigo dopo.
  try {
    const fh = await open(fsPath, 'r');
    try {
      const buf = Buffer.alloc(Math.min(size, MAX_TEXT));
      const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
      const head = buf.subarray(0, bytesRead);
      if (!head.subarray(0, 8192).includes(0)) {
        return {
          name,
          path: fsPath,
          kind: 'text',
          text: head.toString('utf8'),
          clipped: size > bytesRead,
        };
      }
    } finally {
      await fh.close();
    }
  } catch {
    /* illeggibile da qui: ci prova il programma di sistema, che spesso ci riesce */
  }

  await vscode.env.openExternal(uri);
  return undefined;
}

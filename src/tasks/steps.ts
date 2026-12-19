// Un passo di un agente, letto dalla sua chiamata: lo strumento, su cosa, e per chi
// scrive in un file quante righe mette e toglie. Senza vscode: lo usano lo store, il
// controller e la trascrizione riletta (chat/history.ts), che gira anche nei test.

const STEP_KEYS = ['file_path', 'path', 'command', 'pattern', 'query', 'description', 'url'];

/** La sola cosa che dice qualcosa di una chiamata: il file, il comando, il motivo di ricerca. */
export function stepWhat(input: unknown, keys = STEP_KEYS): string {
  const i = (input ?? {}) as Record<string, unknown>;
  for (const k of keys) {
    const v = i[k];
    if (typeof v !== 'string' || !v.trim()) continue;
    const short = k === 'file_path' || k === 'path' ? v.split(/[\\/]/).pop() || v : v.replace(/\s+/g, ' ');
    // Tagliato coi puntini, sempre: un comando troncato a meta' di un percorso,
    // senza puntini, sembra un comando sbagliato invece che uno accorciato.
    return short.length > 58 ? short.slice(0, 57) + String.fromCharCode(8230) : short;
  }
  return '';
}

/**
 * Il passo di un aiutante, per la sua scheda. Come `stepWhat`, ma per un comando vince
 * la descrizione: «Run the tests» si legge, un `cd "/Users/…" && …` no.
 */
export function agentStep(name: string, input: unknown): string {
  return stepWhat(input, name === 'Bash' || name === 'PowerShell' ? ['description', ...STEP_KEYS] : STEP_KEYS);
}

const lines = (s: unknown) => (typeof s === 'string' && s ? s.replace(/\n$/, '').split('\n').length : 0);

/**
 * Il file che una chiamata scrive e le righe messe e tolte, dall'input e basta.
 * shortcut: conta le righe intere di old_string/new_string, non un diff vero (una riga
 * cambiata vale +1 −1, come la conta Claude Code); se serve il diff esatto, va fatto qui.
 */
export function editDelta(name: string, input: unknown): { file: string; plus: number; minus: number } | null {
  const i = (input ?? {}) as Record<string, any>;
  const file = typeof i.file_path === 'string' ? i.file_path : typeof i.notebook_path === 'string' ? i.notebook_path : '';
  if (!file) return null;
  if (name === 'Write') return { file, plus: lines(i.content), minus: 0 };
  if (name === 'Edit') return { file, plus: lines(i.new_string), minus: lines(i.old_string) };
  if (name === 'MultiEdit') {
    const edits: any[] = Array.isArray(i.edits) ? i.edits : [];
    return {
      file,
      plus: edits.reduce((s, e) => s + lines(e?.new_string), 0),
      minus: edits.reduce((s, e) => s + lines(e?.old_string), 0),
    };
  }
  if (name === 'NotebookEdit') return { file, plus: lines(i.new_source), minus: 0 };
  return null;
}

/** Un passo come lo disegna la mappa degli agenti (webview/agentmap.js). */
export interface AgentStep {
  tool: string;
  what: string;
  plus?: number;
  minus?: number;
}

export function stepOf(name: string, input: unknown): AgentStep {
  const d = editDelta(name, input);
  return { tool: name, what: agentStep(name, input), ...(d && d.plus ? { plus: d.plus } : {}), ...(d && d.minus ? { minus: d.minus } : {}) };
}

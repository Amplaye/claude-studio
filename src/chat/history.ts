// Conversations that already happened. Nothing needs inventing: the CLI keeps them
// in ~/.claude/projects and the SDK knows how to read them. Two things come out of
// here — the list for the dropdown, and the redraw of an entire conversation as the
// same events the webview would receive live.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { projectsDirFor } from '../context/paths';
import { getSessionMessages, getSubagentMessages, listSessions, type SessionMessage } from '@anthropic-ai/claude-agent-sdk';
import type { AgentLogItem, HistoryItem, Wire } from '../engine/protocol';
import { planName, savedPlanPath } from './planReady';
import { stepOf } from '../tasks/steps';

export async function recentSessions(cwd: string, limit = 24): Promise<HistoryItem[]> {
  try {
    const list = await listSessions({ dir: cwd, limit });
    return list.map((s) => ({
      id: s.sessionId,
      summary: (s.customTitle || s.summary || 'Untitled').slice(0, 160),
      when: s.lastModified,
    }));
  } catch {
    // No history is a normal case (new project), not an error worth shouting about.
    return [];
  }
}

/**
 * Lines a past conversation back up as if it were arriving right now.
 * Only the final version of the text is taken: the streaming fragments no longer
 * exist and aren't needed.
 */
export async function replaySession(id: string, cwd: string): Promise<Wire[]> {
  try {
    const msgs = await getSessionMessages(id, { dir: cwd });
    return [...toWire(msgs), ...cacheOf(msgs, path.join(projectsDirFor(cwd), id + '.jsonl'))];
  } catch {
    return [];
  }
}

/**
 * L'orologio della cache per una conversazione riaperta: senza, resta vuoto fino al
 * primo turno. Quanto si riscrive viene dall'ultima risposta del filo principale.
 * shortcut: l'ora e' l'mtime del file, che sposta anche un /keepwarm; se serve
 * precisione, leggere il timestamp dell'ultima riga assistant dal jsonl.
 */
export function cacheOf(msgs: SessionMessage[], file: string): Wire[] {
  const last = [...msgs].reverse().find((m) => m.type === 'assistant' && !m.parent_tool_use_id);
  const u = (last?.message as any)?.usage;
  if (!u) return [];
  let at = 0;
  try {
    at = fs.statSync(file).mtimeMs;
  } catch {
    return [];
  }
  const tokens =
    (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0);
  return [{ k: 'cache', at, tokens }];
}

/** Le righe della trascrizione di un agente che si mandano: le ultime. */
const MAX_LOG = 300;

/**
 * La trascrizione di un agente, per la mappa: quello che ha scritto e gli strumenti
 * col loro esito accorciato. Il compito (il primo messaggio) la mappa lo ha gia'.
 * Vuota se la CLI non l'ha ancora scritta o non la trova.
 */
export async function subagentLog(sessionId: string, agentId: string, cwd: string): Promise<AgentLogItem[]> {
  let msgs: SessionMessage[];
  try {
    msgs = await getSubagentMessages(sessionId, agentId, { dir: cwd });
  } catch {
    return [];
  }
  const out: AgentLogItem[] = [];
  const calls = new Map<string, Extract<AgentLogItem, { tool: string }>>();
  for (const m of msgs) {
    const content = (m.message as any)?.content;
    if (!Array.isArray(content)) continue;
    for (const b of content as any[]) {
      if (m.type === 'assistant' && b?.type === 'text' && String(b.text || '').trim()) out.push({ text: String(b.text) });
      else if (m.type === 'assistant' && b?.type === 'tool_use') {
        const it = stepOf(String(b.name || ''), b.input);
        calls.set(b.id, it);
        out.push(it);
      } else if (m.type === 'user' && b?.type === 'tool_result') {
        const it = calls.get(b.tool_use_id);
        if (!it) continue;
        const text = flatten(b.content).trim();
        if (text) it.out = text.length > 1500 ? text.slice(0, 1500) + '\n…' : text;
        if (b.is_error) it.bad = true;
      }
    }
  }
  return out.slice(-MAX_LOG);
}

/**
 * "/rewind" sulla conversazione: quello che c'era prima del messaggio `uuid`, e il
 * punto da cui riprenderla (`at`, l'ultimo prima di lui; '' = era il primo).
 * `null` se quel messaggio nella trascrizione non c'e'.
 */
export async function replayUntil(
  id: string,
  cwd: string,
  uuid: string
): Promise<{ at: string; past: Wire[] } | null> {
  let msgs: SessionMessage[];
  try {
    msgs = await getSessionMessages(id, { dir: cwd });
  } catch {
    return null;
  }
  const i = msgs.findIndex((m) => m.uuid === uuid);
  if (i < 0) return null;
  return { at: msgs[i - 1]?.uuid ?? '', past: toWire(msgs.slice(0, i)) };
}

/**
 * Righe della trascrizione che non sono parole tue: l'avvertenza che la CLI mette prima
 * di ogni comando locale, e /keepwarm con la sua risposta (dal vivo non si vedono).
 */
const NOT_SAID = /^\s*(<local-command-caveat>|<command-name>\/?keepwarm<\/command-name>|<local-command-stdout>\[keepwarm\])/;

export function toWire(msgs: SessionMessage[]): Wire[] {
  const out: Wire[] = [];
  /** Le ExitPlanMode di questa conversazione, con quello che si portavano dietro. */
  const exits = new Map<string, Record<string, unknown>>();

  for (const m of msgs) {
    const content = (m.message as any)?.content;
    const parent = m.parent_tool_use_id ?? null;

    if (m.type === 'user') {
      if (typeof content === 'string') {
        if (content.trim() && !NOT_SAID.test(content)) out.push({ k: 'user', text: content });
        continue;
      }
      if (!Array.isArray(content)) continue;
      const said = content
        .filter((b: any) => b?.type === 'text')
        .map((b: any) => b.text)
        .join('\n');
      if (said.trim() && !NOT_SAID.test(said)) out.push({ k: 'user', text: said });
      for (const b of content as any[]) {
        if (b?.type !== 'tool_result') continue;
        const text = flatten(b.content);
        out.push({ k: 'tool_end', id: b.tool_use_id, ok: !b.is_error, text });
        // Un piano chiuso in plan mode: la risposta dice dove sta, e la scheda «Piano
        // pronto» torna com'era (vedi chat/planReady.ts).
        const input = exits.get(b.tool_use_id);
        const file = input ? savedPlanPath(text) : '';
        if (file) out.push(planReady(b.tool_use_id, file, input!));
      }
      continue;
    }

    if (m.type !== 'assistant' || !Array.isArray(content)) continue;
    // La risposta sintetica di /keepwarm, se la trascrizione la tiene: e' stato, non discorso.
    if ((m.message as any)?.model === '<synthetic>' && content.some((b: any) => String(b?.text ?? '').includes('[keepwarm] {'))) continue;
    (content as any[]).forEach((b, i) => {
      if (b?.type === 'tool_use') {
        if (b.name === 'ExitPlanMode') exits.set(b.id, b.input ?? {});
        out.push({ k: 'tool_start', id: b.id, name: b.name, input: b.input, parent });
        return;
      }
      if (b?.type === 'text' && String(b.text || '').trim()) {
        out.push({ k: 'block_final', id: `${m.uuid}_${i}`, kind: 'text', text: b.text, parent });
      }
    });
  }
  return out;
}

/**
 * La scheda del piano, ridisegnata. Il testo e' quello del file se c'e' ancora — e'
 * la versione che verra' eseguita — altrimenti quello che la chiamata si portava
 * dietro.
 */
function planReady(id: string, file: string, input: Record<string, unknown>): Wire {
  let plan = typeof input.plan === 'string' ? input.plan : '';
  try {
    plan = fs.readFileSync(file, 'utf8');
  } catch {
    /* il file non c'e' piu': resta quello che c'era nella chiamata */
  }
  return { k: 'plan_ready', id, name: planName(file), path: file, plan };
}

function flatten(c: unknown): string {
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c
    .map((p: any) => (typeof p === 'string' ? p : p?.type === 'text' ? p.text : ''))
    .filter(Boolean)
    .join('\n');
}

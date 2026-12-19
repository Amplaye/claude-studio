import type { EngineInterface, Register, SessionPromptCache, Timer } from 'claude-code'

// keepwarm: tiene calda la cache del prompt della conversazione principale oltre
// il suo TTL, solo se l'utente lo accende e fino all'ora che sceglie. Il ping è un
// fork ($.model.complete con `from`): legge il prefisso dalla cache (rinfrescando
// la scadenza lato API) e non scrive niente nel transcript.

type $ = EngineInterface

const LEAD_MS = 150_000 // il ping parte ~2,5 minuti prima della scadenza
const MIN_WAIT_MS = 1_000 // mai un timer a 0: un ping che non sposta la scadenza farebbe girare a vuoto
const TTL_MS = { '5m': 300_000, '1h': 3_600_000 } as const

type Ping = {
  at: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
  input_tokens: number
  output_tokens: number
}

// Le variabili del modulo ripartono a ogni reload: va bene, keepwarm si riaccende a mano.
let isOn = false
let until = 0
let nextPingAt: number | undefined
let lastPing: Ping | undefined
let stopped: string | undefined
let timer: Timer | undefined
let pinging = false

async function snapshot($: $) {
  const pc = (await $.session.usage()).promptCache
  return {
    on: isOn,
    until: isOn ? until : undefined,
    nextPingAt,
    lastPing,
    stopped,
    // il motore non sposta expiresAt dopo un fork (misurato nello spike): questa è la scadenza vera
    warmUntil: expiry(pc),
    promptCache: pc && {
      isWarm: pc.isWarm,
      expiresAt: pc.expiresAt,
      ttl: pc.ttl,
      recacheTokens: pc.recacheTokens,
    },
  }
}

// Una riga `[keepwarm] {json}`: in un host SDK arriva come messaggio ui_log, al modello mai.
async function publish($: $) {
  $.ui.log(`[keepwarm] ${JSON.stringify(await snapshot($))}`)
}

// La scadenza vera: quella del motore, o quella che il nostro ultimo ping ha
// rinfrescato se il motore conta solo le richieste del thread principale.
function expiry(pc: SessionPromptCache | undefined): number | undefined {
  if (!pc?.expiresAt) return undefined
  const byPing = lastPing && lastPing.cache_read_input_tokens > 0 ? lastPing.at + TTL_MS[pc.ttl] : 0
  return Math.max(pc.expiresAt, byPing)
}

async function stop($: $, reason: string) {
  timer?.cancel()
  timer = undefined
  isOn = false
  nextPingAt = undefined
  stopped = reason
  await publish($)
}

// La cache e' calda adesso? La scadenza vera, se e' ancora avanti; se no undefined.
async function warmUntil($: $): Promise<number | undefined> {
  const exp = expiry((await $.session.usage()).promptCache)
  return exp !== undefined && exp > (await $.clock.now()) ? exp : undefined
}

// Un errore dentro la catena del timer la spezzerebbe lasciando isOn acceso e la
// testata a dire "tenuta": si spegne e si dice perche'.
function fail($: $, e: unknown) {
  return stop($, `error ${e instanceof Error ? e.message : String(e)}`).catch(() => {})
}

async function arm($: $) {
  timer?.cancel()
  timer = undefined
  nextPingAt = undefined
  if (!isOn) return
  const now = await $.clock.now()
  if (now >= until) return stop($, 'until')
  const exp = expiry((await $.session.usage()).promptCache)
  // Cache fredda: un ping pagherebbe la riscrittura intera. Si aspetta il prossimo turno.
  const fireAt = exp !== undefined && exp > now && exp < until ? exp - LEAD_MS : undefined
  if (fireAt !== undefined) nextPingAt = Math.max(fireAt, now)
  const wakeAt = nextPingAt ?? until
  timer = $.clock.after(Math.max(wakeAt - now, MIN_WAIT_MS), () => {
    // Un ping gia' in volo (quello a mano) riarma da se' quando torna.
    if (pinging) return
    void (nextPingAt === undefined ? arm($) : ping($).then(() => arm($))).catch(e => fail($, e))
  })
}

async function ping($: $) {
  if (pinging) return
  pinging = true
  try {
    const pc = (await $.session.usage()).promptCache
    // Fredda o scaduta: un ping pagherebbe la riscrittura intera. Non si paga.
    if (!(await warmUntil($))) return
    const r = await $.model.complete({
      from: {},
      prompt: 'Keepalive ping: reply with a single dot, no tools, no thinking.',
      maxTokens: 1,
      timeoutMs: 60_000,
    })
    lastPing = {
      at: await $.clock.now(),
      cache_read_input_tokens: r.usage.cache_read_input_tokens,
      cache_creation_input_tokens: r.usage.cache_creation_input_tokens,
      input_tokens: r.usage.input_tokens,
      output_tokens: r.usage.output_tokens,
    }
    // Mai riprovare in loop: un errore (limiti d'uso compresi) spegne e dice perché.
    if (!r.isAnswered && r.reason !== 'empty-reply') {
      const why = r.reason === 'api-error' ? `api-error ${r.status} ${r.error}` : r.reason
      return stop($, why)
    }
    // Fredda: il prompt di sistema si legge lo stesso (e' in cache fra le sessioni), ma
    // la conversazione e' stata scritta da capo. Pagata una volta, non si ripaga.
    const read = r.usage.cache_read_input_tokens
    const size = pc?.recacheTokens ?? 0
    if (r.usage.cache_creation_input_tokens > read || read < size / 2) return stop($, 'cold')
    await publish($)
  } finally {
    pinging = false
  }
}

function parseDuration(s: string): number | undefined {
  const m = s.match(/^(\d+(?:\.\d+)?)\s*(m|min|h)?$/i)
  if (!m) return undefined
  const ms = Number(m[1]) * (m[2]?.toLowerCase() === 'h' ? 3_600_000 : 60_000)
  return ms > 0 ? ms : undefined
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'keepwarm',
      description: 'Keep the prompt cache warm: /keepwarm 2h, /keepwarm off, /keepwarm',
      argumentHint: '[duration|off]',
      immediate: true,
    })
    return next(e)
  })

  // Risponde da solo, senza next: nessun turno del modello, e il testo non va nelle richieste.
  on('command.run', { command: 'keepwarm' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    if (arg === 'off') {
      if (isOn) await stop($, 'off')
    } else if (arg === 'ping') {
      // nascosto, per i collaudi: ping subito. Non a cache fredda, che costerebbe la riscrittura.
      if (!(await warmUntil($))) {
        return { text: '[keepwarm] cache is cold: no ping (it would pay to write the whole conversation again)', isTextDisplayOnly: true }
      }
      await ping($)
      await arm($)

    } else if (arg !== '' && arg !== 'status') {
      const ms = parseDuration(arg)
      if (ms === undefined) return { text: 'Uso: /keepwarm 2h | 90m | off', isTextDisplayOnly: true }
      isOn = true
      stopped = undefined
      until = (await $.clock.now()) + ms
      await arm($)
      await publish($)
    }
    return { text: `[keepwarm] ${JSON.stringify(await snapshot($))}`, isTextDisplayOnly: true }
  })

  on('session.measure', { changed: 'promptCache' }, async ($, e, next) => {
    if (isOn && !pinging) await arm($)
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (isOn) await stop($, `session-end ${e.reason}`)
    return next(e)
  })
}

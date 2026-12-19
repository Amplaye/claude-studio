import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const MIN = 60_000
const HOUR = 60 * MIN

// Il motore finto: cache calda che scade a `expiresAt`, ping che leggono `read` token.
function engine(on: On, o: { expiresAt: number; read: number; create?: number; fail?: string; hold?: Promise<void> }) {
  const clock = mock.clock(on, { now: 0 })
  const pings: number[] = []
  const logs: string[] = []
  on('command.register', () => ({ value: { command: 'keepwarm' } }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { window: 200_000 },
      rateLimits: [],
      promptCache: { isWarm: clock.now() < o.expiresAt, expiresAt: o.expiresAt, ttl: '1h', recacheTokens: 1000 },
    },
  }))
  on('model.complete', async () => {
    pings.push(clock.now())
    if (o.fail) throw new Error(o.fail)
    if (o.hold) await o.hold
    const usage = { input_tokens: 10, output_tokens: 1, cache_read_input_tokens: o.read, cache_creation_input_tokens: o.create ?? 0 }
    return { value: { isAnswered: true, text: '.', usage } }
  })
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return { clock, pings, logs }
}

// come la manda un host SDK
const cmd = (args: string) =>
  ({ command: 'keepwarm', args, origin: { kind: 'sdk' }, presentation: { isFullscreen: false, columns: 80 } }) as const

const last = (logs: string[]) => JSON.parse(logs.at(-1)!.replace('[keepwarm] ', ''))

test('pinga 2,5 minuti prima di ogni scadenza e si ferma a until', async ($, on) => {
  const { clock, pings, logs } = engine(on, { expiresAt: HOUR, read: 1000 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(cmd('3h'))
  await clock.advance(3 * HOUR + MIN)
  // 57:30 e poi ogni ora (il fork rinfresca l'ora intera), finché la scadenza cade prima di until
  const step = HOUR - 150_000
  expect(pings).toEqual([step, 2 * step, 3 * step])
  expect(last(logs).on).toBe(false)
  expect(last(logs).stopped).toBe('until')
})

test('un ping che non legge niente dalla cache spegne e non riprova', async ($, on) => {
  const { clock, pings, logs } = engine(on, { expiresAt: HOUR, read: 0 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(cmd('5h'))
  await clock.advance(5 * HOUR)
  expect(pings.length).toBe(1)
  expect(last(logs).stopped).toBe('cold')
})

test('fredda vuol dire riscritta, non zero letti: il prompt di sistema si legge lo stesso', async ($, on) => {
  // 15K letti (il prompt di sistema, in cache fra le sessioni), 50K riscritti: era fredda
  const { clock, pings, logs } = engine(on, { expiresAt: HOUR, read: 15_000, create: 50_000 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(cmd('5h'))
  await clock.advance(5 * HOUR)
  expect(pings.length).toBe(1)
  expect(last(logs).stopped).toBe('cold')
})

test('un ping che lancia spegne e dice perché, invece di lasciare "tenuta"', async ($, on) => {
  const { clock, logs } = engine(on, { expiresAt: HOUR, read: 1000, fail: 'boom' })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(cmd('3h'))
  await clock.advance(HOUR)
  expect(last(logs).on).toBe(false)
  // il motore di prova non fa passare il throw dell'handler: arriva come un errore suo
  expect(String(last(logs).stopped).startsWith('error ')).toBe(true)

})

test('il timer che scatta durante un ping in volo non gira a vuoto', async ($, on) => {
  let release = () => {}
  const hold = new Promise<void>(r => (release = r))
  const { clock, pings } = engine(on, { expiresAt: HOUR, read: 1000, hold })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.command.run(cmd('3h'))
  const manual = $.command.run(cmd('ping')) // resta appeso su hold
  await clock.advance(HOUR) // passa l'ora del ping del timer, col ping a mano ancora in volo
  release()
  await manual
  expect(pings.length).toBe(1)
})

test('il ping a mano su una cache fredda non parte', async ($, on) => {
  const { pings } = engine(on, { expiresAt: 0, read: 1000 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = await $.command.run(cmd('ping'))
  expect(r.text).toContain('cold')
  expect(pings.length).toBe(0)
})

test('una durata che non si legge non accende niente', async ($, on) => {

  engine(on, { expiresAt: HOUR, read: 1000 })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = await $.command.run(cmd('domani'))
  expect(r.text).toContain('Uso:')
})

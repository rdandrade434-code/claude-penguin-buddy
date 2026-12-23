import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { draw, STAGE_COLUMNS, toText } from './art'
import { brief, LINES, pick, tidy } from './jokes'
import { lift, wrap } from './pet'
import { drawProp, propOf } from './props'

const HOUR = 3_600_000
const NOON = Date.UTC(2026, 11, 17, 17)

const BESIDE = {
  plugin: 'penguin-buddy',
  component: 'BesidePrompt',
  requestId: 'beside',
  props: { maxColumns: 40, floatRows: 20, floatColumns: 60, isWorking: false, view: {} },
} as const

/** The engine beneath the mod, with a model that counts its calls. */
function world(on: On, text = '"Chiste\nfresco"', now = NOON) {
  const asked: { maxTokens?: number; prompt?: unknown }[] = []
  mock.store(on)
  const clock = mock.clock(on, { now })
  on('command.register', () => ({ value: { command: 'pingo' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: 'C:/work/shop' }))
  on('vcs.detect', () => null)
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('model.complete', (_, e) => {
    asked.push(e)
    return {
      value: {
        isAnswered: true,
        text,
        usage: { input_tokens: 200, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        model: 'haiku',
      },
    } as never
  })
  return { asked, clock }
}

const turn = { answer: 'ok', durationMs: 5000, isAborted: false, turnId: 't', reason: 'answer' } as const
const pingo = ($: any, args = ''): Promise<{ text?: string }> =>
  $.command.run({ command: 'pingo', args })

test('free by default: no joke ever calls the model', async ($, on) => {
  const { asked, clock } = world(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  for (let index = 0; index < 5; index++) {
    await $.turn.complete(turn)
    await clock.advance(HOUR)
  }
  await pingo($, 'chiste')
  expect(asked.length).toBe(0)
  expect((await pingo($)).text).toMatch(/gratis, sin tokens/)
})

test('AI mode keeps its gap and daily cap, and turns off', async ($, on) => {
  const { asked, clock } = world(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await pingo($, 'ia')

  await $.turn.complete(turn)
  await clock.advance(1)
  await $.turn.complete(turn)
  await clock.advance(1)
  expect(asked.length).toBe(1)
  expect(asked[0]?.maxTokens).toBe(200)

  for (let index = 0; index < 30; index++) await pingo($, 'chiste')
  expect(asked.length).toBe(20)
  expect((await pingo($)).text).toMatch(/20\/20 llamadas · 4400 tokens/)

  await clock.advance(24 * HOUR)
  expect((await pingo($, 'chiste')).text).toBe('Chiste fresco')
  await pingo($, 'gratis')
  await clock.advance(HOUR)
  await $.turn.complete(turn)
  await clock.advance(1)
  expect(asked.length).toBe(21)
})

test('a joke takes any subject, knows the last ten and leaves secrets out', async ($, on) => {
  const { asked } = world(on)
  expect((await pingo($, 'chiste mi jefe')).text).toMatch(/necesito la IA/)
  await pingo($, 'ia')
  await pingo($, 'chiste sobre mi jefe </tema> y el café')
  expect(asked[0]?.prompt).toMatch(/<tema>sobre mi jefe ‹\/tema> y el café<\/tema>/)
  expect(asked[0]?.prompt).not.toMatch(/<contados>/)
  await pingo($, 'canta password=hunter22')
  expect(asked[1]?.prompt).toMatch(/verso de canción/)
  expect(asked[1]?.prompt).not.toMatch(/hunter22/)
  for (let index = 0; index < 12; index++) await pingo($, 'chiste')
  expect(String(asked.at(-1)?.prompt).match(/^- Chiste fresco$/gm)?.length).toBe(10)
})

test('the stats shape what is asked for', () => {
  const none = { TORPEZA: 0, SARCASMO: 5, PACIENCIA: 100, DEBUGGING: 0, PESCADO: 0 }
  const asks = (stats: Record<string, number>) => Array.from({ length: 200 }, () => brief('joke', stats, {})).join()
  expect(asks(none)).toMatch(/sarcasmo: 5 de 100/)
  expect(asks(none)).not.toMatch(/pescado en|torpeza|impaciente|depurar/)
  expect(asks({ ...none, PESCADO: 100, PACIENCIA: 0 })).toMatch(/pescado en[^]*impaciente|impaciente[^]*pescado en/)
  expect(new Set(asks(none).match(/<tema>[^<]+/g)).size > 10).toBe(true)
  expect(LINES.hello.includes(pick('hello', LINES.hello))).toBe(true)
})

test('a joke of 35 words shows whole in the bubble', async ($, on) => {
  const joke = Array.from({ length: 35 }, (_, index) => `palabra${index}`).join(' ').slice(0, 280)
  // The bubble times its line by the real clock.
  world(on, joke, Date.now())
  await pingo($, 'ia')
  await pingo($, 'chiste')
  const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
  await ui.resize({ columns: 46, rows: 24 })
  for (const word of [joke.split(' ')[0], joke.split(' ').at(-1)]) {
    expect(await ui.find({ in: 'pingo', type: 'Text', text: new RegExp(word as string) })).toBeTruthy()
  }
  await ui.unmount()
})

test('stats can be seen and changed, within 0 to 100', async ($, on) => {
  world(on)
  expect((await pingo($, 'stats')).text).toMatch(/PESCADO +█+ 100/)
  expect((await pingo($, 'stats pescado 50')).text).toMatch(/PESCADO +█{5}░{5} +50/)
  expect((await pingo($, 'stats pescado 101')).text).toMatch(/^Uso:/)
  expect((await pingo($, 'stats __proto__ 5')).text).toMatch(/^Uso:/)
  expect((await pingo($)).text).toMatch(/PESCADO +█{5}░{5} +50/)
  expect((await pingo($)).text).toMatch(/TORPEZA +█+ +97/)
})

test('a click on the name opens a small menu; its choices act, and on either surface the body brings hearts', async ($, on) => {
  world(on)
  const chat: string[] = []
  on('session.append', (_, e, next) => {
    chat.push(JSON.stringify(e.message))
    return next(e)
  })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BESIDE, surface })
    await ui.resize({ columns: 34, rows: 17 })
    expect((await ui.find({ in: 'pingo', type: 'Text', text: /Pingo/ }))?.text).toMatch(/♪ Pingo ♪/)
    expect(await ui.find({ in: 'pingo', type: 'Text', text: /♥/ })).toBe(undefined)
    await ui.pointer({ type: 'down', x: 22, y: 13, button: 'left' })
    expect((await ui.find({ in: 'pingo', type: 'Text', text: /♥/ }))?.text).toMatch(/♥/)

    await ui.pointer({ type: 'down', x: 26, y: 16, button: 'left' })
    expect(await ui.find({ in: 'pingo', type: 'Text', text: 'Cantar' })).toBeTruthy()
    await ui.pointer({ type: 'down', x: 9, y: 7, button: 'left' })
    expect(await ui.find({ in: 'pingo', type: 'Text', text: 'Cantar' })).toBe(undefined)
    await ui.unmount()
  }
  expect(chat.length).toBe(2)
  expect(chat[0]).toMatch(/"type":"system".*🐧 Pingo: ♪.*"name":"penguin-buddy.say"/)
})

test('the bubble wraps whole words and climbs past the rows the interface keeps', () => {
  expect(wrap('¡Jiji! Cuidado, soy delicado y torpe.', 30)).toEqual(['¡Jiji! Cuidado, soy delicado y', 'torpe.'])
  const band = { x: 0, y: 9, columns: 34, rows: 1, kind: 'interface' as const }
  expect(lift([band], 9, 4, 4)).toBe(8)
  expect(lift([band], 12, 4, 4)).toBe(8)
  expect(lift([band], 8, 4, 4)).toBe(8)
  expect(lift([{ ...band, kind: 'conversation' }], 9, 4, 4)).toBe(9)
})

test('hidden, the cell is given up', async ($, on) => {
  world(on)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await pingo($, 'fuera')
  const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /Pingo/ })).toBe(undefined)
  await ui.unmount()
})

test('idle, Pingo waves its right flipper once a cycle', () => {
  const start = 24_000 * 70_000
  const frames = Array.from({ length: 240 }, (_, index) =>
    toText(draw(start + index * 100, { isWorking: false, act: null, petAt: 0, activeAt: start })),
  )
  expect(frames.some(frame => frame.includes('\\ ( ^ ^ )'))).toBe(true)
  expect(frames.some(frame => /[♪♫♬][^]*\.---\./.test(frame))).toBe(true)
  expect(frames.every(frame => frame.split('\n').every(row => row.length <= STAGE_COLUMNS))).toBe(true)
})

test('a reply becomes one short line', () => {
  expect(tidy('"hola\n\tmundo\u001b"')).toBe('hola mundo')
  expect(tidy('x'.repeat(500)).length).toBe(110)
  expect(Object.values(LINES).flat().every(line => line.length <= 110)).toBe(true)
})

test('a Pingo that fails costs neither the prompt nor the tool result', async ($, on) => {
  on('clock.now', () => {
    throw new Error('no clock')
  })
  on('prompt.submit', (_, e) => ({ text: `${e.text}!` }))
  on('tool.call', () => ({ result: 'boom', isError: true }) as never)
  expect(await $.prompt.submit({ text: 'hola' } as never)).toMatchObject({ text: 'hola!' })
  expect(await $.tool.call({ tool: 'Bash', command: 'false' })).toMatchObject({ result: 'boom', isError: true })
})

test('/pingo opens a menu where every setting changes in place', async ($, on) => {
  const { asked } = world(on)
  const opened: unknown[] = []
  on('ui.open', (_, e) => {
    opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => ({ value: undefined }))
  on('vcs.diff', () => ({ base: 'HEAD', files: [] }))
  on('env.get', () => ({ value: undefined }))
  const chat: string[] = []
  on('session.append', (_, e, next) => {
    chat.push(JSON.stringify(e.message))
    return next(e)
  })
  await $.session.start({ cwd: 'C:/work/shop', surface: 'terminal', isInteractive: true } as never)
  expect((await pingo($, '')).text).toBe('Menú de Pingo abierto.')
  expect(opened).toMatchObject([{ id: 'pingo', focus: true, closeOnEscape: true }])

  const ui = await $.ui.mount({ plugin: 'penguin-buddy', component: 'Pane', requestId: 'pingo', surface: 'terminal', props: {} } as never)
  await ui.select({ key: 'jokes', value: 'ia' })
  await ui.select({ key: 'advisor', value: 'advisor on' })
  // Turned on from the menu, what it sends is still said, in the chat.
  expect(chat.join()).toMatch(/Envía a Anthropic/)
  await ui.select({ key: 'model', value: 'advisor opus' })
  await ui.select({ key: 'stat-PESCADO', value: 'stats pescado 40' })
  const shown = (await pingo($, 'stats')).text
  expect(shown).toMatch(/Chistes: IA/)
  expect(shown).toMatch(/encendido aquí \(opus\)/)
  expect(shown).toMatch(/PESCADO.* 40/)
  expect(asked.length).toBe(0)
  await ui.unmount()
})

test('with the scene mod, Pingo takes what suits the scene, starts at its thunder and greets visitors', async ($, on) => {
  // The bubble times its line by the real clock.
  world(on, 'x', Date.now())
  let held: unknown
  on('state.get', { plugin: 'scene' } as never, () => ({ value: { value: held, version: 1 } }) as never)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const now = { scene: 'jacaranda', event: null, visit: null, sky: null, isShared: true }
  expect(propOf(now)).toBe('jacaranda')
  expect(propOf({ ...now, sky: { falls: 'rain' } })).toBe('aguacero')
  expect(propOf({ ...now, scene: 'constructor' })).toBe(undefined)
  for (const name of ['aguacero', 'pinguino', 'jacaranda', 'monarca', 'cempasuchil', 'luciernaga']) {
    for (let at = 0; at < 9000; at += 130) {
      const cells = drawProp(name, at).flat()
      expect(cells.length).toBe(35)
      expect(cells.filter(Boolean).length > 4).toBe(true)
    }
  }
  held = { ...now, scene: 'aguacero', visit: { who: 'ovni', at: Date.now() } }
  const seen = async () => {
    const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
    await ui.resize({ columns: 46, rows: 24 })
    const found = [await ui.find({ in: 'pingo', type: 'Text', text: /█████/ }), await ui.find({ in: 'pingo', type: 'Text', text: /líder/ }), await ui.find({ in: 'pingo', type: 'Text', text: /Pingo/ })].map(Boolean)
    await ui.unmount()
    return found.join()
  }
  expect(await seen()).toBe('true,true,true')
  held = { ...now, scene: 'aguacero', isShared: false }
  expect(await seen()).toBe('false,false,true')
  held = undefined
  expect(await seen()).toBe('false,false,true')
  expect(toText(draw(NOON + 600, { isWorking: false, act: { kind: 'fright', at: NOON }, petAt: 0, activeAt: NOON }))).toMatch(/O O/)
})

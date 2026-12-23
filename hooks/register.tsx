import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Act, Stage } from '../types'
import {
  ADVISOR_MODELS,
  type AdvisorModel,
  AUTO_GAP_MS,
  costLine,
  fence,
  describe,
  folded,
  ledgerOf,
  noteEdit,
  projectOf,
  redact,
  review,
  setSettings,
  settingsOf,
  TIPS_A_DAY,
  tipsOf,
} from './advisor'
import { STAGE_COLUMNS } from './art'
import { lineFor, PROP_COLUMNS, propOf } from './props'
import { brief, PERSONA, pick, tidy, type Topic } from './jokes'
import { CHOICES, PET_COLUMNS, PET_ROWS } from './pet'

// What the AI mode may spend, over every session of the day together.
const AI_CALLS_A_DAY = 20
const AI_GAP_MS = 10 * 60_000
const AI_REPLY_TOKENS = 200
/** The longest an AI joke may be, in characters: some 35 words. */
const JOKE_LENGTH = 280
const JOKES_KEPT = 10
const TOPIC_LENGTH = 120
const EXCERPT = 300

const LINE_GAP_MS = 3 * 60_000
const ERROR_GAP_MS = 30_000
const LONG_TURN_MS = 2 * 60_000
const TIP_MS = 90_000

/** What each stat starts at; `/pingo stats <stat> <0-100>` changes it for this person. */
const STATS = [
  ['TORPEZA', 97],
  ['SARCASMO', 88],
  ['PACIENCIA', 12],
  ['DEBUGGING', 64],
  ['PESCADO', 100],
] as const

type Prefs = { isAi: boolean; isQuiet: boolean; isHidden: boolean; stats?: Record<string, number> }
type Usage = { day: string; calls: number; tokens: number; lastAt: number }

const stage = atom({ plugin: 'penguin-buddy', key: 'stage' } as const, {
  isHidden: false,
  act: null,
  line: null,
  activeAt: 0,
} as Stage)

const show = ($: EngineInterface, change: Partial<Stage>) => update($, stage, now => ({ ...now, ...change }))

async function prefsOf($: EngineInterface): Promise<Prefs> {
  return { isAi: false, isQuiet: false, isHidden: false, ...((await $.store.get('prefs')) as Partial<Prefs> | undefined) }
}

async function setPrefs($: EngineInterface, change: Partial<Prefs>): Promise<void> {
  await $.store.set('prefs', { ...(await prefsOf($)), ...change })
}

async function usageOf($: EngineInterface, now: number): Promise<{ usage: Usage; version: number }> {
  const { value, version } = await $.store.get('usage', { isVersioned: true })
  const held = value as Usage | undefined
  const day = new Date(now).toLocaleDateString('en-CA')
  return {
    usage: held?.day === day ? held : { day, calls: 0, tokens: 0, lastAt: held?.lastAt ?? 0 },
    version,
  }
}

// Module state: starts over on a reload, which costs at most one line said too soon.
let asked = ''
let lastAnswer = ''
let recent: string[] = []
let lastLineAt = 0
let lastErrorAt = 0

const say = async ($: EngineInterface, text: string, kind?: Act, ms?: number) => {
  const at = await $.clock.now()
  recent = [text, ...recent].slice(0, 10)
  lastLineAt = at
  await show($, { line: { text, at, ...(ms && { ms }) }, ...(kind && { act: { kind, at } }) })
}

/** A line in the chat for the person alone: the model never reads it. */
const toChat = ($: EngineInterface, text: string) =>
  $.session
    .append({ message: { type: 'system', name: 'penguin-buddy.say', content: [{ type: 'text', text: `🐧 Pingo: ${text}` }] } })
    .catch(() => undefined)

const ASKED_OUTCOME = {
  silent: 'Revisé y no veo nada importante que decirte. ¡Buen trabajo!',
  empty: 'No encontré cambios ni una petición que revisar.',
  spent: `Ya di los ${TIPS_A_DAY} consejos de hoy. Mañana sigo.`,
  failed: 'No pude terminar la revisión. Prueba otra vez en un rato.',
  unusable: 'Revisé, pero el consejo no citaba tu código y lo descarté. Prueba otra vez.',
  busy: 'Ya estoy revisando, un momento.',
  off: 'El advisor está apagado en este proyecto: /pingo advisor on',
} as const

/** A review in the background: a tip is said and kept; asked for, any other outcome is said too. */
const advise = async ($: EngineInterface, isAsked: boolean) => {
  const outcome = await review($, { asked, answer: lastAnswer }, isAsked)
  if (outcome.kind === 'tip') {
    // Asked for, the whole tip goes to the chat too, where it can be read at leisure.
    if (isAsked) await toChat($, describe(outcome.tip))
    return say($, `Tip: ${outcome.tip.title} · /pingo tip`, 'wave', TIP_MS)
  }
  if (isAsked) await say($, ASKED_OUTCOME[outcome.kind], undefined, outcome.kind === 'silent' ? TIP_MS : undefined)
}

const projectName = (key: string) => key.split(/[\\/]/).filter(Boolean).pop() ?? key

const advisorAnswer = async ($: EngineInterface, word: string): Promise<string> => {
  const { key } = await projectOf($)
  const name = projectName(key)
  if (word === 'on') {
    // Outside git the project is the session's folder: never your whole home folder or a drive.
    const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    if (folded(key) === folded(home ?? '\0') || /^([a-z]:)?$/.test(folded(key))) {
      return `No enciendo el advisor en ${key}: es tu carpeta personal o la raíz del disco, y enviaría cualquier archivo que Claude edite. Abre Claude Code dentro del proyecto.`
    }
    await setSettings($, now => ({ ...now, projects: { ...now.projects, [key]: true } }))
    return [
      `Advisor encendido en ${name}. Solo en este proyecto: en los demás sigue apagado.`,
      `Revisa al final de cada turno que cambie algo: como mucho 1 consejo cada ${AUTO_GAP_MS / 60_000} min y ${TIPS_A_DAY} al día entre todos tus proyectos. Si no ve nada importante, se calla.`,
      'Envía a Anthropic los cambios sin commitear, tu último mensaje y tus CLAUDE.md; nunca .env, claves ni lockfiles, y tapa lo que parezca un secreto.',
      'Revisión inmediata: /pingo advisor ahora · Apagar: /pingo advisor off',
    ].join('\n')
  }
  if (word === 'off') {
    await setSettings($, now => {
      const { [key]: _, ...rest } = now.projects
      return { ...now, projects: rest }
    })
    return `Advisor apagado en ${name}: no se envía nada de este proyecto.`
  }
  if (ADVISOR_MODELS.includes(word as AdvisorModel)) {
    await setSettings($, now => ({ ...now, model: word as AdvisorModel }))
    return `El advisor usará ${word} en todos los proyectos donde esté encendido.`
  }
  const { projects, model } = await settingsOf($)
  if (word === 'ahora') {
    if (!projects[key]) return ASKED_OUTCOME.off
    $.clock.after(0, () => advise($, true))
    return `Revisando ${name} con ${model}… el consejo aparecerá en el globo y en /pingo tip.`
  }
  if (word) return 'Uso: /pingo advisor [on|off|ahora|sonnet|opus|haiku]'
  const { ledger } = await ledgerOf($, await $.clock.now())
  return [
    `Advisor en ${name}: ${projects[key] ? 'encendido' : 'apagado'} · modelo ${model}`,
    `Consejos ${costLine(ledger)}`,
    `Encendido en: ${Object.keys(projects).map(projectName).join(', ') || 'ningún proyecto'}`,
    '',
    '/pingo advisor on | off       en este proyecto',
    '/pingo advisor ahora          revisar ya',
    '/pingo advisor sonnet | opus | haiku',
    '/pingo tip [aplicar]          el último consejo',
  ].join('\n')
}

const tipAnswer = async ($: EngineInterface, word: string): Promise<string> => {
  const { key } = await projectOf($)
  const tip = (await tipsOf($, key))[0]
  if (!tip) return 'Aún no tengo consejos para este proyecto. Prueba /pingo advisor ahora'
  if (word !== 'aplicar') return `${describe(tip)}\n\n/pingo tip aplicar → lo dejo escrito en tu prompt para que decidas si enviarlo`
  const text = `Pingo sugiere revisar esto${tip.file ? ` en ${tip.file}` : ''}: ${tip.title}. ${tip.why} Arreglo propuesto: ${tip.fix} Si no aplica, explícame por qué.`
  const { isFilled } = await $.prompt.fill({ text, mode: 'insert' })
  return isFilled ? 'Lo dejé en tu prompt. Revísalo y pulsa Enter si quieres que Claude lo aplique.' : text
}

/** A line from Haiku, or undefined where the day's calls are spent, it is too soon or no answer came. */
const askModel = async (
  $: EngineInterface,
  kind: 'joke' | 'song',
  { topic, situation, excerpt }: { topic?: string; situation?: string; excerpt?: string },
  isAsked: boolean,
) => {
  const now = await $.clock.now()
  const { usage, version } = await usageOf($, now)
  if (usage.calls >= AI_CALLS_A_DAY || (!isAsked && now - usage.lastAt < AI_GAP_MS)) return undefined
  // Claimed before the call, so two sessions never both take the last one.
  const claim = { ...usage, calls: usage.calls + 1, lastAt: now }
  if (!(await $.store.set('usage', claim, { ifVersion: version })).isSet) return undefined
  const past = ((await $.store.get('jokes')) as string[] | undefined) ?? []
  const held = (await prefsOf($)).stats
  const stats = Object.fromEntries(STATS.map(([name, initial]) => [name, held?.[name] ?? initial]))
  const ask = brief(kind, stats, { topic: topic && fence(topic), situation, past: past.map(fence) })
  const reply = await $.model.complete({
    model: 'haiku',
    system: PERSONA,
    prompt: excerpt ? `${ask}\n<sesion>\n${fence(excerpt)}\n</sesion>` : ask,
    maxTokens: AI_REPLY_TOKENS,
    effort: 'low',
    timeoutMs: 12_000,
  })
  const spent = (reply.usage?.input_tokens ?? 0) + (reply.usage?.output_tokens ?? 0)
  const { usage: after } = await usageOf($, now)
  await $.store.set('usage', { ...after, tokens: after.tokens + spent })
  const joke = reply.isAnswered ? tidy(reply.text, JOKE_LENGTH) : ''
  if (!joke) return undefined
  await $.store.set('jokes', [joke, ...past].slice(0, JOKES_KEPT))
  return joke
}

/** Now and then, a line about what just happened. */
const remark = async ($: EngineInterface, topic: Topic, situation: string, answer = '') => {
  const { isAi, isQuiet, isHidden } = await prefsOf($)
  if (isQuiet || isHidden) return
  const excerpt = redact(`Usuario: ${asked.slice(0, EXCERPT)}\nClaude: ${answer.slice(-EXCERPT)}`)
  const smart = isAi ? await askModel($, 'joke', { situation, excerpt }, false) : undefined
  if (smart) return say($, smart)
  if ((await $.clock.now()) - lastLineAt >= LINE_GAP_MS && Math.random() < 0.5) {
    await say($, pick(topic, recent))
  }
}

const card = async ($: EngineInterface) => {
  const { isAi, isQuiet, isHidden, stats } = await prefsOf($)
  const { key } = await projectOf($)
  const advisor = await settingsOf($)
  const { ledger } = await ledgerOf($, await $.clock.now())
  const { usage } = await usageOf($, await $.clock.now())
  const bars = STATS.map(([name, initial]) => {
    const value = stats?.[name] ?? initial
    const filled = Math.round(value / 10)
    return `${name.padEnd(10)}${'█'.repeat(filled)}${'░'.repeat(10 - filled)} ${String(value).padStart(3)}`
  })
  return [
    '♪ Pingo ♪   ★★★★★ legendary penguin ✦ shiny',
    '',
    ...bars,
    '',
    `Chistes: ${isQuiet ? 'en silencio' : isAi ? 'IA (Haiku)' : 'gratis, sin tokens'}${isHidden ? ' · escondido' : ''}`,
    `IA hoy:  ${usage.calls}/${AI_CALLS_A_DAY} llamadas · ${usage.tokens} tokens`,
    `Advisor: ${advisor.projects[key] ? `encendido aquí (${advisor.model})` : 'apagado aquí'} · ${costLine(ledger)}`,
    '',
    '/pingo                    menú para cambiarlo todo',
    '/pingo stats pescado 50   cambiar un stat (0 a 100)',
    '/pingo advisor            consejos útiles sobre tu proyecto',
    '/pingo tip                el último consejo',
    '/pingo ia | gratis        gastar tokens o no',
    '/pingo chiste [tema] | baila | canta [tema]',
    '/pingo silencio | habla   callarlo o no',
    '/pingo fuera | ven        esconderlo o no',
  ].join('\n')
}

const MENU = 'pingo'
let isInteractive = false

/** The settings menu, a dialog like /config; false where it cannot open (headless, a test), and the card is shown instead. */
const openMenu = async ($: EngineInterface): Promise<boolean> => {
  if (!isInteractive) return false
  const opened = await $.ui
    .open({ id: MENU, title: 'Pingo', focus: true, closeOnEscape: true, holdToasts: true, rows: 24 })
    .catch(() => ({ isPlaced: false }))
  return opened.isPlaced
}

/** A change made in the menu: the same words as the command, so both stay one behaviour. */
const choose = async ($: EngineInterface, words: string) => {
  // Pingo can write in the prompt only once the dialog is gone.
  if (words === 'tip aplicar') await $.ui.close({ id: MENU })
  const said = await answer($, words)
  // Songs, jokes and what turning the advisor on sends go to the chat; the menu's own values show the rest.
  if (words === 'canta' || words === 'chiste' || words === 'advisor on') await toChat($, said)
  else if (words !== 'baila' && !words.startsWith('stats ')) await say($, said.split('\n')[0] ?? '')
  // The menu shows the new usage and tip lines too.
  await $.ui.invalidate('ui.render')
}

const steps = (value: number) =>
  [...new Set([...Array.from({ length: 6 }, (_, index) => index * 20), value])]
    .sort((a, b) => a - b)
    .map(step => ({ value: String(step), label: String(step) }))

/** Changes one stat and shows the card, or just shows it where none is named. */
const setStat = async ($: EngineInterface, name: string, value: string): Promise<string> => {
  if (!name) return card($)
  const stat = STATS.find(([known]) => known === name.toUpperCase())?.[0]
  if (!stat || !/^\d{1,3}$/.test(value) || Number(value) > 100) {
    return `Uso: /pingo stats <stat> <0-100>\nStats: ${STATS.map(([known]) => known.toLowerCase()).join(', ')}`
  }
  await setPrefs($, { stats: { ...(await prefsOf($)).stats, [stat]: Number(value) } })
  return card($)
}

const answer = async ($: EngineInterface, args: string): Promise<string> => {
  const [word = '', name = '', value = ''] = args.split(/\s+/)
  // Whatever follows `chiste` or `canta`: any subject the person likes.
  const topic = redact(tidy(args.slice(args.indexOf(word) + word.length), TOPIC_LENGTH))
  switch (word) {
    case '':
      return (await openMenu($)) ? 'Menú de Pingo abierto.' : card($)
    case 'advisor':
      return advisorAnswer($, name)
    case 'tip':
      return tipAnswer($, name)
    case 'stats':
      return setStat($, name, value)
    case 'ia':
      await setPrefs($, { isAi: true, isQuiet: false })
      return `Chistes con IA activados: Haiku, 1 cada ${AI_GAP_MS / 60_000} min como mucho y ${AI_CALLS_A_DAY} al día. Envía un fragmento corto de tu último mensaje y de la respuesta, y sus últimos ${JOKES_KEPT} chistes para no repetirse. Elige tema con /pingo chiste <tema>. Para no gastar: /pingo gratis`
    case 'gratis':
      await setPrefs($, { isAi: false, isQuiet: false })
      return 'Chistes locales: cero tokens y nada sale de tu equipo. Para usar Haiku: /pingo ia'
    case 'silencio':
      await setPrefs($, { isQuiet: true })
      await show($, { line: null })
      return 'Pingo se calla, pero sigue bailando. Para que hable: /pingo habla'
    case 'habla':
      await setPrefs($, { isQuiet: false })
      await say($, pick('joke', recent))
      return 'Pingo vuelve a hablar.'
    case 'fuera':
      await setPrefs($, { isHidden: true })
      await show($, { isHidden: true })
      return 'Pingo se fue a pescar. Para que vuelva: /pingo ven'
    case 'ven':
      await setPrefs($, { isHidden: false })
      await show($, { isHidden: false })
      await say($, pick('hello', recent), 'wave')
      return '¡Pingo volvió!'
    case 'baila':
      await show($, { act: { kind: 'dance', at: await $.clock.now() } })
      return 'Pingo baila.'
    case 'canta': {
      const { isAi } = await prefsOf($)
      const song = (isAi && (await askModel($, 'song', { topic }, true))) || pick('song', recent)
      await say($, song, 'sing')
      return song
    }
    case 'chiste': {
      const { isAi } = await prefsOf($)
      const smart = isAi ? await askModel($, 'joke', { topic }, true) : undefined
      const joke = smart ?? pick('joke', recent)
      await say($, joke, 'done')
      if (smart || !topic) return joke
      return `${joke}\n(${isAi ? `Este es de los míos: la IA no respondió o ya usé los ${AI_CALLS_A_DAY} de hoy.` : 'Para elegir el tema necesito la IA: /pingo ia'})`
    }
    default:
      return `No conozco "${word}". Prueba /pingo para ver lo que sé hacer.`
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({
      name: 'pingo',
      description: 'Pingo, tu pingüino: chistes, baile, canto y consejos de tu proyecto',
      argumentHint: '[advisor|tip|stats|ia|gratis|chiste <tema>|baila|canta <tema>|silencio|habla|fuera|ven]',
    })
    isInteractive = e.isInteractive
    if (!e.isInteractive) return result
    const { isHidden, isQuiet } = await prefsOf($)
    await show($, { isHidden, activeAt: await $.clock.now() })
    if (!isHidden && !isQuiet) await say($, pick('hello'), 'wave')
    return result
  })

  on('prompt.submit', async ($, e, next) => {
    if (!e.isMeta && !e.command) asked = e.text.slice(0, EXCERPT)
    await show($, { activeAt: await $.clock.now() })
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (!ran.isError && !e.agentId && /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(e.tool)) noteEdit((e as { file_path?: unknown }).file_path)
    if (ran.isError && !e.agentId) {
      const at = await $.clock.now()
      if (at - lastErrorAt >= ERROR_GAP_MS) {
        lastErrorAt = at
        await show($, { act: { kind: 'error', at } })
        $.clock.after(0, () => remark($, 'error', `Acaba de fallar la herramienta ${e.tool}.`))
      }
    }
    return ran
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId || e.isAborted) return result
    const at = await $.clock.now()
    const topic = e.reason === 'error' ? 'error' : e.durationMs >= LONG_TURN_MS ? 'long' : 'done'
    await show($, { activeAt: at, act: { kind: topic === 'error' ? 'error' : 'done', at } })
    const situation =
      topic === 'error'
        ? 'El turno murió por un error.'
        : `Claude terminó un turno de ${Math.round(e.durationMs / 1000)} segundos.`
    // Its own dispatch, so the end of the turn never waits for a joke.
    lastAnswer = e.answer
    $.clock.after(0, () => remark($, topic, situation, e.answer))
    if (topic !== 'error') $.clock.after(0, () => advise($, false))
    return result
  })

  on('ui.message', async ($, e, next) => {
    // Only the words of Pingo's own menu: anything else a message carries is ignored.
    const asked = (e.data as { choice?: unknown } | null)?.choice
    const choice = CHOICES.flat().find(([word]) => word === asked)?.[0]
    if (choice === 'menu') await openMenu($)
    // Off the settings menu, what the review says goes in Pingo's bubble.
    else if (choice === 'consejo') await say($, (await answer($, 'advisor ahora')).split('\n')[0] ?? '', 'wave')
    else if (choice && choice !== 'cerrar') await choose($, choice)
    if ((e.data as { isPetted?: boolean } | null)?.isPetted) {
      await show($, { activeAt: await $.clock.now() })
      if (!(await prefsOf($)).isQuiet && Math.random() < 0.4) await say($, pick('pet', recent))
    }
    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'terminal' && e.surface !== 'desktop') return next(e)
    const { isHidden, ...shown } = await read($, stage)
    if (isHidden || e.props.maxColumns < STAGE_COLUMNS) return next(e)
    const { Box, Client } = $.ui.resolve(e)
    // Another mod's state: undefined where it is not installed.
    const { value: scene } = await $.state.get({ plugin: 'scene', key: 'now' } as const)
    const shared = scene?.isShared && scene.scene ? scene : undefined
    const prop = shared && e.props.maxColumns >= STAGE_COLUMNS + PROP_COLUMNS ? propOf(shared) : undefined
    const greeting = shared && !(await prefsOf($)).isQuiet ? lineFor(shared) : null
    if (greeting && greeting.at > (shown.line?.at ?? 0)) shown.line = greeting
    return (
      <Box width={STAGE_COLUMNS + (prop ? PROP_COLUMNS : 0)} height={1}>
        <Box position="absolute" right={0} bottom={0}>
          <Client
            key="pingo"
            module="./pet.tsx"
            width={Math.min(PET_COLUMNS, e.props.floatColumns)}
            height={PET_ROWS}
            props={{ ...shown, isWorking: e.props.isWorking, ...(prop && { prop }), ...(shared?.event && { omen: shared.event }) }}
          />
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: MENU }, async ($, e) => {
    const { Box, Text, Select, Button } = $.ui.resolve(e)
    const { isAi, isQuiet, isHidden, stats } = await prefsOf($)
    const { key } = await projectOf($)
    const advisor = await settingsOf($)
    const now = await $.clock.now()
    const { ledger } = await ledgerOf($, now)
    const { usage } = await usageOf($, now)
    const tip = (await tipsOf($, key))[0]
    const project = key.split(/[\\/]/).filter(Boolean).pop() ?? key
    const pickOf = (name: string, label: string, value: string, options: [string, string][], isFirst = false) => (
      <Select
        key={name}
        label={label.padEnd(16)}
        value={value}
        options={options.map(([words, text]) => ({ value: words, label: text }))}
        onSelect={words => choose($, words)}
        {...(isFirst && { autoFocus: true as const })}
      />
    )
    return (
      <Box flexDirection="column" paddingX={1}>
        <Text bold color="warning">♪ Pingo ♪  ★★★★★ legendary penguin ✦ shiny</Text>
        <Text dimColor>↑↓ o Tab para moverte · Enter para cambiar · Esc para salir. Cada cambio se guarda al momento.</Text>
        <Text dimColor>Proyecto: {project}</Text>
        {pickOf('jokes', 'Chistes', isQuiet ? 'silencio' : isAi ? 'ia' : 'gratis', [['gratis', 'Gratis (0 tokens)'], ['ia', 'IA con Haiku'], ['silencio', 'En silencio']], true)}
        {pickOf('shown', 'Visible', isHidden ? 'fuera' : 'ven', [['ven', 'Sí'], ['fuera', 'Escondido']])}
        {pickOf('advisor', 'Advisor aquí', advisor.projects[key] ? 'advisor on' : 'advisor off', [['advisor off', 'Apagado'], ['advisor on', 'Encendido']])}
        {pickOf('model', 'Modelo advisor', `advisor ${advisor.model}`, [['advisor sonnet', 'Sonnet (recomendado)'], ['advisor opus', 'Opus (más fino, gasta más)'], ['advisor haiku', 'Haiku (barato)']])}
        <Text> </Text>
        {STATS.map(([name, initial]) => {
          const value = stats?.[name] ?? initial
          return (
            <Select
              key={`stat-${name}`}
              label={name.padEnd(16)}
              value={`stats ${name.toLowerCase()} ${value}`}
              options={steps(value).map(step => ({ value: `stats ${name.toLowerCase()} ${step.value}`, label: step.label }))}
              onSelect={words => choose($, words)}
            />
          )
        })}
        <Text> </Text>
        <Text dimColor>Chistes IA hoy: {usage.calls}/{AI_CALLS_A_DAY} · Advisor: {costLine(ledger)}</Text>
        {tip ? (
          <Text wrap="truncate-end">💡 {tip.title}</Text>
        ) : (
          <Text dimColor>Aún no hay consejos en este proyecto.</Text>
        )}
        <Text> </Text>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          <Button key="now" label="Revisar ahora" onPress={() => choose($, 'advisor ahora')} />
          {tip && <Button key="apply" label="Tip a mi prompt" onPress={() => choose($, 'tip aplicar')} />}
          <Button key="joke" label="Chiste" onPress={() => choose($, 'chiste')} />
          <Button key="dance" label="Baila" onPress={() => choose($, 'baila')} />
          <Button key="sing" label="Canta" onPress={() => choose($, 'canta')} />
          <Button key="done" label="Listo" variant="primary" onPress={() => $.ui.close({ id: MENU })} />
        </Box>
      </Box>
    )
  })

  // Pingo's lines in the chat: drawn whole and in his colour, where the engine would show a dim first line.
  on('ui.render', { plugin: 'penguin-buddy', component: 'say' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const text = String((e.props as { text?: unknown }).text ?? '')
    return (
      <Box flexDirection="column">
        {text.split('\n').map((row, index) => (
          <Text color={index === 0 ? 'warning' : undefined}>{row}</Text>
        ))}
      </Box>
    )
  })

  // For the person alone: nothing Pingo says enters a request to the model.
  on('command.run', { command: 'pingo' }, async ($, e) => ({
    text: await answer($, e.args.trim().toLowerCase()),
    isTextDisplayOnly: true,
  }))
}

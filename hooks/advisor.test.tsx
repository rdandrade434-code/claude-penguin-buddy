import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { folded, redact } from './advisor'

const NOON = Date.UTC(2026, 11, 21, 17)
const MINUTE = 60_000
// A key-shaped fake, built in parts so no scanner takes it for a real one.
const FAKE_KEY = ['sk', 'ant', 'api03', 'x'.repeat(24)].join('-')
const PATCH = `@@ -1,3 +1,4 @@
 $id = $_GET['id'];
+$rows = $db->query("SELECT * FROM users WHERE id = $id");
+$apiKey = "${FAKE_KEY}";
 return $rows;`

type Reply = Record<string, unknown>
const tip = (evidence: string, title = 'Consulta SQL con datos del usuario sin preparar'): Reply => ({
  hasTip: true,
  category: 'security',
  severity: 'high',
  file: 'app/users.php',
  evidence,
  title,
  why: `Un id como 1 OR 1=1 devuelve todos los usuarios. ${'Detalle largo. '.repeat(12)}fin del porqué`,
  fix: 'Usa una consulta preparada con ? y bind del id.',
})

/** A project in git at `root` with one change, and a model that answers `replies` in turn. */
function world(on: On, replies: Reply[], root = 'C:/work/shop', stored = {}, isGit = true) {
  const asked: { model: string; prompt: string }[] = []
  mock.store(on, stored)
  const clock = mock.clock(on, { now: NOON })
  let usage = 10
  on('command.register', () => ({ value: { command: 'pingo' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: root }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('vcs.detect', () => (isGit ? { vcs: 'git', root, mainRoot: null, revision: 'abc', branch: 'main', defaultBranch: 'main', remote: null } : null) as never)
  on('vcs.diff', () => ({
    base: 'HEAD',
    files: [
      { path: 'app/users.php', renamedFrom: null, added: 2, removed: 0, isBinary: false, isUntracked: false, patch: PATCH },
      { path: '.env', renamedFrom: null, added: 1, removed: 0, isBinary: false, isUntracked: false, patch: '+DB_PASSWORD=hunter2' },
    ],
  }))
  on('fs.read', (_, e) => {
    if (isGit) throw new Error('ENOENT')
    return { value: `contents of ${e.path}` } as never
  })
  on('env.get', () => ({ value: undefined }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: {} as never, rateLimits: [{ kind: 'five_hour', percentUsed: usage }, { kind: 'seven_day', percentUsed: 3 }], cost: { usd: 0 } },
  }))
  on('model.complete', (_, e) => {
    asked.push(e)
    usage += 0.4
    const reply = replies.shift() ?? { hasTip: false }
    return {
      value: {
        isAnswered: true,
        text: JSON.stringify(reply),
        usage: { input_tokens: 9000, output_tokens: 800, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        isSchemaApplied: true,
      },
    } as never
  })
  return { asked, clock }
}

const turn = { answer: 'Listo, añadí la búsqueda de usuarios.', durationMs: 5000, isAborted: false, turnId: 't', reason: 'answer' } as const
const pingo = ($: any, args: string): Promise<{ text?: string }> => $.command.run({ command: 'pingo', args })
const start = ($: any) => $.session.start({ cwd: 'C:/work/shop', surface: 'terminal', isInteractive: true })

test('off until turned on for this project: nothing is sent', async ($, on) => {
  const { asked, clock } = world(on, [tip('$rows = $db->query("SELECT * FROM users WHERE id = $id");')])
  await start($)
  await $.turn.complete(turn)
  await clock.advance(1)
  expect((await pingo($, 'advisor ahora')).text).toMatch(/apagado en este proyecto/)
  await clock.advance(1)
  expect(asked.length).toBe(0)
  expect((await pingo($, 'advisor')).text).toMatch(/shop: apagado · modelo sonnet/)
})

test('a tip quotes the change, keeps secrets and .env out, and is measured on the 5h window', async ($, on) => {
  const { asked, clock } = world(on, [tip('$rows = $db->query("SELECT * FROM users WHERE id = $id");')])
  await start($)
  expect((await pingo($, 'advisor on')).text).toMatch(/Advisor encendido en shop/)
  await $.turn.complete(turn)
  await clock.advance(1)

  expect(asked.length).toBe(1)
  expect(asked[0]?.model).toBe('sonnet')
  expect(asked[0]?.prompt).toMatch(/SELECT \* FROM users/)
  expect(asked[0]?.prompt).not.toContain(FAKE_KEY)
  expect(asked[0]?.prompt).not.toMatch(/hunter2|\.env/)
  const shown = (await pingo($, 'tip')).text
  expect(shown).toMatch(/Consulta SQL con datos del usuario/)
  expect(shown).toMatch(/seguridad · prioridad alta · app\/users\.php/)
  expect(shown).toMatch(/fin del porqué/)
  expect((await pingo($, 'advisor')).text).toMatch(/hoy 1\/10 · ≈0\.4% de tus 5h/)
})

test('a tip that quotes nothing it was shown is dropped', async ($, on) => {
  const { asked, clock } = world(on, [tip('$users = User::all();')])
  await start($)
  await pingo($, 'advisor on')
  await pingo($, 'advisor ahora')
  await clock.advance(1)
  expect(asked.length).toBe(1)
  expect((await pingo($, 'tip')).text).toMatch(/Aún no tengo consejos/)
})

test('automatic reviews keep their gap, skip unchanged code, and stop at 10 a day', async ($, on) => {
  const { asked, clock } = world(on, [])
  await start($)
  await pingo($, 'advisor opus')
  await pingo($, 'advisor on')
  await $.turn.complete(turn)
  await clock.advance(1)
  await $.turn.complete(turn)
  await clock.advance(20 * MINUTE)
  await $.turn.complete(turn)
  await clock.advance(1)
  expect(asked.length).toBe(1)
  expect(asked[0]?.model).toBe('opus')

  for (let index = 0; index < 12; index++) {
    await pingo($, 'advisor ahora')
    await clock.advance(1)
  }
  expect(asked.length).toBe(10)
  expect((await pingo($, 'advisor')).text).toMatch(/hoy 10\/10/)
})

test('another project stays off', async ($, on) => {
  const { asked, clock } = world(on, [], 'C:/work/other', { advisor: { projects: { 'C:/work/shop': true }, model: 'sonnet' } })
  await start($)
  await $.turn.complete(turn)
  await clock.advance(1)
  expect(asked.length).toBe(0)
  expect((await pingo($, 'advisor')).text).toMatch(/other: apagado[^]*Encendido en: shop/)
})

test('secrets are hidden', () => {
  expect(redact('DB_PASSWORD=hunter22\npassword = input("password")')).toBe('DB_PASSWORD=[oculto]\npassword = input("password")')
  expect(redact("define( 'AUTH_KEY', 'p@ss-w0rd-salt' );")).toBe("define( 'AUTH_KEY', '[oculto]' );")
  expect(redact('mysql://root:hunter22@db:3306/app · ana.perez@example.com')).toBe('mysql://[oculto]@db:3306/app · [correo]')
  expect(redact(`const token = "abc123xyz"; key=${FAKE_KEY}`)).toBe('const token = "[oculto]"; key=[secreto oculto]')
  expect(redact("'password' => 'hunter22'")).toBe("'password' => '[oculto]'")
  const stripe = ['sk', 'live', 'x'.repeat(24)].join('_')
  expect(redact(`STRIPE_KEY=${stripe}\n$key = 'AbCdEf0123456789';`)).toBe("STRIPE_KEY=[secreto oculto]\n$key = '[oculto]';")
  expect(redact("curl -H 'Authorization: Bearer abcd1234efgh5678'")).toBe("curl -H 'Authorization: [secreto oculto]'")
  expect(redact('DB_PASSWORD=p4ss$word')).toBe('DB_PASSWORD=[oculto]')
  expect(folded('C:\\work\\shop\\..\\other/./x')).toBe('c:/work/other/x')
})

test('outside git, only files Claude edited inside the project are sent', async ($, on) => {
  const { asked, clock } = world(on, [], 'C:/work/notes', { advisor: { projects: { 'C:/work/notes': true }, model: 'haiku' } }, false)
  on('tool.call', () => ({ result: 'ok' }) as never)
  await start($)
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\work\\notes\\todo.md', old_string: 'a', new_string: 'b' } as never)
  await $.tool.call({ tool: 'Write', file_path: 'C:/Users/me/.claude/settings.json', content: '{}' } as never)
  await $.tool.call({ tool: 'Write', file_path: 'C:/work/notes-old/plan.md', content: 'x' } as never)
  await $.turn.complete(turn)
  await clock.advance(1)
  expect(asked.length).toBe(1)
  expect(asked[0]?.model).toBe('haiku')
  expect(asked[0]?.prompt).toMatch(/todo\.md/)
  expect(asked[0]?.prompt).not.toMatch(/settings\.json|notes-old|Users/)
})

test('never on at the root of a drive', async ($, on) => {
  world(on, [], 'C:/', {}, false)
  expect((await pingo($, 'advisor on')).text).toMatch(/No enciendo/)
  expect((await pingo($, 'advisor')).text).toMatch(/apagado/)
})

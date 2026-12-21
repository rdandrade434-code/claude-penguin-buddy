export type Topic = 'hello' | 'done' | 'long' | 'error' | 'pet' | 'song' | 'joke'

/** Spanish on purpose: these are Pingo's own words, shown to the person and to nobody else. */
export const LINES: Record<Topic, readonly string[]> = {
  hello: [
    '¡Llegué! Tarde, resbalando, pero llegué.',
    'Traje pescado y opiniones sobre tu código.',
    'Pingo en línea. El hielo aguanta... por ahora.',
    '¿Programamos o fingimos que programamos?',
  ],
  done: [
    'Listo. Yo supervisé con mucho sueño.',
    '¡Hecho! Pago en sardinas, por favor.',
    'Compiló. Nadie respire.',
    'Eso quedó más fino que mi aleta.',
    'Ya está. Ahora inventa tú los tests.',
    'Trabajo en equipo: Claude escribió, yo bailé.',
    'Otro turno, otra sardina.',
    'Funciona. No preguntes por qué, sonríe.',
  ],
  long: [
    'Eso tardó tanto que se derritió mi iglú.',
    'Me dio tiempo de componer un disco entero.',
    'He visto glaciares más rápidos.',
    'Desperté. ¿Seguimos en el mismo siglo?',
  ],
  error: [
    '¡Ay! Resbalé yo, pero el error es tuyo.',
    'Eso sonó a hielo quebrándose.',
    'No es un bug, es un charco sorpresa.',
    'Respira. Hasta los pingüinos caen de panza.',
    'El stack trace y yo tocamos fondo.',
    '¿Probaste a darle un pescado?',
    'Rojo. Como mi cara al caerme.',
  ],
  pet: [
    '¡Jiji! Cuidado, soy delicado y torpe.',
    'Más mimos y te compongo una balada.',
    'Esto cuenta como pausa activa.',
    'Ese clic sí que no tenía bugs.',
    '¡Otra vez! Digo... qué poco profesional.',
  ],
  song: [
    '♪ Na na na, null pointer... ♪',
    '♪ Se me cayó producción, uoh-oh ♪',
    '♪ Despacito... como tu query sin índice ♪',
    '♪ Commit, push, y a dormir la siesta ♪',
    '♪ Un merge conflict, dos merge conflicts... ♪',
  ],
  joke: [
    '¿Mi lenguaje favorito? C, porque sé nadar.',
    'Un pingüino entra a un bar. 404: bar no encontrado.',
    'No duermo, hago garbage collection.',
    'Mi iglú no tiene ventanas. Uso Linux.',
    'Guardé todo en caché. Cache de hielo.',
    'Hay 10 tipos de pingüinos: yo, y los que no bailan.',
    'Iba a contar un chiste UDP, pero quizá no llegue.',
    'CSS es fácil: centras el pingüino y lloras.',
  ],
}

/** Any line of `topic` but the one said last. */
export function pick(topic: Topic, last?: string): string {
  const fresh = LINES[topic].filter(line => line !== last)
  return fresh[Math.floor(Math.random() * fresh.length)] ?? ''
}

/** A model's reply as one short line, with nothing a drawing would refuse. */
export function tidy(text: string, max = 110): string {
  const line = text
    .replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ')
    .trim()
    .replace(/^["'«“\s]+|["'»”\s]+$/g, '')
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

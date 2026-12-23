# penguin-buddy

Pingo, un pingüino músico, torpe y sarcástico que vive junto al prompt de Claude Code. Es un mod independiente y no oficial: no toca tu buddy ni el binario de Claude Code.

Pingo es un ejemplo con el funcionamiento básico. La idea es que lo uses tal cual o lo tomes como base para [crear el buddy que quieras](#crea-tu-propio-buddy).

> Rama `christmas`: versión navideña temporal, con gorro rojo. La versión normal está en `main`.

```
    ▗▟█▙●
   (~~~~~)
   ( @ @ )
  /(  V  )\
    ^^ ^^
  ♪ Pingo ♪
```

★★★★★ legendary, shiny · TORPEZA 97 · SARCASMO 88 · PACIENCIA 12 · DEBUGGING 64 · PESCADO 100 (decorativos: no cambian su comportamiento)

## Qué hace

| Cuándo | Pingo |
| --- | --- |
| En reposo | Parpadea, tararea y, cada 24 s más o menos, saluda con su aleta derecha (la izquierda de tu pantalla) |
| Clic en su nombre | Menú rápido: **Cantar** (una canción ♪ y la canta), **Bailar** (baile con corazones, sin palabras), **Chiste** (de programación; con IA si está en modo IA), **Consejo** (el advisor revisa ya), **Más…** (el menú completo de `/pingo`). La canción, el chiste y el consejo también quedan en el chat, solo para ti |
| Clic en el cuerpo | Saltito con corazones |
| Clic en el globo | Lo cierra (se cierra solo a los 14 s) |
| Claude trabaja | Se balancea entre notas musicales |
| Termina un turno | Aletea y, a veces, suelta un chiste |
| Falla una herramienta | Se asusta y resbala de panza |
| 5 min sin actividad | Se duerme |

Con la opción de reducir movimiento de Claude Code activa, se queda quieto.

## Instalar

Requisitos: Claude Code con soporte de mods y pantalla completa (`/tui fullscreen`), o la pestaña Code de la app de escritorio.

**Desde una carpeta local** (se recarga al editarla). Añade la ruta absoluta a `~/.claude/settings.json`; en Windows las rutas se separan con `;`, en macOS y Linux con `:`.

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "C:\\Users\\<usuario>\\.claude\\my-mods\\penguin-buddy"
  }
}
```

**Desde GitHub**:

```
/plugin install penguin-buddy --marketplace rdandrade434-code/claude-penguin-buddy
```

Responde `y` para añadir el marketplace y elige el alcance de usuario. Usa una sola de las dos formas.

Después:

1. Abre una sesión nueva de Claude Code.
2. Si tienes un buddy oficial, escribe `/buddy` y elige la opción de no tener buddy, para que no salgan los dos.
3. Escribe `/pingo` para ver su tarjeta.

## Comandos

| Comando | Efecto |
| --- | --- |
| `/pingo` | **Menú** para cambiarlo todo con flechas y Enter: chistes, visible, advisor, modelo y stats. Cada cambio se guarda al momento; Esc o **Listo** para salir |
| `/pingo stats` | Tarjeta: stats, modo y gasto de IA de hoy |
| `/pingo stats pescado 50` | Cambia un stat, de 0 a 100 |
| `/pingo gratis` | Chistes locales, cero tokens (**por defecto**) |
| `/pingo ia` | Chistes y canciones con Haiku, gastan tokens |
| `/pingo chiste` · `baila` · `canta` | A petición |
| `/pingo chiste el lunes` · `canta tacos` | Del tema que quieras, en modo `ia` |
| `/pingo silencio` · `habla` | Callarlo o no |
| `/pingo fuera` · `ven` | Esconderlo o no |
| `/pingo advisor` | Estado del advisor en este proyecto y lo que gasta |
| `/pingo advisor on` · `off` | Encenderlo o apagarlo **en este proyecto** |
| `/pingo advisor ahora` | Revisar ya, sin esperar |
| `/pingo advisor sonnet` · `opus` · `haiku` | Modelo del advisor (por defecto `sonnet`) |
| `/pingo tip` | El último consejo completo: archivo, por qué y arreglo |
| `/pingo tip aplicar` | Lo deja escrito en tu prompt, sin enviarlo |

Las preferencias se guardan entre sesiones. Las respuestas de `/pingo` solo se muestran en pantalla: no entran en la conversación con el modelo.

## Advisor

Pingo también puede revisar lo que acaba de cambiar en tu proyecto y darte **un** consejo concreto: seguridad, errores, rendimiento, accesibilidad y UX, diseño o simplicidad, en ese orden de prioridad.

- **Apagado por defecto y por proyecto.** Se enciende con `/pingo advisor on` dentro del repositorio; en los demás proyectos sigue apagado. El modelo y el tope diario valen para todos.
- **Cuándo revisa:** al terminar un turno en que algo cambió (el diff de git; fuera de git, los archivos que Claude editó en la sesión). Como mucho uno cada 15 min y 10 al día entre todas tus sesiones y proyectos.
- **Qué recibe el modelo:** los cambios sin commitear, tu último mensaje, el final de la respuesta de Claude, el `CLAUDE.md` del proyecto y el tuyo, y los títulos de consejos anteriores para no repetirse. Nunca `.env`, claves, certificados, archivos con `secret`/`credential`/`password` en el nombre, volcados de datos (`.sql`, `.csv`, `.db`, logs), lockfiles, binarios ni `node_modules`/`vendor`/`dist`. Tapa contraseñas, tokens (incluidos `Bearer`, claves de Stripe y de GitLab), valores de `*_KEY`, credenciales en URLs y correos electrónicos antes de recortar cada archivo. No se enciende en tu carpeta personal ni en la raíz del disco. Fuera de git, solo archivos que Claude editó dentro de la carpeta del proyecto.
- **Todo queda en tu equipo** salvo esa llamada al modelo: los consejos y los proyectos encendidos se guardan en el almacenamiento local del mod, nunca en el repositorio.
- **`/pingo tip aplicar` no envía nada**: lo deja en tu prompt para que lo leas antes de pulsar Enter, porque un consejo nace de código que puede no ser tuyo.
- **Calidad:** debe citar una línea real de lo que vio; si no puede, el consejo se descarta. Si no hay nada importante, se calla. No da consejos genéricos.
- **Gasto:** cada revisión cuenta para tus límites. `/pingo advisor` muestra cuánto movió tu ventana de 5 h y de 7 días por consejo, medido en tu propia cuenta.

Los límites son las constantes al principio de `hooks/advisor.ts`.

## Chistes con IA

Cada chiste combina al azar un tema (oficina, café, memes, brainrot, TikTok, historia, cultura mexicana…) y un formato (haiku, titular, consejo pésimo, reseña de una estrella…), de 35 palabras como máximo. Recuerda los últimos 10 para no repetirse. Los stats cuentan: `SARCASMO` marca el tono, y con más `PESCADO`, `TORPEZA` o `DEBUGGING`, o menos `PACIENCIA`, esos rasgos salen más seguido.

## Con el mod scene

Si también tienes instalado el mod `scene` (paisajes detrás del chat), Pingo se pone a tono: saca un paraguas si llueve, invita a un amigo si nieva, cuida una maceta con la jacaranda, sigue a una mariposa, prende una vela o guarda una luciérnaga en un frasco. También se asusta con los rayos, festeja los commits y comenta cuando pasa un visitante raro.

Se apaga con `/scene pingo off`. Sin ese mod, Pingo funciona igual que siempre. Nada de esto gasta tokens.

## Tokens y privacidad

- **Gratis**: ninguna llamada al modelo; nada sale de tu equipo.
- **Advisor**: ver la sección anterior; solo en los proyectos donde lo enciendas.
- **IA**: al terminar un turno o fallar una herramienta, como mucho una llamada cada 10 min y 20 al día entre todas las sesiones, con respuestas de 200 tokens como máximo. `/pingo chiste` y `/pingo canta` no esperan los 10 min, pero cuentan para las 20. Toda llamada envía los últimos 10 chistes, guardados solo en tu equipo, y el tema que escribas. Cada llamada automática envía a Anthropic hasta 300 caracteres de tu último mensaje y 300 de la respuesta de Claude, y cuenta como uso tuyo.

Los límites son las constantes `AI_*` al principio de `hooks/register.tsx`.

## Crea tu propio buddy

Haz un fork o copia la carpeta y cambia lo que quieras:

| Para cambiar | Edita |
| --- | --- |
| Dibujo, colores, animaciones y nombre en pantalla | `hooks/art.ts` |
| Frases, personalidad de la IA, temas y formatos | `hooks/jokes.ts` |
| Stats iniciales, rareza, límites de gasto y nombre del comando | `hooks/register.tsx` |
| Clics, globo y tamaño | `hooks/pet.tsx` |

Si también cambias el nombre del mod, usa el mismo en `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `types/index.d.ts`, `hooks/pingo.test.tsx` y el `atom` de `hooks/register.tsx`. También puedes pedirle a Claude Code que lo haga: «convierte a Pingo en un gato pirata».

## Desarrollo

```
claude plugin validate .
claude plugin test .
```

## Desinstalar

Quita la ruta de `CLAUDE_CODE_PLUGIN_DIRS`, o `/plugin uninstall penguin-buddy` si lo instalaste desde GitHub.

## Licencia

[MIT](LICENSE)

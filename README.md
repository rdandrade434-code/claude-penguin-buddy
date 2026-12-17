# penguin-buddy

Pingo, un pingüino músico, torpe y sarcástico que vive junto al prompt de Claude Code. Es un mod independiente: no toca tu buddy oficial ni el binario de Claude Code.

```
    .---.
   ( @ @ )
   (  V  )
  /( >o< )\
    ^^ ^^
  ♪ Pingo ♪
```

★★★★★ legendary, shiny · TORPEZA 97 · SARCASMO 88 · PACIENCIA 12 · DEBUGGING 64 · PESCADO 100 (decorativos)

## Qué hace

| Cuándo | Pingo |
| --- | --- |
| En reposo | Parpadea, tararea y, cada 24 s más o menos, saluda con su aleta derecha (la izquierda de tu pantalla) |
| Clic en su nombre | Bailecito con corazones y notas |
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

**Desde GitHub**, si el repositorio está publicado:

```
/plugin install penguin-buddy --marketplace <owner>/<repo>
```

Responde `y` para añadir el marketplace y elige el alcance de usuario. Si el repositorio es privado, antes hacen falta `gh auth login` y `gh auth setup-git`. Usa una sola de las dos formas.

Después:

1. Abre una sesión nueva de Claude Code.
2. Si tienes un buddy oficial, escribe `/buddy` y elige la opción de no tener buddy, para que no salgan los dos.
3. Escribe `/pingo` para ver su tarjeta.

## Comandos

| Comando | Efecto |
| --- | --- |
| `/pingo` | Tarjeta: stats, modo y gasto de IA de hoy |
| `/pingo gratis` | Chistes locales, cero tokens (**por defecto**) |
| `/pingo ia` | Chistes con Haiku, gastan tokens |
| `/pingo chiste` · `baila` · `canta` | A petición |
| `/pingo silencio` · `habla` | Callarlo o no |
| `/pingo fuera` · `ven` | Esconderlo o no |

Las preferencias se guardan entre sesiones. Las respuestas de `/pingo` solo se muestran en pantalla: no entran en la conversación con el modelo.

## Tokens y privacidad

- **Gratis**: ninguna llamada al modelo; nada sale de tu equipo.
- **IA**: al terminar un turno o fallar una herramienta, como mucho una llamada cada 10 min y 20 al día entre todas las sesiones, con respuestas de 80 tokens como máximo. `/pingo chiste` no espera los 10 min, pero cuenta para las 20. Cada llamada automática envía a Anthropic hasta 300 caracteres de tu último mensaje y 300 de la respuesta de Claude, y cuenta como uso tuyo.

Los límites son las constantes `AI_*` al principio de `hooks/register.tsx`.

## Desarrollo

```
claude plugin validate .
claude plugin test .
```

- `hooks/register.tsx`: eventos, comando `/pingo`, límites de IA
- `hooks/pet.tsx`: animación, clics y globo
- `hooks/art.ts`: los fotogramas, función pura del tiempo
- `hooks/jokes.ts`: los chistes locales; añade los tuyos aquí

## Desinstalar

Quita la ruta de `CLAUDE_CODE_PLUGIN_DIRS`, o `/plugin uninstall penguin-buddy` si lo instalaste desde GitHub.

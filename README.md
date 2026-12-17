# Brasa y Marea

Juego de cartas para el navegador. Abrí `index.html` para jugar. Las reglas están en `REGLAS.md`.

| Archivo | Qué tiene |
|---|---|
| `src/cartas.ts` | Las cartas como datos y los mazos. El texto de cada carta se genera solo |
| `src/motor.ts` | Reglas puras: estado + acción = estado nuevo y eventos |
| `src/ia.ts` | El rival. Solo usa información que un jugador podría ver |
| `src/arte.ts` | Dibujos SVG |
| `src/interfaz.ts`, `estilo.css`, `pagina.html` | Pantalla |

Con Node (probado en la versión 26), sin instalar nada más:

- `npm run build` regenera `index.html`
- `npm test` prueba las reglas y la IA
- `npm run simular -- 2000` juega partidas IA contra IA y muestra el balance por carta

**Para agregar una carta:** sumala en `src/cartas.ts` (a la lista y a un mazo), dibujala en `src/arte.ts`, corré la simulación y reconstruí.

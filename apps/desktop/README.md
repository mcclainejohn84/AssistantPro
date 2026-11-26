# App de escritorio de AssistantPro

App para Mac y Windows hecha con Electron, React y Tailwind. Se arranca desde la raíz del proyecto con `pnpm dev`, que levanta también el servidor (ver el [README principal](../../README.md)).

## Cómo está hecha

- `src/main/`: proceso principal. Abre la ventana, espera a que el servidor esté listo y hace de puente con él: la interfaz nunca ve el token.
- `src/preload/`: expone `window.asistente` (llamadas a la API, abrir enlaces, información de la app).
- `src/renderer/`: la interfaz.
  - `paginas/`: Inicio, Tareas, Calendario, Hábitos, Noticias, Notas, Progreso y Ajustes.
  - `componentes/`: piezas comunes (tarjetas, casillas, gráficos, barra lateral, captura rápida…).
  - `lib/consultas.ts`: todas las llamadas al servidor con React Query, con actualización optimista al marcar tareas y hábitos.
  - `lib/recompensas.tsx`: avisos de puntos y celebración al subir de nivel.
  - `app.css`: colores, tipografías (Fraunces, Geist y Geist Mono) y animaciones.
- `configuracion.ts`: lee la dirección y el token del servidor de `apps/server/.env` (o de `ASISTENTE_SERVIDOR` y `ASISTENTE_TOKEN`).

## Comandos

```bash
pnpm dev:app                               # solo la app (el servidor en otra ventana)
pnpm --filter @asistente/desktop build     # compila en out/
pnpm --filter @asistente/desktop start     # abre la versión compilada
```

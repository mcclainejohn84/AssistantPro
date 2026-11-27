# AssistantPro

Asistente personal para organizar tu vida desde cualquier dispositivo: tareas, calendario, hábitos diarios, noticias de tus temas en español e inglés y notas, con puntos y niveles por ser constante. Los requisitos y el plan están en el documento del proyecto ("Asistente personal — Requisitos", pestaña "Plan del prototipo").

## Versión y estado

- **Versión actual, qué funciona y qué falta:** [ESTADO.md](ESTADO.md)
- **Historial de cambios:** [CHANGELOG.md](CHANGELOG.md)
- **Normas de trabajo en cada cambio:** [CLAUDE.md](CLAUDE.md)
- **Código:** <https://github.com/mcclainejohn84/AssistantPro>

El proyecto tiene una sola versión para todos sus paquetes y sigue SemVer: cada hito completado sube la versión menor (0.2.0, 0.3.0…), cada corrección sube el último número (0.2.1), y la 1.0.0 llegará cuando el prototipo se use a diario. Cada versión tiene su etiqueta en Git (`v0.2.0`), y el servidor la dice en `GET /salud`.

## Qué necesitas en el Mac

- Node.js 22.18 o posterior (la versión LTS actual vale): <https://nodejs.org>
- pnpm, con su instalador oficial: `curl -fsSL https://get.pnpm.io/install.sh | sh -`. Después ejecuta `source ~/.zshrc` o abre otra ventana de Terminal.
- Git

## Arrancar la app

```bash
pnpm install
pnpm dev
```

`pnpm dev` arranca a la vez el servidor y la app de escritorio, y la ventana de AssistantPro se abre sola en unos segundos. La primera vez se descarga Electron solo (unos 100 MB) y el servidor carga datos de ejemplo: seis semanas de hábitos, tareas, eventos y notas para que todo se vea vivo. Se pueden borrar y volver a cargar desde **Ajustes → Restablecer datos de demostración**.

Para cerrar todo, pulsa `Ctrl+C` en la Terminal.

| Comando | Qué arranca |
| --- | --- |
| `pnpm dev` | Servidor y app a la vez |
| `pnpm dev:servidor` | Solo el servidor |
| `pnpm dev:app` | Solo la app (el servidor tiene que estar arrancado en otra ventana) |

### Qué probar primero

1. **⌘K** y escribe "Dentista el martes a las 17:30": verás que lo entiende como un evento antes de pulsar Intro. Prueba también "Llamar al gestor el viernes, urgente" o "Meditar 10 minutos de lunes a viernes".
2. En **Hábitos**, marca "15 minutos de ejercicio": la racha llega a 14 días y ganas el premio de racha.
3. Completa tareas en **Inicio** hasta subir de nivel.
4. En **Noticias → Mis temas**, añade un tema que te interese, en español o en inglés.

Atajos: ⌘K captura rápida, ⌘1…⌘8 cambian de sección, Esc cierra ventanas. En Windows, Ctrl en lugar de ⌘.

## Configuración

Sin configurar nada, el servidor usa una base de datos local (PGlite, un Postgres que corre dentro del propio servidor) en `apps/server/.datos-dev`, el token de acceso `desarrollo` y el puerto 3050. La app lee la misma configuración, así que no hay que tocar nada.

Para cambiarla, copia `apps/server/.env.example` como `apps/server/.env`:

| Variable | Para qué sirve |
| --- | --- |
| `PUERTO` | Puerto del servidor (3050 por defecto) |
| `API_TOKEN` | Token de acceso (la app lo lee de aquí) |
| `DATABASE_URL` | Base de datos de Neon; si falta, se usa la local |
| `DATOS_DEMO` | `no` para no cargar los datos de ejemplo en el primer arranque |

## La API

El servidor escucha en <http://127.0.0.1:3050>: ábrelo en el navegador para ver la versión y todas las rutas. Todas, salvo `/` y `/salud`, piden la cabecera `Authorization: Bearer <token>`.

```bash
TOKEN=desarrollo

# Captura rápida: el servidor decide si es tarea, evento, hábito o nota
curl -X POST localhost:3050/captura \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"texto": "Dentista el martes a las 17:30"}'

# Tareas de hoy
curl "localhost:3050/tareas?vista=hoy" -H "Authorization: Bearer $TOKEN"
```

| Rutas | Qué hacen |
| --- | --- |
| `GET /`, `GET /salud` | Página de inicio y estado del servidor (sin token) |
| `/notas` | Notas: listar y buscar (`?q=`, `?etiqueta=`), crear, editar y borrar |
| `/tareas` | Tareas por vista (`?vista=hoy\|proximas\|pendientes\|completadas\|todas`), listas, resumen de hoy y `POST /tareas/:id/completar` |
| `/citas` | Eventos del calendario entre dos días (`?desde=&hasta=`), crear, editar y borrar |
| `/habitos` | Hábitos con rachas y cumplimiento, y `POST /habitos/:id/marcar` |
| `/intereses`, `GET /noticias` | Temas que te interesan y sus noticias (`?idioma=es\|en`, `?interes=`) |
| `GET /progreso` | Nivel, puntos, racha, logros y actividad |
| `POST /captura` | Interpreta una frase y crea lo que corresponda |
| `/ajustes`, `POST /demo/restablecer` | Tu nombre y restablecer los datos de ejemplo |
| `GET /cambios` | Cambios posteriores a una secuencia, para sincronizar |

Si envías `version` al editar o borrar y el registro ha cambiado entretanto, el servidor responde `409 conflicto_de_version` con la versión actual. Los errores siempre llegan como `{ "error": { "codigo", "mensaje", "detalles" } }`.

## Pruebas y comprobaciones

```bash
pnpm test        # comprueba la versión y pasa las pruebas (con una base de datos en memoria)
pnpm typecheck   # comprobación de tipos
pnpm build       # compila el servidor (apps/server/dist) y la app (apps/desktop/out)

pnpm version:nueva 0.3.0   # cambia la versión de todos los paquetes
```

## Problemas frecuentes

| Qué ves | Qué hacer |
| --- | --- |
| `zsh: command not found: pnpm` justo después de instalarlo | Ejecuta `source ~/.zshrc` o abre otra ventana de Terminal |
| "El puerto 3050 ya está en uso" | El servidor ya está arrancado en otra ventana, o ese puerto lo usa otro programa. Ciérralo o pon `PUERTO=3051` en `apps/server/.env` |
| La app dice que no se puede conectar con el servidor | Arranca con `pnpm dev`, o abre otra Terminal con `pnpm dev:servidor` |
| `Electron uninstall` o "No se ha podido descargar Electron" | Falta el programa de Electron. Comprueba la conexión a internet y vuelve a ejecutar `pnpm dev`: se descarga solo |
| Las noticias dicen "titulares de ejemplo" | No hay conexión con Google Noticias. Comprueba internet y pulsa el botón de recargar |
| `ruta_no_encontrada` | Esa dirección no existe. Abre `/` para ver las rutas disponibles |
| `no_autorizado` | Falta el token. Añade la cabecera `Authorization: Bearer <token>` (en desarrollo, si no configuras uno, es `desarrollo`) |

## Estructura

```text
asistente/
├── scripts/               herramientas del proyecto (versiones)
├── apps/
│   ├── server/            servidor: API, datos, puntos y noticias
│   │   ├── src/db/        esquema de datos y conexión
│   │   ├── src/<módulo>/  notas, tareas, citas, hábitos, intereses, noticias, progreso, captura, ajustes
│   │   ├── src/demo/      datos de ejemplo
│   │   ├── drizzle/       migraciones SQL generadas
│   │   └── test/          pruebas automáticas
│   └── desktop/           app de escritorio (Electron + React + Tailwind)
│       ├── src/main/      proceso principal: ventana y puente con el servidor
│       ├── src/preload/   lo que la interfaz puede pedir al proceso principal
│       └── src/renderer/  la interfaz: páginas, componentes y consultas
└── packages/
    └── shared/            tipos, validaciones, fechas, puntos e intérprete de frases comunes a la app y el servidor
```

Si cambias el esquema (`apps/server/src/db/schema.ts`), genera la migración con `pnpm --filter @asistente/server db:generar`.

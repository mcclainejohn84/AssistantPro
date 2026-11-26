# Asistente personal

Asistente para apuntar notas, citas y recordatorios desde cualquier dispositivo, con los mismos datos en el Mac y en el PC. Los requisitos y el plan están en el documento del proyecto ("Asistente personal — Requisitos", pestaña "Plan del prototipo").

## Versión y estado

- **Versión actual, qué funciona y qué falta:** [ESTADO.md](ESTADO.md)
- **Historial de cambios:** [CHANGELOG.md](CHANGELOG.md)
- **Normas de trabajo en cada cambio:** [CLAUDE.md](CLAUDE.md)

El proyecto tiene una sola versión para todos sus paquetes y sigue SemVer: cada hito completado sube la versión menor (0.2.0, 0.3.0…), cada corrección sube el último número (0.1.2), y la 1.0.0 llegará cuando el prototipo se use a diario. Cada versión tiene su etiqueta en Git (`v0.1.1`), y el servidor la dice en `GET /salud`.

## Qué necesitas en el Mac

- Node.js 22.18 o posterior (la versión LTS actual vale): <https://nodejs.org>
- pnpm, con su instalador oficial: `curl -fsSL https://get.pnpm.io/install.sh | sh -`. Después ejecuta `source ~/.zshrc` o abre otra ventana de Terminal.
- Git

## Arrancar el servidor en tu Mac

```bash
pnpm install
pnpm dev
```

Sin configurar nada, el servidor usa una base de datos local (PGlite, un Postgres que corre dentro del propio servidor) en `apps/server/.datos-dev` y el token de acceso `desarrollo`. Escucha en <http://127.0.0.1:3050>: ábrelo en el navegador para ver la versión y las rutas disponibles.

Para usar la base de datos de Neon, copia `apps/server/.env.example` como `apps/server/.env` y rellena `DATABASE_URL` y `API_TOKEN`. Las tablas se crean solas al arrancar.

## Probar la API a mano

```bash
TOKEN=desarrollo

# Crear una nota
curl -X POST localhost:3050/notas \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"texto": "Dentista el martes a las 17:30", "etiquetas": ["salud"]}'

# Buscar
curl "localhost:3050/notas?q=dentista" -H "Authorization: Bearer $TOKEN"
```

| Método y ruta | Qué hace |
| --- | --- |
| `GET /` | Página de inicio con la versión y las rutas (no pide token) |
| `GET /salud` | Dice si el servidor está vivo y qué versión ejecuta (no pide token) |
| `GET /notas?q=&etiqueta=&limite=` | Lista las notas, de la más reciente a la más antigua; `q` busca en el texto y las etiquetas |
| `GET /notas/:id` | Lee una nota |
| `POST /notas` | Crea una nota: `{ texto, etiquetas?, id? }` |
| `PATCH /notas/:id` | Cambia texto o etiquetas: `{ texto?, etiquetas?, version? }` |
| `DELETE /notas/:id?version=` | Borra la nota (borrado lógico) |
| `GET /cambios?desde=&limite=` | Cambios posteriores a una secuencia, para sincronizar |

Si envías `version` al editar o borrar y la nota ha cambiado entretanto, el servidor responde `409 conflicto_de_version` con la versión actual. Los errores siempre llegan como `{ "error": { "codigo", "mensaje", "detalles" } }`.

## Pruebas y comprobaciones

```bash
pnpm test        # comprueba la versión y pasa las pruebas (con una base de datos en memoria)
pnpm typecheck   # comprobación de tipos
pnpm build       # genera apps/server/dist

pnpm version:nueva 0.2.0   # cambia la versión de todos los paquetes
```

## Problemas frecuentes

| Qué ves | Qué hacer |
| --- | --- |
| `zsh: command not found: pnpm` justo después de instalarlo | Ejecuta `source ~/.zshrc` o abre otra ventana de Terminal |
| "El puerto 3050 ya está en uso" | El servidor ya está arrancado en otra ventana, o ese puerto lo usa otro programa. Ciérralo o pon `PUERTO=3051` en `apps/server/.env` |
| `ruta_no_encontrada` | Esa dirección no existe. Abre `/` para ver las rutas disponibles |
| `no_autorizado` | Falta el token. Añade la cabecera `Authorization: Bearer <token>` (en desarrollo, si no configuras uno, es `desarrollo`) |

## Estructura

```text
asistente/
├── scripts/             herramientas del proyecto (versiones)
├── apps/
│   ├── server/          servidor: API, sincronización y, más adelante, intérprete y recordatorios
│   │   ├── src/db/      esquema de datos y conexión
│   │   ├── src/notas/   API de notas
│   │   ├── src/cambios/ registro de cambios para sincronizar
│   │   ├── drizzle/     migraciones SQL generadas
│   │   └── test/        pruebas automáticas
│   └── desktop/         app Electron (hito 3)
└── packages/
    └── shared/          tipos y validaciones comunes a la app y el servidor
```

Si cambias el esquema (`apps/server/src/db/schema.ts`), genera la migración con `pnpm --filter @asistente/server db:generar`.

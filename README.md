# Asistente personal

Asistente para apuntar notas, citas y recordatorios desde cualquier dispositivo, con los mismos datos en el Mac y en el PC. Los requisitos y el plan están en el documento del proyecto ("Asistente personal — Requisitos", pestaña "Plan del prototipo").

## Estado

| Hito | Contenido | Estado |
| --- | --- | --- |
| 0 | Estructura del repositorio y configuración común | Hecho |
| 1 | Servidor, esquema de datos y API de notas | Hecho |
| 2 | Intérprete con Claude | Pendiente |
| 3 | App de escritorio (Electron) | Pendiente |
| 4 | Sincronización en tiempo real | Pendiente |
| 5 | Google Calendar, recordatorios y despliegue | Pendiente |

## Qué necesitas en el Mac

- Node.js 22.18 o posterior (la versión LTS actual vale): <https://nodejs.org>
- pnpm: `npm install -g pnpm`
- Git

## Arrancar el servidor en tu Mac

```bash
pnpm install
pnpm dev
```

Sin configurar nada, el servidor usa una base de datos local (PGlite, un Postgres que corre dentro del propio servidor) en `apps/server/.datos-dev` y el token de acceso `desarrollo`. Escucha en <http://127.0.0.1:3000>.

Para usar la base de datos de Neon, copia `apps/server/.env.example` como `apps/server/.env` y rellena `DATABASE_URL` y `API_TOKEN`. Las tablas se crean solas al arrancar.

## Probar la API a mano

```bash
TOKEN=desarrollo

# Crear una nota
curl -X POST localhost:3000/notas \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"texto": "Dentista el martes a las 17:30", "etiquetas": ["salud"]}'

# Buscar
curl "localhost:3000/notas?q=dentista" -H "Authorization: Bearer $TOKEN"
```

| Método y ruta | Qué hace |
| --- | --- |
| `GET /salud` | Comprueba que el servidor está vivo (no pide token) |
| `GET /notas?q=&etiqueta=&limite=` | Lista las notas, de la más reciente a la más antigua; `q` busca en el texto y las etiquetas |
| `GET /notas/:id` | Lee una nota |
| `POST /notas` | Crea una nota: `{ texto, etiquetas?, id? }` |
| `PATCH /notas/:id` | Cambia texto o etiquetas: `{ texto?, etiquetas?, version? }` |
| `DELETE /notas/:id?version=` | Borra la nota (borrado lógico) |
| `GET /cambios?desde=&limite=` | Cambios posteriores a una secuencia, para sincronizar |

Si envías `version` al editar o borrar y la nota ha cambiado entretanto, el servidor responde `409 conflicto_de_version` con la versión actual. Los errores siempre llegan como `{ "error": { "codigo", "mensaje", "detalles" } }`.

## Pruebas y comprobaciones

```bash
pnpm test        # pruebas automáticas (usan una base de datos en memoria)
pnpm typecheck   # comprobación de tipos
pnpm build       # genera apps/server/dist
```

## Estructura

```text
asistente/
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

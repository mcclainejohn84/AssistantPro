# AssistantPro

Asistente personal para organizar tu vida desde cualquier dispositivo: tareas, calendario, hábitos diarios, un feed de noticias con foto de tus temas en tus idiomas, y notas, con puntos y niveles por ser constante. Los requisitos y el plan están en el documento del proyecto ("Asistente personal — Requisitos", pestaña "Plan del prototipo").

## Versión y estado

- **Versión actual, qué funciona y qué falta:** [ESTADO.md](ESTADO.md)
- **Historial de cambios:** [CHANGELOG.md](CHANGELOG.md)
- **Normas de trabajo en cada cambio:** [CLAUDE.md](CLAUDE.md)
- **Seguridad: qué se protege y cómo:** [SEGURIDAD.md](SEGURIDAD.md)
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

`pnpm dev` arranca a la vez el servidor y la app de escritorio, y la ventana de AssistantPro se abre sola en unos segundos. La primera vez se descarga Electron solo (unos 100 MB) y el servidor carga la **demo**: seis semanas de hábitos, tareas, eventos y notas de ejemplo para que todo se vea vivo. Se pueden volver a cargar desde **Ajustes → Datos de ejemplo**.

Hay dos formas de entrar:

- **Modo local:** la demo, con los datos de ejemplo, sin Google y solo en este equipo. Sin configurar nada es la única, y la app entra sola.
- **Con Google:** tu cuenta de verdad. Empieza vacía, como la de cualquier usuario nuevo, y se sincroniza con tu Google Calendar. Desde ella se invita a otras personas. Para activarla, sigue [Entrar con Google](#entrar-con-google).

Con Google configurado, la pantalla de entrada ofrece las dos en este equipo: **Entrar con Google** y **Entrar en modo local**. Para pasar de una a otra, cierra sesión (abajo en la barra lateral). Son cuentas separadas: lo que haces en una no aparece en la otra.

Cuando una versión nueva trae dependencias nuevas, `pnpm dev` las instala solo antes de arrancar.

Para cerrar todo, pulsa `Ctrl+C` en la Terminal.

| Comando | Qué arranca |
| --- | --- |
| `pnpm app` | Solo la app, contra el servidor en la nube (ver [En la nube](#en-la-nube-cloudflare)) |
| `pnpm dev` | Servidor (en el Mac) y app a la vez |
| `pnpm dev:servidor` | Solo el servidor |
| `pnpm dev:app` | Solo la app (el servidor tiene que estar arrancado en otra ventana) |

### Qué probar primero

1. **⌘K** y escribe "Dentista el martes a las 17:30": verás que lo entiende como un evento antes de pulsar Intro. Prueba también "Llamar al gestor el viernes, urgente" o "Meditar 10 minutos de lunes a viernes".
2. En **Hábitos**, marca "15 minutos de ejercicio": la racha llega a 14 días y ganas el premio de racha.
3. Completa tareas en **Inicio** hasta subir de nivel.
4. En **Noticias → Temas e idiomas**, elige tus idiomas y escribe un tema que te interese (se traduce solo). Si una noticia no te interesa, quítala con la ✕; si no te interesa nada de ese medio, ocúltalo con el ojo tachado.
5. En **Tareas**, abre una tarea, pulsa **Sin fecha** y ponle un recordatorio **Cada día** o **Cada semana**: a esa hora te llega un aviso (con la app abierta).
6. En **Calendario**, abre un evento y despliega **Color e icono**: hay 16 colores y 67 iconos (los mismos que en los hábitos). Con Google Calendar conectado, el color también se ve en Google.

Atajos: ⌘K captura rápida, ⌘1…⌘8 cambian de sección, Esc cierra ventanas. En Windows, Ctrl en lugar de ⌘.

## Entrar con Google

Se hace una vez y tarda unos 10 minutos. Necesitas tu cuenta de Google.

**1. Crea el proyecto en Google Cloud**

1. Entra en <https://console.cloud.google.com> y crea un proyecto llamado `AssistantPro`.
2. En **APIs y servicios → Biblioteca**, busca **Google Calendar API** y pulsa **Habilitar**.

**2. Configura la pantalla de permiso (Google Auth Platform)**

1. Ve a **Google Auth Platform** (o **APIs y servicios → Pantalla de consentimiento de OAuth**) y pulsa **Comenzar**.
2. **Información de la aplicación:** nombre `AssistantPro` y tu correo como correo de asistencia.
3. **Público:** elige **Externo**.
4. **Datos de contacto:** tu correo. Acepta las condiciones y crea.
5. En **Acceso a datos → Añadir o quitar permisos**, marca `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`, `.../auth/calendar.events` y `.../auth/calendar.calendarlist.readonly` (para traer tus festivos), y guarda.
6. En **Público**, pulsa **Publicar aplicación** (pasa a "En producción"). Si la dejas "En prueba", Google retira el permiso del calendario cada 7 días.

**3. Crea las credenciales**

1. En **Clientes → Crear cliente**, tipo **Aplicación web**, nombre `AssistantPro servidor`.
2. En **URIs de redireccionamiento autorizados**, añade exactamente: `http://127.0.0.1:3050/auth/google/callback`
3. Pulsa **Crear** y copia el **ID de cliente** y el **secreto de cliente**. Guarda el secreto en ese momento: Google puede no volver a mostrarlo.

**4. Ponlas en el servidor**

Copia `apps/server/.env.example` como `apps/server/.env` y rellena:

```bash
GOOGLE_CLIENT_ID=123456789-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-…
ADMIN_EMAIL=tu.correo@gmail.com
```

El `.env` nunca se sube a GitHub. No pegues el secreto en ningún chat ni documento.

**5. Entra**

Arranca con `pnpm dev` y pulsa **Entrar con Google**. Se abre tu navegador; elige tu cuenta y acepta el acceso al calendario.

Como la app no ha pasado la verificación de Google, verás el aviso **"Google no ha verificado esta aplicación"**. Es normal en una app personal: pulsa **Configuración avanzada → Ir a AssistantPro**. Google permite así hasta 100 usuarios.

Como administrador entras con una cuenta nueva y vacía, y tu Google Calendar empieza a sincronizarse. La demo sigue en el modo local, tal y como estaba.

**Festivos**

Los festivos que ves en Google Calendar (los de tus calendarios de festivos, como «Festivos en España») salen también en el Calendario de AssistantPro. Para eso, AssistantPro tiene que poder ver la lista de tus calendarios. Si configuraste Google antes de la 0.3.10:

1. En Google Cloud, **Google Auth Platform → Acceso a datos → Añadir o quitar permisos**, busca `calendar.calendarlist.readonly`, márcalo y guarda.
2. En la app, **Ajustes → Tu cuenta → Festivos → Dar permiso**, y acepta en Google.

Para añadir o quitar calendarios de festivos (por ejemplo, los de tu comunidad), hazlo en Google Calendar: **Configuración → Añadir calendario → Explorar calendarios de interés**. La app los trae cada 12 horas, o al pulsar **Sincronizar**.

**Las siguientes veces no hace falta pasar por Google.** Este equipo recuerda tu cuenta: al cerrar sesión, la pantalla de entrada enseña **«Continuar como…»** y entras con un clic.

Google solo vuelve a hacer falta en estos casos:
- en un equipo nuevo;
- tras 90 días sin usar este;
- si pulsas **Salir y olvidar este equipo** (en Ajustes → Tus equipos) o la ✕ junto a tu cuenta en la pantalla de entrada;
- si cierras la sesión de este equipo desde otro.

Cuando haga falta, Google ya no te enseña cada vez la pantalla de permisos: solo al conectar el calendario por primera vez o al volver a conectarlo.

### Invitar a alguien

1. En **Ajustes → Invitar a alguien**, escribe su correo de Google y pulsa **Invitar**.
2. Se copia un mensaje listo para enviárselo por correo o por WhatsApp.
3. Esa persona abre AssistantPro y pulsa **Entrar con Google** con ese mismo correo, en los próximos 30 días.

Cada persona solo ve sus propios datos. Desde **Ajustes → Personas con acceso** puedes quitar el acceso a alguien, y se cierran sus sesiones al momento.

Mientras el servidor esté en tu Mac, los demás solo pueden entrar desde tu Mac. Para que entren desde sus equipos hace falta el servidor en la nube (hito 4).

## En la nube (Cloudflare)

Desde la 0.4.0 el servidor puede vivir en Cloudflare (Workers, con la base de datos D1), en el plan gratuito. Así tus datos están en cualquier equipo y, en la 0.4.2, también en el móvil. Hace falta tener ya configurado [Entrar con Google](#entrar-con-google).

En la carpeta del proyecto en el Mac:

```bash
pnpm install
pnpm nube:configurar
```

El script hace todo, y se puede repetir sin problema:

1. Te pide entrar en Cloudflare (se abre el navegador) si aún no lo has hecho.
2. Crea o actualiza las tablas en la base de datos de la nube (`assistantpro-db`).
3. Sube el servidor (`assistantpro`) y averigua su dirección, `https://assistantpro.<tu-subdominio>.workers.dev`.
4. Guarda en Cloudflare los secretos de `apps/server/.env` y la clave de cifrado del Mac. Los lee de los archivos y se los pasa a Cloudflare directamente: no salen en pantalla, ni en ningún chat, ni en GitHub.
5. Copia tus datos del Mac a la nube, solo si la nube está vacía. Los del Mac se quedan como copia de seguridad.
6. Apunta la dirección en `apps/server/.env` (`NUBE_URL=…`), para que la app use la nube.

Al terminar, añade en Google Cloud (APIs y servicios → Credenciales → tu cliente OAuth → URIs de redirección autorizados) la dirección que enseña, terminada en `/auth/google/callback`. Después abre la app con `pnpm app` y entra con Google.

- Para volver al servidor del Mac, borra la línea `NUBE_URL` de `apps/server/.env` y arranca con `pnpm dev`.
- Para subir una versión nueva del servidor: `pnpm --filter @asistente/server desplegar`.
- Los secretos se pueden ver (solo sus nombres) y cambiar en el panel de Cloudflare: Workers & Pages → assistantpro → Settings → Variables and Secrets.

## Configuración

Sin `.env`, el servidor usa una base de datos local (SQLite) en `apps/server/.datos-dev/asistente.db` (si había una base de datos de la 0.3.x en esa carpeta, la primera vez se copia sola), el puerto 3050 y solo el modo local. La app lee la misma configuración, así que no hay que tocar nada.

Para cambiarla, copia `apps/server/.env.example` como `apps/server/.env`:

| Variable | Para qué sirve |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Entrar con Google (si faltan, solo el modo local) |
| `ENTRADA_LOCAL` | `no` para quitar el modo local (la demo) cuando hay Google. Fuera de este equipo y en producción no existe nunca |
| `ADMIN_EMAIL` | Tu correo de Google: el administrador, que puede invitar |
| `URL_PUBLICA` | Dirección del servidor para la vuelta de Google (en el Mac no hace falta) |
| `CLAVE_CIFRADO` | Clave para cifrar los tokens de Google; en el Mac se crea sola, en la nube es obligatoria |
| `PUERTO` | Puerto del servidor (3050 por defecto) |
| `NUBE_URL` | Dirección del servidor en Cloudflare: la app la usa en lugar del servidor del Mac (la pone `pnpm nube:configurar`) |
| `DATOS_DEMO` | `no` para no cargar los datos de ejemplo de la demo en el primer arranque |

## La API

El servidor escucha en <http://127.0.0.1:3050>: ábrelo en el navegador para ver la versión y todas las rutas. Todas, salvo `/`, `/salud` y las de entrar, piden una sesión: la cabecera `Authorization: Bearer <token>`.

Con el modo local puedes pedir una sesión de la demo desde la Terminal:

```bash
TOKEN=$(curl -s -X POST localhost:3050/auth/local -H 'x-assistantpro: 1' \
  -H 'content-type: application/json' -d '{"dispositivo":"Terminal","plataforma":"mac"}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')

# Captura rápida: el servidor decide si es tarea, evento, hábito o nota
curl -X POST localhost:3050/captura \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"texto": "Dentista el martes a las 17:30"}'

# Tareas de hoy
curl "localhost:3050/tareas?vista=hoy" -H "Authorization: Bearer $TOKEN"
```

| Rutas | Qué hacen |
| --- | --- |
| `GET /`, `GET /salud` | Página de inicio y estado del servidor (sin sesión) |
| `/auth/…` | Entrar con Google (`iniciar`, `callback`, `canjear`) o en modo local (`local`); quién soy (`yo`), salir y mis equipos (`sesiones`) |
| `/invitaciones`, `/usuarios` | Invitar y gestionar el acceso (solo administradores) |
| `/calendario/google` | Estado de Google Calendar, `POST …/sincronizar` y desconectar |
| `/notas` | Notas: listar y buscar (`?q=`, `?etiqueta=`), crear, editar y borrar |
| `/tareas` | Tareas por vista (`?vista=hoy\|proximas\|pendientes\|completadas\|todas`), listas, resumen de hoy y `POST /tareas/:id/completar` |
| `/citas` | Eventos del calendario entre dos días (`?desde=&hasta=`), crear, editar y borrar |
| `GET /festivos` | Festivos de tus calendarios de festivos de Google entre dos días (`?desde=&hasta=`), solo lectura |
| `/habitos` | Hábitos con rachas y cumplimiento, y `POST /habitos/:id/marcar` |
| `/intereses`, `GET /noticias` | Temas que te interesan y su feed de noticias en tus idiomas (`?interes=`, `?limite=`) |
| `POST /noticias/descartadas`, `DELETE /noticias/descartadas/:id` | «No me interesa» y deshacerlo |
| `GET /progreso` | Nivel, puntos, racha, logros y actividad |
| `POST /captura` | Interpreta una frase y crea lo que corresponda |
| `/ajustes`, `POST /demo/restablecer` | Tu nombre, y volver a cargar los datos de ejemplo (solo en la demo del modo local) |
| `GET /cambios` | Cambios posteriores a una secuencia, para sincronizar |

Si envías `version` al editar o borrar y el registro ha cambiado entretanto, el servidor responde `409 conflicto_de_version` con la versión actual. Los errores siempre llegan como `{ "error": { "codigo", "mensaje", "detalles" } }`.

## Pruebas y comprobaciones

```bash
pnpm test        # comprueba la versión, que no hay secretos en Git, y pasa las pruebas (con una base de datos SQLite temporal)
pnpm typecheck   # comprobación de tipos
pnpm build       # compila el servidor (apps/server/dist) y la app (apps/desktop/out)

pnpm version:nueva 0.3.0   # cambia la versión de todos los paquetes
```

## Problemas frecuentes

| Qué ves | Qué hacer |
| --- | --- |
| `Cannot find package '…'` | Faltan dependencias: ejecuta `pnpm install` (desde la 0.3.1, `pnpm dev` lo hace solo) |
| `zsh: command not found: pnpm` justo después de instalarlo | Ejecuta `source ~/.zshrc` o abre otra ventana de Terminal |
| "El puerto 3050 ya está en uso" | El servidor ya está arrancado en otra ventana, o ese puerto lo usa otro programa. Ciérralo o pon `PUERTO=3051` en `apps/server/.env` |
| La app dice que no se puede conectar con el servidor | Con el servidor en la nube (`https://…`), mira tu conexión. Con el del Mac, arranca con `pnpm dev`, o abre otra Terminal con `pnpm dev:servidor` |
| Tras pasar a la nube, Google dice `redirect_uri_mismatch` | Falta añadir `https://assistantpro.<tu-subdominio>.workers.dev/auth/google/callback` en las URIs de redirección del cliente OAuth (la dirección exacta la enseña `pnpm nube:configurar`) |
| La nube responde `configuracion` (error 503) | Faltan secretos en Cloudflare. Vuelve a ejecutar `pnpm nube:configurar` |
| En la nube, algunas noticias tardan en salir | Normal en el plan gratuito: se buscan pocas cada vez y el resto se completa en unos minutos |
| `Electron uninstall` o "No se ha podido descargar Electron" | Falta el programa de Electron. Comprueba la conexión a internet y vuelve a ejecutar `pnpm dev`: se descarga solo |
| Las noticias dicen "titulares de ejemplo" | No hay conexión con Bing ni con Google Noticias. Comprueba internet y pulsa el botón de recargar |
| Las noticias salen sin foto | Bing no ha respondido y han salido de Google Noticias, que no trae foto. Vuelve a cargar en un rato |
| Un tema busca algo raro en otro idioma | La traducción automática no ha acertado. En **Temas e idiomas**, pulsa el lápiz del tema y escribe qué buscar en cada idioma |
| Un tema no trae noticias, o trae pocas | Solo salen las noticias que mencionan lo que escribiste. Pulsa el lápiz y sepáralo en alternativas con comas: «ciberseguridad, infostealer, ransomware» en vez de «Seguridad & Hacking». Revisa también las erratas |
| Salen noticias de un tema que no quieres | Pon un guion delante de lo que sobra: «Fórmula 1 -videojuego». Si es siempre del mismo medio, ocúltalo con el ojo tachado de la noticia |
| `ruta_no_encontrada` | Esa dirección no existe. Abre `/` para ver las rutas disponibles |
| `no_autorizado` | Falta la sesión o ha caducado. En la app, vuelve a entrar; en la Terminal, pide un token (ver "La API") |
| "Esta cuenta de Google no tiene invitación" | Entra con el correo de `ADMIN_EMAIL` o pide una invitación para ese correo exacto |
| Google Calendar dice "La API de Google Calendar no está habilitada" (antes, `403 (PERMISSION_DENIED)`) | Pulsa **Abrir la API de Calendar en Google Cloud** en Ajustes → Tu cuenta: abre la página en el proyecto de tu ID de cliente. Pulsa **Habilitar**, espera un par de minutos y pulsa **Sincronizar**. Si ya estaba habilitada, mira que el proyecto seleccionado arriba sea ese (su número sale en el mensaje) y no otro, como "My First Project" |
| No veo mis datos de antes en la cuenta de Google | Están en la demo: cierra sesión y pulsa **Entrar en modo local**. La cuenta de Google empieza vacía a propósito |
| Google dice `redirect_uri_mismatch` | La URI de redireccionamiento del cliente de Google tiene que ser exactamente `http://127.0.0.1:3050/auth/google/callback` (con el puerto que uses) |
| "Google no ha verificado esta aplicación" | Es normal en una app personal: **Configuración avanzada → Ir a AssistantPro** |
| No me llegan los avisos de los recordatorios | La app tiene que estar abierta (o abrirse en las 12 horas siguientes). En el Mac, mira **Ajustes del Sistema → Notificaciones**: mientras arrancas con `pnpm dev`, la app sale como «Electron» y tiene que tener los avisos permitidos |
| No salen los festivos | Mira **Ajustes → Tu cuenta → Festivos**. Si pide permiso, añade `calendar.calendarlist.readonly` en Google Cloud (ver [Festivos](#entrar-con-google)) y pulsa **Dar permiso**. Si dice que no tienes calendarios de festivos, añádelos en Google Calendar y pulsa **Sincronizar** |
| El calendario dice "Sin permiso para tu calendario" | Al entrar no marcaste el acceso al calendario. Pulsa **Conectar** en Ajustes o en el Calendario y acéptalo |
| No se puede arrancar: "Falta ADMIN_EMAIL" | Con Google configurado hace falta tu correo de administrador en `apps/server/.env` |
| Has puesto Google en el `.env` y la app sigue entrando sola, sin "Entrar con Google" | Para `pnpm dev` (Ctrl+C) y vuelve a arrancarlo: el `.env` solo se lee al arrancar. Con Google, la app ya no entra sola: muestra las dos formas de entrar. Si sigues dentro, pulsa **Cerrar sesión** abajo en la barra lateral |
| `pnpm test` dice "Control de secretos: hay algo que no puede ir a Git" | Un `.env` o un secreto ha acabado en un archivo que se subiría. Sácalo de ahí (los secretos van solo en `apps/server/.env`) |

## Estructura

```text
asistente/
├── scripts/               herramientas del proyecto (versiones, dependencias, control de secretos)
├── apps/
│   ├── server/            servidor: API, datos, puntos y noticias
│   │   ├── src/db/        esquema de datos y conexión
│   │   ├── src/auth/      sesiones, quién hace cada petición y rutas de entrar
│   │   ├── src/google/    entrar con Google y sincronizar Google Calendar
│   │   ├── src/cuentas/   usuarios, invitaciones y acceso
│   │   ├── src/<módulo>/  notas, tareas, citas, hábitos, intereses, noticias, progreso, captura, ajustes
│   │   ├── src/demo/      datos de ejemplo
│   │   ├── src/http/      capa HTTP sobre Hono (rutas, límites, errores)
│   │   ├── src/herramientas/ pasar los datos a la nube y configurarla
│   │   ├── src/main.ts    arranque en el Mac (Node)
│   │   ├── src/worker.ts  arranque en Cloudflare Workers (con el cron)
│   │   ├── wrangler.toml  configuración de Cloudflare (sin secretos)
│   │   ├── drizzle/       migraciones SQL generadas
│   │   └── test/          pruebas automáticas
│   └── desktop/           app de escritorio (Electron + React + Tailwind)
│       ├── src/main/      proceso principal: ventana, sesión cifrada, entrar con Google y puente con el servidor
│       ├── src/preload/   lo que la interfaz puede pedir al proceso principal
│       └── src/renderer/  la interfaz: páginas, componentes y consultas
└── packages/
    └── shared/            tipos, validaciones, fechas, puntos e intérprete de frases comunes a la app y el servidor
```

Si cambias el esquema (`apps/server/src/db/schema.ts`), genera la migración con `pnpm --filter @asistente/server db:generar`.

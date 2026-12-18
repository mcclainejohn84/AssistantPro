# Registro de cambios

Todos los cambios del proyecto, de la versión más reciente a la más antigua. Las versiones siguen [SemVer](https://semver.org/lang/es/): cada hito completado sube la versión menor (0.2.0), cada corrección o mejora pequeña sube el último número (0.1.2), y la 1.0.0 llegará cuando el prototipo se use a diario durante dos semanas.

## [0.4.1] - 2026-12-18

### Corregido
- **Google Calendar no sincronizaba en la nube** («No se pudo conectar con Google»). Las llamadas a Google pedían no seguir redirecciones de una forma que Cloudflare Workers no admite, así que fallaban todas, también entrar con Google y traducir los temas. Ahora usan la forma que vale en los dos sitios, y una redirección sigue tratándose como error.
- Dos pruebas nuevas: una lo vigila en todo el código del servidor y otra comprueba que una redirección de Google sigue siendo un error (222 pruebas en total).

## [0.4.0] - 2026-12-17

El servidor, en la nube: Cloudflare Workers con la base de datos D1, en el plan gratuito.

### Añadido
- **Servidor en Cloudflare.** El mismo servidor funciona en Cloudflare Workers (con la base de datos D1) y en el Mac. En la nube siempre se entra con Google y solo con invitación.
- **`pnpm nube:configurar`**: lo pone todo en marcha desde el Mac.
  - Entra en Cloudflare, crea las tablas y sube el servidor.
  - Guarda los secretos sin enseñarlos.
  - Copia tus datos del Mac a la nube, una sola vez.
  - Hace que la app use la nube.
- **`pnpm app`**: abre solo la app, contra el servidor en la nube.
- **Cron cada 5 minutos** en la nube: sincroniza Google Calendar y renueva las noticias.
- Si la nube no tiene todos sus secretos, responde con un error 503 que dice cuáles faltan (solo los nombres).
- 4 pruebas nuevas; se quitan 3 de las migraciones de Postgres (220 en total):
  - el paso de los datos de la 0.3.x (Postgres) a SQLite;
  - las noticias con presupuesto y cron;
  - el inicio de sesión repartido entre dos copias del servidor.

### Cambiado
- **Base de datos:** SQLite en vez de Postgres. En la nube es D1; en el Mac y en las pruebas, un archivo SQLite (`.datos-dev/asistente.db`).
- **Tus datos se pasan solos:** la primera vez que arranca la 0.4.0 en el Mac, los datos de la 0.3.x se copian a la base nueva. La antigua se queda como copia de seguridad.
- **Servidor sobre Hono** en lugar de Fastify, para que funcione igual en Node y en Workers. La API no cambia.
- **Noticias guardadas en la base de datos:** cada búsqueda de un tema se guarda ya filtrada.
  - En la nube, cada petición hace como mucho una búsqueda nueva y el cron renueva las demás, para no pasar del límite de CPU del plan gratuito.
  - En el Mac se buscan todas al momento, como antes.
- **Inicios de sesión con Google a medias en la base de datos** (antes, en memoria). Así funcionan aunque cada paso llegue a una copia distinta del servidor.

### Eliminado
- Postgres, PGlite como base de datos principal y Neon (`DATABASE_URL`). PGlite solo se usa para leer los datos de la 0.3.x.

## [0.3.12] - 2026-12-13

Tareas sin fecha y recordatorios.

### Añadido
- **Quitar la fecha de una tarea:** en el panel de la tarea, «Fecha límite» tiene **Hoy**, **Mañana** y **Sin fecha**, además del calendario.
- **Recordatorio diario o semanal** para las tareas sin fecha: **Cada día** o **Cada semana** (eligiendo el día), a la hora que quieras.
  - A esa hora, aviso del sistema con la app abierta. Si la app estaba cerrada, el aviso llega al abrirla (hasta 12 horas después). Cada equipo avisa una vez.
  - Al pulsar el aviso, la app se pone delante con la tarea abierta.
  - Las tareas cuyo recordatorio toca hoy salen en **Hoy**, en el grupo «Recordatorios de hoy», y en las tareas de hoy de **Inicio**.
  - En la lista, una campana con el día y la hora.
  - Si le pones fecha a la tarea, el recordatorio se quita.
- La demo trae tres tareas con recordatorio.
- Migración `0010` y 9 pruebas nuevas (219 en total).

## [0.3.11] - 2026-12-05

Noticias más cercanas a tus temas, y solo en tus idiomas.

### Corregido
- **Salían noticias en idiomas que no lees** (chino, japonés, sueco, neerlandés…). La causa: al pedirle a Bing lo más reciente primero, ignora el idioma y el país y mezcla noticias de todo el mundo. Ahora:
  - Bing busca por relevancia, que sí respeta el idioma.
  - Cada noticia pasa por un detector de idioma (propio, sin dependencias nuevas): solo quedan las de tus idiomas, y la etiqueta de idioma de la tarjeta es la de verdad.
- **Salían noticias que no tenían que ver con el tema.** Ahora solo pasan las que de verdad lo mencionan en el titular o la entradilla (sin importar tildes ni mayúsculas, y aceptando plurales y palabras compuestas como «ciberseguridad»).

### Añadido
- **Alternativas y exclusiones en los temas:** separa con comas lo que te vale por separado («ciberseguridad, infostealer, ransomware») y pon un guion delante de lo que no quieras («-fútbol»).
- «AI», «IA» y «KI» cuentan como lo mismo.
- **Ocultar una fuente:** junto a «No me interesa», un botón oculta todas las noticias de ese medio. Se vuelven a ver desde **Temas e idiomas → Fuentes ocultas**.
- **Temas sin noticias:** en Temas e idiomas, un aviso en los temas que no encuentran nada, para reescribirlos.
- 22 pruebas nuevas (210 en total): el detector de idioma con titulares en 12 idiomas, el filtro de temas, la búsqueda de respaldo y las fuentes ocultas.

### Cambiado
- Si una búsqueda encuentra pocas noticias buenas, se prueba también con lo más reciente de Bing y con Google Noticias, y se filtra igual.

## [0.3.10] - 2026-11-30

Los festivos de Google Calendar, también en la app.

### Añadido
- **Festivos.** Los festivos de tus calendarios de festivos de Google (por ejemplo, «Festivos en España», o los de tu comunidad si los añadiste) salen en el Calendario:
  - en el mes, con el número del día en rojo;
  - en el panel del día, con el calendario del que vienen y, si Google lo dice, de dónde es el festivo;
  - en la agenda de Inicio, hoy y mañana.
  - Las celebraciones que no son festivas (Nochebuena, San Valentín…) se ven más discretas.
  - Son de solo lectura: se cambian en Google Calendar. No dan puntos ni se envían a Google.
  - Se traen cada 12 horas, y también al pulsar **Sincronizar**.
- **Ajustes → Tu cuenta → Festivos:** de qué calendarios vienen y cuándo se trajeron, o el botón **Dar permiso** si falta.
- Permiso nuevo de Google: ver la lista de tus calendarios (`calendar.calendarlist.readonly`), para encontrar los de festivos. Hay que añadirlo en Google Cloud (ver README).
- La demo trae los festivos nacionales de España como ejemplo.
- Ruta `GET /festivos` y migración `0009`.
- 7 pruebas nuevas (188 en total), además del aislamiento entre usuarios y los calendarios que no se deben leer.

## [0.3.9] - 2026-11-30

Más colores y más iconos.

### Añadido
- **16 colores** en lugar de 6, ordenados como un círculo cromático: rojo, naranja, ámbar, amarillo, lima, verde, turquesa, cielo, azul, índigo, violeta, púrpura, fucsia, rosa, arena y gris.
- **67 iconos** en lugar de 12, por grupos (salud y deporte, mente y estudio, trabajo y dinero, casa y familia, ocio y viajes, otros). Al pasar el ratón se ve su nombre.
- **Eventos con color e icono propios.** En el formulario del evento, «Color e icono»:
  - por defecto, los de su categoría;
  - el icono se ve en el mes, en el panel del día y en la agenda de Inicio.
- **El color del evento va también a Google Calendar.** Google solo tiene 11 colores, así que se usa el más parecido. Si cambias el color en Google, cambia en la app. El icono solo existe en la app.
- **6 categorías nuevas** de evento, cada una con su color e icono: Deporte, Estudios, Familia, Ocio, Viajes y Hogar. La captura rápida las reconoce («Pádel el jueves a las 19», «Vuelo a Lisboa el viernes»…).
- **Color de cada tema de noticias:** se cambia pulsando el punto de color en Temas e idiomas.
- Vista previa en los formularios de hábito y de evento: el icono elegido sobre su color, junto al título.
- Migración `0008`: color e icono de cada evento.
- La demo usa las categorías, colores e iconos nuevos.
- 3 pruebas nuevas (181 en total): color e icono de un evento, el color con Google en los dos sentidos y las categorías de la captura rápida.

### Cambiado
- El gimnasio, el cine, el teatro, los conciertos y los partidos pasan de Salud y Social a Deporte y Ocio en la captura rápida.
- Al enviar un evento a Google, va siempre con su color (el suyo o el de su categoría). Un evento que vino de Google sin color toma allí el de su categoría la próxima vez que lo cambies en la app.

## [0.3.8] - 2026-11-29

### Añadido
- **El equipo te recuerda.** Al entrar con Google, este equipo guarda (cifrada en el Llavero) una clave para volver. Al cerrar sesión, la pantalla de entrada enseña **«Continuar como…»** con tu foto y tu correo, y entras con un clic, sin pasar por Google.
  - Puede recordar varias cuentas.
  - La clave cambia cada vez que se usa.
  - Se olvida a los 90 días sin usar el equipo.
- **Olvidar un equipo:**
  - con la ✕ junto a la cuenta en la pantalla de entrada;
  - con **Salir y olvidar este equipo** en Ajustes → Tus equipos;
  - cerrándolo desde otro equipo.
- Tus equipos enseña también los equipos con la sesión cerrada que te recuerdan («Sesión cerrada, te recuerda»), con el botón **Olvidar**.
- Rutas `POST /auth/equipo` y `POST /auth/equipo/olvidar`. `POST /auth/salir` admite `{ "olvidar": true }`.
- Migración `0007`: sesión abierta o cerrada y la clave para recordar el equipo, en `dispositivos`.
- 9 pruebas nuevas (178 en total), entre ellas la rotación de la clave, el olvido y el aislamiento entre usuarios.

### Cambiado
- Al entrar con Google ya no se enseña cada vez la pantalla de permisos (ni el aviso de app no verificada que va con ella). Solo al volver a conectar el calendario.
- Cerrar sesión cierra la sesión del todo (el token deja de valer), pero el equipo sigue recordando la cuenta.

## [0.3.7] - 2026-11-29

### Corregido
- Las noticias salían sin foto. Bing anuncia sus fotos con `http://` y la app solo acepta fotos por conexión segura, así que las descartaba todas. Ahora las pide siempre por `https://`, que Bing también sirve, al tamaño de las tarjetas y con el recorte que propone el propio Bing.

### Cambiado
- «No me interesa» quita la noticia al momento y entra la siguiente, sin el hueco de «Quitada. No volverá a salir» ni «Deshacer».

## [0.3.6] - 2026-11-29

Noticias como un feed visual, en tus idiomas.

### Añadido
- **Fotos y resúmenes.** Las noticias salen de Bing Noticias, que trae foto y las primeras líneas.
  - Si Bing falla, salen de Google Noticias, sin foto: la tarjeta lleva entonces una portada con el color del tema.
- **Feed visual.** Una noticia grande de portada, dos a su lado y tarjetas con foto debajo; «Ver más» enseña más. Los temas se turnan para que no salgan diez seguidas del mismo.
- **«No me interesa».** Cada noticia tiene una ✕: se quita, su hueco enseña «Deshacer» unos segundos y entra la siguiente. Lo quitado no vuelve a salir (se olvida a los 30 días).
- **Tus idiomas.** En Noticias → Temas e idiomas eliges en qué idiomas ves las noticias: español, inglés, francés, alemán, italiano o portugués, hasta 4. Las noticias de cada tema salen en todos ellos.
- **Los temas los escribes tú.** Pones el tema como lo dirías («Fórmula 1», «energía solar») y se traduce solo a tus idiomas (con MyMemory, gratuito). Si la traducción no acierta, se puede cambiar qué se busca en cada idioma. Al añadir un idioma, tus temas se traducen a él en segundo plano.
- El bloque «Para ti» de Inicio también lleva fotos.
- Migraciones:
  - `0005`: las búsquedas de cada tema pasan a guardarse por idioma, y la tabla de noticias quitadas.
  - `0006`: quita las columnas antiguas.
- 13 pruebas nuevas (169 en total), entre ellas la actualización desde la 0.3.5 y el aislamiento de lo que cada uno quita y de sus idiomas.

### Cambiado
- Desaparece el filtro Todos / Español / English: ahora mandan tus idiomas.
- Los temas ya no piden la búsqueda en español y en inglés por separado.
- Los temas nuevos reciben un color que no esté usado.

## [0.3.5] - 2026-11-28

### Añadido
- Cuando Google Calendar no sincroniza, Ajustes → Tu cuenta enseña:
  - qué pasa;
  - **cuándo fue el último intento** (así sabes si el error es de ahora o de antes);
  - si la API de Calendar no está habilitada, el número del proyecto de Google Cloud donde hay que habilitarla y un botón que abre esa página.
- En el Calendario, el indicador de Google Calendar avisa cuando no sincroniza.
- Migración `0004`: guarda la hora del último intento y el código del motivo del último error.
- 1 prueba nueva (156 en total).

### Corregido
- Con un error de sincronización, Ajustes decía «Sincronizado» con el punto verde. Ahora dice que no sincroniza y desde cuándo.

## [0.3.4] - 2026-11-28

### Añadido
- Dos formas de entrar en el mismo equipo. Con Google configurado, la pantalla de entrada ofrece **Entrar con Google** (tu cuenta de verdad) y **Entrar en modo local** (la demo con datos de ejemplo, sin Google). Son cuentas separadas. La barra lateral y Ajustes dicen en cuál estás.
- `ENTRADA_LOCAL=no` quita el modo local cuando hay Google. El modo local solo existe si el servidor no es accesible desde fuera: `HOST` y `URL_PUBLICA` en este equipo, y fuera de producción.
- Mensajes claros cuando Google Calendar rechaza la sincronización. Por ejemplo, "La API de Google Calendar no está habilitada…" en vez de "Google respondió 403 (PERMISSION_DENIED)". Si falta el permiso del calendario, la app pide volver a conectarlo.
- 18 pruebas nuevas (155 en total).

### Cambiado
- El administrador, al entrar con Google, estrena una **cuenta vacía**, como cualquier usuario nuevo (con los temas de noticias de serie), y ya no se queda con la demo.
  - Migración `0003`: si ya se había quedado con ella, la demo vuelve al modo local con sus datos.
  - Los eventos que habían llegado de Google Calendar a la demo se quitan, y vuelven a la cuenta de Google al sincronizar.
  - La conexión con Google y las sesiones de esa cuenta se cierran.
- La demo del modo local ya no es administradora: invitar y gestionar el acceso es cosa de la cuenta de Google.
- "Cargar datos de ejemplo" solo está en la demo. En una cuenta de Google borraría tus datos, así que ahí no existe.
- Con Google configurado, la app ya no entra sola: muestra las dos formas de entrar.

### Seguridad
- Revisión del cambio (ver SEGURIDAD.md). Un hallazgo de gravedad baja, corregido: el modo local se desactiva si el servidor tiene una dirección pública (un túnel o un proxy delante).

## [0.3.3] - 2026-11-28

### Corregido
- Al configurar Google en el `.env`, la app seguía entrando sola con la sesión del modo local y nunca mostraba **Entrar con Google**. Ahora, al arrancar en modo Google, el servidor cierra las sesiones del modo local y la app vuelve a la pantalla de entrada. Al volver al modo local, solo sigue valiendo la sesión del propietario.

### Añadido
- Control de secretos en `pnpm test` (y `pnpm secretos:comprobar`): falla si Git sigue un `.env` o si algún archivo tiene algo con forma de secreto (de Google, de Claude, de GitHub, una clave privada, un token de sesión o una contraseña de la base de datos). Dice dónde, sin enseñar el secreto.
- 3 pruebas nuevas del cambio de modo (137 en total).

## [0.3.2] - 2026-11-28

### Cambiado
- El código está subido a GitHub (https://github.com/mcclainejohn84/AssistantPro, rama `main`), y desde ahora cada versión se sube allí además de llegar a tu Mac.

## [0.3.1] - 2026-11-27

### Corregido
- `pnpm dev` fallaba con "Cannot find package '@fastify/rate-limit'" si no se había hecho `pnpm install` tras actualizar. Ahora `pnpm dev`, `pnpm dev:servidor` y `pnpm dev:app` instalan solos las dependencias nuevas cuando una versión las trae (y no tardan nada cuando no hay cambios).

## [0.3.0] - 2026-11-27

Cuentas de usuario: entrar con Google, invitaciones y Google Calendar en los dos sentidos.

### Añadido
- Entrar con Google desde la app de escritorio (OAuth 2.0 con PKCE, `state`, `nonce` y vuelta por 127.0.0.1): el navegador del sistema abre Google y la app vuelve sola. Pantalla de entrada nueva.
- Registro solo con invitación. El administrador (`ADMIN_EMAIL`) entra sin invitación, se queda con los datos que ya había e invita desde **Ajustes → Invitar a alguien**; se copia un mensaje listo para enviar. Puede quitar y devolver el acceso.
- Varios usuarios: cada registro tiene dueño y cada persona solo ve lo suyo. Los nuevos usuarios empiezan con sus temas de noticias.
- Sesiones por equipo: token de 256 bits (en el servidor solo su huella), guardado cifrado en el Llavero del Mac o en DPAPI de Windows, caduca a los 90 días sin uso. **Ajustes → Tus equipos** para cerrar la sesión de cualquiera.
- Google Calendar en los dos sentidos: trae tus eventos (con hora y de día completo), envía lo que creas, cambias o borras en la app, sincroniza cada 5 minutos y al momento tras cada cambio, y se puede desconectar. Estado en el Calendario y en Ajustes.
- Modo local: sin Google configurado, un único usuario, solo en este equipo, y la app entra sola.
- `SEGURIDAD.md`: qué se protege, cómo y qué falta, con una lista de comprobación para cada cambio.
- Protecciones del servidor: comprobación de la cabecera `Host`, límites de peticiones, cabeceras de seguridad, cuerpo máximo de 256 KB, errores genéricos y registro sin datos sensibles. El servidor no arranca con configuraciones inseguras.
- Protecciones de la app: política de contenido (CSP), sin permisos del navegador, sin páginas externas dentro de la app y origen exacto en la navegación.
- Tokens de Google cifrados con AES-256-GCM (`CLAVE_CIFRADO`; en el Mac se crea sola).
- Rutas nuevas: `/auth/*`, `/invitaciones`, `/usuarios` y `/calendario/google`.
- Migración `0002`: usuarios, invitaciones, cuentas de Google y dueño en todas las tablas. Los datos de la 0.2.x pasan al usuario propietario.
- 58 pruebas nuevas (134 en total), entre ellas el aislamiento entre usuarios en todas las rutas.
- Revisión de seguridad con el plugin securitymaxxing antes de publicar: sin problemas que bloqueen; se corrigieron los cuatro hallazgos (ver SEGURIDAD.md).

### Cambiado
- `API_TOKEN` desaparece: cada equipo inicia sesión.
- "Restablecer datos de demostración" pasa a "Cargar datos de ejemplo" y solo afecta a tu cuenta.
- El orden de los hitos: después de las cuentas, la nube; después, Claude.

## [0.2.2] - 2026-11-27

### Cambiado
- WhatsApp sale del plan. Apuntar, preguntar y recibir el resumen del día se hará desde la sección Asistente de la app (hito 3) y, fuera de casa, desde una app ligera para el móvil (hito 6).
- En "Próximamente" y en Ajustes, WhatsApp deja su sitio a la cuenta en la nube; Telegram queda como opción.
- El código tiene repositorio en GitHub: https://github.com/mcclainejohn84/AssistantPro

## [0.2.1] - 2026-11-27

### Corregido
- `pnpm dev` fallaba en el Mac con "Electron uninstall": desde Electron 45, `pnpm install` ya no descarga el programa de Electron. Ahora se descarga solo, la primera vez, al terminar `pnpm install` o al arrancar con `pnpm dev` o `pnpm start`. Si no hay conexión, lo dice en español.

## [0.2.0] - 2026-11-26

Prototipo completo para enseñar: la app de escritorio **AssistantPro**.

### Añadido
- App de escritorio (`apps/desktop`) con Electron, React y Tailwind para Mac y Windows, pensada para pantallas de 1080p o más. Secciones Inicio, Tareas, Calendario, Hábitos, Noticias, Notas, Progreso y Ajustes, y "Próximamente" para Mercados, Asistente IA, WhatsApp y App móvil.
- Inicio: progreso del día, agenda con la hora actual, tareas y hábitos de hoy, noticias para ti, nivel, racha y actividad de la semana.
- Tareas con vistas (hoy, próximas, todas, completadas), listas, prioridad, fecha y panel de detalle.
- Calendario mensual con categorías y panel del día; eventos de día completo.
- Hábitos (tareas diarias permanentes) con días de la semana, racha, mejor racha, cumplimiento a 30 días y mapa de 8 semanas.
- Noticias de Google Noticias en español e inglés sobre los temas que elijas; titulares de ejemplo, marcados como tales, si no hay conexión.
- Puntos, 9 niveles y 9 logros: cada tarea, hábito, evento o nota suma; +25 cada 7 días de racha. Avisos de puntos y celebración al subir de nivel.
- Captura rápida (⌘K) que decide si una frase es tarea, evento, hábito o nota, con vista previa mientras escribes.
- Datos de ejemplo en el primer arranque (seis semanas de historial) y botón para restablecerlos.
- API nueva: `/tareas`, `/citas`, `/habitos`, `/intereses`, `/noticias`, `/progreso`, `/captura`, `/ajustes` y `/demo/restablecer`.
- Migración `0001`: tablas de tareas, hábitos, registros de hábitos, temas, puntos y ajustes; los eventos ganan descripción, categoría y día completo.
- `pnpm dev` arranca a la vez el servidor y la app; `pnpm dev:servidor` y `pnpm dev:app` los arrancan por separado. La app espera a que el servidor esté listo.
- 44 pruebas nuevas (76 en total), entre ellas el intérprete de frases.

### Cambiado
- El proyecto se llama AssistantPro en la app y en la página de inicio del servidor.
- Las notas suman puntos y pueden venir de una captura.

## [0.1.3] - 2026-11-26

### Cambiado
- El servidor escucha por defecto en el puerto 3050, en vez del 3000, que lo usan otras aplicaciones. Documentación y ejemplos actualizados.
- Si `PUERTO` está vacío en el `.env`, se usa el puerto por defecto en lugar de dar error.

### Añadido
- Pruebas de la configuración del puerto.

## [0.1.2] - 2026-11-26

### Añadido
- Página de inicio en `GET /`: en el navegador muestra la versión y las rutas de la API; a los programas les responde en JSON.
- README: sección "Problemas frecuentes" e instalación de pnpm con el instalador oficial.

### Corregido
- Si el puerto ya está en uso, el servidor lo explica en español y dice cómo cambiarlo, en lugar de mostrar un error técnico.

## [0.1.1] - 2026-11-26

### Añadido
- `ESTADO.md`: estado actual del proyecto, qué funciona, limitaciones y siguiente paso.
- `CHANGELOG.md`: este registro de cambios.
- `CLAUDE.md`: normas de trabajo que se aplican en cada cambio.
- Script de versiones (`pnpm version:nueva` y `pnpm version:comprobar`): una sola versión para todos los paquetes.
- `GET /salud` devuelve la versión del servidor.

### Cambiado
- `pnpm test` comprueba primero que la versión está al día en los paquetes, el registro de cambios y el estado.

## [0.1.0] - 2026-11-26

Hitos 0 y 1 del plan del prototipo.

### Añadido
- Monorepo con pnpm: `apps/server`, `packages/shared` y sitio para `apps/desktop`.
- Esquema de datos con Drizzle: capturas, notas, recordatorios, citas, dispositivos y registro de cambios.
- API de notas: crear, leer, buscar, editar y borrar (borrado lógico), con control de versiones por registro.
- Registro de cambios ordenado (`GET /cambios`) como base de la sincronización.
- Base de datos local sin configuración (PGlite) o Postgres en Neon con `DATABASE_URL`.
- Token de acceso para la API.
- 25 pruebas automáticas con Vitest.

# Seguridad de AssistantPro

AssistantPro guarda datos personales: tu agenda, tus tareas, tus notas y el acceso a tu Google Calendar. Este documento explica qué se protege, cómo y qué falta. Es la referencia para cada cambio: si algo de aquí deja de ser cierto, se corrige el código o se actualiza el documento en la misma versión.

Última revisión: versión 0.3.4 (28 de noviembre de 2026).

## Principios

1. **Nadie ve los datos de otro.** Cada registro tiene dueño y cada consulta filtra por el usuario de la sesión, nunca por un dato que mande la app.
2. **Solo entra quien está invitado.** Con Google, y solo si el administrador ha invitado ese correo.
3. **Los secretos no se guardan en claro.** Ni tokens de sesión, ni tokens de Google, ni claves en el código.
4. **Lo mínimo necesario.** Solo se pide a Google lo que hace falta (tu perfil y los eventos del calendario) y no se registra nada sensible.
5. **Fallar cerrado.** Ante la duda, el servidor no arranca o la petición se rechaza.

## Quién puede hacer qué

| Quién | Qué puede hacer |
| --- | --- |
| Sin sesión | Ver `/salud`, la página de inicio y empezar a entrar. Nada más. |
| Demo del modo local | Solo desde la app, en el equipo donde corre el servidor y si el servidor no es accesible desde fuera. Ve y cambia **solo la demo** (los datos de ejemplo). No tiene Google Calendar ni puede invitar ni gestionar a nadie. |
| Usuario | Todo sobre **sus** datos: tareas, eventos, hábitos, notas, temas, progreso y sus equipos (sesiones). |
| Administrador | Lo mismo, más invitar, anular invitaciones y quitar o devolver el acceso a otros. No puede ver los datos de los demás. |

El administrador es el correo de `ADMIN_EMAIL`. Entra con una cuenta propia, que empieza vacía; la demo del modo local nunca se enlaza con una cuenta de Google. (Hasta la 0.3.3 el administrador se quedaba con la demo; la migración 0003 se la devuelve al modo local.)

## Modo local (la demo)

- Con Google configurado, en el equipo del servidor también se puede entrar en modo local: la demo con datos de ejemplo, sin Google.
- Solo existe si el servidor **no es accesible desde fuera**: escucha en `127.0.0.1`, su `URL_PUBLICA` también es de este equipo (si no, habría un proxy o un túnel delante) y no es producción. `ENTRADA_LOCAL=no` lo quita. En la nube no existe nunca.
- `/auth/local` solo responde a la app (cabecera `X-AssistantPro`, que una web no puede enviar sin permiso CORS) desde `127.0.0.1`, y con la entrada local activa se rechaza cualquier petición reenviada por un proxy.
- Es una cuenta aparte, sin rol de administrador. Cargar los datos de ejemplo (que borra lo que haya) solo funciona en la demo: en una cuenta de Google esa ruta no existe.

## Entrar con Google

Cómo funciona, paso a paso (OAuth 2.0 con PKCE y vuelta por 127.0.0.1, como recomienda el RFC 8252 para apps de escritorio):

1. La app abre un puerto solo en `127.0.0.1`, crea un **secreto propio** que nunca sale del proceso principal y manda al servidor su huella (SHA-256).
2. El servidor crea un `state`, un `nonce` y un verificador PKCE, y devuelve la dirección de Google. La app solo la abre si es `https://accounts.google.com`, y siempre en el **navegador del sistema**, nunca dentro de la app: tu contraseña de Google nunca pasa por AssistantPro.
3. Google vuelve al servidor. El servidor comprueba el `state` (un solo uso, 10 minutos), canjea el código con PKCE y verifica el `id_token`: firma con las claves públicas de Google, algoritmo RS256 fijo, emisor, destinatario, caducidad y `nonce`. El correo tiene que estar verificado por Google.
4. El servidor decide si puedes entrar (eres el administrador, ya entraste antes con esa cuenta de Google o tienes una invitación válida) y redirige el navegador a `127.0.0.1:<puerto>` con un **código de un solo uso** de 2 minutos. La redirección siempre va a este mismo equipo: no hay redirecciones abiertas.
5. La app canjea ese código **junto con su secreto** por la sesión. Un solo intento: si falla, el código deja de valer. Aunque alguien interceptara el código o la dirección de Google, sin el secreto de la app no le sirve.

Las cuentas se identifican por el `sub` de Google (que no cambia), no por el correo.

## Sesiones

- Cada equipo tiene su sesión: un token de 256 bits aleatorios (`ap_…`).
- En el servidor **solo se guarda su huella** (SHA-256): quien lea la base de datos no puede usarla.
- En la app, el token lo guarda el proceso principal, **cifrado con el almacén seguro del sistema** (Llavero en el Mac, DPAPI en Windows). La interfaz nunca lo ve: todas las llamadas pasan por el proceso principal. Si el sistema no ofrece cifrado, el token solo vive en memoria.
- Caducan a los 90 días sin uso. Desde Ajustes ves tus equipos y puedes cerrar la sesión de cualquiera (por ejemplo, si lo pierdes). Al quitar el acceso a un usuario se cierran todas sus sesiones al momento.
- **El equipo te recuerda** (al entrar con Google, no en modo local):
  - Además de la sesión, el equipo recibe otra clave de 256 bits (`apr_…`). Sirve para volver a entrar sin Google después de cerrar sesión, y no sirve para nada más.
  - Se guarda igual que el token: cifrada en el Llavero, solo en el proceso principal, y en el servidor solo su huella.
  - **Cambia en cada uso**: si alguien la copiara y la usara, la del equipo dejaría de valer y habría que pasar por Google.
  - Deja de valer en estos casos: a los 90 días sin usar el equipo; con «Salir y olvidar este equipo» o con la ✕ en la pantalla de entrada; si se cierra ese equipo desde Tus equipos en otro; si se quita el acceso al usuario; y con los cambios de forma de entrar del punto siguiente.
  - Cerrar sesión cierra la sesión de verdad (el token deja de valer), aunque el equipo siga recordado. Tus equipos enseña también los recordados con la sesión cerrada, para poder olvidarlos.
  - `/auth/equipo` tiene límite de peticiones y solo acepta cuentas de Google activas.
- Al entrar con Google ya no se fuerza su pantalla de permisos: el servidor conserva el token de refresco del calendario. Solo se vuelve a pedir al conectar el calendario otra vez.
- **Al quitar una forma de entrar, sus sesiones dejan de valer.** Al arrancar sin entrada local (en la nube o con `ENTRADA_LOCAL=no`), el servidor cierra las sesiones de la demo. Al arrancar sin Google, las de las cuentas de Google.

## Invitaciones

- Solo el administrador invita, por correo (se normaliza: sin espacios y en minúsculas).
- Una invitación vale 30 días y se gasta al usarla. Invitar de nuevo al mismo correo anula la anterior.
- Para usarla hay que entrar con **esa** cuenta de Google y con el correo verificado. Después, la invitación ya no hace falta: la cuenta de Google queda ligada al usuario.

## Aislamiento entre usuarios

- Todas las tablas de datos tienen `usuario_id` obligatorio.
- Las operaciones comunes (leer, crear, cambiar, borrar) pasan por `tablaSincronizada` (`apps/server/src/sincronizado.ts`), que siempre añade el filtro del usuario de la sesión. Al crear, el dueño lo pone el servidor y sustituye cualquier valor que llegue.
- El contexto (`usuarioId`) sale siempre de la sesión verificada (`contextoDe(peticion)`), nunca del cuerpo, de la URL ni de cabeceras.
- Un registro de otro usuario **no existe** para ti: responde 404, no 403, para no confirmar que existe.
- La prueba `test/aislamiento.test.ts` recorre todas las rutas con dos usuarios y comprueba que ninguno ve ni toca nada del otro. **Cada ruta nueva tiene que añadirse a esa prueba.**
- D1 (SQLite) no tiene seguridad a nivel de fila (RLS): el aislamiento depende del código y de sus pruebas. Las tablas nuevas de la 0.4.0 (búsquedas de noticias guardadas) llevan el usuario en la clave.

## Google Calendar

- Permisos que se piden: `openid`, `email`, `profile`, `calendar.events` (eventos de tus calendarios) y `calendar.calendarlist.readonly` (ver la lista de tus calendarios, para encontrar los de festivos). Nada de Gmail, Drive ni contactos.
- El token de refresco se guarda **cifrado con AES-256-GCM** (clave `CLAVE_CIFRADO`); el de acceso (una hora) solo vive en memoria.
- Si Google retira el permiso, la app lo detecta y pide volver a entrar. Al desconectar, se revoca el token en Google.
- Si Google rechaza una llamada, se guarda solo el código del motivo (por ejemplo `SERVICE_DISABLED`, si la API de Calendar no está habilitada) y se enseña un mensaje en español con qué hacer. Nunca se guarda el mensaje ni el cuerpo de la respuesta de Google.
- El enlace para habilitar la API lo construye el servidor con el número de proyecto de tu propio `GOOGLE_CLIENT_ID` (solo cifras), no con nada que venga de Google. La app solo abre enlaces `https` en el navegador del sistema.
- Solo se envían a Google los eventos que creas o cambias **después** de conectar; los datos de ejemplo nunca se suben.
- El texto que llega de Google (títulos, descripciones) se recorta y se muestra siempre como texto, nunca como HTML.
- El color de un evento que llega de Google (`colorId`) solo se usa si es uno de los 11 conocidos; cualquier otro valor se ignora. A Google solo se envía uno de esos 11.
- **Festivos** (desde la 0.3.10):
  - De la lista de calendarios solo se usan los de festivos de Google (id con la forma `…#holiday@group.v.calendar.google.com`, comprobada con una expresión estricta). El resto de tus calendarios no se lee ni se guarda, ni siquiera su nombre.
  - El id del calendario va a la dirección de la API de Google ya comprobado y codificado; el servidor de destino es siempre `www.googleapis.com`.
  - Son de solo lectura: no hay ninguna ruta para cambiarlos y nunca se envían a Google.
  - Límites: 10 calendarios, 2.000 festivos y una ventana de 60 días atrás a 400 adelante. Se traen cada 12 horas; si falla, se reintenta a la hora, sin estropear la sincronización de los eventos.
  - Si Google dice que falta el permiso, se deja de pedir hasta que vuelvas a darlo.
  - Al desconectar Google Calendar se borran.

## Servidor

| Protección | Dónde |
| --- | --- |
| Sin Google configurado, solo escucha en este equipo (`127.0.0.1`) y no arranca en producción | `config.ts` |
| Fuera de este equipo, `URL_PUBLICA` tiene que ser `https://` | `config.ts` |
| En producción, `CLAVE_CIFRADO` es obligatoria | `config.ts` |
| Cabecera `Host` comprobada contra una lista (protección frente a "DNS rebinding"), también en las rutas que no existen; en la nube, solo la dirección del Worker | `app.ts`, `worker.ts` |
| Límite de peticiones: 600/min por IP en general; 10/min para empezar a entrar, 20/min para canjear, 30/h para invitar. En la nube la IP es la que da Cloudflare (`CF-Connecting-IP`, que el cliente no puede falsificar) y la cuenta es por copia del servidor (ver «Lo que falta») | `http/enrutador.ts`, rutas |
| Cuerpo máximo de 256 KB; listas con tamaño máximo; como mucho 30 temas de noticias | `app.ts`, servicios |
| Cabeceras: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, CSP restrictiva, `Cache-Control: no-store` | `app.ts` |
| Sin CORS: una web de otro sitio no puede leer las respuestas | `app.ts` |
| Modo local: solo si el servidor no es accesible desde fuera (`HOST` y `URL_PUBLICA` en este equipo, fuera de producción); `/auth/local` solo desde 127.0.0.1 y con la cabecera `X-AssistantPro`, que un navegador no puede enviar a otro sitio sin permiso CORS | `config.ts`, `auth/rutas.ts` |
| Errores: mensaje genérico al usuario; el detalle, solo en el registro del servidor | `app.ts` |
| El registro no guarda peticiones ni cabeceras (la vuelta de Google lleva el código en la URL); nunca se registran tokens | `http/enrutador.ts`, `google/*` |
| Llamadas a Google: direcciones fijas, sin seguir redirecciones, con tiempo máximo; de los errores solo se guarda el código | `google/proveedor.ts` |
| Consultas SQL siempre parametrizadas (Drizzle); los `LIKE` escapan los comodines | servicios |
| Validación de todo lo que entra con Zod, con lista de campos permitidos | `packages/shared` |
| En la nube: siempre con Google y solo con invitación (no existe el modo local); `URL_PUBLICA` tiene que ser `https://`; si falta un secreto, responde 503 diciendo solo su nombre | `worker.ts` |
| Inicios de sesión con Google a medias en la base de datos (no en memoria), con el `state` y el código de un solo uso guardados como huella; cada uno se usa y se borra en una sola sentencia, aunque la petición llegue a otra copia del servidor | `google/acceso.ts` |

## App de escritorio

- `contextIsolation` y `sandbox` activados; sin `nodeIntegration`. La interfaz solo puede pedir lo que expone el `preload`.
- La ventana solo carga la propia interfaz (comparando el origen exacto). Los enlaces externos se abren en el navegador; nunca dentro de la app ni en `<webview>`.
- Se niegan todos los permisos del navegador (cámara, micrófono, ubicación, notificaciones…) salvo copiar al portapapeles.
- La app compilada lleva una política de contenido (CSP) que solo permite su propio código. Las imágenes, además de las suyas, solo pueden venir de las fotos de perfil de Google y de las miniaturas de Bing Noticias.
- El puente con el servidor valida método y ruta, y no sigue redirecciones.
- Avisos de los recordatorios (desde la 0.3.12): la interfaz pide al proceso principal un aviso con el id de la tarea (comprobado como UUID), un título y una línea, recortados y siempre como texto. Al pulsarlo, solo se abre esa tarea dentro de la app. En el almacenamiento local del equipo solo se guarda, por id de tarea, cuándo se avisó por última vez.
- El recordatorio de una tarea se valida con Zod (frecuencia de una lista cerrada, hora HH:MM y día de la semana del 1 al 7).

## Noticias y servicios de fuera

- Para las noticias, el servidor llama solo a direcciones fijas: Bing Noticias, Google Noticias (respaldo) y MyMemory (traducir los temas). Lo único que se les envía es el texto de tus temas, nunca datos de tu cuenta.
- El texto va codificado en la URL. Las respuestas tienen tiempo y tamaño máximos (3 MB), y se leen como texto: no se ejecuta nada.
- Las noticias se filtran antes de llegar a la app:
  - los enlaces solo pueden ser `http(s)` (se descartan `javascript:` y similares, también los que vienen dentro del enlace de Bing);
  - las fotos solo pueden ser miniaturas de Bing, y siempre se piden por `https` (Bing las anuncia con `http`).
- La app carga esas fotos directamente de Bing sin enviar la página de origen (`no-referrer`). Bing ve que tu equipo pide la foto, como cuando buscas allí.
- «No me interesa» guarda solo la huella de la noticia (16 cifras hexadecimales) con tu usuario. Cada uno solo ve y deshace lo suyo, y se borra a los 30 días.
- Tus idiomas se validan con una lista cerrada (como mucho 4). Los temas tienen un límite de 30, y el feed y crear temas tienen límite de peticiones.
- Las fuentes ocultas se guardan en tus ajustes: como mucho 100 nombres de 80 caracteres, validados con Zod. Cada uno solo ve y cambia las suyas (prueba de aislamiento).
- Desde la 0.3.11, cada tema puede lanzar hasta 3 búsquedas por idioma (una por alternativa) y, si encuentran poco, otras 2 de respaldo. Todas van a las mismas direcciones fijas, se guardan 15 minutos y el feed sigue con su límite de peticiones. El detector de idioma y el filtro de temas son código propio, sin dependencias nuevas.

## Secretos

| Secreto | Dónde vive | Si se filtra |
| --- | --- | --- |
| `GOOGLE_CLIENT_SECRET` | `apps/server/.env` (nunca en Git) | Crear otro en Google Cloud y cambiarlo en el `.env` |
| `GOOGLE_CLIENT_SECRET` en la nube | Secretos del Worker en Cloudflare (los guarda `pnpm nube:configurar` sin enseñarlos) | Crear otro en Google Cloud y volver a ejecutar `pnpm nube:configurar` |
| `CLAVE_CIFRADO` | En el Mac, `.datos-dev/clave-cifrado` (solo legible por ti); en la nube, la misma, en los secretos del Worker | Cambiarla obliga a todos a volver a entrar con Google |
| Sesión de Cloudflare en el Mac (`wrangler login`) | Llavero o carpeta de configuración de wrangler | Cerrarla con `pnpm --filter @asistente/server exec wrangler logout` y revisar los accesos en el panel de Cloudflare |
| Tokens de sesión | Huella en la base de datos; token cifrado en cada equipo | Cerrar la sesión desde Ajustes |
| Tokens de Google | Cifrados en la base de datos | Desconectar Google Calendar o quitar el permiso en myaccount.google.com |

Git ignora los `.env`, `.dev.vars` y `.wrangler` (`.gitignore`), y `wrangler.toml` no lleva ningún secreto, y `pnpm test` pasa antes un **control de secretos** (`scripts/secretos.mjs`): falla si Git sigue un `.env` o si algún archivo que se subiría tiene algo con forma de secreto (de Google, de Claude, de GitHub, una clave privada, un token de sesión o una contraseña de la base de datos). Como cada versión pasa `pnpm test` antes del commit, un secreto no llega a GitHub.

Si un secreto llega a subirse a GitHub, **no basta con borrarlo**: hay que cambiarlo (rotarlo), porque queda en el historial.

## Lo que falta (conocido)

- **Google muestra el aviso "app no verificada"** porque el permiso del calendario es sensible y la app no ha pasado la verificación de Google. Para uso personal y unas pocas personas es normal (límite de 100 usuarios). Antes de abrirla al público hay que pedir la verificación (política de privacidad, dominio propio, vídeo de demostración).
- **Fechas de día completo**: se interpretan con la zona horaria del servidor. En la nube habrá que guardarla por usuario.
- **Sin RLS**: D1 no la tiene; el aislamiento depende del código (con pruebas que lo comprueban en todas las rutas).
- **App sin firmar**: el Mac pedirá confirmación al abrirla. Firmar con Apple y Microsoft queda para cuando haya instaladores.
- **Menos permiso a Google** (antes de invitar a desconocidos): pasar de `calendar.events` a `calendar.events.owned`. Para seguir leyendo los festivos habría que añadir `calendar.events.public.readonly`.
- **Datos personales de otras personas**: antes de invitar a gente fuera de tu círculo, hace falta una política de privacidad y la opción de descargar y borrar la cuenta (RGPD).
- **Copias de seguridad**: en el Mac, la carpeta `.datos-dev` (también la base de datos de la 0.3.x, que se queda como estaba). En la nube, D1 guarda una copia antes de cada migración y permite volver atrás hasta 30 días (Time Travel).
- **El archivo de datos para la nube** (`.datos-dev/nube-datos.sql`) tiene tus datos y los tokens de Google cifrados. Está en `.datos-dev` (fuera de Git, solo legible por ti) y se puede borrar tras copiar los datos.
- **Límites de peticiones en la nube aproximados:** cada copia del servidor lleva su cuenta, así que alguien podría hacer algo más de peticiones de las previstas. Las rutas de entrar siguen protegidas por Google (PKCE, `state` de un solo uso) y por invitación. Si hiciera falta, se puede usar el limitador de Cloudflare.
- **Inicios de sesión a medias**: el servidor guarda como mucho 500 (10 minutos cada uno); con muchas IPs a la vez se podría bloquear el inicio de sesión unos minutos. Se limitará por IP.

## Revisiones

### 0.4.0 — 17 de diciembre de 2026

Revisión del paso a Cloudflare (nueva capa HTTP sobre Hono, D1, Worker con cron, herramientas para configurar la nube y copiar los datos).

| Gravedad | Qué | Qué se ha hecho |
| --- | --- | --- |
| Alta | Los inicios de sesión con Google a medias vivían en memoria: en la nube, cada paso puede ir a una copia distinta y el `state` de un solo uso dejaría de serlo entre copias | Se guardan en la base de datos, con huellas, y se consumen en una sola sentencia (prueba con dos copias) |
| Media | Al llevar los secretos a la nube, lo fácil es pegarlos en el panel o en un chat | `pnpm nube:configurar` los lee de los archivos del Mac y se los pasa a wrangler por la entrada estándar: no salen en pantalla |
| Media | Sin la cabecera `Host` comprobada en las rutas que no existen, una web podría sondear el servidor del Mac | La comprobación va antes que todo, en todas las peticiones |
| Baja | La app de escritorio podría apuntar a un servidor de fuera sin cifrar | `NUBE_URL` tiene que ser `https://` |
| Baja | Límites de peticiones por copia del servidor | Documentado en «Lo que falta» |

Comprobado también: cabeceras de seguridad en todas las respuestas (también errores y 404), cuerpo máximo de 256 KB, solo JSON, errores genéricos, `wrangler.toml` sin secretos, y que el archivo de datos y el estado local de wrangler no pueden llegar a Git.

### 0.3.0 — 27 de noviembre de 2026

Revisión de todos los cambios con el plugin **securitymaxxing** (`/securitymaxxing:diff`), centrada en la autenticación, el aislamiento entre usuarios y la app de escritorio.

- **Resultado:** ningún problema que bloquee. Ningún usuario puede ver ni tocar los datos de otro, y el inicio de sesión con Google está bien atado (state, nonce, PKCE, firma del `id_token`, código de un solo uso ligado al secreto de la app).
- **Hallazgos, todos corregidos en esta versión:**

| Gravedad | Qué pasaba | Corrección |
| --- | --- | --- |
| Media | El modo local, puesto detrás de un proxy inverso, daría una sesión de administrador a cualquiera (todo parecería venir de 127.0.0.1) | En modo local se rechaza cualquier petición reenviada por un proxy |
| Baja | Las sesiones creadas en modo local seguían valiendo al pasar a entrar con Google | Al reclamar el administrador los datos, se cierran esas sesiones. En la 0.3.3 se cierran ya al arrancar en modo Google, antes de que el administrador entre |
| Baja | Con Google se podía escuchar fuera del equipo por HTTP sin cifrar | Fuera de este equipo, `URL_PUBLICA` tiene que ser `https://` |
| Baja | Un usuario sin acceso seguía sincronizando su Google Calendar | Se le retira el permiso de Google al quitarle el acceso y no se sincroniza |

- **Pendiente para la nube:** `trustProxy` y el límite por IP de los inicios de sesión a medias (ver "Lo que falta").

### 0.3.10 — 30 de noviembre de 2026

Revisión del cambio «festivos de Google» con el método de securitymaxxing (permiso nuevo, datos que llegan de Google, ruta nueva):
- **Permiso nuevo** `calendar.calendarlist.readonly`: solo lectura de la lista de calendarios. De ella solo se guardan los calendarios de festivos.
- **Datos de Google hacia una URL** (el id del calendario): comprobados con una expresión estricta y codificados; el servidor de destino es fijo. No hay forma de dirigir la petición a otro sitio.
- **Ruta nueva** `GET /festivos`: filtra por el usuario de la sesión, valida las fechas con Zod, limita el rango a 400 días y el resultado a 500. Está en la prueba de aislamiento.
- **Texto de Google** (nombre y descripción): se recorta y se muestra como texto, nunca como HTML.
- **Registro:** si falla, solo se anota el usuario, el código HTTP y el motivo de Google.

Sin problemas que bloqueen.

### 0.3.8 — 29 de noviembre de 2026

Revisión del cambio «el equipo te recuerda» con el método de securitymaxxing:
- claves nuevas y su rotación;
- rutas sin sesión `/auth/equipo` y `/auth/equipo/olvidar`;
- cerrar sesión, olvidar y cerrar desde otro equipo;
- cuentas sin acceso;
- almacenamiento en la app;
- Google sin forzar permisos.

Sin problemas que bloqueen. Decisión consciente, porque lo pediste: cerrar sesión ya no obliga a pasar por Google en ese equipo. Para eso está «Salir y olvidar este equipo».

### 0.3.6 — 29 de noviembre de 2026

Revisión del cambio de Noticias con el método de securitymaxxing:
- servicios de fuera;
- datos que llegan de ellos (enlaces, fotos y texto);
- la nueva tabla de noticias quitadas;
- los ajustes de idiomas;
- la política de contenido de la app.

Sin problemas que bloqueen. Al revisarlo se añadió el tamaño máximo de las respuestas de los servicios de noticias.

### 0.3.4 — 28 de noviembre de 2026

Revisión del cambio con el método de securitymaxxing (`/securitymaxxing:diff`): entrar con Google y en modo local a la vez, la cuenta de Google limpia, la migración 0003 y los errores de Google Calendar.

- **Resultado:** ningún problema que bloquee.
  - La demo no puede llegar a los datos ni a los tokens de las cuentas de Google: es otra cuenta, nunca se enlaza con Google y no administra nada.
  - Ninguna cuenta de Google puede borrar sus datos con "Cargar datos de ejemplo".
- **Hallazgo, corregido en esta versión:**

| Gravedad | Qué pasaba | Corrección |
| --- | --- | --- |
| Baja | Con el servidor en `127.0.0.1` pero detrás de un túnel que no añade cabeceras de proxy, cualquiera podría entrar en la demo (solo en la demo: ni cuentas de Google ni administración) | La entrada local solo existe si `URL_PUBLICA` también es de este equipo |

## Lista de comprobación para cada cambio

- [ ] ¿Cada consulta nueva filtra por el usuario de la sesión? ¿Está la ruta nueva en `test/aislamiento.test.ts`?
- [ ] ¿Todo lo que entra se valida con Zod y con lista de campos permitidos?
- [ ] ¿Las rutas delicadas tienen límite de peticiones?
- [ ] ¿Ningún secreto, token o dato personal acaba en el código, en el registro o en un mensaje de error? ¿Pasa el control de secretos de `pnpm test`?
- [ ] ¿Se respetan las protecciones de la app de escritorio (nada de `nodeIntegration`, `webview` ni páginas externas dentro)?
- [ ] ¿Cabe en el plan gratuito de Cloudflare (CPU y descargas por petición)? ¿El estado que deba durar entre peticiones está en la base de datos y no en memoria?
- [ ] ¿Sigue siendo cierto este documento?

## Si encuentras un problema de seguridad

No lo publiques en un issue de GitHub: avisa directamente al administrador. Se corrige en una versión de corrección (0.x.y) con su entrada en el CHANGELOG.

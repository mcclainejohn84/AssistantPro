# Estado del proyecto

Versión actual: 0.4.1 (18 de diciembre de 2026)

**AssistantPro** es una app de escritorio con cuadro de mandos, tareas, calendario, hábitos diarios con rachas, un feed de noticias con foto en tus idiomas, notas y un sistema de puntos y niveles.

Desde la 0.3.0 tiene **cuentas de usuario**. Se entra con Google y solo con invitación, cada persona ve solo sus datos y Google Calendar se sincroniza en los dos sentidos.

Desde la 0.3.4, en tu Mac hay **dos formas de entrar**:
- **Con Google:** tu cuenta de verdad, que empieza vacía.
- **En modo local:** la demo con datos de ejemplo, sin Google y solo en este equipo.

Sin Google configurado, solo existe el modo local.

Desde la 0.4.0 el servidor puede vivir **en Cloudflare** (Workers y base de datos D1, en el plan gratuito). Con él en la nube, tus datos están disponibles desde cualquier equipo, y es la base de la app del móvil (0.4.2). Se pone en marcha con `pnpm nube:configurar` y, a partir de ahí, la app se abre con `pnpm app`. El modo local (la demo) sigue funcionando en el Mac con `pnpm dev`.

Cómo configurar Google, la nube e invitar: [README](README.md#entrar-con-google). Qué se protege y cómo: [SEGURIDAD.md](SEGURIDAD.md).

## Hitos

| Hito | Contenido | Estado | Versión |
| --- | --- | --- | --- |
| 0 | Estructura del repositorio | Hecho | 0.1.0 |
| 1 | Servidor, esquema de datos y API de notas | Hecho | 0.1.0 |
| 2 | Prototipo para enseñar: app de escritorio, tareas, calendario, hábitos, noticias, notas, puntos y niveles | Hecho | 0.2.0 |
| 3 | Cuentas: entrar con Google, invitaciones, varios usuarios y Google Calendar en los dos sentidos | Hecho | 0.3.0 |
| 4 | Servidor en la nube (Cloudflare Workers + D1), app web para el móvil con avisos, sincronización al momento e instaladores | En curso: el servidor en la nube ya está (0.4.0) | 0.4.x |
| 5 | Claude y la sección Asistente: escribir o dictar, preguntar y recibir el resumen del día | Pendiente | 0.5.0 |
| 6 | Recordatorios con aviso (el primer paso, los de las tareas sin fecha, ya está en la 0.3.12) | Pendiente | 0.6.0 |
| 7 | App ligera para el móvil: se adelanta al hito 4 (0.4.1 y 0.4.2) | Adelantado | 0.4.1 |
| — | WhatsApp | Aparcado: el diseño deja preparada cualquier vía de entrada | — |

## Qué funciona

**Cuentas y seguridad**

- **Entrar con Google** desde la app: se abre el navegador del sistema y la app vuelve sola. En la página de Google, así que tu contraseña nunca pasa por AssistantPro.
- **Solo con invitación.** El administrador (`ADMIN_EMAIL`) invita desde Ajustes, se copia un mensaje para enviar, y la invitación vale 30 días. También puede quitar y devolver el acceso.
- **Tu cuenta de Google empieza vacía**, como la de un usuario nuevo, y la **demo** sigue aparte, en el modo local. Se pasa de una a otra cerrando sesión.
- **Cada usuario solo ve lo suyo**, comprobado por pruebas automáticas en todas las rutas.
- **Tus equipos:** cada uno con su sesión, guardada cifrada en el Llavero del Mac o en DPAPI de Windows. Se pueden cerrar desde cualquier otro.
- **El equipo te recuerda:**
  - Al cerrar sesión y volver, «Continuar como…» te deja entrar con un clic, sin pasar por Google.
  - Google solo hace falta en un equipo nuevo, tras 90 días sin usarlo, o si lo olvidas o lo cierras desde otro equipo.
  - Cuando hace falta Google, ya no enseña la pantalla de permisos cada vez.
- Protecciones del servidor y de la app descritas en [SEGURIDAD.md](SEGURIDAD.md).

**App de escritorio (Mac y Windows, con Electron)**

- **Inicio:** saludo, progreso del día, agenda de hoy con la hora actual, tareas y hábitos de hoy para marcar sin salir, noticias para ti, nivel, racha y gráfico de actividad.
- **Tareas:** vistas Hoy, Próximas, Todas y Completadas; listas (Trabajo, Casa, Finanzas…); prioridad y fecha (o sin fecha); atrasadas en rojo; panel de detalle para editar. Las tareas sin fecha pueden tener un **recordatorio** cada día o cada semana, con aviso del sistema.
- **Calendario:**
  - Mes completo, panel del día, crear y editar eventos (también de día completo).
  - 11 categorías (Personal, Trabajo, Salud, Deporte, Estudios, Familia, Social, Ocio, Viajes, Hogar y Finanzas), cada una con su color e icono.
  - Cada evento puede llevar su propio color (16) e icono (67).
  - Con **Google Calendar** conectado, los eventos y su color van y vienen en los dos sentidos (cada 5 minutos y al momento tras cada cambio).
  - Los **festivos** de tus calendarios de festivos de Google salen en el mes (en rojo), en el panel del día y en Inicio.
- **Hábitos:** las tareas diarias permanentes ("15 minutos de ejercicio todos los días"), con 16 colores y 67 iconos, días de la semana, racha, mejor racha, cumplimiento a 30 días y mapa de las últimas 8 semanas.
- **Noticias:**
  - Un feed con foto de los temas que tú escribes, en tus idiomas (hasta 4 de español, inglés, francés, alemán, italiano y portugués).
  - Los temas se traducen solos.
  - Solo salen noticias en tus idiomas y que de verdad hablan del tema. En un tema, las comas separan alternativas y un guion excluye una palabra.
  - Si una noticia no te interesa, la quitas y entra otra; lo quitado no vuelve a salir. También puedes ocultar todo un medio.
  - Filtro por tema, cada uno con el color que elijas.
- **Notas:** escribir, buscar y etiquetar con `#etiqueta`.
- **Progreso:** 9 niveles, puntos por cada acción (tarea 5–15, hábito 10, evento 5, nota 2, +25 cada 7 días de racha) y 9 logros.
- **Captura rápida (⌘K):** escribes "Dentista el martes a las 17:30" y ves si será una tarea, un evento, un hábito o una nota.
- **Ajustes:**
  - Tu cuenta y Google Calendar (sincronizar, conectar, desconectar).
  - Preferencias.
  - Tus equipos.
  - Invitaciones y personas con acceso (solo el administrador).
  - Conexión, datos de ejemplo y atajos.

**Servidor**

- API para cuentas, invitaciones, Google Calendar, notas, tareas, eventos, hábitos, temas, noticias, progreso, captura y ajustes (ver README).
- Cada registro tiene dueño, versión y borrado lógico, y cada cambio se anota en el registro de cambios del usuario: la base de la sincronización entre equipos.
- **En la nube (0.4.0):** el mismo servidor funciona en Cloudflare Workers con la base de datos D1, o en el Mac (modo local y pruebas) con SQLite. Un cron cada 5 minutos sincroniza Google Calendar y renueva las noticias poco a poco.
- `pnpm nube:configurar` lo pone todo en marcha: crea las tablas, sube el servidor, guarda los secretos en Cloudflare sin enseñarlos y copia tus datos del Mac a la nube (una sola vez).
- 222 pruebas automáticas, un control que impide que un `.env` o un secreto acabe en Git, y una revisión de seguridad antes de publicar (ver SEGURIDAD.md).

## Limitaciones conocidas

- **Nube, plan gratuito de Cloudflare:**
  - 10 ms de CPU por petición. Por eso las noticias se buscan de una en una: cada vez que abres Noticias se renueva una búsqueda, y el cron renueva dos cada 5 minutos. Con muchos temas, algunas noticias tardan un rato en aparecer o en renovarse.
  - Si algún día se queda corto, el plan de pago cuesta 5 $ al mes (lo decides tú; ahora no hace falta).
  - Los límites de peticiones por minuto se cuentan en cada copia del servidor, así que en la nube son aproximados (ver SEGURIDAD.md).
  - Una sincronización completa de un calendario de Google muy grande podría pasarse del tiempo de CPU. Al copiar tus datos del Mac se conserva el punto de sincronización, así que no hace falta.
- **Cambios entre equipos:** no llegan al momento; hay que recargar.
- **Al pasar a la nube hay que volver a entrar con Google** una vez en cada equipo (las sesiones guardadas son del servidor del Mac).
- **Aviso de Google** "app no verificada" al entrar: normal en una app personal; hasta 100 usuarios. Para abrirla al público hay que pasar la verificación de Google.
- **Google Calendar:**
  - Solo el calendario principal.
  - Se traen los eventos desde hace 60 días.
  - Los eventos que ya tenías en la app antes de conectar no se suben a Google.
  - Los datos de ejemplo no se suben nunca.
  - Google solo tiene 11 colores: cada color de la app se ve allí con el más parecido. Los iconos y las categorías solo existen en la app.
  - Los festivos son de solo lectura y se traen cada 12 horas (o al pulsar Sincronizar). Solo los de calendarios de festivos de Google; las fiestas locales de tu ciudad no están en ellos.
- **Recordatorios de tareas:**
  - Avisan con la app abierta (o al abrirla, hasta 12 horas después), en cada equipo.
  - Mientras se arranca con `pnpm dev`, en el Mac los avisos salen a nombre de «Electron»: la primera vez hay que permitirlos en Ajustes del Sistema → Notificaciones.
  - Solo diarios o semanales, y solo en tareas sin fecha.
- **Captura rápida con reglas**, no con IA: entiende frases habituales, no cualquier frase. Claude llega en el hito 5.
- **Noticias:**
  - Necesitan internet; sin conexión se ven titulares de ejemplo, marcados como tales.
  - Las fotos vienen de Bing. Si Bing deja de responder, salen de Google Noticias, sin foto.
  - Las condiciones del RSS de Bing solo permiten usarlo en un lector para uso personal y no comercial. Antes de abrir la app a más gente (hito 4) habrá que cambiar a una fuente de noticias con licencia.
  - La traducción automática de los temas (MyMemory) a veces no acierta: se corrige a mano en Temas e idiomas.
  - El filtro de temas busca las palabras, no entiende el sentido: una noticia que habla del tema con otras palabras no sale. Para eso hará falta Claude (hito 5).
- **App sin instalador ni firma:** se arranca con `pnpm app` (nube) o `pnpm dev` (servidor en el Mac).
- Más detalles de seguridad pendientes en [SEGURIDAD.md](SEGURIDAD.md#lo-que-falta-conocido).

## Siguiente paso

1. Subir la corrección de Google Calendar (0.4.1) a la nube: `pnpm --filter @asistente/server desplegar`. En 5 minutos como mucho, el cron vuelve a sincronizar (o pulsa **Sincronizar** en Ajustes → Tu cuenta).
2. (Hecho el 17 de diciembre) Poner en marcha la nube (0.4.0), en la carpeta del proyecto en el Mac:
   - `pnpm install` y después `pnpm nube:configurar`. La primera vez se abre el navegador para entrar en Cloudflare: entra con la cuenta de WHArmy y acepta.
   - Al terminar, enseña una dirección `…/auth/google/callback`: añádela en Google Cloud → Credenciales → tu cliente OAuth → URIs de redirección autorizados.
   - Abre la app con `pnpm app` y entra con Google. Deberías ver tus tareas, notas, hábitos y eventos de siempre.
3. Siguiente versión, 0.4.2: la app web para el móvil (Hoy, tareas, calendario, hábitos y captura rápida), sin instalar nada.
4. Después, 0.4.3: avisos en el móvil (tareas que vencen, recordatorios, eventos).
5. Pendiente de antes: los permisos de festivos en Google Cloud (0.3.10), revisar los temas de noticias (0.3.11) y permitir los avisos de «Electron» (0.3.12).

## Dónde está cada cosa

- Código: [GitHub](https://github.com/mcclainejohn84/AssistantPro), rama `main`. Cada versión se sube allí y llega a tu Mac.
- Requisitos y plan del prototipo: [documento del proyecto](https://claude.ai/artifact/4eT2iK1nj6NBtEd16HR2AC)
- Cómo instalar, arrancar, configurar Google e invitar: [README.md](README.md)
- Seguridad: [SEGURIDAD.md](SEGURIDAD.md)
- Historial de versiones: [CHANGELOG.md](CHANGELOG.md)

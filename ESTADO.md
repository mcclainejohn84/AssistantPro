# Estado del proyecto

Versión actual: 0.3.12 (13 de diciembre de 2026)

**AssistantPro** es una app de escritorio con cuadro de mandos, tareas, calendario, hábitos diarios con rachas, un feed de noticias con foto en tus idiomas, notas y un sistema de puntos y niveles.

Desde la 0.3.0 tiene **cuentas de usuario**. Se entra con Google y solo con invitación, cada persona ve solo sus datos y Google Calendar se sincroniza en los dos sentidos.

Desde la 0.3.4, en tu Mac hay **dos formas de entrar**:
- **Con Google:** tu cuenta de verdad, que empieza vacía.
- **En modo local:** la demo con datos de ejemplo, sin Google y solo en este equipo.

Sin Google configurado, solo existe el modo local.

Se arranca con `pnpm dev`. Cómo configurar Google e invitar: [README](README.md#entrar-con-google). Qué se protege y cómo: [SEGURIDAD.md](SEGURIDAD.md).

De momento el servidor vive en tu Mac: los invitados solo pueden entrar desde equipos que lleguen a él. La nube es el siguiente hito.

## Hitos

| Hito | Contenido | Estado | Versión |
| --- | --- | --- | --- |
| 0 | Estructura del repositorio | Hecho | 0.1.0 |
| 1 | Servidor, esquema de datos y API de notas | Hecho | 0.1.0 |
| 2 | Prototipo para enseñar: app de escritorio, tareas, calendario, hábitos, noticias, notas, puntos y niveles | Hecho | 0.2.0 |
| 3 | Cuentas: entrar con Google, invitaciones, varios usuarios y Google Calendar en los dos sentidos | Hecho | 0.3.0 |
| 4 | Servidor en la nube (Oracle + Neon), sincronización al momento entre equipos e instaladores para Mac y Windows | Siguiente | 0.4.0 |
| 5 | Claude y la sección Asistente: escribir o dictar, preguntar y recibir el resumen del día | Pendiente | 0.5.0 |
| 6 | Recordatorios con aviso (el primer paso, los de las tareas sin fecha, ya está en la 0.3.12) | Pendiente | 0.6.0 |
| 7 | App ligera para el móvil: apuntar, resumen del día y avisos | Pendiente | 0.7.0 |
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
- Base de datos local sin configurar nada (PGlite), o Neon con `DATABASE_URL`. Las bases de datos de la 0.1.x y 0.2.x se actualizan solas.
- 219 pruebas automáticas, un control que impide que un `.env` o un secreto acabe en Git, y una revisión de seguridad antes de publicar (ver SEGURIDAD.md).

## Limitaciones conocidas

- **Un solo servidor, en tu Mac:**
  - Los invitados solo pueden entrar desde un equipo que llegue a él.
  - Los cambios entre equipos no llegan al momento: hay que recargar.
  - Las dos cosas se resuelven con la nube (hito 4).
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
- **App sin instalador ni firma:** se arranca con `pnpm dev`.
- Más detalles de seguridad pendientes en [SEGURIDAD.md](SEGURIDAD.md#lo-que-falta-conocido).

## Siguiente paso

1. Probar los recordatorios (0.3.12): quita la fecha a una tarea, ponle un recordatorio para dentro de unos minutos y deja la app abierta. Si no ves el aviso, permite las notificaciones de «Electron» en Ajustes del Sistema → Notificaciones.
2. Revisar tus temas de noticias (0.3.11): en Temas e idiomas, los que no encuentran nada salen marcados. Escríbelos con alternativas separadas por comas.
3. Activar los festivos (0.3.10):
   - En Google Cloud, añadir el permiso `calendar.calendarlist.readonly` (Google Auth Platform → Acceso a datos).
   - En la app, Ajustes → Tu cuenta → Festivos → **Dar permiso**.
   - Probar también lo de la 0.3.9: colores e iconos nuevos, y el color de los eventos en Google Calendar.
4. Hito 4, la nube. Hace falta:
   - [ ] Cuenta en Oracle Cloud (pide tarjeta para verificar; no cobra si nos quedamos en lo gratuito).
   - [ ] Cuenta en Neon.
   - [ ] Un dominio (opcional; se puede empezar con uno gratuito).
   - [x] Instalar la app de Claude en el repositorio de GitHub para poder subir el código.

## Dónde está cada cosa

- Código: [GitHub](https://github.com/mcclainejohn84/AssistantPro), rama `main`. Cada versión se sube allí y llega a tu Mac.
- Requisitos y plan del prototipo: [documento del proyecto](https://claude.ai/artifact/4eT2iK1nj6NBtEd16HR2AC)
- Cómo instalar, arrancar, configurar Google e invitar: [README.md](README.md)
- Seguridad: [SEGURIDAD.md](SEGURIDAD.md)
- Historial de versiones: [CHANGELOG.md](CHANGELOG.md)

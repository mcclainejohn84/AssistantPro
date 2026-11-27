# Estado del proyecto

Versión actual: 0.2.2 (27 de noviembre de 2026)

**AssistantPro** ya es un prototipo completo para enseñar: una app de escritorio con cuadro de mandos, tareas, calendario, hábitos diarios con rachas, noticias en español e inglés, notas y un sistema de puntos y niveles. La primera vez que arranca carga datos de ejemplo (seis semanas de historial) para que todo se vea vivo desde el primer minuto. Se arranca con `pnpm dev`.

Es un prototipo: todo funciona y se guarda, pero de momento en local, en un solo ordenador.

La 0.2.1 corrige el arranque en el Mac: Electron ya se descarga solo la primera vez. En la 0.2.2 WhatsApp sale del plan: lo que iba a hacer pasa a la sección Asistente de la app y a una app ligera para el móvil.

## Hitos

| Hito | Contenido | Estado | Versión |
| --- | --- | --- | --- |
| 0 | Estructura del repositorio | Hecho | 0.1.0 |
| 1 | Servidor, esquema de datos y API de notas | Hecho | 0.1.0 |
| 2 | Prototipo para enseñar: app de escritorio, tareas, calendario, hábitos, noticias, notas, puntos y niveles | Hecho | 0.2.0 |
| 3 | Claude y la sección Asistente: escribir o dictar, preguntar y recibir el resumen del día | Siguiente | 0.3.0 |
| 4 | Cuentas de usuario, servidor en la nube y sincronización entre el Mac y el PC | Pendiente | 0.4.0 |
| 5 | Google Calendar en los dos sentidos y recordatorios con aviso | Pendiente | 0.5.0 |
| 6 | App ligera para el móvil: apuntar, resumen del día y avisos | Pendiente | 0.6.0 |
| — | WhatsApp | Aparcado: sin él de momento; el diseño deja preparada cualquier vía de entrada | — |

## Qué funciona

**App de escritorio (Mac y Windows, con Electron)**

- **Inicio:** saludo, progreso del día, agenda de hoy con la hora actual, tareas y hábitos de hoy para marcar sin salir, noticias para ti, nivel, racha y gráfico de actividad.
- **Tareas:** vistas Hoy, Próximas, Todas y Completadas; listas (Trabajo, Casa, Finanzas…); prioridad y fecha; atrasadas en rojo; panel de detalle para editar.
- **Calendario:** mes completo con colores por categoría, panel del día, crear y editar eventos (también de día completo).
- **Hábitos:** las tareas diarias permanentes ("15 minutos de ejercicio todos los días"), con días de la semana, racha, mejor racha, cumplimiento a 30 días y mapa de las últimas 8 semanas.
- **Noticias:** titulares de Google Noticias sobre tus temas, en español y en inglés, con filtro por tema e idioma. Los temas se eligen en "Mis temas".
- **Notas:** escribir, buscar y etiquetar con `#etiqueta`.
- **Progreso:** 9 niveles, puntos por cada acción (tarea 5–15, hábito 10, evento 5, nota 2, +25 cada 7 días de racha), 9 logros y actividad reciente. Los avisos de puntos y la celebración al subir de nivel salen en toda la app.
- **Captura rápida (⌘K):** escribes "Dentista el martes a las 17:30" y, mientras escribes, ves si será una tarea, un evento, un hábito o una nota, con la fecha ya entendida.
- **Ajustes:** tu nombre, estado del servidor, restablecer los datos de ejemplo y atajos de teclado.
- Atajos: ⌘K captura rápida, ⌘1…⌘8 cambian de sección.

**Servidor**

- API para notas, tareas, eventos, hábitos, temas de noticias, noticias, progreso, captura y ajustes (ver README).
- Cada registro lleva versión y borrado lógico, y cada cambio se anota en un registro ordenado: la base de la futura sincronización entre dispositivos.
- Base de datos local sin configurar nada (PGlite), o Neon con `DATABASE_URL`. Las bases de datos de la 0.1.x se actualizan solas.
- Datos de ejemplo en el primer arranque (`DATOS_DEMO=no` para no cargarlos).
- 76 pruebas automáticas.

## Limitaciones conocidas

- **La captura rápida usa reglas, no IA:** entiende frases habituales en español ("mañana", "el martes a las 17:30", "todos los días", "urgente"), pero no cualquier frase. Claude llega en el hito 3.
- **Noticias:** necesitan internet. Sin conexión se ven titulares de ejemplo, claramente marcados.
- **Un solo ordenador:** el servidor corre en tu Mac; la sincronización con otros dispositivos llega en el hito 4.
- Google Calendar, la cuenta en la nube, Mercados, el Asistente, Telegram y la app móvil aparecen como "Próximamente".
- La app no está firmada ni empaquetada como instalador: se arranca desde el código con `pnpm dev`.
- Hay un único token de acceso; el inicio de sesión por dispositivo llega con la nube.

## Siguiente paso

Decidir el orden: Claude y el Asistente (hito 3) o cuentas de usuario y nube (hito 4) primero. Con cuentas, cada persona entra con su usuario y solo ve sus datos, lo que también abre la puerta a más usuarios.

- [x] Repositorio en GitHub: https://github.com/mcclainejohn84/AssistantPro
- [ ] Vincular la cuenta de GitHub con Claude para poder subir el código.
- [ ] Para Claude: una clave de API, que irá en `apps/server/.env` y nunca en el código.
- [ ] Para la nube: cuentas en Oracle Cloud y en Neon.

## Dónde está cada cosa

- Requisitos y plan del prototipo: [documento del proyecto](https://claude.ai/artifact/4eT2iK1nj6NBtEd16HR2AC)
- Cómo instalar, arrancar y usar: [README.md](README.md)
- Historial de versiones: [CHANGELOG.md](CHANGELOG.md)

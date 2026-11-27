# Registro de cambios

Todos los cambios del proyecto, de la versión más reciente a la más antigua. Las versiones siguen [SemVer](https://semver.org/lang/es/): cada hito completado sube la versión menor (0.2.0), cada corrección o mejora pequeña sube el último número (0.1.2), y la 1.0.0 llegará cuando el prototipo se use a diario durante dos semanas.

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

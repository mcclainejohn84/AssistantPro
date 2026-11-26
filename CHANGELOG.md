# Registro de cambios

Todos los cambios del proyecto, de la versión más reciente a la más antigua. Las versiones siguen [SemVer](https://semver.org/lang/es/): cada hito completado sube la versión menor (0.2.0), cada corrección o mejora pequeña sube el último número (0.1.2), y la 1.0.0 llegará cuando el prototipo se use a diario durante dos semanas.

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

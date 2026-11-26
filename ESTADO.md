# Estado del proyecto

Versión actual: 0.1.3 (26 de noviembre de 2026)

El servidor ya guarda, busca, edita y borra notas, y anota cada cambio para la sincronización. Todavía no hay app ni intérprete: por ahora se prueba con peticiones a la API (ver README), y la página de inicio (`http://127.0.0.1:3050`) muestra la versión y las rutas disponibles.

## Hitos

| Hito | Contenido | Estado | Versión |
| --- | --- | --- | --- |
| 0 | Estructura del repositorio | Hecho | 0.1.0 |
| 1 | Servidor, esquema de datos y API de notas | Hecho | 0.1.0 |
| 2 | Intérprete con Claude | Siguiente | 0.2.0 |
| 3 | App de escritorio para Mac y Windows | Pendiente | 0.3.0 |
| 4 | Sincronización en tiempo real | Pendiente | 0.4.0 |
| 5 | Google Calendar, recordatorios y despliegue | Pendiente | 0.5.0 |

## Qué funciona

- API de notas: crear, leer, buscar en el texto y las etiquetas, editar y borrar (borrado lógico).
- Control de versiones por registro: un cambio hecho sobre una versión antigua se rechaza con un conflicto, en vez de pisar el cambio de otro dispositivo.
- Registro de cambios ordenado (`GET /cambios`), base de la sincronización entre dispositivos.
- Base de datos local sin configurar nada (PGlite), o Neon con `DATABASE_URL`.
- `GET /salud` dice si el servidor está vivo y qué versión ejecuta.
- Página de inicio en `/`: en el navegador muestra la versión y las rutas de la API.
- Si el puerto está ocupado, el servidor lo explica y dice cómo cambiarlo.
- El servidor escucha por defecto en el puerto 3050.
- 32 pruebas automáticas.

## Limitaciones conocidas

- Hay un único token de acceso; el inicio de sesión por dispositivo llega en el hito 3.
- La búsqueda no ignora los acentos: "ceramica" no encuentra "cerámica".
- Recordatorios, citas y capturas ya tienen sus tablas, pero todavía no tienen API.
- No está desplegado: de momento solo funciona en local.

## Siguiente paso

Hito 2, el intérprete: escribir en lenguaje natural ("dentista el martes a las 17:30") y que Claude lo convierta en una nota, una cita o un recordatorio. Antes hace falta:

- [ ] Un repositorio vacío en GitHub para subir el código.
- [ ] Una clave de API de Claude, que irá en `apps/server/.env` y nunca en el código.
- [ ] De 10 a 50 frases de ejemplo como las que le escribirías al asistente.

## Dónde está cada cosa

- Requisitos y plan del prototipo: [documento del proyecto](https://claude.ai/artifact/4eT2iK1nj6NBtEd16HR2AC)
- Cómo instalar, arrancar y usar: [README.md](README.md)
- Historial de versiones: [CHANGELOG.md](CHANGELOG.md)

# Normas para Claude en este repositorio

## El proyecto

AssistantPro, un asistente personal: tareas, calendario, hábitos, noticias y notas desde cualquier dispositivo, con los mismos datos en el Mac y en el PC. Requisitos y plan: https://claude.ai/artifact/4eT2iK1nj6NBtEd16HR2AC

Claude programa; el usuario decide qué se construye y cómo, y prueba cada cambio en su Mac.

## En cada cambio, sin excepción

1. Sube la versión con `pnpm version:nueva X.Y.Z` (SemVer, una sola versión para todo el proyecto):
   - hito completado → versión menor (0.2.0, 0.3.0…)
   - corrección o mejora pequeña → último número (0.1.2)
   - 1.0.0 cuando el prototipo se use a diario durante dos semanas
2. Añade la entrada de la versión en `CHANGELOG.md` (Añadido, Cambiado, Corregido, Eliminado).
3. Actualiza `ESTADO.md`: versión actual y fecha, tabla de hitos, qué funciona, limitaciones y siguiente paso.
4. Actualiza `README.md` si cambia cómo se instala, se arranca, se configura o se usa.
5. Repasa la lista de comprobación de `SEGURIDAD.md` y actualiza el documento si algo cambia.
6. Pasa `pnpm test` (incluye `pnpm version:comprobar` y el control de secretos) y `pnpm typecheck`.
7. Haz un commit con el mensaje en español y crea la etiqueta anotada `vX.Y.Z`.
8. Sube `main` a GitHub (`origin`) y lleva la versión al Mac del usuario.

## Convenciones

- Código, comentarios, mensajes de error y documentación en español.
- TypeScript estricto. Las validaciones compartidas viven en `packages/shared` con Zod.
- Si cambia el esquema (`apps/server/src/db/schema.ts`), genera la migración con `pnpm --filter @asistente/server db:generar`. No edites migraciones que ya estén en una versión publicada.
- Nunca subas `.env`, claves ni tokens.
- El servidor usa por defecto el puerto 3050. No uses el 3000 para nada del proyecto: lo ocupan otras aplicaciones del usuario.
- La base de datos es SQLite: D1 en la nube (Cloudflare Workers) y libSQL en el Mac y en las pruebas, que no necesitan base de datos externa. D1 no tiene transacciones interactivas: `transaccion()` ejecuta los pasos seguidos, así que las comprobaciones van antes de escribir.
- El servidor tiene que caber en el plan gratuito de Cloudflare: 10 ms de CPU y 50 descargas de fuera por petición. Lo costoso se hace poco a poco (presupuesto por petición) o en el cron (`src/worker.ts`). El trabajo que sigue tras responder se lanza con `enSegundoPlano()`.
- Los secretos de la nube van en Cloudflare (los guarda `pnpm nube:configurar`), nunca en `wrangler.toml`.
- La app de escritorio (`apps/desktop`) nunca guarda el token en la interfaz: todas las llamadas pasan por el proceso principal (`window.asistente.api`).
- Los colores, tipografías y animaciones de la app viven en `apps/desktop/src/renderer/src/app.css` (`@theme`). Usa esas variables, no colores sueltos.
- Si añades datos o funciones nuevas, actualiza los datos de ejemplo (`apps/server/src/demo/cargar.ts`) para que se vean en la demo.
- Cada ruta nueva va también en la lista de `apps/server/src/inicio.ts` (una prueba lo comprueba).

## Seguridad (ver SEGURIDAD.md)

- Cada usuario solo ve sus datos. Toda consulta de datos de usuario filtra por `usuarioId`, que sale siempre de la sesión (`contextoDe(peticion)`), nunca de la petición. Usa `tablaSincronizada` o `deUsuario()`.
- Cada ruta nueva va en `test/aislamiento.test.ts`, con un segundo usuario que intenta verla o tocarla.
- Lo de otro usuario responde 404 (no 403).
- Todo lo que entra se valida con Zod y con lista de campos permitidos; nunca se pasa un cuerpo entero a la base de datos.
- Las rutas de entrar, invitar y las costosas llevan límite de peticiones (`limite(…)`).
- Nunca se registran tokens, cabeceras, códigos de Google ni cuerpos completos. Los errores al usuario son genéricos.
- Los secretos solo en `.env` y en los secretos del Worker de Cloudflare (nunca en el código ni en Git). Si uno se filtra, se cambia, no basta con borrarlo.
- En la app de escritorio, el token solo lo maneja el proceso principal; no se activa `nodeIntegration` ni se cargan páginas externas dentro de la app.
- Revisión de seguridad con el plugin securitymaxxing (`/securitymaxxing:diff`, `:authn`, `:authz`) antes de cada versión menor.

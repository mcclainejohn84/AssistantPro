/**
 * pnpm nube:exportar
 *
 * Lee la base de datos del Mac (apps/server/.datos-dev) y escribe en .datos-dev/nube-datos.sql las
 * sentencias para cargarla en la nube. El archivo tiene tus datos: se queda en .datos-dev (que no
 * se sube a GitHub) y se puede borrar después de importarlo.
 */
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { exportarDesdePglite } from './exportar';

const datosDir = path.resolve(process.env.DATOS_DIR ?? '.datos-dev');
if (!existsSync(path.join(datosDir, 'PG_VERSION'))) {
  console.error(`No encuentro la base de datos del Mac en ${datosDir}.`);
  process.exit(1);
}
// Se trabaja sobre una copia, por si el servidor antiguo sigue abierto.
const copia = mkdtempSync(path.join(tmpdir(), 'assistantpro-'));
try {
  cpSync(datosDir, copia, { recursive: true, filter: (origen) => !/\.(sql|db|db-wal|db-shm)$/.test(origen) && !origen.endsWith('clave-cifrado') });
  const pg = new PGlite(copia);
  const { sql, filas } = await exportarDesdePglite(pg);
  await pg.close();
  const destino = path.join(datosDir, 'nube-datos.sql');
  writeFileSync(destino, sql, { mode: 0o600 });
  console.log('Datos preparados:');
  for (const [tabla, cuantas] of Object.entries(filas)) if (cuantas > 0) console.log(`  ${tabla}: ${cuantas}`);
  console.log(`\nArchivo: ${destino}`);
} finally {
  rmSync(copia, { recursive: true, force: true });
}

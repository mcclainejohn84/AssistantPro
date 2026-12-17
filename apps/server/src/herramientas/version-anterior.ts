import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { exportarDesdePglite } from './exportar';

/**
 * Hasta la 0.3.x, la base de datos del Mac era PGlite (Postgres) en la carpeta de datos. La primera
 * vez que arranca la 0.4.0 en el Mac, sus datos se pasan solos a la nueva (SQLite). La carpeta
 * antigua se queda como estaba, como copia de seguridad.
 */
export async function datosDeLaVersionAnterior(datosDir: string): Promise<string | null> {
  if (!existsSync(path.join(datosDir, 'PG_VERSION'))) return null;
  const { PGlite } = await import('@electric-sql/pglite');
  const copia = mkdtempSync(path.join(tmpdir(), 'assistantpro-'));
  try {
    cpSync(datosDir, copia, {
      recursive: true,
      filter: (origen) => !/\.(sql|db|db-wal|db-shm)$/.test(origen) && !origen.endsWith('clave-cifrado'),
    });
    const pg = new PGlite(copia);
    const { sql, filas } = await exportarDesdePglite(pg);
    await pg.close();
    console.log(`Datos de la versión anterior pasados a la base de datos nueva (${Object.values(filas).reduce((a, b) => a + b, 0)} filas).`);
    return sql;
  } finally {
    rmSync(copia, { recursive: true, force: true });
  }
}

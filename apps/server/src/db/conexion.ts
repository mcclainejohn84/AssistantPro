import { mkdirSync } from 'node:fs';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import * as schema from './schema';

/** La base de datos, sea Postgres (Neon) o PGlite (desarrollo y pruebas). */
export type BaseDeDatos = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Una transacción abierta sobre la base de datos. */
export type Transaccion = Parameters<Parameters<BaseDeDatos['transaction']>[0]>[0];

export interface ConexionAbierta {
  db: BaseDeDatos;
  descripcion: string;
  cerrar: () => Promise<void>;
}

interface OpcionesConexion {
  databaseUrl: string | undefined;
  /** Carpeta de PGlite. `null` = en memoria (para pruebas). */
  datosDir: string | null;
  migracionesDir: string;
}

/**
 * Abre la base de datos y aplica las migraciones pendientes.
 * - Con DATABASE_URL: Postgres de verdad (Neon en producción).
 * - Sin ella: PGlite, un Postgres que corre dentro del propio proceso.
 */
export async function abrirBaseDeDatos(opciones: OpcionesConexion): Promise<ConexionAbierta> {
  if (opciones.databaseUrl) {
    const { default: pg } = await import('pg');
    const { drizzle } = await import('drizzle-orm/node-postgres');
    const { migrate } = await import('drizzle-orm/node-postgres/migrator');

    const pool = new pg.Pool({ connectionString: opciones.databaseUrl, max: 5 });
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: opciones.migracionesDir });
    return {
      db,
      descripcion: `Postgres en ${new URL(opciones.databaseUrl).host}`,
      cerrar: () => pool.end(),
    };
  }

  const { PGlite } = await import('@electric-sql/pglite');
  const { drizzle } = await import('drizzle-orm/pglite');
  const { migrate } = await import('drizzle-orm/pglite/migrator');

  if (opciones.datosDir) mkdirSync(opciones.datosDir, { recursive: true });
  const cliente = opciones.datosDir ? new PGlite(opciones.datosDir) : new PGlite();
  const db = drizzle(cliente, { schema });
  await migrate(db, { migrationsFolder: opciones.migracionesDir });
  return {
    db,
    descripcion: opciones.datosDir ? `PGlite local en ${opciones.datosDir}` : 'PGlite en memoria',
    cerrar: () => cliente.close(),
  };
}

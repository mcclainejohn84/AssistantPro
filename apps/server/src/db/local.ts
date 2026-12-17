import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import type { BaseDeDatos } from './conexion';
import * as schema from './schema';

/** Base de datos local (solo en Node: el Mac en modo local, la demo y las pruebas). */
export interface ConexionAbierta {
  db: BaseDeDatos;
  descripcion: string;
  cerrar: () => Promise<void>;
}

interface OpcionesConexion {
  /** Archivo SQLite. `null` = uno temporal que se borra al cerrar (para pruebas). */
  archivo: string | null;
  migracionesDir: string;
  /** Solo si el archivo no existía: SQL con datos para cargar tras crear las tablas (los de la 0.3.x). */
  datosIniciales?: () => Promise<string | null>;
}

/** Abre la base de datos local (libSQL) y aplica las migraciones pendientes. */
export async function abrirBaseDeDatos(opciones: OpcionesConexion): Promise<ConexionAbierta> {
  const temporal = opciones.archivo ? null : mkdtempSync(join(tmpdir(), 'asistente-'));
  const archivo = opciones.archivo ?? join(temporal!, 'datos.db');
  mkdirSync(dirname(archivo), { recursive: true });
  const nueva = !existsSync(archivo);
  const cliente = createClient({ url: `file:${archivo}` });
  await cliente.execute('PRAGMA foreign_keys = ON');
  await cliente.execute('PRAGMA journal_mode = WAL');
  await cliente.execute('PRAGMA busy_timeout = 5000');
  const db = drizzle(cliente, { schema }) as unknown as BaseDeDatos;
  await migrate(db as never, { migrationsFolder: opciones.migracionesDir });
  if (nueva && opciones.datosIniciales) {
    const sql = await opciones.datosIniciales();
    if (sql) await cliente.executeMultiple(sql);
  }
  return {
    db,
    descripcion: temporal ? 'SQLite temporal' : `SQLite local en ${archivo}`,
    cerrar: async () => {
      cliente.close();
      if (temporal) rmSync(temporal, { recursive: true, force: true });
    },
  };
}

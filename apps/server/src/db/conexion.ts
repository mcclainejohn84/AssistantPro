import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import * as schema from './schema';

/**
 * La base de datos: SQLite. En la nube, D1 de Cloudflare; en el Mac (modo local) y en las pruebas,
 * libSQL sobre un archivo.
 */
export type BaseDeDatos = BaseSQLiteDatabase<'async', unknown, typeof schema>;

/**
 * D1 no tiene transacciones interactivas, así que los pasos de una operación van uno detrás de otro
 * (igual en local y en las pruebas, para que se comporten como en la nube). Las comprobaciones
 * (dueño, versión…) se hacen siempre antes de escribir, para no dejar nada a medias.
 */
export type Transaccion = BaseDeDatos;

export function transaccion<T>(db: BaseDeDatos, pasos: (tx: Transaccion) => Promise<T>): Promise<T> {
  return pasos(db);
}

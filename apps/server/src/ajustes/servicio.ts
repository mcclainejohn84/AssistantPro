import { eq, sql } from 'drizzle-orm';
import type { Ajustes, AjustesEditar } from '@asistente/shared';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { ajustes } from '../db/schema';

export async function leerAjuste<T>(db: BaseDeDatos | Transaccion, clave: string): Promise<T | undefined> {
  const [fila] = await db.select().from(ajustes).where(eq(ajustes.clave, clave));
  return fila?.valor as T | undefined;
}

export async function guardarAjuste(db: BaseDeDatos | Transaccion, clave: string, valor: unknown): Promise<void> {
  await db
    .insert(ajustes)
    .values({ clave, valor })
    .onConflictDoUpdate({ target: ajustes.clave, set: { valor, modificadoEn: sql`now()` } });
}

export async function obtenerAjustes(db: BaseDeDatos): Promise<Ajustes> {
  return { nombre: (await leerAjuste<string>(db, 'nombre')) ?? '' };
}

export async function editarAjustes(db: BaseDeDatos, datos: AjustesEditar): Promise<Ajustes> {
  if (datos.nombre !== undefined) await guardarAjuste(db, 'nombre', datos.nombre);
  return obtenerAjustes(db);
}

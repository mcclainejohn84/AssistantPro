import { and, eq, sql } from 'drizzle-orm';
import { IDIOMAS_POR_DEFECTO, IdiomasNoticiasSchema, type Ajustes, type AjustesEditar, type Idioma } from '@asistente/shared';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { ajustes, usuarios } from '../db/schema';
import type { Contexto } from '../sincronizado';

export async function leerAjuste<T>(db: BaseDeDatos | Transaccion, contexto: Contexto, clave: string): Promise<T | undefined> {
  const [fila] = await db
    .select()
    .from(ajustes)
    .where(and(eq(ajustes.usuarioId, contexto.usuarioId), eq(ajustes.clave, clave)));
  return fila?.valor as T | undefined;
}

export async function guardarAjuste(
  db: BaseDeDatos | Transaccion,
  contexto: Contexto,
  clave: string,
  valor: unknown,
): Promise<void> {
  await db
    .insert(ajustes)
    .values({ usuarioId: contexto.usuarioId, clave, valor })
    .onConflictDoUpdate({ target: [ajustes.usuarioId, ajustes.clave], set: { valor, modificadoEn: sql`now()` } });
}

/** Tus idiomas para las noticias (si nunca los elegiste, español e inglés). */
export async function leerIdiomasNoticias(db: BaseDeDatos | Transaccion, contexto: Contexto): Promise<Idioma[]> {
  const guardados = IdiomasNoticiasSchema.safeParse(await leerAjuste<unknown>(db, contexto, 'idiomasNoticias'));
  return guardados.success ? guardados.data : [...IDIOMAS_POR_DEFECTO];
}

/** El nombre con el que te saluda la app: el que elegiste o, si no, el de tu cuenta de Google. */
export async function obtenerAjustes(db: BaseDeDatos, contexto: Contexto): Promise<Ajustes> {
  const idiomasNoticias = await leerIdiomasNoticias(db, contexto);
  const nombre = await leerAjuste<string>(db, contexto, 'nombre');
  if (nombre !== undefined) return { nombre, idiomasNoticias };
  const [usuario] = await db.select({ nombre: usuarios.nombre }).from(usuarios).where(eq(usuarios.id, contexto.usuarioId));
  return { nombre: usuario?.nombre?.split(' ')[0] ?? '', idiomasNoticias };
}

export async function editarAjustes(db: BaseDeDatos, contexto: Contexto, datos: AjustesEditar): Promise<Ajustes> {
  if (datos.nombre !== undefined) await guardarAjuste(db, contexto, 'nombre', datos.nombre);
  if (datos.idiomasNoticias !== undefined) await guardarAjuste(db, contexto, 'idiomasNoticias', datos.idiomasNoticias);
  return obtenerAjustes(db, contexto);
}

import { and, eq, inArray, sql } from 'drizzle-orm';
import { nivelDeXp, type Recompensa, type TipoPuntos } from '@asistente/shared';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { puntos } from '../db/schema';

export async function xpTotal(db: BaseDeDatos | Transaccion): Promise<number> {
  const [fila] = await db.select({ total: sql<string>`coalesce(sum(${puntos.puntos}), 0)` }).from(puntos);
  return Number(fila?.total ?? 0);
}

export interface NuevosPuntos {
  tipo: TipoPuntos;
  puntos: number;
  descripcion: string;
  referenciaId: string | null;
  /** Solo para cargar datos de demostración con fechas pasadas. */
  creadoEn?: Date;
}

export async function otorgarPuntos(tx: Transaccion, nuevos: NuevosPuntos): Promise<void> {
  await tx.insert(puntos).values(nuevos);
}

/** Retira los puntos que dio un registro (por ejemplo, al desmarcar una tarea). Devuelve cuántos. */
export async function retirarPuntos(
  tx: Transaccion,
  referenciaId: string,
  tipos?: TipoPuntos[],
): Promise<number> {
  const retirados = await tx
    .delete(puntos)
    .where(and(eq(puntos.referenciaId, referenciaId), tipos ? inArray(puntos.tipo, tipos) : undefined))
    .returning({ puntos: puntos.puntos });
  return retirados.reduce((suma, fila) => suma + fila.puntos, 0);
}

/** Resume lo ganado (o perdido) entre dos momentos de una acción. */
export async function recompensaDesde(
  tx: Transaccion,
  xpAntes: number,
  motivo: string | null = null,
): Promise<Recompensa> {
  const total = await xpTotal(tx);
  const nivel = nivelDeXp(total);
  return {
    puntos: total - xpAntes,
    xpTotal: total,
    nivel,
    subeNivel: nivel > nivelDeXp(xpAntes),
    motivo,
  };
}

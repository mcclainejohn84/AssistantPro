import { and, eq, inArray, sql } from 'drizzle-orm';
import { nivelDeXp, type Recompensa, type TipoPuntos } from '@asistente/shared';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { puntos } from '../db/schema';
import type { Contexto } from '../sincronizado';

export async function xpTotal(db: BaseDeDatos | Transaccion, contexto: Contexto): Promise<number> {
  const [fila] = await db
    .select({ total: sql<string>`coalesce(sum(${puntos.puntos}), 0)` })
    .from(puntos)
    .where(eq(puntos.usuarioId, contexto.usuarioId));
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

export async function otorgarPuntos(tx: Transaccion, contexto: Contexto, nuevos: NuevosPuntos): Promise<void> {
  await tx.insert(puntos).values({ ...nuevos, usuarioId: contexto.usuarioId });
}

/** Retira los puntos que dio un registro (por ejemplo, al desmarcar una tarea). Devuelve cuántos. */
export async function retirarPuntos(
  tx: Transaccion,
  contexto: Contexto,
  referenciaId: string,
  tipos?: TipoPuntos[],
): Promise<number> {
  const retirados = await tx
    .delete(puntos)
    .where(
      and(
        eq(puntos.usuarioId, contexto.usuarioId),
        eq(puntos.referenciaId, referenciaId),
        tipos ? inArray(puntos.tipo, tipos) : undefined,
      ),
    )
    .returning({ puntos: puntos.puntos });
  return retirados.reduce((suma, fila) => suma + fila.puntos, 0);
}

/** Resume lo ganado (o perdido) entre dos momentos de una acción. */
export async function recompensaDesde(
  tx: Transaccion,
  contexto: Contexto,
  xpAntes: number,
  motivo: string | null = null,
): Promise<Recompensa> {
  const total = await xpTotal(tx, contexto);
  const nivel = nivelDeXp(total);
  return {
    puntos: total - xpAntes,
    xpTotal: total,
    nivel,
    subeNivel: nivel > nivelDeXp(xpAntes),
    motivo,
  };
}

import { and, asc, eq, gt, sql } from 'drizzle-orm';
import type { Cambio, CambiosConsulta, Operacion, TablaSincronizada } from '@asistente/shared';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { cambios } from '../db/schema';
import type { Contexto } from '../sincronizado';

/**
 * Número fijo para el candado que ordena las escrituras del registro de cambios.
 * Con él, el orden de las secuencias coincide con el orden en que se confirman las
 * transacciones, y un dispositivo nunca se salta un cambio que se confirmó tarde.
 */
const CANDADO_REGISTRO_CAMBIOS = 724_001;

interface NuevoCambio {
  tabla: TablaSincronizada;
  registroId: string;
  version: number;
  operacion: Operacion;
}

/** Anota un cambio del usuario del contexto. Debe llamarse dentro de la misma transacción que el cambio. */
export async function registrarCambio(tx: Transaccion, contexto: Contexto, cambio: NuevoCambio): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${CANDADO_REGISTRO_CAMBIOS})`);
  await tx.insert(cambios).values({
    ...cambio,
    usuarioId: contexto.usuarioId,
    dispositivoId: contexto.dispositivoId,
  });
}

export interface PaginaDeCambios {
  cambios: Cambio[];
  /** La secuencia que el dispositivo debe recordar para la siguiente consulta. */
  ultimaSecuencia: number;
  /** Si hay más cambios pendientes después de esta página. */
  hayMas: boolean;
}

/** Devuelve los cambios del usuario posteriores a `desde`, en orden. */
export async function listarCambios(
  db: BaseDeDatos,
  contexto: Contexto,
  consulta: CambiosConsulta,
): Promise<PaginaDeCambios> {
  const filas = await db
    .select()
    .from(cambios)
    .where(and(eq(cambios.usuarioId, contexto.usuarioId), gt(cambios.secuencia, consulta.desde)))
    .orderBy(asc(cambios.secuencia))
    .limit(consulta.limite);

  return {
    cambios: filas.map((fila) => ({
      secuencia: fila.secuencia,
      tabla: fila.tabla,
      registroId: fila.registroId,
      version: fila.version,
      operacion: fila.operacion,
      dispositivoId: fila.dispositivoId,
      creadoEn: fila.creadoEn.toISOString(),
    })),
    ultimaSecuencia: filas.at(-1)?.secuencia ?? consulta.desde,
    hayMas: filas.length === consulta.limite,
  };
}

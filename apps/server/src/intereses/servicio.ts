import { and, asc, eq, sql } from 'drizzle-orm';
import type { Interes, InteresCrear, InteresEditar } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { intereses } from '../db/schema';
import { ErrorApi } from '../errores';
import { camposComunes, deUsuario, tablaSincronizada, type Contexto } from '../sincronizado';

const tabla = tablaSincronizada(intereses, 'intereses', 'El tema');

export const MAX_INTERESES = 30;

export function aInteres(fila: typeof intereses.$inferSelect): Interes {
  return {
    ...camposComunes(fila),
    nombre: fila.nombre,
    consultaEs: fila.consultaEs,
    consultaEn: fila.consultaEn,
    color: fila.color,
    activo: fila.activo,
    orden: fila.orden,
  };
}

export async function listarIntereses(db: BaseDeDatos, contexto: Contexto, soloActivos = false): Promise<Interes[]> {
  const filas = await db
    .select()
    .from(intereses)
    .where(and(deUsuario(intereses, contexto), eq(intereses.borrado, false), soloActivos ? eq(intereses.activo, true) : undefined))
    .orderBy(asc(intereses.orden), asc(intereses.creadoEn));
  return filas.map(aInteres);
}

export async function crearInteres(db: BaseDeDatos, datos: InteresCrear, contexto: Contexto) {
  return db.transaction(async (tx) => {
    const [resumen] = await tx
      .select({ orden: sql<number>`coalesce(max(${intereses.orden}), -1)`, total: sql<string>`count(*)` })
      .from(intereses)
      .where(and(deUsuario(intereses, contexto), eq(intereses.borrado, false)));
    // Cada tema son dos búsquedas en Google Noticias: se limita para no abusar del servicio.
    if (Number(resumen?.total ?? 0) >= MAX_INTERESES) {
      throw new ErrorApi(400, 'limite_alcanzado', `Puedes tener como mucho ${MAX_INTERESES} temas`);
    }
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        nombre: datos.nombre,
        consultaEs: datos.consultaEs ?? null,
        consultaEn: datos.consultaEn ?? null,
        color: datos.color,
        activo: datos.activo,
        orden: Number(resumen?.orden ?? -1) + 1,
      },
      contexto,
    );
    return aInteres(fila);
  });
}

export async function editarInteres(db: BaseDeDatos, id: string, datos: InteresEditar, contexto: Contexto) {
  const { version, ...cambios } = datos;
  return db.transaction(async (tx) => {
    const actual = await tabla.obtener(tx, id, contexto);
    const consultaEs = cambios.consultaEs === undefined ? actual.consultaEs : cambios.consultaEs;
    const consultaEn = cambios.consultaEn === undefined ? actual.consultaEn : cambios.consultaEn;
    if (!consultaEs && !consultaEn) {
      throw new ErrorApi(400, 'datos_no_validos', 'Indica qué buscar al menos en un idioma');
    }
    return aInteres(await tabla.actualizar(tx, id, version, cambios, contexto));
  });
}

export async function borrarInteres(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto) {
  await db.transaction((tx) => tabla.borrar(tx, id, version, contexto));
}

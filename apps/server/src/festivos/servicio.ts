import { createHash } from 'node:crypto';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { fechaLocal, sumarDias, type Festivo, type FestivosConsulta, type TipoFestivo } from '@asistente/shared';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { festivos } from '../db/schema';
import { ErrorApi } from '../errores';
import type { EventoGoogle } from '../google/proveedor';
import { deUsuario, type Contexto } from '../sincronizado';
import { transaccion } from '../db/conexion';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const LARGO_NOMBRE = 200;
const LARGO_DETALLE = 120;
/** Límite de seguridad: ningún calendario de festivos se acerca a esto en un año. */
export const MAX_FESTIVOS = 2000;

type FilaFestivo = typeof festivos.$inferInsert;

function aFestivo(fila: typeof festivos.$inferSelect): Festivo {
  return {
    id: fila.id,
    nombre: fila.nombre,
    detalle: fila.detalle,
    tipo: fila.tipo,
    fecha: fila.fecha,
    fechaFin: fila.fechaFin,
    calendario: fila.calendario,
  };
}

/** Festivos del usuario que tocan algún día de [desde, hasta], ambos incluidos. */
export async function listarFestivos(db: BaseDeDatos, contexto: Contexto, consulta: FestivosConsulta): Promise<Festivo[]> {
  if (consulta.hasta < consulta.desde) {
    throw new ErrorApi(400, 'datos_no_validos', '"hasta" no puede ser anterior a "desde"');
  }
  if (consulta.hasta > sumarDias(consulta.desde, 400)) {
    throw new ErrorApi(400, 'datos_no_validos', 'Se pueden pedir como mucho 400 días de una vez');
  }
  const filas = await db
    .select()
    .from(festivos)
    .where(and(deUsuario(festivos, contexto), lte(festivos.fecha, consulta.hasta), gte(festivos.fechaFin, consulta.desde)))
    .orderBy(asc(festivos.fecha), asc(festivos.nombre))
    .limit(500);
  return filas.map(aFestivo);
}

/** Nombres de los calendarios de los que vienen los festivos del usuario. */
export async function calendariosDeFestivos(db: BaseDeDatos, usuarioId: string): Promise<string[]> {
  const filas = await db
    .selectDistinct({ calendario: festivos.calendario })
    .from(festivos)
    .where(eq(festivos.usuarioId, usuarioId))
    .orderBy(asc(festivos.calendario));
  return filas.map((fila) => fila.calendario);
}

/** Cambia todos los festivos del usuario por estos (se traen enteros cada vez). */
export async function reemplazarFestivos(db: BaseDeDatos, usuarioId: string, filas: Omit<FilaFestivo, 'usuarioId'>[]) {
  await transaccion(db, async (tx) => {
    await tx.delete(festivos).where(eq(festivos.usuarioId, usuarioId));
    const unicas = [...new Map(filas.map((fila) => [fila.id, fila])).values()].slice(0, MAX_FESTIVOS);
    for (let i = 0; i < unicas.length; i += 200) {
      await tx.insert(festivos).values(unicas.slice(i, i + 200).map((fila) => ({ ...fila, usuarioId })));
    }
  });
}

export async function borrarFestivos(db: BaseDeDatos | Transaccion, usuarioId: string) {
  await db.delete(festivos).where(eq(festivos.usuarioId, usuarioId));
}

/** Huella estable de un festivo: el mismo evento del mismo calendario da siempre el mismo id. */
export function idDeFestivo(calendarioId: string, eventoId: string): string {
  return createHash('sha1').update(`${calendarioId}\n${eventoId}`).digest('hex').slice(0, 16);
}

/**
 * Evento de un calendario de festivos de Google → festivo. Devuelve null si no se puede interpretar.
 * Google pone en la primera línea de la descripción si es festivo o celebración ("Observance").
 */
export function festivoDesdeGoogle(evento: EventoGoogle, calendarioId: string, calendario: string): Omit<FilaFestivo, 'usuarioId'> | null {
  if (evento.status === 'cancelled' || typeof evento.id !== 'string') return null;
  const desdeInstante = (texto: string | undefined) => {
    if (!texto) return null;
    const instante = new Date(texto);
    return Number.isNaN(instante.getTime()) ? null : fechaLocal(instante);
  };
  const fecha = evento.start?.date && FECHA.test(evento.start.date) ? evento.start.date : desdeInstante(evento.start?.dateTime);
  if (!fecha) return null;
  // En Google, el último día de un evento de día completo es exclusivo.
  let fechaFin = evento.end?.date && FECHA.test(evento.end.date) ? sumarDias(evento.end.date, -1) : (desdeInstante(evento.end?.dateTime) ?? fecha);
  if (fechaFin < fecha) fechaFin = fecha;
  if (fechaFin > sumarDias(fecha, 31)) fechaFin = sumarDias(fecha, 31);

  const primeraLinea = (evento.description ?? '')
    .split('\n')
    .map((linea) => linea.trim())
    .find(Boolean);
  const detalle = primeraLinea ? primeraLinea.slice(0, LARGO_DETALLE) : null;
  const tipo: TipoFestivo = detalle && /^(observance|celebraci[oó]n|observancia)\b/i.test(detalle) ? 'celebracion' : 'festivo';
  return {
    id: idDeFestivo(calendarioId, evento.id),
    nombre: evento.summary?.trim().slice(0, LARGO_NOMBRE) || 'Festivo',
    detalle,
    tipo,
    fecha,
    fechaFin,
    calendario: calendario.slice(0, LARGO_NOMBRE),
  };
}

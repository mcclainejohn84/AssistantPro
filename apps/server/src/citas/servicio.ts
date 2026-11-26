import { and, asc, eq, gte, lt, sql } from 'drizzle-orm';
import {
  desdeFechaLocal,
  PUNTOS,
  sumarDias,
  type Cita,
  type CitaCrear,
  type CitaEditar,
  type CitasConsulta,
  type Recompensa,
} from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { citas } from '../db/schema';
import { ErrorApi } from '../errores';
import { otorgarPuntos, recompensaDesde, retirarPuntos, xpTotal } from '../progreso/puntos';
import { camposComunes, tablaSincronizada, type Contexto } from '../sincronizado';

const tabla = tablaSincronizada(citas, 'citas', 'El evento');

export function aCita(fila: typeof citas.$inferSelect): Cita {
  return {
    ...camposComunes(fila),
    titulo: fila.titulo,
    descripcion: fila.descripcion,
    lugar: fila.lugar,
    categoria: fila.categoria,
    inicio: fila.inicio.toISOString(),
    fin: fila.fin.toISOString(),
    todoElDia: fila.todoElDia,
    googleEventoId: fila.googleEventoId,
    capturaId: fila.capturaId,
  };
}

/** Eventos que se solapan con los días [desde, hasta], ambos incluidos. */
export async function listarCitas(db: BaseDeDatos, consulta: CitasConsulta): Promise<Cita[]> {
  if (consulta.hasta < consulta.desde) {
    throw new ErrorApi(400, 'datos_no_validos', '"hasta" no puede ser anterior a "desde"');
  }
  const filas = await db
    .select()
    .from(citas)
    .where(
      and(
        eq(citas.borrado, false),
        lt(citas.inicio, desdeFechaLocal(sumarDias(consulta.hasta, 1))),
        gte(citas.fin, desdeFechaLocal(consulta.desde)),
      ),
    )
    .orderBy(asc(citas.inicio))
    .limit(1000);
  return filas.map(aCita);
}

export async function contarCitas(db: BaseDeDatos): Promise<number> {
  const [fila] = await db
    .select({ total: sql<string>`count(*)` })
    .from(citas)
    .where(eq(citas.borrado, false));
  return Number(fila?.total ?? 0);
}

export async function crearCita(
  db: BaseDeDatos,
  datos: CitaCrear,
  contexto: Contexto,
  capturaId?: string,
): Promise<{ cita: Cita; recompensa: Recompensa }> {
  return db.transaction(async (tx) => {
    const xpAntes = await xpTotal(tx);
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        titulo: datos.titulo,
        descripcion: datos.descripcion ?? null,
        lugar: datos.lugar ?? null,
        categoria: datos.categoria,
        inicio: new Date(datos.inicio),
        fin: new Date(datos.fin),
        todoElDia: datos.todoElDia,
        capturaId: capturaId ?? null,
      },
      contexto,
    );
    await otorgarPuntos(tx, {
      tipo: 'cita',
      puntos: PUNTOS.cita,
      descripcion: `Evento añadido: ${fila.titulo}`,
      referenciaId: fila.id,
    });
    return { cita: aCita(fila), recompensa: await recompensaDesde(tx, xpAntes) };
  });
}

export async function editarCita(db: BaseDeDatos, id: string, datos: CitaEditar, contexto: Contexto) {
  const { version, inicio, fin, ...resto } = datos;
  return db.transaction(async (tx) => {
    const actual = await tabla.obtener(tx, id);
    const nuevoInicio = inicio ? new Date(inicio) : actual.inicio;
    const nuevoFin = fin ? new Date(fin) : actual.fin;
    if (nuevoFin < nuevoInicio) {
      throw new ErrorApi(400, 'datos_no_validos', 'El fin no puede ser anterior al inicio');
    }
    const fila = await tabla.actualizar(
      tx,
      id,
      version,
      { ...resto, ...(inicio && { inicio: nuevoInicio }), ...(fin && { fin: nuevoFin }) },
      contexto,
    );
    return aCita(fila);
  });
}

/** Borrar un evento retira los puntos que dio al crearlo. */
export async function borrarCita(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto) {
  await db.transaction(async (tx) => {
    await tabla.borrar(tx, id, version, contexto);
    await retirarPuntos(tx, id, ['cita']);
  });
}

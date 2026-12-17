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
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { citas } from '../db/schema';
import { ErrorApi } from '../errores';
import { calendarioConectado } from '../google/calendario';
import { otorgarPuntos, recompensaDesde, retirarPuntos, xpTotal } from '../progreso/puntos';
import { camposComunes, deUsuario, tablaSincronizada, type Contexto } from '../sincronizado';
import { transaccion } from '../db/conexion';

const tabla = tablaSincronizada(citas, 'citas', 'El evento');

export function aCita(fila: typeof citas.$inferSelect): Cita {
  return {
    ...camposComunes(fila),
    titulo: fila.titulo,
    descripcion: fila.descripcion,
    lugar: fila.lugar,
    categoria: fila.categoria,
    color: fila.color,
    icono: fila.icono,
    inicio: fila.inicio.toISOString(),
    fin: fila.fin.toISOString(),
    todoElDia: fila.todoElDia,
    googleEventoId: fila.googleEventoId,
    capturaId: fila.capturaId,
  };
}

/** Si el usuario tiene Google Calendar conectado, el cambio queda pendiente de enviar allí. */
async function marcarParaGoogle(tx: Transaccion, contexto: Contexto, id: string): Promise<void> {
  if (!(await calendarioConectado(tx, contexto.usuarioId))) return;
  await tx
    .update(citas)
    .set({ googlePendiente: true })
    .where(and(eq(citas.id, id), deUsuario(citas, contexto)));
}

/** Eventos del usuario que se solapan con los días [desde, hasta], ambos incluidos. */
export async function listarCitas(db: BaseDeDatos, contexto: Contexto, consulta: CitasConsulta): Promise<Cita[]> {
  if (consulta.hasta < consulta.desde) {
    throw new ErrorApi(400, 'datos_no_validos', '"hasta" no puede ser anterior a "desde"');
  }
  if (consulta.hasta > sumarDias(consulta.desde, 400)) {
    throw new ErrorApi(400, 'datos_no_validos', 'Se pueden pedir como mucho 400 días de una vez');
  }
  const filas = await db
    .select()
    .from(citas)
    .where(
      and(
        deUsuario(citas, contexto),
        eq(citas.borrado, false),
        lt(citas.inicio, desdeFechaLocal(sumarDias(consulta.hasta, 1))),
        gte(citas.fin, desdeFechaLocal(consulta.desde)),
      ),
    )
    .orderBy(asc(citas.inicio))
    .limit(1000);
  return filas.map(aCita);
}

export async function contarCitas(db: BaseDeDatos, contexto: Contexto): Promise<number> {
  const [fila] = await db
    .select({ total: sql<string>`count(*)` })
    .from(citas)
    .where(and(deUsuario(citas, contexto), eq(citas.borrado, false)));
  return Number(fila?.total ?? 0);
}

export async function crearCita(
  db: BaseDeDatos,
  datos: CitaCrear,
  contexto: Contexto,
  capturaId?: string,
): Promise<{ cita: Cita; recompensa: Recompensa }> {
  return transaccion(db, async (tx) => {
    const xpAntes = await xpTotal(tx, contexto);
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        titulo: datos.titulo,
        descripcion: datos.descripcion ?? null,
        lugar: datos.lugar ?? null,
        categoria: datos.categoria,
        color: datos.color ?? null,
        icono: datos.icono ?? null,
        inicio: new Date(datos.inicio),
        fin: new Date(datos.fin),
        todoElDia: datos.todoElDia,
        capturaId: capturaId ?? null,
      },
      contexto,
    );
    await marcarParaGoogle(tx, contexto, fila.id);
    await otorgarPuntos(tx, contexto, {
      tipo: 'cita',
      puntos: PUNTOS.cita,
      descripcion: `Evento añadido: ${fila.titulo}`,
      referenciaId: fila.id,
    });
    return { cita: aCita(fila), recompensa: await recompensaDesde(tx, contexto, xpAntes) };
  });
}

export async function editarCita(db: BaseDeDatos, id: string, datos: CitaEditar, contexto: Contexto) {
  const { version, inicio, fin, ...resto } = datos;
  return transaccion(db, async (tx) => {
    const actual = await tabla.obtener(tx, id, contexto);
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
    await marcarParaGoogle(tx, contexto, fila.id);
    return aCita(fila);
  });
}

/** Borrar un evento retira los puntos que dio al crearlo (y lo borra también en Google Calendar). */
export async function borrarCita(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto) {
  await transaccion(db, async (tx) => {
    await tabla.borrar(tx, id, version, contexto);
    await marcarParaGoogle(tx, contexto, id);
    await retirarPuntos(tx, contexto, id, ['cita']);
  });
}

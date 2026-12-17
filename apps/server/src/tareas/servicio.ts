import { and, asc, desc, eq, gt, gte, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import {
  desdeFechaLocal,
  diaSemanaIso,
  fechaLocal,
  PUNTOS,
  sumarDias,
  type Recompensa,
  type RecordatorioTarea,
  type RecordatorioTareaEntrada,
  type Tarea,
  type TareaCrear,
  type TareaEditar,
  type TareasConsulta,
} from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { tareas } from '../db/schema';
import { ErrorApi } from '../errores';
import { otorgarPuntos, recompensaDesde, retirarPuntos, xpTotal } from '../progreso/puntos';
import { camposComunes, deUsuario, tablaSincronizada, type Contexto } from '../sincronizado';
import { transaccion } from '../db/conexion';

const tabla = tablaSincronizada(tareas, 'tareas', 'La tarea');

type FilaTarea = typeof tareas.$inferSelect;

export function aTarea(fila: FilaTarea): Tarea {
  return {
    ...camposComunes(fila),
    titulo: fila.titulo,
    descripcion: fila.descripcion,
    lista: fila.lista,
    prioridad: fila.prioridad,
    fechaLimite: fila.fechaLimite,
    recordatorio: fila.fechaLimite ? null : (fila.recordatorio ?? null),
    completada: fila.completada,
    completadaEn: fila.completadaEn?.toISOString() ?? null,
    capturaId: fila.capturaId,
  };
}

const ordenPrioridad = sql`case ${tareas.prioridad} when 'alta' then 0 when 'media' then 1 else 2 end`;

/** Tareas sin fecha cuyo recordatorio toca este día (cada día, o el día de la semana elegido). */
function recordatorioTocaHoy(hoy: string): SQL {
  return and(
    isNull(tareas.fechaLimite),
    isNotNull(tareas.recordatorio),
    or(
      sql`${tareas.recordatorio}->>'frecuencia' = 'diario'`,
      sql`cast(${tareas.recordatorio}->>'dia' as integer) = ${diaSemanaIso(hoy)}`,
    ),
  )!;
}

const SOLO_SIN_FECHA = 'Un recordatorio diario o semanal es solo para tareas sin fecha: quita la fecha o el recordatorio.';

/** El recordatorio que se guarda: con la fecha desde la que vale (si no ha cambiado, la de antes). */
function recordatorioAGuardar(entrada: RecordatorioTareaEntrada, anterior: RecordatorioTarea | null = null): RecordatorioTarea {
  const igual =
    anterior && anterior.frecuencia === entrada.frecuencia && anterior.hora === entrada.hora && anterior.dia === entrada.dia;
  return igual ? anterior : { frecuencia: entrada.frecuencia, hora: entrada.hora, dia: entrada.dia, desde: new Date().toISOString() };
}

export async function listarTareas(
  db: BaseDeDatos,
  contexto: Contexto,
  consulta: TareasConsulta,
  ahora = new Date(),
): Promise<Tarea[]> {
  const hoy = fechaLocal(ahora);
  const condiciones: (SQL | undefined)[] = [deUsuario(tareas, contexto), eq(tareas.borrado, false)];

  switch (consulta.vista) {
    case 'hoy':
      condiciones.push(
        or(
          and(eq(tareas.completada, false), lte(tareas.fechaLimite, hoy)),
          and(eq(tareas.completada, false), recordatorioTocaHoy(hoy)),
          and(eq(tareas.completada, true), gte(tareas.completadaEn, desdeFechaLocal(hoy))),
        ),
      );
      break;
    case 'proximas':
      condiciones.push(eq(tareas.completada, false), gt(tareas.fechaLimite, hoy));
      break;
    case 'pendientes':
      condiciones.push(eq(tareas.completada, false));
      break;
    case 'completadas':
      condiciones.push(eq(tareas.completada, true));
      break;
    case 'todas':
      break;
  }
  if (consulta.lista) condiciones.push(eq(tareas.lista, consulta.lista));
  if (consulta.q) {
    const patron = `%${consulta.q.replace(/[\\%_]/g, '\\$&')}%`;
    condiciones.push(sql`lower(${tareas.titulo}) like lower(${patron}) escape '\\'`);
  }

  const orden =
    consulta.vista === 'completadas'
      ? [desc(tareas.completadaEn)]
      : [
          asc(tareas.completada),
          sql`${tareas.fechaLimite} asc nulls last`,
          ordenPrioridad,
          asc(tareas.creadoEn),
        ];

  const filas = await db
    .select()
    .from(tareas)
    .where(and(...condiciones))
    .orderBy(...orden)
    .limit(consulta.vista === 'completadas' || consulta.vista === 'todas' ? 300 : 500);
  return filas.map(aTarea);
}

/** Listas con su número de tareas pendientes, para el menú de la sección de tareas. */
export async function listarListas(db: BaseDeDatos, contexto: Contexto): Promise<{ lista: string; pendientes: number }[]> {
  const filas = await db
    .select({
      lista: tareas.lista,
      pendientes: sql<string>`count(*) filter (where ${tareas.completada} = false)`,
    })
    .from(tareas)
    .where(and(deUsuario(tareas, contexto), eq(tareas.borrado, false)))
    .groupBy(tareas.lista)
    .orderBy(asc(tareas.lista));
  return filas.map((fila) => ({ lista: fila.lista, pendientes: Number(fila.pendientes) }));
}

/** Cuántas tareas pendientes vencen hoy o están atrasadas, y cuántas se han completado hoy. */
export async function resumenDeHoy(db: BaseDeDatos, contexto: Contexto, ahora = new Date()) {
  const hoy = fechaLocal(ahora);
  const [fila] = await db
    .select({
      paraHoy: sql<string>`count(*) filter (where ${tareas.completada} = false and (${tareas.fechaLimite} = ${hoy} or ${recordatorioTocaHoy(hoy)}))`,
      atrasadas: sql<string>`count(*) filter (where ${tareas.completada} = false and ${tareas.fechaLimite} < ${hoy})`,
      completadasHoy: sql<string>`count(*) filter (where ${tareas.completada} = true and ${tareas.completadaEn} >= ${desdeFechaLocal(hoy).toISOString()})`,
      pendientes: sql<string>`count(*) filter (where ${tareas.completada} = false)`,
      estaSemana: sql<string>`count(*) filter (where ${tareas.completada} = false and ${tareas.fechaLimite} between ${hoy} and ${sumarDias(hoy, 6)})`,
    })
    .from(tareas)
    .where(and(deUsuario(tareas, contexto), eq(tareas.borrado, false)));
  return {
    paraHoy: Number(fila?.paraHoy ?? 0),
    atrasadas: Number(fila?.atrasadas ?? 0),
    completadasHoy: Number(fila?.completadasHoy ?? 0),
    pendientes: Number(fila?.pendientes ?? 0),
    estaSemana: Number(fila?.estaSemana ?? 0),
  };
}

export async function crearTarea(db: BaseDeDatos, datos: TareaCrear, contexto: Contexto, capturaId?: string) {
  if (datos.fechaLimite && datos.recordatorio) throw new ErrorApi(400, 'datos_no_validos', SOLO_SIN_FECHA);
  return transaccion(db, async (tx) => {
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        titulo: datos.titulo,
        descripcion: datos.descripcion ?? null,
        lista: datos.lista,
        prioridad: datos.prioridad,
        fechaLimite: datos.fechaLimite ?? null,
        recordatorio: datos.recordatorio ? recordatorioAGuardar(datos.recordatorio) : null,
        capturaId: capturaId ?? null,
      },
      contexto,
    );
    return aTarea(fila);
  });
}

export async function editarTarea(db: BaseDeDatos, id: string, datos: TareaEditar, contexto: Contexto) {
  const { version, recordatorio, ...cambios } = datos;
  return transaccion(db, async (tx) => {
    const actual = await tabla.obtener(tx, id, contexto);
    const fechaFinal = cambios.fechaLimite !== undefined ? cambios.fechaLimite : actual.fechaLimite;
    if (fechaFinal && recordatorio) throw new ErrorApi(400, 'datos_no_validos', SOLO_SIN_FECHA);
    // Con fecha no hay recordatorio; sin fecha, se cambia solo si viene en la petición.
    const nuevoRecordatorio = fechaFinal
      ? null
      : recordatorio === undefined
        ? actual.recordatorio
        : recordatorio && recordatorioAGuardar(recordatorio, actual.recordatorio);
    const conRecordatorio = nuevoRecordatorio === actual.recordatorio ? cambios : { ...cambios, recordatorio: nuevoRecordatorio };
    return aTarea(await tabla.actualizar(tx, id, version, conRecordatorio, contexto));
  });
}

export async function borrarTarea(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto) {
  await transaccion(db, (tx) => tabla.borrar(tx, id, version, contexto));
}

/** Marca o desmarca una tarea. Completarla da puntos; desmarcarla los retira. */
export async function completarTarea(
  db: BaseDeDatos,
  id: string,
  completada: boolean,
  contexto: Contexto,
): Promise<{ tarea: Tarea; recompensa: Recompensa }> {
  return transaccion(db, async (tx) => {
    const actual = await tabla.obtener(tx, id, contexto);
    const xpAntes = await xpTotal(tx, contexto);
    if (actual.completada === completada) {
      return { tarea: aTarea(actual), recompensa: await recompensaDesde(tx, contexto, xpAntes) };
    }

    const fila = await tabla.actualizar(
      tx,
      id,
      undefined,
      { completada, completadaEn: completada ? new Date() : null },
      contexto,
    );
    if (completada) {
      await otorgarPuntos(tx, contexto, {
        tipo: 'tarea',
        puntos: PUNTOS.tarea[fila.prioridad],
        descripcion: `Tarea completada: ${fila.titulo}`,
        referenciaId: fila.id,
      });
    } else {
      await retirarPuntos(tx, contexto, fila.id, ['tarea']);
    }
    return { tarea: aTarea(fila), recompensa: await recompensaDesde(tx, contexto, xpAntes) };
  });
}

/** Tareas completadas (para estadísticas y logros). */
export async function contarCompletadas(db: BaseDeDatos, contexto: Contexto): Promise<number> {
  const [fila] = await db
    .select({ total: sql<string>`count(*)` })
    .from(tareas)
    .where(and(deUsuario(tareas, contexto), eq(tareas.borrado, false), eq(tareas.completada, true), isNotNull(tareas.completadaEn)));
  return Number(fila?.total ?? 0);
}

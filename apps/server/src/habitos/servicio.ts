import { and, asc, eq, gte, sql } from 'drizzle-orm';
import {
  fechaLocal,
  PUNTOS,
  sumarDias,
  type Habito,
  type HabitoConEstadisticas,
  type HabitoCrear,
  type HabitoEditar,
  type Recompensa,
} from '@asistente/shared';
import { registrarCambio } from '../cambios/registro';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { habitoRegistros, habitos } from '../db/schema';
import { ErrorApi } from '../errores';
import { otorgarPuntos, recompensaDesde, retirarPuntos, xpTotal } from '../progreso/puntos';
import { camposComunes, tablaSincronizada, type Contexto } from '../sincronizado';
import { calcularEstadisticas } from './estadisticas';

const tabla = tablaSincronizada(habitos, 'habitos', 'El hábito');

function aHabito(fila: typeof habitos.$inferSelect): Habito {
  return {
    ...camposComunes(fila),
    nombre: fila.nombre,
    objetivo: fila.objetivo,
    icono: fila.icono,
    color: fila.color,
    dias: fila.dias,
    archivado: fila.archivado,
    orden: fila.orden,
  };
}

async function fechasHechas(db: BaseDeDatos | Transaccion, habitoId?: string): Promise<Map<string, Set<string>>> {
  const desde = sumarDias(fechaLocal(), -400);
  const filas = await db
    .select({ habitoId: habitoRegistros.habitoId, fecha: habitoRegistros.fecha })
    .from(habitoRegistros)
    .where(
      and(
        eq(habitoRegistros.borrado, false),
        gte(habitoRegistros.fecha, desde),
        habitoId ? eq(habitoRegistros.habitoId, habitoId) : undefined,
      ),
    );
  const porHabito = new Map<string, Set<string>>();
  for (const fila of filas) {
    const fechas = porHabito.get(fila.habitoId) ?? new Set<string>();
    fechas.add(fila.fecha);
    porHabito.set(fila.habitoId, fechas);
  }
  return porHabito;
}

function conEstadisticas(
  fila: typeof habitos.$inferSelect,
  hechos: Set<string>,
  hoy: string,
): HabitoConEstadisticas {
  return { ...aHabito(fila), ...calcularEstadisticas(fila.dias, hechos, hoy, fechaLocal(fila.creadoEn)) };
}

export async function listarHabitos(
  db: BaseDeDatos | Transaccion,
  { incluirArchivados = false, ahora = new Date() } = {},
): Promise<HabitoConEstadisticas[]> {
  const hoy = fechaLocal(ahora);
  const filas = await db
    .select()
    .from(habitos)
    .where(and(eq(habitos.borrado, false), incluirArchivados ? undefined : eq(habitos.archivado, false)))
    .orderBy(asc(habitos.orden), asc(habitos.creadoEn));
  const hechos = await fechasHechas(db);
  return filas.map((fila) => conEstadisticas(fila, hechos.get(fila.id) ?? new Set(), hoy));
}

async function obtenerConEstadisticas(tx: Transaccion, id: string, hoy: string) {
  const fila = await tabla.obtener(tx, id);
  const hechos = await fechasHechas(tx, id);
  return conEstadisticas(fila, hechos.get(id) ?? new Set(), hoy);
}

export async function crearHabito(db: BaseDeDatos, datos: HabitoCrear, contexto: Contexto) {
  return db.transaction(async (tx) => {
    const [ultimo] = await tx
      .select({ orden: sql<number>`coalesce(max(${habitos.orden}), -1)` })
      .from(habitos)
      .where(eq(habitos.borrado, false));
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        nombre: datos.nombre,
        objetivo: datos.objetivo ?? null,
        icono: datos.icono,
        color: datos.color,
        dias: datos.dias,
        orden: Number(ultimo?.orden ?? -1) + 1,
      },
      contexto,
    );
    return conEstadisticas(fila, new Set(), fechaLocal());
  });
}

export async function editarHabito(db: BaseDeDatos, id: string, datos: HabitoEditar, contexto: Contexto) {
  const { version, ...cambios } = datos;
  return db.transaction(async (tx) => {
    await tabla.actualizar(tx, id, version, cambios, contexto);
    return obtenerConEstadisticas(tx, id, fechaLocal());
  });
}

export async function borrarHabito(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto) {
  await db.transaction((tx) => tabla.borrar(tx, id, version, contexto));
}

/**
 * Marca o desmarca un hábito en un día. Cumplirlo da puntos y, si la racha llega a un múltiplo
 * de 7 días, un extra. Desmarcarlo retira esos puntos.
 */
export async function marcarHabito(
  db: BaseDeDatos,
  id: string,
  { fecha, hecho }: { fecha?: string; hecho: boolean },
  contexto: Contexto,
  ahora = new Date(),
): Promise<{ habito: HabitoConEstadisticas; recompensa: Recompensa }> {
  const hoy = fechaLocal(ahora);
  const dia = fecha ?? hoy;
  if (dia > hoy) throw new ErrorApi(400, 'datos_no_validos', 'No se puede marcar un día futuro');
  if (dia < sumarDias(hoy, -30)) {
    throw new ErrorApi(400, 'datos_no_validos', 'Solo se pueden marcar los últimos 30 días');
  }

  return db.transaction(async (tx) => {
    const habito = await tabla.obtener(tx, id);
    const xpAntes = await xpTotal(tx);
    const [registro] = await tx
      .select()
      .from(habitoRegistros)
      .where(and(eq(habitoRegistros.habitoId, id), eq(habitoRegistros.fecha, dia)));

    const yaHecho = registro !== undefined && !registro.borrado;
    if (yaHecho === hecho) {
      return { habito: await obtenerConEstadisticas(tx, id, hoy), recompensa: await recompensaDesde(tx, xpAntes) };
    }

    let registroId: string;
    if (!registro) {
      const [nuevo] = await tx.insert(habitoRegistros).values({ habitoId: id, fecha: dia }).returning();
      registroId = nuevo!.id;
      await registrarCambio(tx, {
        tabla: 'habito_registros',
        registroId,
        version: nuevo!.version,
        operacion: 'crear',
        dispositivoId: contexto.dispositivoId,
      });
    } else {
      const [cambiado] = await tx
        .update(habitoRegistros)
        .set({ borrado: !hecho, version: sql`${habitoRegistros.version} + 1`, modificadoEn: sql`now()` })
        .where(eq(habitoRegistros.id, registro.id))
        .returning();
      registroId = cambiado!.id;
      await registrarCambio(tx, {
        tabla: 'habito_registros',
        registroId,
        version: cambiado!.version,
        operacion: hecho ? 'actualizar' : 'borrar',
        dispositivoId: contexto.dispositivoId,
      });
    }

    const actualizado = await obtenerConEstadisticas(tx, id, hoy);
    let motivo: string | null = null;
    if (hecho) {
      await otorgarPuntos(tx, {
        tipo: 'habito',
        puntos: PUNTOS.habito,
        descripcion: `Hábito cumplido: ${habito.nombre}`,
        referenciaId: registroId,
      });
      if (dia === hoy && actualizado.rachaActual > 0 && actualizado.rachaActual % 7 === 0) {
        motivo = `¡Racha de ${actualizado.rachaActual} días en "${habito.nombre}"!`;
        await otorgarPuntos(tx, {
          tipo: 'racha',
          puntos: PUNTOS.rachaSemanal,
          descripcion: `Racha de ${actualizado.rachaActual} días: ${habito.nombre}`,
          referenciaId: registroId,
        });
      }
    } else {
      await retirarPuntos(tx, registroId, ['habito', 'racha']);
    }
    return { habito: actualizado, recompensa: await recompensaDesde(tx, xpAntes, motivo) };
  });
}

/** Cuántas veces se han cumplido hábitos (para estadísticas). */
export async function contarCumplidos(db: BaseDeDatos): Promise<number> {
  const [fila] = await db
    .select({ total: sql<string>`count(*)` })
    .from(habitoRegistros)
    .where(eq(habitoRegistros.borrado, false));
  return Number(fila?.total ?? 0);
}

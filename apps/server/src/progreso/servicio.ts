import { and, desc, eq, gte } from 'drizzle-orm';
import {
  fechaLocal,
  nivelDeXp,
  nombreNivel,
  sumarDias,
  xpParaNivel,
  type HabitoConEstadisticas,
  type Logro,
  type Progreso,
} from '@asistente/shared';
import { contarCitas } from '../citas/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { puntos } from '../db/schema';
import { contarCumplidos, listarHabitos } from '../habitos/servicio';
import { contarNotas } from '../notas/servicio';
import type { Contexto } from '../sincronizado';
import { contarCompletadas } from '../tareas/servicio';
import { xpTotal } from './puntos';

function logro(
  id: string,
  nombre: string,
  descripcion: string,
  icono: string,
  actual: number,
  objetivo: number,
): Logro {
  const valor = Math.min(actual, objetivo);
  return {
    id,
    nombre,
    descripcion,
    icono,
    conseguido: actual >= objetivo,
    progreso: objetivo === 0 ? 1 : valor / objetivo,
    detalle: `${valor} de ${objetivo}`,
  };
}

/** Días seguidos (hasta hoy, o hasta ayer si hoy aún no hay nada) en que se cumplieron todos los hábitos que tocaban. */
function diasPerfectos(habitos: HabitoConEstadisticas[], hoy: string): number {
  if (habitos.length === 0) return 0;
  const hechos = habitos.map((habito) => new Set(habito.historial));
  const todosHoy = habitos.every((habito, i) => !habito.dias.includes(isoDe(hoy)) || hechos[i]!.has(hoy));
  let dias = 0;
  for (let i = todosHoy ? 0 : 1; i < 84; i++) {
    const fecha = sumarDias(hoy, -i);
    const tocaAlguno = habitos.some((habito) => habito.dias.includes(isoDe(fecha)));
    const perfecto = habitos.every((habito, j) => !habito.dias.includes(isoDe(fecha)) || hechos[j]!.has(fecha));
    if (!perfecto) break;
    if (tocaAlguno) dias += 1;
  }
  return dias;
}

function isoDe(fecha: string): number {
  const dia = new Date(`${fecha}T12:00:00`).getDay();
  return dia === 0 ? 7 : dia;
}

export async function obtenerProgreso(db: BaseDeDatos, contexto: Contexto, ahora = new Date()): Promise<Progreso> {
  const hoy = fechaLocal(ahora);
  const total = await xpTotal(db, contexto);
  const nivel = nivelDeXp(total);

  // Actividad de los últimos 400 días, agrupada por día local.
  const filas = await db
    .select({ puntos: puntos.puntos, creadoEn: puntos.creadoEn })
    .from(puntos)
    .where(and(eq(puntos.usuarioId, contexto.usuarioId), gte(puntos.creadoEn, new Date(ahora.getTime() - 400 * 86_400_000))));
  const porDia = new Map<string, number>();
  let madrugadas = 0;
  for (const fila of filas) {
    const dia = fechaLocal(fila.creadoEn);
    porDia.set(dia, (porDia.get(dia) ?? 0) + fila.puntos);
    if (fila.creadoEn.getHours() < 8) madrugadas += 1;
  }

  let rachaDias = 0;
  for (let i = porDia.has(hoy) ? 0 : 1; porDia.has(sumarDias(hoy, -i)); i++) rachaDias += 1;

  const historial = Array.from({ length: 14 }, (_, i) => {
    const fecha = sumarDias(hoy, i - 13);
    return { fecha, xp: porDia.get(fecha) ?? 0 };
  });

  const [habitos, tareasCompletadas, habitosCumplidos, eventosCreados, notasCreadas, actividad] = await Promise.all([
    listarHabitos(db, contexto, { ahora }),
    contarCompletadas(db, contexto),
    contarCumplidos(db, contexto),
    contarCitas(db, contexto),
    contarNotas(db, contexto),
    db.select().from(puntos).where(eq(puntos.usuarioId, contexto.usuarioId)).orderBy(desc(puntos.creadoEn)).limit(12),
  ]);
  const mejorRacha = Math.max(0, ...habitos.map((habito) => Math.max(habito.mejorRacha, habito.rachaActual)));

  const logros: Logro[] = [
    logro('primer-paso', 'Primer paso', 'Completa tu primera tarea', 'footprints', tareasCompletadas, 1),
    logro('constante', 'Constante', 'Mantén un hábito 7 días seguidos', 'flame', mejorRacha, 7),
    logro('madrugador', 'Madrugador', 'Haz algo productivo antes de las 8:00', 'sunrise', madrugadas, 1),
    logro('organizado', 'Agenda al día', 'Añade 10 eventos al calendario', 'calendar-check', eventosCreados, 10),
    logro('semana-perfecta', 'Semana perfecta', 'Cumple todos tus hábitos 7 días seguidos', 'sparkles', diasPerfectos(habitos, hoy), 7),
    logro('productivo', 'Productivo', 'Completa 50 tareas', 'rocket', tareasCompletadas, 50),
    logro('habito-de-hierro', 'Hábito de hierro', 'Mantén un hábito 30 días seguidos', 'zap', mejorRacha, 30),
    logro('disciplinado', 'Disciplinado', 'Llega al nivel 5', 'crown', nivel, 5),
    logro('escritor', 'Memoria de elefante', 'Guarda 25 notas', 'notebook-pen', notasCreadas, 25),
  ];

  return {
    xpTotal: total,
    nivel,
    nombreNivel: nombreNivel(nivel),
    xpEnNivel: total - xpParaNivel(nivel),
    xpNivelSiguiente: xpParaNivel(nivel + 1) - xpParaNivel(nivel),
    rachaDias,
    historial,
    logros,
    actividad: actividad.map((fila) => ({
      id: fila.id,
      tipo: fila.tipo,
      descripcion: fila.descripcion,
      puntos: fila.puntos,
      creadoEn: fila.creadoEn.toISOString(),
    })),
    estadisticas: { tareasCompletadas, habitosCumplidos, eventosCreados, notasCreadas },
  };
}

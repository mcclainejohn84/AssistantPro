import { z } from 'zod';
import { DIAS_SEMANA, diaSemanaIso, FechaSchema, fechaLocal, instanteLocal, sumarDias } from './fechas';
import type { CamposSincronizados } from './sincronizacion';

export const PRIORIDADES = ['alta', 'media', 'baja'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

/** Listas sugeridas. El usuario puede crear otras escribiendo su nombre. */
export const LISTAS_SUGERIDAS = ['Personal', 'Trabajo', 'Casa', 'Finanzas'] as const;

const TituloSchema = z
  .string()
  .trim()
  .min(1, 'El título no puede estar vacío')
  .max(300, 'El título no puede pasar de 300 caracteres');
const ListaSchema = z.string().trim().min(1).max(40);

/**
 * Recordatorio de una tarea sin fecha: un aviso cada día, o cada semana un día concreto, a una hora.
 * Solo existe mientras la tarea no tenga fecha límite y esté pendiente.
 */
export const FRECUENCIAS_RECORDATORIO = ['diario', 'semanal'] as const;
export type FrecuenciaRecordatorio = (typeof FRECUENCIAS_RECORDATORIO)[number];

export const RecordatorioTareaSchema = z
  .object({
    frecuencia: z.enum(FRECUENCIAS_RECORDATORIO),
    /** Hora local, HH:MM. */
    hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora no válida (HH:MM)'),
    /** Solo si es semanal: día de la semana (1 = lunes … 7 = domingo). */
    dia: z.number().int().min(1).max(7).nullish(),
  })
  .refine((recordatorio) => recordatorio.frecuencia === 'diario' || recordatorio.dia, {
    message: 'Elige el día de la semana del recordatorio',
    path: ['dia'],
  })
  .transform((recordatorio) => ({ ...recordatorio, dia: recordatorio.frecuencia === 'semanal' ? (recordatorio.dia ?? null) : null }));
export type RecordatorioTareaEntrada = z.infer<typeof RecordatorioTareaSchema>;

export interface RecordatorioTarea {
  frecuencia: FrecuenciaRecordatorio;
  hora: string;
  dia: number | null;
  /** Desde cuándo vale (lo pone el servidor al crearlo o cambiarlo): no avisa de antes. */
  desde: string;
}

/** ¿Toca avisar este día (AAAA-MM-DD)? */
export function recordatorioTocaEl(recordatorio: Pick<RecordatorioTarea, 'frecuencia' | 'dia'>, fecha: string): boolean {
  return recordatorio.frecuencia === 'diario' || diaSemanaIso(fecha) === recordatorio.dia;
}

/**
 * La última vez que tocaba avisar, hasta `ahora` (en hora local), o null si aún no ha tocado nunca
 * desde que se puso el recordatorio. Mira como mucho 7 días atrás.
 */
export function ultimoAviso(recordatorio: RecordatorioTarea, ahora: Date = new Date()): Date | null {
  const desde = Date.parse(recordatorio.desde);
  const hoy = fechaLocal(ahora);
  for (let atras = 0; atras <= 7; atras++) {
    const dia = sumarDias(hoy, -atras);
    if (!recordatorioTocaEl(recordatorio, dia)) continue;
    const instante = instanteLocal(dia, recordatorio.hora);
    if (instante.getTime() > ahora.getTime()) continue;
    return instante.getTime() >= desde ? instante : null;
  }
  return null;
}

/** «Cada día a las 9:00», «Cada lunes a las 18:30». */
export function describirRecordatorio(recordatorio: Pick<RecordatorioTarea, 'frecuencia' | 'hora' | 'dia'>): string {
  const hora = recordatorio.hora.replace(/^0(\d)/, '$1');
  if (recordatorio.frecuencia === 'diario') return `Cada día a las ${hora}`;
  return `Cada ${DIAS_SEMANA[(recordatorio.dia ?? 1) - 1]} a las ${hora}`;
}

export const TareaCrearSchema = z.object({
  id: z.uuid().optional(),
  titulo: TituloSchema,
  descripcion: z.string().trim().max(5000).nullish(),
  lista: ListaSchema.default('Personal'),
  prioridad: z.enum(PRIORIDADES).default('media'),
  fechaLimite: FechaSchema.nullish(),
  /** Solo para tareas sin fecha. */
  recordatorio: RecordatorioTareaSchema.nullish(),
});
export type TareaCrear = z.infer<typeof TareaCrearSchema>;

export const TareaEditarSchema = z
  .object({
    titulo: TituloSchema.optional(),
    descripcion: z.string().trim().max(5000).nullish(),
    lista: ListaSchema.optional(),
    prioridad: z.enum(PRIORIDADES).optional(),
    fechaLimite: FechaSchema.nullish(),
    /** Null lo quita. Si la tarea pasa a tener fecha, el recordatorio se quita solo. */
    recordatorio: RecordatorioTareaSchema.nullish(),
    version: z.number().int().positive().optional(),
  })
  .refine((datos) => Object.keys(datos).some((clave) => clave !== 'version'), {
    message: 'Indica al menos un campo que cambiar',
  });
export type TareaEditar = z.infer<typeof TareaEditarSchema>;

export const TareaCompletarSchema = z.object({ completada: z.boolean() });

export const VISTAS_TAREAS = ['hoy', 'proximas', 'pendientes', 'completadas', 'todas'] as const;
export type VistaTareas = (typeof VISTAS_TAREAS)[number];

export const TareasConsultaSchema = z.object({
  /**
   * hoy: pendientes que vencen hoy o antes, las sin fecha cuyo recordatorio toca hoy, y las completadas hoy.
   * proximas: pendientes con fecha a partir de mañana.
   * pendientes / completadas / todas.
   */
  vista: z.enum(VISTAS_TAREAS).default('pendientes'),
  lista: z.string().trim().min(1).optional(),
  q: z.string().trim().min(1).max(200).optional(),
});
export type TareasConsulta = z.infer<typeof TareasConsultaSchema>;

export interface Tarea extends CamposSincronizados {
  titulo: string;
  descripcion: string | null;
  lista: string;
  prioridad: Prioridad;
  fechaLimite: string | null;
  /** Solo en tareas sin fecha. */
  recordatorio: RecordatorioTarea | null;
  completada: boolean;
  completadaEn: string | null;
  capturaId: string | null;
}

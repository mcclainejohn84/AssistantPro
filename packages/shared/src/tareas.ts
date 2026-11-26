import { z } from 'zod';
import { FechaSchema } from './fechas';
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

export const TareaCrearSchema = z.object({
  id: z.uuid().optional(),
  titulo: TituloSchema,
  descripcion: z.string().trim().max(5000).nullish(),
  lista: ListaSchema.default('Personal'),
  prioridad: z.enum(PRIORIDADES).default('media'),
  fechaLimite: FechaSchema.nullish(),
});
export type TareaCrear = z.infer<typeof TareaCrearSchema>;

export const TareaEditarSchema = z
  .object({
    titulo: TituloSchema.optional(),
    descripcion: z.string().trim().max(5000).nullish(),
    lista: ListaSchema.optional(),
    prioridad: z.enum(PRIORIDADES).optional(),
    fechaLimite: FechaSchema.nullish(),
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
   * hoy: pendientes que vencen hoy o antes, y las completadas hoy.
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
  completada: boolean;
  completadaEn: string | null;
  capturaId: string | null;
}

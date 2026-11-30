import { z } from 'zod';
import { FechaSchema, TODOS_LOS_DIAS } from './fechas';
import type { CamposSincronizados } from './sincronizacion';
import { COLORES, ICONOS, type Color, type Icono } from './apariencia';

/** Un hábito puede llevar cualquiera de los iconos y colores de la app. */
export const ICONOS_HABITO = ICONOS;
export type IconoHabito = Icono;

const DiasSchema = z
  .array(z.number().int().min(1).max(7))
  .min(1, 'Elige al menos un día')
  .transform((dias) => [...new Set(dias)].sort((a, b) => a - b));

export const HabitoCrearSchema = z.object({
  id: z.uuid().optional(),
  nombre: z.string().trim().min(1, 'El nombre no puede estar vacío').max(120),
  objetivo: z.string().trim().max(120).nullish(),
  icono: z.enum(ICONOS_HABITO).default('heart'),
  color: z.enum(COLORES).default('verde'),
  dias: DiasSchema.default(TODOS_LOS_DIAS),
});
export type HabitoCrear = z.infer<typeof HabitoCrearSchema>;

export const HabitoEditarSchema = z
  .object({
    nombre: z.string().trim().min(1).max(120).optional(),
    objetivo: z.string().trim().max(120).nullish(),
    icono: z.enum(ICONOS_HABITO).optional(),
    color: z.enum(COLORES).optional(),
    dias: DiasSchema.optional(),
    archivado: z.boolean().optional(),
    version: z.number().int().positive().optional(),
  })
  .refine((datos) => Object.keys(datos).some((clave) => clave !== 'version'), {
    message: 'Indica al menos un campo que cambiar',
  });
export type HabitoEditar = z.infer<typeof HabitoEditarSchema>;

export const HabitoMarcarSchema = z.object({
  /** Día que se marca. Por defecto, hoy. */
  fecha: FechaSchema.optional(),
  hecho: z.boolean(),
});

export interface Habito extends CamposSincronizados {
  nombre: string;
  objetivo: string | null;
  icono: IconoHabito;
  color: Color;
  dias: number[];
  archivado: boolean;
  orden: number;
}

/** Hábito con sus estadísticas, tal como lo devuelve la API. */
export interface HabitoConEstadisticas extends Habito {
  /** ¿Toca hoy según sus días? */
  tocaHoy: boolean;
  hechoHoy: boolean;
  /** Días seguidos cumplidos (solo cuentan los días que toca). */
  rachaActual: number;
  mejorRacha: number;
  /** Porcentaje de días cumplidos de los que tocaban en los últimos 30 días (0–100). */
  cumplimiento30: number;
  /** Fechas cumplidas de los últimos 84 días (12 semanas), para el mapa de calor. */
  historial: string[];
}

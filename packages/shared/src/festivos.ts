import { z } from 'zod';
import { FechaSchema } from './fechas';

/**
 * Festivos: los días de los calendarios de festivos que tienes en Google Calendar (por ejemplo,
 * «Festivos en España»). Son de solo lectura: no se editan, no dan puntos y no vuelven a Google.
 */
export const TIPOS_FESTIVO = ['festivo', 'celebracion'] as const;
/** «festivo»: día festivo. «celebracion»: Google lo marca como celebración (no festivo), p. ej. Nochebuena. */
export type TipoFestivo = (typeof TIPOS_FESTIVO)[number];

export interface Festivo {
  id: string;
  nombre: string;
  /** Primera línea de la descripción de Google (p. ej. «Festivo público»). */
  detalle: string | null;
  tipo: TipoFestivo;
  /** Primer día (AAAA-MM-DD). */
  fecha: string;
  /** Último día, incluido (AAAA-MM-DD). Casi siempre el mismo que `fecha`. */
  fechaFin: string;
  /** Nombre del calendario de Google del que viene. */
  calendario: string;
}

export const FestivosConsultaSchema = z.object({
  desde: FechaSchema,
  hasta: FechaSchema,
});
export type FestivosConsulta = z.infer<typeof FestivosConsultaSchema>;

/** Cómo van los festivos de Google de un usuario. */
export interface EstadoFestivos {
  /** ¿Dio permiso para ver la lista de sus calendarios? Sin él no se pueden encontrar sus festivos. */
  permiso: boolean;
  /** Nombres de los calendarios de festivos que se traen. */
  calendarios: string[];
  /** Última vez que se trajeron. Null: todavía no. */
  actualizadoEn: string | null;
}

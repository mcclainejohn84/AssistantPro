import { z } from 'zod';

/** Tablas cuyos registros se copian a todos los dispositivos. */
export const TABLAS_SINCRONIZADAS = [
  'capturas',
  'notas',
  'recordatorios',
  'citas',
  'tareas',
  'habitos',
  'habito_registros',
  'intereses',
] as const;
export type TablaSincronizada = (typeof TABLAS_SINCRONIZADAS)[number];

/** Qué le ha pasado a un registro. */
export const OPERACIONES = ['crear', 'actualizar', 'borrar'] as const;
export type Operacion = (typeof OPERACIONES)[number];

/**
 * Campos que llevan todos los registros sincronizados.
 * - id: UUID creado en el dispositivo, para poder crear registros sin conexión.
 * - version: sube con cada cambio; sirve para detectar conflictos.
 * - borrado: borrado lógico, para que los borrados también lleguen a los demás equipos.
 */
export interface CamposSincronizados {
  id: string;
  creadoEn: string;
  modificadoEn: string;
  version: number;
  borrado: boolean;
}

/** Una entrada del registro de cambios que usan los dispositivos para ponerse al día. */
export interface Cambio {
  secuencia: number;
  tabla: TablaSincronizada;
  registroId: string;
  version: number;
  operacion: Operacion;
  dispositivoId: string | null;
  creadoEn: string;
}

/** Parámetros para pedir los cambios posteriores a una secuencia. */
export const CambiosConsultaSchema = z.object({
  desde: z.coerce.number().int().min(0).default(0),
  limite: z.coerce.number().int().min(1).max(1000).default(500),
});
export type CambiosConsulta = z.infer<typeof CambiosConsultaSchema>;

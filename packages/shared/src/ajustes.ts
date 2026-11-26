import { z } from 'zod';

export const AjustesEditarSchema = z.object({
  /** Cómo te saluda el asistente. Vacío = saludo sin nombre. */
  nombre: z.string().trim().max(60).optional(),
});
export type AjustesEditar = z.infer<typeof AjustesEditarSchema>;

export interface Ajustes {
  nombre: string;
}

export const RestablecerDemoSchema = z.object({
  confirmar: z.literal(true, { message: 'Confirma que quieres borrar todos los datos' }),
});

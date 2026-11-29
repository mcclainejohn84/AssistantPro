import { z } from 'zod';
import { IdiomasNoticiasSchema, type Idioma } from './noticias';

export const AjustesEditarSchema = z.object({
  /** Cómo te saluda el asistente. Vacío = saludo sin nombre. */
  nombre: z.string().trim().max(60).optional(),
  /** Tus idiomas: las noticias de tus temas salen en todos ellos. */
  idiomasNoticias: IdiomasNoticiasSchema.optional(),
});
export type AjustesEditar = z.infer<typeof AjustesEditarSchema>;

export interface Ajustes {
  nombre: string;
  idiomasNoticias: Idioma[];
}

export const RestablecerDemoSchema = z.object({
  confirmar: z.literal(true, { message: 'Confirma que quieres borrar todos los datos' }),
});

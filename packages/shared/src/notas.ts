import { z } from 'zod';
import type { CamposSincronizados } from './sincronizacion';

export const LIMITE_TEXTO_NOTA = 20_000;
export const LIMITE_ETIQUETAS = 20;

/** Etiqueta normalizada: sin espacios en los extremos y en minúsculas. */
const EtiquetaSchema = z
  .string()
  .trim()
  .min(1, 'La etiqueta no puede estar vacía')
  .max(50, 'La etiqueta no puede pasar de 50 caracteres')
  .transform((etiqueta) => etiqueta.toLowerCase());

/** Lista de etiquetas sin repetidos, en el orden en que llegan. */
const EtiquetasSchema = z
  .array(EtiquetaSchema)
  .max(LIMITE_ETIQUETAS, `Como máximo ${LIMITE_ETIQUETAS} etiquetas`)
  .transform((etiquetas) => [...new Set(etiquetas)]);

const TextoNotaSchema = z
  .string()
  .trim()
  .min(1, 'El texto no puede estar vacío')
  .max(LIMITE_TEXTO_NOTA, `El texto no puede pasar de ${LIMITE_TEXTO_NOTA} caracteres`);

export const NotaCrearSchema = z.object({
  /** Opcional: el dispositivo puede traer su propio UUID (necesario para trabajar sin conexión). */
  id: z.uuid('El id debe ser un UUID').optional(),
  texto: TextoNotaSchema,
  etiquetas: EtiquetasSchema.default([]),
});
export type NotaCrear = z.infer<typeof NotaCrearSchema>;

export const NotaEditarSchema = z
  .object({
    texto: TextoNotaSchema.optional(),
    etiquetas: EtiquetasSchema.optional(),
    /** Versión sobre la que se hizo el cambio. Si no coincide con la actual, hay conflicto. */
    version: z.number().int().positive().optional(),
  })
  .refine((datos) => datos.texto !== undefined || datos.etiquetas !== undefined, {
    message: 'Indica al menos el texto o las etiquetas',
  });
export type NotaEditar = z.infer<typeof NotaEditarSchema>;

export const NotaBorrarSchema = z.object({
  version: z.coerce.number().int().positive().optional(),
});

export const NotasConsultaSchema = z.object({
  /** Texto a buscar dentro de las notas (sin distinguir mayúsculas). */
  q: z.string().trim().min(1).max(200).optional(),
  /** Solo notas con esta etiqueta. */
  etiqueta: EtiquetaSchema.optional(),
  limite: z.coerce.number().int().min(1).max(200).default(50),
});
export type NotasConsulta = z.infer<typeof NotasConsultaSchema>;

export interface Nota extends CamposSincronizados {
  texto: string;
  etiquetas: string[];
  capturaId: string | null;
}

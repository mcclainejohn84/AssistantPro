import { z } from 'zod';
import { COLORES, type Color } from './habitos';
import type { CamposSincronizados } from './sincronizacion';

export const IDIOMAS = ['es', 'en'] as const;
export type Idioma = (typeof IDIOMAS)[number];

const ConsultaSchema = z.string().trim().min(1).max(200);

/** Un tema que interesa al usuario, con su búsqueda en cada idioma. */
export const InteresCrearSchema = z
  .object({
    id: z.uuid().optional(),
    nombre: z.string().trim().min(1, 'El nombre no puede estar vacío').max(60),
    consultaEs: ConsultaSchema.nullish(),
    consultaEn: ConsultaSchema.nullish(),
    color: z.enum(COLORES).default('azul'),
    activo: z.boolean().default(true),
  })
  .refine((interes) => interes.consultaEs || interes.consultaEn, {
    message: 'Indica qué buscar al menos en un idioma',
    path: ['consultaEs'],
  });
export type InteresCrear = z.infer<typeof InteresCrearSchema>;

export const InteresEditarSchema = z
  .object({
    nombre: z.string().trim().min(1).max(60).optional(),
    consultaEs: ConsultaSchema.nullish(),
    consultaEn: ConsultaSchema.nullish(),
    color: z.enum(COLORES).optional(),
    activo: z.boolean().optional(),
    version: z.number().int().positive().optional(),
  })
  .refine((datos) => Object.keys(datos).some((clave) => clave !== 'version'), {
    message: 'Indica al menos un campo que cambiar',
  });
export type InteresEditar = z.infer<typeof InteresEditarSchema>;

export interface Interes extends CamposSincronizados {
  nombre: string;
  consultaEs: string | null;
  consultaEn: string | null;
  color: Color;
  activo: boolean;
  orden: number;
}

export const NoticiasConsultaSchema = z.object({
  idioma: z.enum([...IDIOMAS, 'todos']).default('todos'),
  interes: z.uuid().optional(),
  limite: z.coerce.number().int().min(1).max(200).default(60),
});
export type NoticiasConsulta = z.infer<typeof NoticiasConsultaSchema>;

export interface Noticia {
  id: string;
  titulo: string;
  fuente: string;
  enlace: string;
  publicadaEn: string;
  idioma: Idioma;
  interesId: string;
  interes: string;
  color: Color;
}

export interface FeedNoticias {
  noticias: Noticia[];
  actualizadoEn: string;
  /** en_vivo: noticias reales de internet; ejemplo: sin conexión, se muestran titulares de ejemplo. */
  origen: 'en_vivo' | 'ejemplo';
}

import { z } from 'zod';
import { COLORES, type Color } from './apariencia';
import type { CamposSincronizados } from './sincronizacion';

/** Idiomas en los que se pueden leer noticias. Cada usuario elige los suyos ("Tus idiomas"). */
export const IDIOMAS = ['es', 'en', 'fr', 'de', 'it', 'pt'] as const;
export type Idioma = (typeof IDIOMAS)[number];

export const NOMBRE_IDIOMA: Record<Idioma, string> = {
  es: 'Español',
  en: 'English',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
  pt: 'Português',
};

/** Con los que empieza cada usuario. */
export const IDIOMAS_POR_DEFECTO: Idioma[] = ['es', 'en'];
/** Como mucho: cada idioma es una búsqueda más por tema. */
export const MAX_IDIOMAS = 4;

export const IdiomasNoticiasSchema = z
  .array(z.enum(IDIOMAS))
  .min(1, 'Elige al menos un idioma')
  .max(MAX_IDIOMAS, `Puedes elegir como mucho ${MAX_IDIOMAS} idiomas`)
  .transform((idiomas) => [...new Set(idiomas)]);

const ConsultaSchema = z.string().trim().min(1).max(200);

/** Hasta 100 medios ocultos; sin repetir (da igual mayúsculas o tildes). */
export const MAX_FUENTES_OCULTAS = 100;
export const FuentesOcultasSchema = z
  .array(z.string().trim().min(1).max(80))
  .max(MAX_FUENTES_OCULTAS, `Como mucho, ${MAX_FUENTES_OCULTAS} fuentes ocultas`)
  .transform((fuentes) => {
    const clave = (fuente: string) => fuente.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return [...new Map(fuentes.map((fuente) => [clave(fuente), fuente])).values()];
  });

/**
 * Qué se busca en cada idioma. Al crear un tema se rellena solo, traduciendo su nombre.
 * Las comas separan alternativas («ciberseguridad, ransomware») y un guion excluye («-fútbol»).
 */
export const ConsultasSchema = z.partialRecord(z.enum(IDIOMAS), ConsultaSchema);
export type Consultas = Partial<Record<Idioma, string>>;

/** Un tema que interesa al usuario: lo escribe él ("Fórmula 1") y se busca en todos sus idiomas. */
export const InteresCrearSchema = z.object({
  id: z.uuid().optional(),
  nombre: z.string().trim().min(1, 'Escribe el tema').max(60),
  /** Si no se indica, se traduce el nombre a tus idiomas. */
  consultas: ConsultasSchema.optional(),
  /** Si no se indica, se elige uno que no esté usado. */
  color: z.enum(COLORES).optional(),
  activo: z.boolean().default(true),
});
export type InteresCrear = z.input<typeof InteresCrearSchema>;

export const InteresEditarSchema = z
  .object({
    nombre: z.string().trim().min(1).max(60).optional(),
    consultas: ConsultasSchema.optional(),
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
  consultas: Consultas;
  color: Color;
  activo: boolean;
  orden: number;
}

export const NoticiasConsultaSchema = z.object({
  interes: z.uuid().optional(),
  limite: z.coerce.number().int().min(1).max(200).default(90),
});
export type NoticiasConsulta = z.infer<typeof NoticiasConsultaSchema>;

/** Identificador de una noticia: huella de su enlace. */
export const NoticiaIdSchema = z.string().regex(/^[0-9a-f]{16}$/, 'Noticia no válida');

export const DescartarNoticiaSchema = z.object({ id: NoticiaIdSchema });

export interface Noticia {
  id: string;
  titulo: string;
  /** Las primeras líneas, si la fuente las da. */
  resumen: string | null;
  fuente: string;
  enlace: string;
  /** Foto de la noticia (de Bing), o null si no tiene. */
  imagen: string | null;
  publicadaEn: string;
  idioma: Idioma;
  interesId: string;
  interes: string;
  color: Color;
}

export interface FeedNoticias {
  noticias: Noticia[];
  idiomas: Idioma[];
  actualizadoEn: string;
  /** en_vivo: noticias reales de internet; ejemplo: sin conexión, se muestran titulares de ejemplo. */
  origen: 'en_vivo' | 'ejemplo';
}

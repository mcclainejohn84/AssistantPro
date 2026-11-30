import { z } from 'zod';
import { FechaSchema } from './fechas';
import type { CamposSincronizados } from './sincronizacion';
import { COLORES, ICONOS, type Color, type Icono } from './apariencia';

/**
 * Citas = los eventos del calendario (en la interfaz se llaman "eventos").
 * Con Google Calendar conectado van y vienen en los dos sentidos.
 */
export const CATEGORIAS_CITA = [
  'personal',
  'trabajo',
  'salud',
  'deporte',
  'estudios',
  'familia',
  'social',
  'ocio',
  'viajes',
  'hogar',
  'finanzas',
] as const;
export type CategoriaCita = (typeof CATEGORIAS_CITA)[number];

/** Nombre, color e icono de cada categoría. Un evento puede cambiar el color y el icono a su gusto. */
export const CATEGORIAS: Record<CategoriaCita, { nombre: string; color: Color; icono: Icono }> = {
  personal: { nombre: 'Personal', color: 'azul', icono: 'star' },
  trabajo: { nombre: 'Trabajo', color: 'violeta', icono: 'briefcase' },
  salud: { nombre: 'Salud', color: 'verde', icono: 'heart-pulse' },
  deporte: { nombre: 'Deporte', color: 'lima', icono: 'dumbbell' },
  estudios: { nombre: 'Estudios', color: 'indigo', icono: 'graduation-cap' },
  familia: { nombre: 'Familia', color: 'naranja', icono: 'users' },
  social: { nombre: 'Social', color: 'rosa', icono: 'party-popper' },
  ocio: { nombre: 'Ocio', color: 'fucsia', icono: 'film' },
  viajes: { nombre: 'Viajes', color: 'cielo', icono: 'plane' },
  hogar: { nombre: 'Hogar', color: 'arena', icono: 'house' },
  finanzas: { nombre: 'Finanzas', color: 'ambar', icono: 'wallet' },
};

/** El color con el que se ve un evento: el suyo o, si no tiene, el de su categoría. */
export function colorDeCita(cita: { color: Color | null; categoria: CategoriaCita }): Color {
  return cita.color ?? CATEGORIAS[cita.categoria].color;
}

/** El icono con el que se ve un evento: el suyo o, si no tiene, el de su categoría. */
export function iconoDeCita(cita: { icono: Icono | null; categoria: CategoriaCita }): Icono {
  return cita.icono ?? CATEGORIAS[cita.categoria].icono;
}

const InstanteSchema = z.iso.datetime({ offset: true, message: 'Debe ser una fecha y hora ISO' });

const CamposCita = {
  titulo: z.string().trim().min(1, 'El título no puede estar vacío').max(300),
  descripcion: z.string().trim().max(5000).nullish(),
  lugar: z.string().trim().max(300).nullish(),
  categoria: z.enum(CATEGORIAS_CITA),
  /** Vacío: el de la categoría. */
  color: z.enum(COLORES).nullish(),
  /** Vacío: el de la categoría. */
  icono: z.enum(ICONOS).nullish(),
  inicio: InstanteSchema,
  fin: InstanteSchema,
  todoElDia: z.boolean(),
};

export const CitaCrearSchema = z
  .object({
    id: z.uuid().optional(),
    ...CamposCita,
    categoria: CamposCita.categoria.default('personal'),
    todoElDia: CamposCita.todoElDia.default(false),
  })
  .refine((cita) => Date.parse(cita.fin) >= Date.parse(cita.inicio), {
    message: 'El fin no puede ser anterior al inicio',
    path: ['fin'],
  });
export type CitaCrear = z.infer<typeof CitaCrearSchema>;

export const CitaEditarSchema = z
  .object({
    titulo: CamposCita.titulo.optional(),
    descripcion: CamposCita.descripcion,
    lugar: CamposCita.lugar,
    categoria: CamposCita.categoria.optional(),
    color: CamposCita.color,
    icono: CamposCita.icono,
    inicio: CamposCita.inicio.optional(),
    fin: CamposCita.fin.optional(),
    todoElDia: CamposCita.todoElDia.optional(),
    version: z.number().int().positive().optional(),
  })
  .refine((datos) => Object.keys(datos).some((clave) => clave !== 'version'), {
    message: 'Indica al menos un campo que cambiar',
  });
export type CitaEditar = z.infer<typeof CitaEditarSchema>;

export const CitasConsultaSchema = z.object({
  desde: FechaSchema,
  hasta: FechaSchema,
});
export type CitasConsulta = z.infer<typeof CitasConsultaSchema>;

export interface Cita extends CamposSincronizados {
  titulo: string;
  descripcion: string | null;
  lugar: string | null;
  categoria: CategoriaCita;
  /** Null: se usa el de la categoría. */
  color: Color | null;
  /** Null: se usa el de la categoría. */
  icono: Icono | null;
  inicio: string;
  fin: string;
  todoElDia: boolean;
  googleEventoId: string | null;
  capturaId: string | null;
}

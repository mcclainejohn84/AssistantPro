import { z } from 'zod';
import { FechaSchema } from './fechas';
import type { CamposSincronizados } from './sincronizacion';

/**
 * Citas = los eventos del calendario (en la interfaz se llaman "eventos").
 * Más adelante se sincronizarán con Google Calendar.
 */
export const CATEGORIAS_CITA = ['personal', 'trabajo', 'salud', 'social', 'finanzas'] as const;
export type CategoriaCita = (typeof CATEGORIAS_CITA)[number];

const InstanteSchema = z.iso.datetime({ offset: true, message: 'Debe ser una fecha y hora ISO' });

const CamposCita = {
  titulo: z.string().trim().min(1, 'El título no puede estar vacío').max(300),
  descripcion: z.string().trim().max(5000).nullish(),
  lugar: z.string().trim().max(300).nullish(),
  categoria: z.enum(CATEGORIAS_CITA),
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
  inicio: string;
  fin: string;
  todoElDia: boolean;
  googleEventoId: string | null;
  capturaId: string | null;
}

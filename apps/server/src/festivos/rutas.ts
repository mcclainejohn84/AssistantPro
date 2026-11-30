import type { FastifyPluginAsync } from 'fastify';
import { FestivosConsultaSchema } from '@asistente/shared';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import { validar } from '../validar';
import { listarFestivos } from './servicio';

/** Festivos de tus calendarios de festivos de Google (solo lectura). */
export const rutasFestivos =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/festivos', async (peticion) => {
      const consulta = validar(FestivosConsultaSchema, peticion.query);
      return { festivos: await listarFestivos(db, contextoDe(peticion), consulta) };
    });
  };

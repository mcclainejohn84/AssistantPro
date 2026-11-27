import type { FastifyPluginAsync } from 'fastify';
import { CambiosConsultaSchema } from '@asistente/shared';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import { validar } from '../validar';
import { listarCambios } from './registro';

export const rutasCambios =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    // GET /cambios?desde=120 → los cambios con secuencia mayor que 120.
    app.get('/cambios', async (peticion) => {
      const consulta = validar(CambiosConsultaSchema, peticion.query);
      return listarCambios(db, contextoDe(peticion), consulta);
    });
  };

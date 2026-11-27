import type { FastifyPluginAsync } from 'fastify';
import { NoticiasConsultaSchema } from '@asistente/shared';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import { listarIntereses } from '../intereses/servicio';
import { validar } from '../validar';
import type { ServicioNoticias } from './servicio';

export const rutasNoticias =
  (db: BaseDeDatos, servicio: ServicioNoticias): FastifyPluginAsync =>
  async (app) => {
    app.get('/noticias', async (peticion) => {
      const consulta = validar(NoticiasConsultaSchema, peticion.query);
      return servicio.feed(await listarIntereses(db, contextoDe(peticion), true), consulta);
    });
  };

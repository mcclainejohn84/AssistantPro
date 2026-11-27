import type { FastifyPluginAsync } from 'fastify';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import { obtenerProgreso } from './servicio';

/** Nivel, puntos, rachas y logros (gamificación). */
export const rutasProgreso =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/progreso', async (peticion) => obtenerProgreso(db, contextoDe(peticion)));
  };

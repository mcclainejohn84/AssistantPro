import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { InteresCrearSchema, InteresEditarSchema } from '@asistente/shared';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import { validar } from '../validar';
import { borrarInteres, crearInteres, editarInteres, listarIntereses } from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });
const VersionConsulta = z.object({ version: z.coerce.number().int().positive().optional() });

/** Temas de noticias que interesan al usuario. */
export const rutasIntereses =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/intereses', async (peticion) => ({ intereses: await listarIntereses(db, contextoDe(peticion)) }));

    app.post('/intereses', async (peticion, respuesta) => {
      const datos = validar(InteresCrearSchema, peticion.body);
      return respuesta.code(201).send(await crearInteres(db, datos, contextoDe(peticion)));
    });

    app.patch('/intereses/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(InteresEditarSchema, peticion.body);
      return editarInteres(db, id, datos, contextoDe(peticion));
    });

    app.delete('/intereses/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { version } = validar(VersionConsulta, peticion.query);
      await borrarInteres(db, id, version, contextoDe(peticion));
      return respuesta.code(204).send();
    });
  };

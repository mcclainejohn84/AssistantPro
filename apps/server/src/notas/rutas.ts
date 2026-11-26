import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  NotaBorrarSchema,
  NotaCrearSchema,
  NotaEditarSchema,
  NotasConsultaSchema,
} from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { validar } from '../validar';
import {
  borrarNota,
  crearNota,
  editarNota,
  listarNotas,
  obtenerNota,
  type Contexto,
} from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });

/** Hasta el hito 3 hay un único token, así que no se sabe qué dispositivo hace el cambio. */
const contextoDe = (_peticion: FastifyRequest): Contexto => ({ dispositivoId: null });

export const rutasNotas =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/notas', async (peticion) => {
      const consulta = validar(NotasConsultaSchema, peticion.query);
      return { notas: await listarNotas(db, consulta) };
    });

    app.get('/notas/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      return obtenerNota(db, id);
    });

    app.post('/notas', async (peticion, respuesta) => {
      const datos = validar(NotaCrearSchema, peticion.body);
      const nota = await crearNota(db, datos, contextoDe(peticion));
      return respuesta.code(201).send(nota);
    });

    app.patch('/notas/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(NotaEditarSchema, peticion.body);
      return editarNota(db, id, datos, contextoDe(peticion));
    });

    app.delete('/notas/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { version } = validar(NotaBorrarSchema, peticion.query);
      await borrarNota(db, id, version, contextoDe(peticion));
      return respuesta.code(204).send();
    });
  };

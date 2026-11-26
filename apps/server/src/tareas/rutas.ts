import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { TareaCompletarSchema, TareaCrearSchema, TareaEditarSchema, TareasConsultaSchema } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { SIN_DISPOSITIVO } from '../sincronizado';
import { validar } from '../validar';
import {
  borrarTarea,
  completarTarea,
  crearTarea,
  editarTarea,
  listarListas,
  listarTareas,
  resumenDeHoy,
} from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });
const VersionConsulta = z.object({ version: z.coerce.number().int().positive().optional() });

export const rutasTareas =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/tareas', async (peticion) => {
      const consulta = validar(TareasConsultaSchema, peticion.query);
      return { tareas: await listarTareas(db, consulta) };
    });

    app.get('/tareas/listas', async () => ({ listas: await listarListas(db) }));

    app.get('/tareas/resumen', async () => resumenDeHoy(db));

    app.post('/tareas', async (peticion, respuesta) => {
      const datos = validar(TareaCrearSchema, peticion.body);
      return respuesta.code(201).send(await crearTarea(db, datos, SIN_DISPOSITIVO));
    });

    app.patch('/tareas/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(TareaEditarSchema, peticion.body);
      return editarTarea(db, id, datos, SIN_DISPOSITIVO);
    });

    app.post('/tareas/:id/completar', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { completada } = validar(TareaCompletarSchema, peticion.body);
      return completarTarea(db, id, completada, SIN_DISPOSITIVO);
    });

    app.delete('/tareas/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { version } = validar(VersionConsulta, peticion.query);
      await borrarTarea(db, id, version, SIN_DISPOSITIVO);
      return respuesta.code(204).send();
    });
  };

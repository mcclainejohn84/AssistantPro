import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { HabitoCrearSchema, HabitoEditarSchema, HabitoMarcarSchema } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { SIN_DISPOSITIVO } from '../sincronizado';
import { validar } from '../validar';
import { borrarHabito, crearHabito, editarHabito, listarHabitos, marcarHabito } from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });
const VersionConsulta = z.object({ version: z.coerce.number().int().positive().optional() });
const HabitosConsulta = z.object({ archivados: z.enum(['si', 'no']).default('no') });

/** Tareas diarias permanentes (hábitos). */
export const rutasHabitos =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/habitos', async (peticion) => {
      const { archivados } = validar(HabitosConsulta, peticion.query);
      return { habitos: await listarHabitos(db, { incluirArchivados: archivados === 'si' }) };
    });

    app.post('/habitos', async (peticion, respuesta) => {
      const datos = validar(HabitoCrearSchema, peticion.body);
      return respuesta.code(201).send(await crearHabito(db, datos, SIN_DISPOSITIVO));
    });

    app.patch('/habitos/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(HabitoEditarSchema, peticion.body);
      return editarHabito(db, id, datos, SIN_DISPOSITIVO);
    });

    app.post('/habitos/:id/marcar', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(HabitoMarcarSchema, peticion.body);
      return marcarHabito(db, id, datos, SIN_DISPOSITIVO);
    });

    app.delete('/habitos/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { version } = validar(VersionConsulta, peticion.query);
      await borrarHabito(db, id, version, SIN_DISPOSITIVO);
      return respuesta.code(204).send();
    });
  };

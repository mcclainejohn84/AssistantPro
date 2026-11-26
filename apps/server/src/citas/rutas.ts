import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { CitaCrearSchema, CitaEditarSchema, CitasConsultaSchema } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { SIN_DISPOSITIVO } from '../sincronizado';
import { validar } from '../validar';
import { borrarCita, crearCita, editarCita, listarCitas } from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });
const VersionConsulta = z.object({ version: z.coerce.number().int().positive().optional() });

/** Eventos del calendario (en la base de datos se llaman citas). */
export const rutasCitas =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.get('/citas', async (peticion) => {
      const consulta = validar(CitasConsultaSchema, peticion.query);
      return { citas: await listarCitas(db, consulta) };
    });

    app.post('/citas', async (peticion, respuesta) => {
      const datos = validar(CitaCrearSchema, peticion.body);
      return respuesta.code(201).send(await crearCita(db, datos, SIN_DISPOSITIVO));
    });

    app.patch('/citas/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(CitaEditarSchema, peticion.body);
      return editarCita(db, id, datos, SIN_DISPOSITIVO);
    });

    app.delete('/citas/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { version } = validar(VersionConsulta, peticion.query);
      await borrarCita(db, id, version, SIN_DISPOSITIVO);
      return respuesta.code(204).send();
    });
  };

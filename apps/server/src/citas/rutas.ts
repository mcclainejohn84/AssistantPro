import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { CitaCrearSchema, CitaEditarSchema, CitasConsultaSchema } from '@asistente/shared';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import type { Sincronizador } from '../google/calendario';
import { validar } from '../validar';
import { borrarCita, crearCita, editarCita, listarCitas } from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });
const VersionConsulta = z.object({ version: z.coerce.number().int().positive().optional() });

/** Eventos del calendario (en la base de datos se llaman citas). Los cambios se envían a Google Calendar. */
export const rutasCitas =
  (db: BaseDeDatos, sincronizador?: Sincronizador): FastifyPluginAsync =>
  async (app) => {
    app.get('/citas', async (peticion) => {
      const consulta = validar(CitasConsultaSchema, peticion.query);
      return { citas: await listarCitas(db, contextoDe(peticion), consulta) };
    });

    app.post('/citas', async (peticion, respuesta) => {
      const datos = validar(CitaCrearSchema, peticion.body);
      const contexto = contextoDe(peticion);
      const resultado = await crearCita(db, datos, contexto);
      sincronizador?.programar(contexto.usuarioId);
      return respuesta.code(201).send(resultado);
    });

    app.patch('/citas/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const datos = validar(CitaEditarSchema, peticion.body);
      const contexto = contextoDe(peticion);
      const cita = await editarCita(db, id, datos, contexto);
      sincronizador?.programar(contexto.usuarioId);
      return cita;
    });

    app.delete('/citas/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { version } = validar(VersionConsulta, peticion.query);
      const contexto = contextoDe(peticion);
      await borrarCita(db, id, version, contexto);
      sincronizador?.programar(contexto.usuarioId);
      return respuesta.code(204).send();
    });
  };

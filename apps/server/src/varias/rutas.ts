import type { FastifyPluginAsync } from 'fastify';
import { AjustesEditarSchema, CapturaSchema, RestablecerDemoSchema } from '@asistente/shared';
import { editarAjustes, obtenerAjustes } from '../ajustes/servicio';
import { capturar } from '../captura/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { restablecerDemo } from '../demo/cargar';
import { SIN_DISPOSITIVO } from '../sincronizado';
import { validar } from '../validar';

/** Captura rápida, ajustes y datos de demostración. */
export const rutasVarias =
  (db: BaseDeDatos): FastifyPluginAsync =>
  async (app) => {
    app.post('/captura', async (peticion, respuesta) => {
      const { texto } = validar(CapturaSchema, peticion.body);
      return respuesta.code(201).send(await capturar(db, texto, SIN_DISPOSITIVO));
    });

    app.get('/ajustes', async () => obtenerAjustes(db));

    app.patch('/ajustes', async (peticion) => {
      const datos = validar(AjustesEditarSchema, peticion.body);
      return editarAjustes(db, datos);
    });

    app.post('/demo/restablecer', async (peticion) => {
      validar(RestablecerDemoSchema, peticion.body);
      await restablecerDemo(db);
      return { estado: 'ok' };
    });
  };

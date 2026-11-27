import type { FastifyPluginAsync } from 'fastify';
import { AjustesEditarSchema, CapturaSchema, RestablecerDemoSchema } from '@asistente/shared';
import { editarAjustes, obtenerAjustes } from '../ajustes/servicio';
import { contextoDe } from '../auth/peticion';
import { capturar } from '../captura/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { restablecerDemo } from '../demo/cargar';
import type { Sincronizador } from '../google/calendario';
import type { Limite } from '../limites';
import { validar } from '../validar';

/** Captura rápida, ajustes y datos de demostración. */
export const rutasVarias =
  (db: BaseDeDatos, limite: Limite, sincronizador?: Sincronizador): FastifyPluginAsync =>
  async (app) => {
    app.post('/captura', async (peticion, respuesta) => {
      const { texto } = validar(CapturaSchema, peticion.body);
      const contexto = contextoDe(peticion);
      const resultado = await capturar(db, texto, contexto);
      if (resultado.interpretacion.tipo === 'cita') sincronizador?.programar(contexto.usuarioId);
      return respuesta.code(201).send(resultado);
    });

    app.get('/ajustes', async (peticion) => obtenerAjustes(db, contextoDe(peticion)));

    app.patch('/ajustes', async (peticion) => {
      const datos = validar(AjustesEditarSchema, peticion.body);
      return editarAjustes(db, contextoDe(peticion), datos);
    });

    // Borra los datos de quien lo pide (solo los suyos) y carga los de ejemplo.
    app.post('/demo/restablecer', limite(5), async (peticion) => {
      validar(RestablecerDemoSchema, peticion.body);
      await restablecerDemo(db, contextoDe(peticion));
      return { estado: 'ok' };
    });
  };

import type { FastifyPluginAsync } from 'fastify';
import { AjustesEditarSchema, CapturaSchema, RestablecerDemoSchema } from '@asistente/shared';
import { editarAjustes, obtenerAjustes } from '../ajustes/servicio';
import { contextoDe } from '../auth/peticion';
import { capturar } from '../captura/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { ID_PROPIETARIO } from '../db/schema';
import { restablecerDemo } from '../demo/cargar';
import { ErrorApi } from '../errores';
import type { Sincronizador } from '../google/calendario';
import { programarTraducciones } from '../intereses/servicio';
import type { Traducir } from '../noticias/traductor';
import type { Limite } from '../limites';
import { validar } from '../validar';

/** Captura rápida, ajustes y datos de demostración. */
export const rutasVarias =
  (db: BaseDeDatos, limite: Limite, sincronizador?: Sincronizador, traducir?: Traducir): FastifyPluginAsync =>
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
      const contexto = contextoDe(peticion);
      const ajustes = await editarAjustes(db, contexto, datos);
      // Al añadir un idioma, los temas se traducen a él en segundo plano.
      if (datos.idiomasNoticias && traducir) programarTraducciones(db, contexto, traducir);
      return ajustes;
    });

    // Vuelve a cargar los datos de ejemplo de la demo del modo local. Solo la demo: en una cuenta de
    // Google borraría tus datos de verdad, así que ahí no existe.
    app.post('/demo/restablecer', limite(5), async (peticion) => {
      const contexto = contextoDe(peticion);
      if (contexto.usuarioId !== ID_PROPIETARIO) {
        throw new ErrorApi(404, 'no_encontrado', 'Los datos de ejemplo solo están en el modo local');
      }
      validar(RestablecerDemoSchema, peticion.body);
      await restablecerDemo(db, contexto);
      return { estado: 'ok' };
    });
  };

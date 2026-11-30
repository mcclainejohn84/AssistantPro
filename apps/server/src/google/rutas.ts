import type { FastifyPluginAsync } from 'fastify';
import { contextoDe } from '../auth/peticion';
import { ErrorApi } from '../errores';
import type { Limite } from '../limites';
import type { AlmacenGoogle, Sincronizador } from './calendario';

/** Estado, sincronización manual y desconexión de Google Calendar. */
export const rutasCalendarioGoogle =
  ({
    almacen,
    sincronizador,
    limite,
  }: {
    almacen: AlmacenGoogle | null;
    sincronizador: Sincronizador | null;
    limite: Limite;
  }): FastifyPluginAsync =>
  async (app) => {
    const exigirGoogle = () => {
      if (!almacen || !sincronizador) {
        throw new ErrorApi(404, 'no_disponible', 'Este servidor no tiene configurado el acceso con Google');
      }
      return { almacen, sincronizador };
    };

    app.get('/calendario/google', async (peticion) => {
      const { almacen: cuentas } = exigirGoogle();
      return cuentas.estado(contextoDe(peticion).usuarioId);
    });

    app.post('/calendario/google/sincronizar', limite(12), async (peticion) => {
      const { almacen: cuentas, sincronizador: sincronizar } = exigirGoogle();
      const { usuarioId } = contextoDe(peticion);
      try {
        await sincronizar.sincronizar(usuarioId, { festivos: true });
      } catch {
        // El detalle queda en el estado (ultimoError) y en el registro del servidor.
      }
      return cuentas.estado(usuarioId);
    });

    app.delete('/calendario/google', async (peticion, respuesta) => {
      const { almacen: cuentas } = exigirGoogle();
      await cuentas.desconectar(contextoDe(peticion).usuarioId);
      return respuesta.code(204).send();
    });
  };

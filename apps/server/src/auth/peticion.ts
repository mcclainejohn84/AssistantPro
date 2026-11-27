import type { FastifyRequest, onRequestAsyncHookHandler, preHandlerAsyncHookHandler } from 'fastify';
import type { BaseDeDatos } from '../db/conexion';
import { ErrorApi } from '../errores';
import type { Contexto } from '../sincronizado';
import { validarSesion, type SesionActiva } from './sesiones';

declare module 'fastify' {
  interface FastifyRequest {
    /** Sesión verificada. Solo existe dentro de las rutas privadas. */
    sesion: SesionActiva | null;
  }
}

const noAutorizado = () => new ErrorApi(401, 'no_autorizado', 'Inicia sesión para continuar');

/** Lee `Authorization: Bearer <token>` y comprueba la sesión. Sin sesión válida, 401. */
export function exigirSesion(db: BaseDeDatos): onRequestAsyncHookHandler {
  return async (peticion) => {
    const [tipo, token, ...resto] = (peticion.headers.authorization ?? '').split(' ');
    if (tipo?.toLowerCase() !== 'bearer' || !token || resto.length > 0) throw noAutorizado();
    const sesion = await validarSesion(db, token);
    if (!sesion) throw noAutorizado();
    peticion.sesion = sesion;
  };
}

/** Solo para administradores. Va después de `exigirSesion`. */
export const exigirAdmin: preHandlerAsyncHookHandler = async (peticion) => {
  if (peticion.sesion?.rol !== 'admin') {
    throw new ErrorApi(403, 'prohibido', 'Solo un administrador puede hacer esto');
  }
};

/** El contexto de las operaciones: quién es y desde qué equipo. Siempre de la sesión. */
export function contextoDe(peticion: FastifyRequest): Contexto {
  if (!peticion.sesion) throw noAutorizado();
  return { usuarioId: peticion.sesion.usuarioId, dispositivoId: peticion.sesion.dispositivoId };
}

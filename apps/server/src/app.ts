import { createHash, timingSafeEqual } from 'node:crypto';
import Fastify, { type FastifyInstance, type FastifyServerOptions, type onRequestAsyncHookHandler } from 'fastify';
import paquete from '../package.json' with { type: 'json' };
import { rutasCambios } from './cambios/rutas';
import { rutasCitas } from './citas/rutas';
import type { BaseDeDatos } from './db/conexion';
import { ErrorApi } from './errores';
import { rutasHabitos } from './habitos/rutas';
import { rutaInicio } from './inicio';
import { rutasIntereses } from './intereses/rutas';
import { rutasNotas } from './notas/rutas';
import { rutasNoticias } from './noticias/rutas';
import { crearServicioNoticias, type ServicioNoticias } from './noticias/servicio';
import { rutasProgreso } from './progreso/rutas';
import { rutasTareas } from './tareas/rutas';
import { rutasVarias } from './varias/rutas';

interface OpcionesApp {
  db: BaseDeDatos;
  apiToken: string;
  logger?: FastifyServerOptions['logger'];
  /** Se puede sustituir en las pruebas para no depender de internet. */
  noticias?: ServicioNoticias;
}

/** Construye el servidor sin ponerlo a escuchar (así las pruebas lo usan directamente). */
export function construirApp({
  db,
  apiToken,
  logger = false,
  noticias = crearServicioNoticias(),
}: OpcionesApp): FastifyInstance {
  const app = Fastify({ logger });

  app.setErrorHandler((error, peticion, respuesta) => {
    if (error instanceof ErrorApi) {
      return respuesta.code(error.estado).send({
        error: { codigo: error.codigo, mensaje: error.message, detalles: error.detalles },
      });
    }
    // Errores de Fastify por una petición mal formada (por ejemplo, JSON no válido).
    const estado = (error as { statusCode?: number }).statusCode;
    if (estado !== undefined && estado >= 400 && estado < 500) {
      return respuesta.code(estado).send({
        error: { codigo: 'peticion_no_valida', mensaje: (error as Error).message },
      });
    }
    peticion.log.error(error);
    return respuesta.code(500).send({
      error: { codigo: 'error_interno', mensaje: 'Error interno del servidor' },
    });
  });

  app.setNotFoundHandler((peticion, respuesta) =>
    respuesta.code(404).send({
      error: { codigo: 'ruta_no_encontrada', mensaje: `No existe ${peticion.method} ${peticion.url}` },
    }),
  );

  // Pública: sirve para comprobar que el servidor está vivo y qué versión ejecuta.
  app.get('/salud', async () => ({ estado: 'ok', version: paquete.version }));
  app.register(rutaInicio(paquete.version));

  // Todo lo demás exige el token de acceso.
  app.register(async (privado) => {
    privado.addHook('onRequest', exigirToken(apiToken));
    await privado.register(rutasNotas(db));
    await privado.register(rutasTareas(db));
    await privado.register(rutasCitas(db));
    await privado.register(rutasHabitos(db));
    await privado.register(rutasIntereses(db));
    await privado.register(rutasNoticias(db, noticias));
    await privado.register(rutasProgreso(db));
    await privado.register(rutasVarias(db));
    await privado.register(rutasCambios(db));
  });

  return app;
}

/** Comprueba la cabecera `Authorization: Bearer <token>` sin filtrar pistas por el tiempo de respuesta. */
function exigirToken(apiToken: string): onRequestAsyncHookHandler {
  const huella = (texto: string) => createHash('sha256').update(texto).digest();
  const esperada = huella(apiToken);

  return async (peticion) => {
    const [tipo, token] = (peticion.headers.authorization ?? '').split(' ');
    const valido =
      tipo?.toLowerCase() === 'bearer' && !!token && timingSafeEqual(huella(token), esperada);
    if (!valido) {
      throw new ErrorApi(401, 'no_autorizado', 'Falta el token de acceso o no es válido');
    }
  };
}

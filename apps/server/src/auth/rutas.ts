import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  CanjearSchema,
  EntrarLocalSchema,
  EntrarRecordadoSchema,
  IniciarGoogleSchema,
  OlvidarEquipoSchema,
  SalirSchema,
  type SesionIniciada,
  type ConfiguracionAcceso,
  type EstadoCalendarioGoogle,
  type ModoAcceso,
  type Yo,
} from '@asistente/shared';
import { aUsuario, obtenerUsuario } from '../cuentas/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { ID_PROPIETARIO } from '../db/schema';
import { ErrorApi } from '../errores';
import type { AccesoGoogle } from '../google/acceso';
import type { AlmacenGoogle } from '../google/calendario';
import { paginaSencilla, type Entradas } from '../inicio';
import type { Limite } from '../limites';
import { validar } from '../validar';
import { contextoDe } from './peticion';
import { cerrarSesionPropia, crearSesion, entrarConRecordatorio, listarSesiones, olvidarRecordatorio, revocarSesion } from './sesiones';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });
const VueltaGoogle = z.object({
  state: z.string().max(200).optional(),
  code: z.string().max(2000).optional(),
  error: z.string().max(200).optional(),
});

const SIN_CALENDARIO: EstadoCalendarioGoogle = {
  conectado: false,
  necesitaReconectar: false,
  ultimaSincronizacion: null,
  ultimoIntento: null,
  ultimoError: null,
  ayuda: null,
  festivos: { permiso: false, calendarios: [], actualizadoEn: null },
};

const IPS_LOCALES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

interface OpcionesAcceso {
  db: BaseDeDatos;
  modo: ModoAcceso;
  entradas: Entradas;
  acceso: AccesoGoogle | null;
  limite: Limite;
}

/** Rutas públicas para iniciar sesión. Tienen límites de peticiones estrictos. */
export const rutasAccesoPublicas =
  ({ db, modo, entradas, acceso, limite }: OpcionesAcceso): FastifyPluginAsync =>
  async (app) => {
    app.get(
      '/auth/configuracion',
      async (): Promise<ConfiguracionAcceso> => ({
        modo,
        google: entradas.google,
        local: entradas.local,
        soloInvitacion: entradas.google,
      }),
    );

    if (entradas.google && acceso) {
      app.post('/auth/google/iniciar', limite(10), async (peticion) => {
        return acceso.iniciar(validar(IniciarGoogleSchema, peticion.body));
      });

      app.get('/auth/google/callback', limite(30), async (peticion, respuesta) => {
        const vuelta = await acceso.volver(validar(VueltaGoogle, peticion.query));
        if (vuelta.tipo === 'redireccion') return respuesta.redirect(vuelta.url, 302);
        return respuesta
          .code(vuelta.estado)
          .type('text/html; charset=utf-8')
          .send(paginaSencilla(vuelta.titulo, vuelta.texto));
      });

      app.post('/auth/google/canjear', limite(20), async (peticion) => {
        return acceso.canjear(validar(CanjearSchema, peticion.body));
      });

      // Volver a entrar en un equipo recordado, sin pasar otra vez por Google.
      app.post('/auth/equipo', limite(10), async (peticion): Promise<SesionIniciada> => {
        const datos = validar(EntrarRecordadoSchema, peticion.body);
        const entrada = await entrarConRecordatorio(db, datos.recordatorio, { nombre: datos.dispositivo, plataforma: datos.plataforma });
        if (!entrada) {
          throw new ErrorApi(401, 'recordatorio_no_valido', 'Este equipo ya no se recuerda. Vuelve a entrar con Google.');
        }
        const usuario = await obtenerUsuario(db, entrada.usuarioId);
        return { token: entrada.token, usuario: aUsuario(usuario), recordatorio: entrada.recordatorio };
      });

      // Olvidar este equipo sin tener la sesión abierta ("Olvidar" en la pantalla de entrada).
      // Responde igual tanto si la clave valía como si no.
      app.post('/auth/equipo/olvidar', limite(20), async (peticion, respuesta) => {
        const { recordatorio } = validar(OlvidarEquipoSchema, peticion.body);
        await olvidarRecordatorio(db, recordatorio);
        return respuesta.code(204).send();
      });
    }

    if (entradas.local) {
      // La demo, sin Google. Solo con el servidor escuchando en este equipo (config.ts), solo desde
      // este equipo y solo desde la app (cabecera propia: un navegador no puede enviarla a otro
      // sitio sin permiso CORS, que el servidor nunca da).
      app.post('/auth/local', limite(10), async (peticion) => {
        if (!IPS_LOCALES.has(peticion.ip) || peticion.headers['x-assistantpro'] !== '1') {
          throw new ErrorApi(403, 'prohibido', 'El acceso local solo se permite desde la app en este equipo');
        }
        const datos = validar(EntrarLocalSchema, peticion.body);
        const usuario = await obtenerUsuario(db, ID_PROPIETARIO);
        const { token } = await crearSesion(db, { usuarioId: usuario.id, nombre: datos.dispositivo, plataforma: datos.plataforma });
        return { token, usuario: aUsuario(usuario), recordatorio: null };
      });
    }
  };

/** Rutas de la sesión abierta: quién soy, cerrar sesión y mis equipos. */
export const rutasAccesoPrivadas =
  ({ db, almacen }: { db: BaseDeDatos; almacen: AlmacenGoogle | null }): FastifyPluginAsync =>
  async (app) => {
    app.get('/auth/yo', async (peticion): Promise<Yo> => {
      const contexto = contextoDe(peticion);
      const usuario = await obtenerUsuario(db, contexto.usuarioId);
      const local = usuario.id === ID_PROPIETARIO;
      return {
        usuario: aUsuario(usuario),
        dispositivoId: contexto.dispositivoId!,
        local,
        calendario: almacen && !local ? await almacen.estado(contexto.usuarioId) : SIN_CALENDARIO,
      };
    });

    // Cerrar sesión en este equipo. Si se recuerda, se podrá volver a entrar sin Google, salvo
    // que se pida olvidarlo.
    app.post('/auth/salir', async (peticion, respuesta) => {
      const contexto = contextoDe(peticion);
      const { olvidar } = validar(SalirSchema, peticion.body ?? {});
      await cerrarSesionPropia(db, contexto.usuarioId, contexto.dispositivoId!, olvidar);
      return respuesta.code(204).send();
    });

    app.get('/auth/sesiones', async (peticion) => {
      const contexto = contextoDe(peticion);
      return { sesiones: await listarSesiones(db, contexto.usuarioId, contexto.dispositivoId!) };
    });

    app.delete('/auth/sesiones/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      const contexto = contextoDe(peticion);
      if (!(await revocarSesion(db, contexto.usuarioId, id))) {
        throw new ErrorApi(404, 'no_encontrado', 'Esa sesión no existe');
      }
      return respuesta.code(204).send();
    });
  };

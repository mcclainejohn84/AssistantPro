import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import type { Canjear, ErrorAcceso, IniciarGoogle, InicioGoogle, Plataforma, SesionIniciada } from '@asistente/shared';
import { crearSesion } from '../auth/sesiones';
import { aUsuario, obtenerUsuario, resolverAcceso } from '../cuentas/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { ErrorApi } from '../errores';
import type { AlmacenGoogle, Sincronizador } from './calendario';
import type { ProveedorGoogle } from './proveedor';

/** Tiempo para completar el inicio de sesión en el navegador. */
const VIDA_SOLICITUD_MS = 10 * 60_000;
/** Tiempo para canjear el código de un solo uso, una vez de vuelta en la app. */
const VIDA_CODIGO_MS = 2 * 60_000;
/** Límite de inicios de sesión a medias (protege la memoria del servidor). */
const MAX_SOLICITUDES = 500;

interface Solicitud {
  id: string;
  state: string;
  nonce: string;
  verificadorGoogle: string;
  /** SHA-256 (base64url) del secreto de la app: solo la app que empezó puede terminar. */
  desafio: string;
  puerto: number;
  dispositivo: string;
  plataforma: Plataforma;
  creadaEn: number;
  resultado?: { codigoHash: string; usuarioId: string; en: number };
}

const aleatorio = () => randomBytes(32).toString('base64url');
const sha256 = (texto: string) => createHash('sha256').update(texto).digest();
const iguales = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);

export type Vuelta = { tipo: 'redireccion'; url: string } | { tipo: 'pagina'; estado: number; titulo: string; texto: string };

/**
 * Inicio de sesión con Google para la app de escritorio (OAuth 2.0 con PKCE y vuelta a la app
 * por 127.0.0.1, como recomienda el RFC 8252):
 *
 * 1. La app abre un puerto local y pide /auth/google/iniciar con el hash de un secreto suyo.
 * 2. El usuario entra en Google en su navegador; Google vuelve a /auth/google/callback.
 * 3. El servidor comprueba state, PKCE y el id_token, decide si puede entrar (invitación) y
 *    redirige el navegador a 127.0.0.1:<puerto> con un código de un solo uso.
 * 4. La app canjea ese código junto con su secreto (que nunca pasó por el navegador) por la sesión.
 *
 * Así, aunque alguien consiga el código (o la URL de Google), sin el secreto de la app no le sirve.
 */
export function crearAccesoGoogle({
  db,
  proveedor,
  almacen,
  sincronizador,
  adminEmail,
  urlPublica,
  log,
}: {
  db: BaseDeDatos;
  proveedor: ProveedorGoogle;
  almacen: AlmacenGoogle;
  sincronizador?: Sincronizador;
  adminEmail: string | null;
  urlPublica: string;
  log?: FastifyBaseLogger;
}) {
  const redirectUri = `${urlPublica}/auth/google/callback`;
  const solicitudes = new Map<string, Solicitud>();
  const porState = new Map<string, string>();

  function limpiar(ahora: number) {
    for (const [id, solicitud] of solicitudes) {
      if (solicitud.creadaEn + VIDA_SOLICITUD_MS < ahora) {
        solicitudes.delete(id);
        porState.delete(solicitud.state);
      }
    }
  }

  const volverA = (solicitud: Solicitud, parametros: Record<string, string>): Vuelta => ({
    tipo: 'redireccion',
    // Siempre a este mismo equipo (127.0.0.1) y a un puerto validado: no hay redirección abierta.
    url: `http://127.0.0.1:${solicitud.puerto}/vuelta?${new URLSearchParams({ solicitud: solicitud.id, ...parametros }).toString()}`,
  });
  const fallo = (solicitud: Solicitud, error: ErrorAcceso) => volverA(solicitud, { error });

  return {
    redirectUri,

    iniciar(datos: IniciarGoogle, ahora = Date.now()): InicioGoogle {
      limpiar(ahora);
      if (solicitudes.size >= MAX_SOLICITUDES) {
        throw new ErrorApi(429, 'demasiadas_peticiones', 'Hay demasiados inicios de sesión a medias. Prueba en unos minutos.');
      }
      const verificadorGoogle = aleatorio();
      const solicitud: Solicitud = {
        id: randomUUID(),
        state: aleatorio(),
        nonce: aleatorio(),
        verificadorGoogle,
        desafio: datos.desafio,
        puerto: datos.puerto,
        dispositivo: datos.dispositivo,
        plataforma: datos.plataforma,
        creadaEn: ahora,
      };
      solicitudes.set(solicitud.id, solicitud);
      porState.set(solicitud.state, solicitud.id);
      const url = proveedor.urlAutorizacion({
        state: solicitud.state,
        nonce: solicitud.nonce,
        codeChallenge: sha256(verificadorGoogle).toString('base64url'),
        redirectUri,
        permisos: datos.permisos ?? false,
      });
      return { solicitudId: solicitud.id, url };
    },

    async volver(consulta: { state?: string; code?: string; error?: string }, ahora = Date.now()): Promise<Vuelta> {
      const id = consulta.state ? porState.get(consulta.state) : undefined;
      const solicitud = id ? solicitudes.get(id) : undefined;
      if (!solicitud || solicitud.creadaEn + VIDA_SOLICITUD_MS < ahora || solicitud.resultado) {
        return {
          tipo: 'pagina',
          estado: 400,
          titulo: 'Este inicio de sesión ya no vale',
          texto: 'Ha caducado o ya se usó. Vuelve a AssistantPro y pulsa otra vez «Entrar con Google».',
        };
      }
      // El state solo sirve una vez.
      porState.delete(solicitud.state);

      if (consulta.error) return fallo(solicitud, consulta.error === 'access_denied' ? 'cancelado' : 'error_google');
      if (!consulta.code) return fallo(solicitud, 'error_google');

      try {
        const tokens = await proveedor.canjearCodigo({ code: consulta.code, codeVerifier: solicitud.verificadorGoogle, redirectUri });
        const identidad = await proveedor.verificarIdToken(tokens.idToken, solicitud.nonce);
        const acceso = await resolverAcceso(db, identidad, adminEmail);
        if ('error' in acceso) {
          log?.info({ motivo: acceso.error }, 'Acceso con Google rechazado');
          solicitudes.delete(solicitud.id);
          return fallo(solicitud, acceso.error);
        }
        await almacen.guardar(acceso.usuario.id, tokens);
        sincronizador?.programar(acceso.usuario.id);

        const codigo = aleatorio();
        solicitud.resultado = { codigoHash: sha256(codigo).toString('hex'), usuarioId: acceso.usuario.id, en: ahora };
        log?.info({ usuarioId: acceso.usuario.id }, 'Inicio de sesión con Google');
        return volverA(solicitud, { codigo });
      } catch (error) {
        // Nunca se registran tokens ni códigos: solo el tipo de error.
        log?.warn({ error: error instanceof Error ? error.name : 'desconocido' }, 'Fallo al entrar con Google');
        solicitudes.delete(solicitud.id);
        return fallo(solicitud, 'error_google');
      }
    },

    async canjear(datos: Canjear, ahora = Date.now()): Promise<SesionIniciada> {
      const solicitud = solicitudes.get(datos.solicitudId);
      const invalido = () => new ErrorApi(400, 'codigo_no_valido', 'El inicio de sesión no es válido o ha caducado. Inténtalo de nuevo.');
      if (!solicitud?.resultado) throw invalido();
      // Un solo intento: tanto si sale bien como si no, la solicitud desaparece.
      solicitudes.delete(solicitud.id);

      const { codigoHash, usuarioId, en } = solicitud.resultado;
      const codigoValido = iguales(sha256(datos.codigo), Buffer.from(codigoHash, 'hex'));
      const secretoValido = iguales(Buffer.from(sha256(datos.verificador).toString('base64url')), Buffer.from(solicitud.desafio));
      if (en + VIDA_CODIGO_MS < ahora || !codigoValido || !secretoValido) throw invalido();

      const usuario = await obtenerUsuario(db, usuarioId);
      if (!usuario.activo) throw new ErrorApi(403, 'cuenta_desactivada', 'Tu acceso está desactivado');
      const { token, recordatorio } = await crearSesion(db, {
        usuarioId,
        nombre: solicitud.dispositivo,
        plataforma: solicitud.plataforma,
        recordar: datos.recordar ?? true,
      });
      return { token, usuario: aUsuario(usuario), recordatorio };
    },
  };
}

export type AccesoGoogle = ReturnType<typeof crearAccesoGoogle>;

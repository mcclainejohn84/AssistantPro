import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Registro } from '../http/enrutador';
import type { Canjear, ErrorAcceso, IniciarGoogle, InicioGoogle, Plataforma, SesionIniciada } from '@asistente/shared';
import { crearSesion } from '../auth/sesiones';
import { aUsuario, obtenerUsuario, resolverAcceso } from '../cuentas/servicio';
import { and, count, eq, gt, isNotNull, lt } from 'drizzle-orm';
import type { BaseDeDatos } from '../db/conexion';
import { solicitudesAcceso } from '../db/schema';
import { ErrorApi } from '../errores';
import type { AlmacenGoogle, Sincronizador } from './calendario';
import type { ProveedorGoogle } from './proveedor';

/** Tiempo para completar el inicio de sesión en el navegador. */
const VIDA_SOLICITUD_MS = 10 * 60_000;
/** Tiempo para canjear el código de un solo uso, una vez de vuelta en la app. */
const VIDA_CODIGO_MS = 2 * 60_000;
/** Límite de inicios de sesión a medias (protege la base de datos). */
const MAX_SOLICITUDES = 500;

type Solicitud = typeof solicitudesAcceso.$inferSelect;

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
  log?: Registro;
}) {
  const redirectUri = `${urlPublica}/auth/google/callback`;
  const huellaState = (state: string) => sha256(state).toString('hex');

  const volverA = (solicitud: Solicitud, parametros: Record<string, string>): Vuelta => ({
    tipo: 'redireccion',
    // Siempre a este mismo equipo (127.0.0.1) y a un puerto validado: no hay redirección abierta.
    url: `http://127.0.0.1:${solicitud.puerto}/vuelta?${new URLSearchParams({ solicitud: solicitud.id, ...parametros }).toString()}`,
  });
  const fallo = (solicitud: Solicitud, error: ErrorAcceso) => volverA(solicitud, { error });

  return {
    redirectUri,

    async iniciar(datos: IniciarGoogle, ahora = Date.now()): Promise<InicioGoogle> {
      await db.delete(solicitudesAcceso).where(lt(solicitudesAcceso.creadaEn, new Date(ahora - VIDA_SOLICITUD_MS)));
      const [{ cuantas } = { cuantas: 0 }] = await db.select({ cuantas: count() }).from(solicitudesAcceso);
      if (cuantas >= MAX_SOLICITUDES) {
        throw new ErrorApi(429, 'demasiadas_peticiones', 'Hay demasiados inicios de sesión a medias. Prueba en unos minutos.');
      }
      const verificadorGoogle = aleatorio();
      const state = aleatorio();
      const solicitud = {
        id: randomUUID(),
        stateHash: huellaState(state),
        nonce: aleatorio(),
        verificadorGoogle,
        desafio: datos.desafio,
        puerto: datos.puerto,
        dispositivo: datos.dispositivo,
        plataforma: datos.plataforma,
        creadaEn: new Date(ahora),
      };
      await db.insert(solicitudesAcceso).values(solicitud);
      const url = proveedor.urlAutorizacion({
        state,
        nonce: solicitud.nonce,
        codeChallenge: sha256(verificadorGoogle).toString('base64url'),
        redirectUri,
        permisos: datos.permisos ?? false,
      });
      return { solicitudId: solicitud.id, url };
    },

    async volver(consulta: { state?: string; code?: string; error?: string }, ahora = Date.now()): Promise<Vuelta> {
      // El state solo sirve una vez: se quita al leerlo, en la misma sentencia.
      const [solicitud] = consulta.state
        ? await db
            .update(solicitudesAcceso)
            .set({ stateHash: null })
            .where(
              and(
                eq(solicitudesAcceso.stateHash, huellaState(consulta.state)),
                gt(solicitudesAcceso.creadaEn, new Date(ahora - VIDA_SOLICITUD_MS)),
              ),
            )
            .returning()
        : [];
      if (!solicitud) {
        return {
          tipo: 'pagina',
          estado: 400,
          titulo: 'Este inicio de sesión ya no vale',
          texto: 'Ha caducado o ya se usó. Vuelve a AssistantPro y pulsa otra vez «Entrar con Google».',
        };
      }
      const borrar = () => db.delete(solicitudesAcceso).where(eq(solicitudesAcceso.id, solicitud.id));

      if (consulta.error) {
        await borrar();
        return fallo(solicitud, consulta.error === 'access_denied' ? 'cancelado' : 'error_google');
      }
      if (!consulta.code) {
        await borrar();
        return fallo(solicitud, 'error_google');
      }

      try {
        const tokens = await proveedor.canjearCodigo({ code: consulta.code, codeVerifier: solicitud.verificadorGoogle, redirectUri });
        const identidad = await proveedor.verificarIdToken(tokens.idToken, solicitud.nonce);
        const acceso = await resolverAcceso(db, identidad, adminEmail);
        if ('error' in acceso) {
          log?.info({ motivo: acceso.error }, 'Acceso con Google rechazado');
          await borrar();
          return fallo(solicitud, acceso.error);
        }
        await almacen.guardar(acceso.usuario.id, tokens);
        sincronizador?.programar(acceso.usuario.id);

        const codigo = aleatorio();
        await db
          .update(solicitudesAcceso)
          .set({ codigoHash: sha256(codigo).toString('hex'), usuarioId: acceso.usuario.id, resultadoEn: new Date(ahora) })
          .where(eq(solicitudesAcceso.id, solicitud.id));
        log?.info({ usuarioId: acceso.usuario.id }, 'Inicio de sesión con Google');
        return volverA(solicitud, { codigo });
      } catch (error) {
        // Nunca se registran tokens ni códigos: solo el tipo de error.
        log?.warn({ error: error instanceof Error ? error.name : 'desconocido' }, 'Fallo al entrar con Google');
        await borrar().catch(() => undefined);
        return fallo(solicitud, 'error_google');
      }
    },

    async canjear(datos: Canjear, ahora = Date.now()): Promise<SesionIniciada> {
      const invalido = () => new ErrorApi(400, 'codigo_no_valido', 'El inicio de sesión no es válido o ha caducado. Inténtalo de nuevo.');
      // Un solo intento: tanto si sale bien como si no, la solicitud desaparece (en la misma sentencia).
      const [solicitud] = await db
        .delete(solicitudesAcceso)
        .where(and(eq(solicitudesAcceso.id, datos.solicitudId), isNotNull(solicitudesAcceso.codigoHash)))
        .returning();
      if (!solicitud?.codigoHash || !solicitud.usuarioId || !solicitud.resultadoEn) throw invalido();

      const { codigoHash, usuarioId } = solicitud;
      const en = solicitud.resultadoEn.getTime();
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

import { CorreoSchema } from '@asistente/shared';
import { drizzle } from 'drizzle-orm/d1';
import { construirApp, type AppConstruida } from './app';
import { crearCifrador } from './cifrado';
import type { BaseDeDatos } from './db/conexion';
import * as schema from './db/schema';
import { crearProveedorGoogle } from './google/proveedor';
import { registroConsola } from './http/enrutador';
import { trabajoPendiente } from './segundo-plano';

/**
 * El servidor en Cloudflare Workers, con la base de datos en D1. Siempre con Google y solo con
 * invitación: en la nube no existe el modo local (la demo).
 *
 * Los secretos (GOOGLE_CLIENT_SECRET, CLAVE_CIFRADO) se guardan en el panel de Cloudflare, en
 * «Settings → Variables and Secrets» del Worker. Nunca en el repositorio.
 */
export interface Entorno {
  DB: D1Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ADMIN_EMAIL?: string;
  /** Dirección pública del Worker, por ejemplo https://assistantpro.tu-cuenta.workers.dev */
  URL_PUBLICA?: string;
  CLAVE_CIFRADO?: string;
}

interface Contexto {
  waitUntil(promesa: Promise<unknown>): void;
}

/** Comprueba la configuración. Si falta algo, el servidor responde con el motivo (sin secretos). */
export function leerConfigNube(entorno: Entorno) {
  const faltan = (['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ADMIN_EMAIL', 'URL_PUBLICA', 'CLAVE_CIFRADO'] as const).filter(
    (nombre) => !entorno[nombre]?.trim(),
  );
  if (faltan.length > 0) throw new Error(`Faltan variables en Cloudflare: ${faltan.join(', ')}`);
  const correo = CorreoSchema.safeParse(entorno.ADMIN_EMAIL!.trim());
  if (!correo.success) throw new Error('ADMIN_EMAIL no es un correo válido');
  let url: URL;
  try {
    url = new URL(entorno.URL_PUBLICA!.trim());
  } catch {
    throw new Error('URL_PUBLICA no es una dirección válida');
  }
  if (url.protocol !== 'https:') throw new Error('URL_PUBLICA tiene que empezar por https://');
  return {
    google: { clientId: entorno.GOOGLE_CLIENT_ID!.trim(), clientSecret: entorno.GOOGLE_CLIENT_SECRET!.trim() },
    adminEmail: correo.data,
    urlPublica: url.origin,
    host: url.host,
    claveCifrado: entorno.CLAVE_CIFRADO!.trim(),
  };
}

/** Búsquedas de noticias que se hacen en una petición; el resto, el cron. Cada una descarga 1-3 RSS. */
const BUSQUEDAS_POR_PETICION = 1;
/** Búsquedas de noticias que renueva cada vuelta del cron (cada 5 minutos). */
const BUSQUEDAS_POR_VUELTA = 2;

// Una sola app por copia del Worker: se monta en la primera petición y se reutiliza.
// (Al cambiar un secreto, Cloudflare arranca copias nuevas, así que no hace falta comprobarlo.)
let montada: AppConstruida | null = null;

function montar(entorno: Entorno): AppConstruida {
  if (montada) return montada;
  const config = leerConfigNube(entorno);
  const db = drizzle(entorno.DB, { schema }) as unknown as BaseDeDatos;
  const app = construirApp({
    db,
    modo: 'google',
    entradaLocal: false,
    google: {
      proveedor: crearProveedorGoogle(config.google),
      cifrador: crearCifrador(config.claveCifrado),
      adminEmail: config.adminEmail,
      urlPublica: config.urlPublica,
    },
    hostsPermitidos: [config.host],
    noticias: { presupuesto: BUSQUEDAS_POR_PETICION },
    log: registroConsola,
    // Cloudflare pone esta cabecera con la IP real; el cliente no puede falsificarla.
    ipDe: (c) => c.req.header('cf-connecting-ip') ?? 'desconocida',
  });
  montada = app;
  return app;
}

function errorDeConfiguracion(error: unknown): Response {
  registroConsola.error(error, 'Configuración incompleta');
  return Response.json(
    { error: { codigo: 'configuracion', mensaje: (error as Error).message } },
    { status: 503, headers: { 'cache-control': 'no-store' } },
  );
}

export default {
  async fetch(peticion: Request, entorno: Entorno, contexto: Contexto): Promise<Response> {
    let construida: AppConstruida;
    try {
      construida = montar(entorno);
    } catch (error) {
      return errorDeConfiguracion(error);
    }
    await construida.app.ready();
    const respuesta = await construida.app.fetch(peticion, entorno, contexto);
    // Lo que deja lanzado la petición (sincronizar con Google, traducir temas) termina después de responder.
    contexto.waitUntil(Promise.all([construida.sincronizador?.pendiente(), trabajoPendiente()]));
    return respuesta;
  },

  /**
   * Cron (cada 5 minutos): sincroniza Google Calendar de todas las cuentas y renueva unas pocas
   * búsquedas de noticias (las más antiguas). Poco cada vez, por los límites del plan gratuito.
   */
  async scheduled(_evento: unknown, entorno: Entorno, contexto: Contexto): Promise<void> {
    const construida = montar(entorno);
    await construida.app.ready();
    contexto.waitUntil(
      (async () => {
        await construida.sincronizador?.sincronizarTodas();
        await construida.renovarNoticias(BUSQUEDAS_POR_VUELTA);
      })().catch((error: unknown) => registroConsola.error(error, 'Error en el cron')),
    );
  },
};

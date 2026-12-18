import { timingSafeEqual } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

/**
 * Todo lo que el servidor habla con Google. Las direcciones son fijas (nada viene del usuario),
 * cada llamada tiene un tiempo máximo y los tokens nunca se escriben en el registro.
 */

export const ALCANCE_CALENDARIO = 'https://www.googleapis.com/auth/calendar.events';
/** Ver la lista de tus calendarios: para encontrar tus calendarios de festivos. */
export const ALCANCE_LISTA_CALENDARIOS = 'https://www.googleapis.com/auth/calendar.calendarlist.readonly';
export const ALCANCES = ['openid', 'email', 'profile', ALCANCE_CALENDARIO, ALCANCE_LISTA_CALENDARIOS] as const;

const URL_AUTORIZACION = 'https://accounts.google.com/o/oauth2/v2/auth';
const URL_TOKEN = 'https://oauth2.googleapis.com/token';
const URL_REVOCAR = 'https://oauth2.googleapis.com/revoke';
const URL_CLAVES = 'https://www.googleapis.com/oauth2/v3/certs';
const URL_CALENDARIO = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const URL_CALENDARIOS = 'https://www.googleapis.com/calendar/v3/calendars';
const URL_LISTA_CALENDARIOS = 'https://www.googleapis.com/calendar/v3/users/me/calendarList';

/**
 * Los calendarios de festivos de Google tienen siempre esta forma
 * (p. ej. es.spain#holiday@group.v.calendar.google.com). Solo se leen calendarios así.
 */
export const ID_CALENDARIO_FESTIVOS = /^[a-z]{2,3}(?:[-_][a-z]{2,4})?\.[a-z0-9_.-]{1,80}#holiday@group\.v\.calendar\.google\.com$/i;
const EMISORES = ['https://accounts.google.com', 'accounts.google.com'];
const ESPERA_MS = 10_000;

export interface IdentidadGoogle {
  sub: string;
  email: string;
  emailVerificado: boolean;
  nombre: string | null;
  foto: string | null;
}

export interface TokensGoogle {
  accessToken: string;
  /** Momento (ms) en que caduca el token de acceso. */
  expiraEn: number;
  /** Solo llega cuando el usuario da su consentimiento. */
  refreshToken: string | null;
  alcances: string[];
  idToken: string;
}

export interface FechaGoogle {
  date?: string;
  dateTime?: string;
  timeZone?: string;
}

export interface EventoGoogle {
  id: string;
  status?: 'confirmed' | 'tentative' | 'cancelled';
  etag?: string;
  summary?: string;
  description?: string;
  location?: string;
  /** Color del evento ("1"–"11"). Sin él, el evento lleva el color del calendario. */
  colorId?: string;
  start?: FechaGoogle;
  end?: FechaGoogle;
  updated?: string;
}

export interface EventoGoogleEntrada {
  summary: string;
  description?: string | null;
  location?: string | null;
  colorId?: string;
  start: FechaGoogle;
  end: FechaGoogle;
}

/** Un calendario de tu lista de Google Calendar. */
export interface CalendarioGoogle {
  id: string;
  summary?: string;
  /** El nombre que le has puesto tú, si lo cambiaste. */
  summaryOverride?: string;
  deleted?: boolean;
}

export interface PaginaEventos {
  items: EventoGoogle[];
  nextPageToken?: string;
  nextSyncToken?: string;
}

/**
 * Error de una llamada a Google, con su código HTTP, el de OAuth o el estado de la API (p. ej.
 * invalid_grant, PERMISSION_DENIED) y, si Google lo da, el motivo concreto (p. ej. SERVICE_DISABLED).
 */
export class ErrorGoogle extends Error {
  constructor(
    message: string,
    readonly estado: number,
    readonly codigo?: string,
    readonly motivo?: string,
  ) {
    super(message);
    this.name = 'ErrorGoogle';
  }
}

export interface ProveedorGoogle {
  /** Número del proyecto de Google Cloud del ID de cliente (el prefijo "123456789-…"). */
  readonly proyecto: string | null;
  /** Con permisos, Google vuelve a enseñar la pantalla de permisos (y entrega un token de refresco nuevo). */
  urlAutorizacion(datos: { state: string; nonce: string; codeChallenge: string; redirectUri: string; permisos?: boolean }): string;
  canjearCodigo(datos: { code: string; codeVerifier: string; redirectUri: string }): Promise<TokensGoogle>;
  verificarIdToken(idToken: string, nonce: string): Promise<IdentidadGoogle>;
  refrescar(refreshToken: string): Promise<{ accessToken: string; expiraEn: number }>;
  revocar(token: string): Promise<void>;
  listarEventos(accessToken: string, consulta: { syncToken?: string; timeMin?: string; pageToken?: string }): Promise<PaginaEventos>;
  /** Tu lista de calendarios (necesita ALCANCE_LISTA_CALENDARIOS). */
  listarCalendarios(accessToken: string): Promise<CalendarioGoogle[]>;
  /** Eventos de un calendario de festivos entre dos instantes. Solo acepta ids de calendarios de festivos. */
  listarFestivos(accessToken: string, calendarioId: string, consulta: { timeMin: string; timeMax: string }): Promise<EventoGoogle[]>;
  crearEvento(accessToken: string, evento: EventoGoogleEntrada): Promise<EventoGoogle>;
  actualizarEvento(accessToken: string, id: string, evento: EventoGoogleEntrada): Promise<EventoGoogle>;
  borrarEvento(accessToken: string, id: string): Promise<void>;
}

interface OpcionesProveedor {
  clientId: string;
  clientSecret: string;
  /** Para las pruebas: sustituir las llamadas de red y las claves públicas de Google. */
  fetch?: typeof fetch;
  claves?: JWTVerifyGetKey;
}

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export function crearProveedorGoogle({ clientId, clientSecret, fetch: hacerFetch = fetch, claves }: OpcionesProveedor): ProveedorGoogle {
  // Las claves públicas de Google se descargan una vez y se guardan; jose las renueva cuando cambian.
  const clavesGoogle = claves ?? createRemoteJWKSet(new URL(URL_CLAVES));
  const proyecto = /^(\d{1,20})-/.exec(clientId)?.[1] ?? null;

  async function llamar(url: string, init: RequestInit): Promise<Response> {
    let respuesta: Response;
    try {
      respuesta = await hacerFetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(ESPERA_MS) });
    } catch {
      throw new ErrorGoogle('No se pudo conectar con Google', 0);
    }
    if (!respuesta.ok) {
      // Solo se guardan los códigos de error de Google; nunca el cuerpo ni el mensaje (podrían llevar datos).
      let codigo: string | undefined;
      let motivo: string | undefined;
      try {
        const cuerpo = (await respuesta.json()) as {
          error?: string | { status?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] };
        };
        if (typeof cuerpo.error === 'string') {
          codigo = cuerpo.error;
        } else if (cuerpo.error) {
          codigo = cuerpo.error.status;
          motivo = cuerpo.error.details?.find((detalle) => detalle.reason)?.reason ?? cuerpo.error.errors?.[0]?.reason;
        }
      } catch {
        // Cuerpo vacío o no JSON.
      }
      const comoCodigo = (texto: string | undefined) => (texto && /^[A-Za-z_]{1,64}$/.test(texto) ? texto : undefined);
      codigo = comoCodigo(codigo);
      motivo = comoCodigo(motivo);
      throw new ErrorGoogle(
        `Google respondió ${respuesta.status}${codigo ? ` (${codigo})` : ''}`,
        respuesta.status,
        codigo,
        motivo,
      );
    }
    return respuesta;
  }

  const formulario = (datos: Record<string, string>) => ({
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(datos).toString(),
  });

  const conToken = (accessToken: string, init: RequestInit = {}): RequestInit => ({
    ...init,
    headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${accessToken}` },
  });

  const conCuerpo = (evento: EventoGoogleEntrada): RequestInit => ({
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(evento),
  });

  return {
    proyecto,
    urlAutorizacion({ state, nonce, codeChallenge, redirectUri, permisos = false }) {
      const parametros = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: ALCANCES.join(' '),
        // offline: Google entrega el token de refresco para sincronizar el calendario la primera vez
        // que das permiso. Después ya no hace falta enseñar los permisos cada vez que entras (el
        // servidor conserva el token); solo para volver a conectar el calendario.
        access_type: 'offline',
        prompt: permisos ? 'consent select_account' : 'select_account',
        include_granted_scopes: 'true',
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });
      return `${URL_AUTORIZACION}?${parametros.toString()}`;
    },

    async canjearCodigo({ code, codeVerifier, redirectUri }) {
      const respuesta = await llamar(
        URL_TOKEN,
        formulario({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: codeVerifier,
        }),
      );
      const datos = (await respuesta.json()) as {
        access_token?: string;
        expires_in?: number;
        refresh_token?: string;
        scope?: string;
        id_token?: string;
      };
      if (!datos.access_token || !datos.id_token) throw new ErrorGoogle('Respuesta de Google incompleta', 502);
      return {
        accessToken: datos.access_token,
        expiraEn: Date.now() + (datos.expires_in ?? 3600) * 1000,
        refreshToken: datos.refresh_token ?? null,
        alcances: (datos.scope ?? '').split(' ').filter(Boolean),
        idToken: datos.id_token,
      };
    },

    async verificarIdToken(idToken, nonce) {
      // Firma comprobada con las claves públicas de Google, algoritmo fijo, emisor, destinatario y caducidad.
      const { payload } = await jwtVerify(idToken, clavesGoogle, {
        issuer: EMISORES,
        audience: clientId,
        algorithms: ['RS256'],
        clockTolerance: 60,
      });
      if (typeof payload.nonce !== 'string' || !iguales(payload.nonce, nonce)) {
        throw new ErrorGoogle('El token de Google no corresponde a este inicio de sesión', 400, 'nonce');
      }
      if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
        throw new ErrorGoogle('Al token de Google le faltan datos', 400);
      }
      return {
        sub: payload.sub,
        email: payload.email.trim().toLowerCase(),
        emailVerificado: payload.email_verified === true,
        nombre: typeof payload.name === 'string' ? payload.name.slice(0, 120) : null,
        foto: typeof payload.picture === 'string' && payload.picture.startsWith('https://') ? payload.picture : null,
      };
    },

    async refrescar(refreshToken) {
      const respuesta = await llamar(
        URL_TOKEN,
        formulario({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
      );
      const datos = (await respuesta.json()) as { access_token?: string; expires_in?: number };
      if (!datos.access_token) throw new ErrorGoogle('Respuesta de Google incompleta', 502);
      return { accessToken: datos.access_token, expiraEn: Date.now() + (datos.expires_in ?? 3600) * 1000 };
    },

    async revocar(token) {
      await llamar(URL_REVOCAR, formulario({ token }));
    },

    async listarEventos(accessToken, { syncToken, timeMin, pageToken }) {
      const parametros = new URLSearchParams({ singleEvents: 'true', maxResults: '250' });
      if (syncToken) parametros.set('syncToken', syncToken);
      else if (timeMin) parametros.set('timeMin', timeMin);
      if (pageToken) parametros.set('pageToken', pageToken);
      const respuesta = await llamar(`${URL_CALENDARIO}?${parametros.toString()}`, conToken(accessToken));
      return (await respuesta.json()) as PaginaEventos;
    },

    async listarCalendarios(accessToken) {
      const parametros = new URLSearchParams({ maxResults: '250', minAccessRole: 'reader' });
      const respuesta = await llamar(`${URL_LISTA_CALENDARIOS}?${parametros.toString()}`, conToken(accessToken));
      const datos = (await respuesta.json()) as { items?: CalendarioGoogle[] };
      return datos.items ?? [];
    },

    async listarFestivos(accessToken, calendarioId, { timeMin, timeMax }) {
      // El id viene de Google: solo se usa si es un calendario de festivos, y siempre codificado.
      if (!ID_CALENDARIO_FESTIVOS.test(calendarioId)) throw new ErrorGoogle('No es un calendario de festivos', 400);
      const eventos: EventoGoogle[] = [];
      let pageToken: string | undefined;
      for (let pagina = 0; pagina < 4; pagina++) {
        const parametros = new URLSearchParams({ singleEvents: 'true', maxResults: '250', timeMin, timeMax });
        if (pageToken) parametros.set('pageToken', pageToken);
        const respuesta = await llamar(
          `${URL_CALENDARIOS}/${encodeURIComponent(calendarioId)}/events?${parametros.toString()}`,
          conToken(accessToken),
        );
        const datos = (await respuesta.json()) as PaginaEventos;
        eventos.push(...(datos.items ?? []));
        pageToken = datos.nextPageToken;
        if (!pageToken) break;
      }
      return eventos;
    },

    async crearEvento(accessToken, evento) {
      const respuesta = await llamar(URL_CALENDARIO, conToken(accessToken, { method: 'POST', ...conCuerpo(evento) }));
      return (await respuesta.json()) as EventoGoogle;
    },

    async actualizarEvento(accessToken, id, evento) {
      const respuesta = await llamar(
        `${URL_CALENDARIO}/${encodeURIComponent(id)}`,
        conToken(accessToken, { method: 'PATCH', ...conCuerpo(evento) }),
      );
      return (await respuesta.json()) as EventoGoogle;
    },

    async borrarEvento(accessToken, id) {
      await llamar(`${URL_CALENDARIO}/${encodeURIComponent(id)}`, conToken(accessToken, { method: 'DELETE' }));
    },
  };
}

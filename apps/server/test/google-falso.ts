import { createHash, randomBytes } from 'node:crypto';
import {
  ALCANCES,
  ErrorGoogle,
  type EventoGoogle,
  type EventoGoogleEntrada,
  type IdentidadGoogle,
  type ProveedorGoogle,
} from '../src/google/proveedor';

/**
 * Google de mentira para las pruebas: hace de pantalla de inicio de sesión (comprueba PKCE y
 * nonce como el de verdad) y de calendario, con tokens de sincronización y errores 410.
 */
export function crearGoogleFalso() {
  const peticiones = new Map<string, { nonce: string; desafio: string }>(); // por state
  const codigos = new Map<string, { identidad: IdentidadGoogle; state: string; alcances: string[] }>();
  const idTokens = new Map<string, { identidad: IdentidadGoogle; nonce: string }>();
  const revocados = new Set<string>();
  const llamadas: string[] = [];

  // Calendario: cada cambio sube la versión; el token de sincronización es la versión vista.
  let version = 0;
  let siguienteId = 1;
  const eventos = new Map<string, EventoGoogle & { version: number }>();
  let syncTokenCaducado = false;
  let falloSiguiente: ErrorGoogle | null = null;

  // Otros calendarios de la lista del usuario (p. ej. los de festivos), con sus eventos.
  const otrosCalendarios = new Map<string, { nombre: string; eventos: EventoGoogle[] }>();
  let falloFestivos: ErrorGoogle | null = null;

  const guardar = (evento: EventoGoogle) => {
    version += 1;
    const conVersion = { ...evento, etag: `"e${version}"`, version };
    eventos.set(evento.id, conVersion);
    return conVersion;
  };
  const deEntrada = (id: string, entrada: EventoGoogleEntrada): EventoGoogle => ({
    id,
    status: 'confirmed',
    summary: entrada.summary,
    description: entrada.description ?? undefined,
    location: entrada.location ?? undefined,
    colorId: entrada.colorId,
    start: entrada.start,
    end: entrada.end,
  });
  const sinVersion = ({ version: _v, ...evento }: EventoGoogle & { version: number }): EventoGoogle => evento;

  const proveedor: ProveedorGoogle = {
    proyecto: '123456789',
    urlAutorizacion({ state, nonce, codeChallenge, redirectUri, permisos }) {
      peticiones.set(state, { nonce, desafio: codeChallenge });
      return `https://accounts.google.test/auth?${new URLSearchParams({ state, redirect_uri: redirectUri, permisos: String(!!permisos) }).toString()}`;
    },

    async canjearCodigo({ code, codeVerifier }) {
      llamadas.push('token');
      const datos = codigos.get(code);
      if (!datos) throw new ErrorGoogle('Código no válido', 400, 'invalid_grant');
      codigos.delete(code);
      const peticion = peticiones.get(datos.state)!;
      if (createHash('sha256').update(codeVerifier).digest('base64url') !== peticion.desafio) {
        throw new ErrorGoogle('PKCE no válido', 400, 'invalid_grant');
      }
      const idToken = `id-${randomBytes(8).toString('hex')}`;
      idTokens.set(idToken, { identidad: datos.identidad, nonce: peticion.nonce });
      return {
        accessToken: `acceso-${datos.identidad.sub}`,
        expiraEn: Date.now() + 3_600_000,
        refreshToken: `refresco-${datos.identidad.sub}`,
        alcances: datos.alcances,
        idToken,
      };
    },

    async verificarIdToken(idToken, nonce) {
      const datos = idTokens.get(idToken);
      if (!datos || datos.nonce !== nonce) throw new ErrorGoogle('id_token no válido', 400);
      return datos.identidad;
    },

    async refrescar(refreshToken) {
      llamadas.push('refrescar');
      if (revocados.has(refreshToken)) throw new ErrorGoogle('Token revocado', 400, 'invalid_grant');
      return { accessToken: `acceso-renovado`, expiraEn: Date.now() + 3_600_000 };
    },

    async revocar(token) {
      llamadas.push('revocar');
      revocados.add(token);
    },

    async listarEventos(_token, { syncToken }) {
      llamadas.push(syncToken ? 'listar-incremental' : 'listar-completo');
      if (falloSiguiente) {
        const fallo = falloSiguiente;
        falloSiguiente = null;
        throw fallo;
      }
      if (syncToken && syncTokenCaducado) {
        syncTokenCaducado = false;
        throw new ErrorGoogle('Sync token caducado', 410);
      }
      const desde = syncToken ? Number(syncToken.slice(1)) : -1;
      const items = [...eventos.values()]
        .filter((evento) => (syncToken ? evento.version > desde : evento.status !== 'cancelled'))
        .map(sinVersion);
      return { items, nextSyncToken: `v${version}` };
    },

    async listarCalendarios() {
      llamadas.push('listar-calendarios');
      if (falloFestivos) {
        const fallo = falloFestivos;
        falloFestivos = null;
        throw fallo;
      }
      return [
        { id: 'persona@ejemplo.com', summary: 'Mi calendario' },
        ...[...otrosCalendarios].map(([id, { nombre }]) => ({ id, summary: nombre })),
      ];
    },

    async listarFestivos(_token, calendarioId, { timeMin, timeMax }) {
      llamadas.push(`listar-festivos:${calendarioId}`);
      const calendario = otrosCalendarios.get(calendarioId);
      if (!calendario) throw new ErrorGoogle('No existe', 404);
      const dentro = (evento: EventoGoogle) => {
        const inicio = evento.start?.date ?? evento.start?.dateTime ?? '';
        return inicio >= timeMin.slice(0, 10) && inicio <= timeMax.slice(0, 10);
      };
      return calendario.eventos.filter(dentro);
    },

    async crearEvento(_token, entrada) {
      llamadas.push('crear');
      return sinVersion(guardar(deEntrada(`g${siguienteId++}`, entrada)));
    },

    async actualizarEvento(_token, id, entrada) {
      llamadas.push('actualizar');
      const actual = eventos.get(id);
      if (!actual || actual.status === 'cancelled') throw new ErrorGoogle('No existe', 404);
      return sinVersion(guardar(deEntrada(id, entrada)));
    },

    async borrarEvento(_token, id) {
      llamadas.push('borrar');
      const actual = eventos.get(id);
      if (!actual || actual.status === 'cancelled') throw new ErrorGoogle('No existe', 410);
      guardar({ ...actual, status: 'cancelled' });
    },
  };

  return {
    proveedor,
    llamadas,
    /** Simula que la persona entra en Google desde la URL que dio el servidor. Devuelve el código. */
    autorizar(url: string, identidad: IdentidadGoogle, alcances: string[] = [...ALCANCES]) {
      const state = new URL(url).searchParams.get('state')!;
      const code = `codigo-${randomBytes(8).toString('hex')}`;
      codigos.set(code, { identidad, state, alcances });
      return { state, code };
    },
    /** Eventos del calendario "en Google" (sin los borrados). */
    eventos: () => [...eventos.values()].filter((evento) => evento.status !== 'cancelled').map(sinVersion),
    /** Crea o cambia un evento directamente en Google (como si lo hicieras en el móvil). */
    ponerEvento: (evento: EventoGoogle) => sinVersion(guardar({ status: 'confirmed', ...evento })),
    cancelarEvento: (id: string) => guardar({ ...eventos.get(id)!, status: 'cancelled' }),
    caducarSyncToken: () => {
      syncTokenCaducado = true;
    },
    /** La próxima lectura del calendario falla como lo haría Google (p. ej. 403 con SERVICE_DISABLED). */
    fallarConMotivo: (motivo: string, estado = 403) => {
      falloSiguiente = new ErrorGoogle(`Google respondió ${estado} (PERMISSION_DENIED)`, estado, 'PERMISSION_DENIED', motivo);
    },
    revocarTodo: (refreshToken: string) => revocados.add(refreshToken),
    /** Añade (o cambia) un calendario a la lista del usuario en Google, con sus eventos. */
    ponerCalendario: (id: string, nombre: string, eventosDelCalendario: EventoGoogle[]) => {
      otrosCalendarios.set(id, { nombre, eventos: eventosDelCalendario });
    },
    quitarCalendario: (id: string) => otrosCalendarios.delete(id),
    /** La próxima lectura de la lista de calendarios falla como lo haría Google. */
    fallarFestivosConMotivo: (motivo: string, estado = 403) => {
      falloFestivos = new ErrorGoogle(`Google respondió ${estado} (PERMISSION_DENIED)`, estado, 'PERMISSION_DENIED', motivo);
    },
  };
}

export type GoogleFalso = ReturnType<typeof crearGoogleFalso>;

export const identidad = (email: string, sub = `sub-${email}`, extra: Partial<IdentidadGoogle> = {}): IdentidadGoogle => ({
  sub,
  email,
  emailVerificado: true,
  nombre: email.split('@')[0]!,
  foto: null,
  ...extra,
});

import { and, eq, gte, isNotNull, sql } from 'drizzle-orm';
import { fechaLocal, instanteLocal, sumarDias, type EstadoCalendarioGoogle } from '@asistente/shared';
import type { Registro } from '../http/enrutador';
import { registrarCambio } from '../cambios/registro';
import type { Cifrador } from '../cifrado';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { citas, cuentasGoogle, usuarios } from '../db/schema';
import { borrarFestivos, calendariosDeFestivos, festivoDesdeGoogle, MAX_FESTIVOS, reemplazarFestivos } from '../festivos/servicio';
import { colorDesdeGoogle, colorIdDeCita } from './colores';
import { tablaSincronizada, type Contexto } from '../sincronizado';
import {
  ALCANCE_CALENDARIO,
  ALCANCE_LISTA_CALENDARIOS,
  ErrorGoogle,
  ID_CALENDARIO_FESTIVOS,
  type EventoGoogle,
  type EventoGoogleEntrada,
  type ProveedorGoogle,
  type TokensGoogle,
} from './proveedor';
import { transaccion } from '../db/conexion';

const tablaCitas = tablaSincronizada(citas, 'citas', 'El evento');

/** Se traen los eventos desde hace 60 días; los anteriores no se importan. */
const DIAS_ATRAS = 60;
const DIAS_ADELANTE = 400;
const MAX_PAGINAS = 20;
const MAX_ENVIOS = 100;
const LARGO_TITULO = 200;
const LARGO_TEXTO = 5000;
/** Los festivos casi nunca cambian: se traen cada 12 horas (o al pulsar Sincronizar). */
const CADA_FESTIVOS_MS = 12 * 3_600_000;
/** Si traerlos falla, no se vuelve a intentar hasta pasada una hora. */
const REINTENTO_FESTIVOS_MS = 3_600_000;
/** Como mucho, tantos calendarios de festivos por usuario. */
const MAX_CALENDARIOS_FESTIVOS = 10;

/** Motivos de Google que piden volver a dar el permiso del calendario. */
const MOTIVOS_SIN_PERMISO = new Set(['ACCESS_TOKEN_SCOPE_INSUFFICIENT', 'insufficientPermissions']);

const MOTIVOS_API_DESHABILITADA = new Set(['SERVICE_DISABLED', 'accessNotConfigured']);

/** Página de la API de Google Calendar en el proyecto del ID de cliente (donde hay que habilitarla). */
export function urlApiCalendario(proyecto: string | null): string {
  const base = 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com';
  return proyecto && /^\d{1,20}$/.test(proyecto) ? `${base}?project=${proyecto}` : base;
}

/** Lo que se le dice al usuario cuando falla la sincronización: qué pasa y qué hacer. */
export function mensajeDeErrorGoogle(error: unknown, proyecto: string | null = null): string {
  if (!(error instanceof ErrorGoogle)) return 'Error al sincronizar con Google Calendar. Se reintentará en unos minutos.';
  const motivo = error.motivo ?? '';
  if (MOTIVOS_API_DESHABILITADA.has(motivo)) {
    const enProyecto = proyecto ? ` (número ${proyecto}, el de tu ID de cliente)` : '';
    return `La API de Google Calendar no está habilitada en tu proyecto de Google Cloud${enProyecto}. Habilítala en ese proyecto, espera un par de minutos y vuelve a sincronizar.`;
  }
  if (MOTIVOS_SIN_PERMISO.has(motivo)) {
    return 'Google no ha dado permiso para tu calendario. Vuelve a conectar Google Calendar y marca el acceso al calendario.';
  }
  if (error.estado === 429 || /rateLimitExceeded|RATE_LIMIT_EXCEEDED|quotaExceeded/.test(motivo)) {
    return 'Google ha limitado las peticiones por un rato. Se reintentará en unos minutos.';
  }
  if (error.estado === 0) return 'No se pudo conectar con Google. Comprueba la conexión a internet.';
  if (error.estado >= 500) return 'Google Calendar no responde ahora mismo. Se reintentará en unos minutos.';
  return `${error.message}. Se reintentará en unos minutos.`;
}

/** ¿El usuario tiene Google Calendar conectado y con permiso? Se consulta al guardar un evento. */
export async function calendarioConectado(db: BaseDeDatos | Transaccion, usuarioId: string): Promise<boolean> {
  const [fila] = await db
    .select({ alcances: cuentasGoogle.alcances })
    .from(cuentasGoogle)
    .innerJoin(usuarios, eq(usuarios.id, cuentasGoogle.usuarioId))
    .where(
      and(
        eq(cuentasGoogle.usuarioId, usuarioId),
        isNotNull(cuentasGoogle.refreshTokenCifrado),
        eq(cuentasGoogle.necesitaReconectar, false),
        // Quien ya no tiene acceso no se sincroniza.
        eq(usuarios.activo, true),
      ),
    );
  return !!fila && fila.alcances.split(' ').includes(ALCANCE_CALENDARIO);
}

class SinConexionGoogle extends Error {}

/**
 * Tokens de Google de cada usuario. El de refresco se guarda cifrado; el de acceso (una hora)
 * solo vive en memoria.
 */
export function crearAlmacenGoogle({ db, proveedor, cifrador }: { db: BaseDeDatos; proveedor: ProveedorGoogle; cifrador: Cifrador }) {
  const accesos = new Map<string, { token: string; expira: number }>();

  return {
    async guardar(usuarioId: string, tokens: TokensGoogle): Promise<void> {
      accesos.set(usuarioId, { token: tokens.accessToken, expira: tokens.expiraEn });
      const valores = {
        alcances: tokens.alcances.join(' '),
        necesitaReconectar: false,
        ultimoError: null,
        ultimoErrorMotivo: null,
        ...(tokens.refreshToken && { refreshTokenCifrado: cifrador.cifrar(tokens.refreshToken) }),
      };
      await db
        .insert(cuentasGoogle)
        .values({ usuarioId, ...valores })
        .onConflictDoUpdate({ target: cuentasGoogle.usuarioId, set: valores });
    },

    async tokenDeAcceso(usuarioId: string): Promise<string> {
      const guardado = accesos.get(usuarioId);
      if (guardado && guardado.expira - 60_000 > Date.now()) return guardado.token;
      const [cuenta] = await db.select().from(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, usuarioId));
      if (!cuenta?.refreshTokenCifrado || cuenta.necesitaReconectar) throw new SinConexionGoogle();
      try {
        const nuevo = await proveedor.refrescar(cifrador.descifrar(cuenta.refreshTokenCifrado));
        accesos.set(usuarioId, { token: nuevo.accessToken, expira: nuevo.expiraEn });
        return nuevo.accessToken;
      } catch (error) {
        if (error instanceof ErrorGoogle && error.codigo === 'invalid_grant') {
          // El usuario retiró el permiso o el token caducó: hay que volver a entrar con Google.
          await db
            .update(cuentasGoogle)
            .set({
              necesitaReconectar: true,
              ultimoError: 'Google ha retirado el permiso. Vuelve a entrar con Google.',
              ultimoErrorMotivo: 'invalid_grant',
              ultimoIntento: new Date(),
            })
            .where(eq(cuentasGoogle.usuarioId, usuarioId));
          throw new SinConexionGoogle();
        }
        throw error;
      }
    },

    async estado(usuarioId: string): Promise<EstadoCalendarioGoogle> {
      const [cuenta] = await db.select().from(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, usuarioId));
      const conPermiso = !!cuenta?.refreshTokenCifrado && cuenta.alcances.split(' ').includes(ALCANCE_CALENDARIO);
      const apiDeshabilitada = !!cuenta?.ultimoError && MOTIVOS_API_DESHABILITADA.has(cuenta.ultimoErrorMotivo ?? '');
      return {
        conectado: conPermiso && !cuenta!.necesitaReconectar,
        necesitaReconectar: !!cuenta && (cuenta.necesitaReconectar || !conPermiso),
        ultimaSincronizacion: cuenta?.ultimaSincronizacion?.toISOString() ?? null,
        ultimoIntento: cuenta?.ultimoIntento?.toISOString() ?? null,
        ultimoError: cuenta?.ultimoError ?? null,
        ayuda: apiDeshabilitada
          ? { texto: 'Abrir la API de Calendar en Google Cloud', url: urlApiCalendario(proveedor.proyecto) }
          : null,
        festivos: {
          permiso: !!cuenta?.refreshTokenCifrado && cuenta.alcances.split(' ').includes(ALCANCE_LISTA_CALENDARIOS),
          calendarios: cuenta ? await calendariosDeFestivos(db, usuarioId) : [],
          actualizadoEn: cuenta?.festivosActualizadosEn?.toISOString() ?? null,
        },
      };
    },

    /** Olvida el token de acceso guardado en memoria (se pedirá otro con el de refresco). */
    olvidar(usuarioId: string): void {
      accesos.delete(usuarioId);
    },

    /** Retira el permiso en Google y olvida los tokens. Los eventos ya traídos se quedan; los festivos se quitan. */
    async desconectar(usuarioId: string): Promise<void> {
      const [cuenta] = await db.select().from(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, usuarioId));
      accesos.delete(usuarioId);
      if (cuenta?.refreshTokenCifrado) {
        try {
          await proveedor.revocar(cifrador.descifrar(cuenta.refreshTokenCifrado));
        } catch {
          // Si Google ya no lo reconoce, no hay nada que revocar.
        }
      }
      await db.delete(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, usuarioId));
      await db.update(citas).set({ googlePendiente: false }).where(eq(citas.usuarioId, usuarioId));
      await borrarFestivos(db, usuarioId);
    },
  };
}

export type AlmacenGoogle = ReturnType<typeof crearAlmacenGoogle>;

// --- Conversión entre eventos de Google y eventos de la app ---

function recortar(texto: string | undefined | null, largo: number): string | null {
  const limpio = texto?.trim();
  return limpio ? limpio.slice(0, largo) : null;
}

/** Evento de Google → campos de la cita. Devuelve null si no se puede interpretar. */
export function desdeGoogle(evento: EventoGoogle) {
  const { start, end } = evento;
  let inicio: Date;
  let fin: Date;
  let todoElDia = false;
  if (start?.date && /^\d{4}-\d{2}-\d{2}$/.test(start.date)) {
    todoElDia = true;
    inicio = instanteLocal(start.date, '00:00');
    const finDia = end?.date && /^\d{4}-\d{2}-\d{2}$/.test(end.date) ? end.date : sumarDias(start.date, 1);
    // En Google el último día es exclusivo; en la app el evento termina a las 23:59 del día anterior.
    fin = new Date(instanteLocal(finDia, '00:00').getTime() - 60_000);
  } else if (start?.dateTime) {
    inicio = new Date(start.dateTime);
    fin = end?.dateTime ? new Date(end.dateTime) : new Date(inicio.getTime() + 3_600_000);
  } else {
    return null;
  }
  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) return null;
  if (fin < inicio) fin = inicio;
  return {
    titulo: recortar(evento.summary, LARGO_TITULO) ?? '(Sin título)',
    descripcion: recortar(evento.description, LARGO_TEXTO),
    lugar: recortar(evento.location, LARGO_TITULO),
    inicio,
    fin,
    todoElDia,
  };
}

/** Cita de la app → cuerpo del evento de Google. */
export function haciaGoogle(cita: typeof citas.$inferSelect): EventoGoogleEntrada {
  const base = {
    summary: cita.titulo,
    description: cita.descripcion ?? null,
    location: cita.lugar ?? null,
    colorId: colorIdDeCita(cita),
  };
  if (cita.todoElDia) {
    return {
      ...base,
      start: { date: fechaLocal(cita.inicio) },
      end: { date: sumarDias(fechaLocal(cita.fin), 1) },
    };
  }
  return { ...base, start: { dateTime: cita.inicio.toISOString() }, end: { dateTime: cita.fin.toISOString() } };
}

// --- Sincronización ---

export interface Sincronizador {
  /** Con `festivos`, vuelve a traer también los festivos aunque se trajeran hace poco. */
  sincronizar(usuarioId: string, opciones?: { festivos?: boolean }): Promise<void>;
  /** Sincroniza en unos segundos (agrupa varios cambios seguidos). */
  programar(usuarioId: string): void;
  /** Sincroniza todas las cuentas conectadas (cada pocos minutos: en Node con un temporizador, en la nube con el cron). */
  sincronizarTodas(): Promise<void>;
  /** Se resuelve cuando terminan las sincronizaciones programadas o en curso (en Workers, para `waitUntil`). */
  pendiente(): Promise<void>;
  iniciar(intervaloMs?: number): void;
  detener(): void;
}

export function crearSincronizador({
  db,
  proveedor,
  almacen,
  log,
}: {
  db: BaseDeDatos;
  proveedor: ProveedorGoogle;
  almacen: AlmacenGoogle;
  log?: Registro;
}): Sincronizador {
  const enCurso = new Map<string, Promise<void>>();
  /** Último intento de traer los festivos de cada usuario (para no insistir si Google falla). */
  const intentosFestivos = new Map<string, number>();
  const programados = new Map<string, ReturnType<typeof setTimeout>>();
  let periodico: ReturnType<typeof setInterval> | null = null;

  async function enviarPendientes(usuarioId: string, token: string) {
    const contexto: Contexto = { usuarioId, dispositivoId: null };
    const pendientes = await db
      .select()
      .from(citas)
      .where(and(eq(citas.usuarioId, usuarioId), eq(citas.googlePendiente, true)))
      .limit(MAX_ENVIOS);

    for (const cita of pendientes) {
      let googleEventoId = cita.googleEventoId;
      let googleEtag = cita.googleEtag;
      if (cita.borrado) {
        if (cita.googleEventoId) {
          try {
            await proveedor.borrarEvento(token, cita.googleEventoId);
          } catch (error) {
            if (!(error instanceof ErrorGoogle && (error.estado === 404 || error.estado === 410))) throw error;
          }
        }
      } else if (cita.googleEventoId) {
        try {
          googleEtag = (await proveedor.actualizarEvento(token, cita.googleEventoId, haciaGoogle(cita))).etag ?? null;
        } catch (error) {
          if (!(error instanceof ErrorGoogle && (error.estado === 404 || error.estado === 410))) throw error;
          // Lo borraron en Google, pero aquí se acaba de cambiar: se vuelve a crear.
          const creado = await proveedor.crearEvento(token, haciaGoogle(cita));
          googleEventoId = creado.id;
          googleEtag = creado.etag ?? null;
        }
      } else {
        const creado = await proveedor.crearEvento(token, haciaGoogle(cita));
        googleEventoId = creado.id;
        googleEtag = creado.etag ?? null;
      }
      // Solo se da por enviado si nadie lo ha vuelto a cambiar mientras tanto (misma versión).
      await transaccion(db, async (tx) => {
        const idNuevo = googleEventoId !== cita.googleEventoId;
        const [fila] = await tx
          .update(citas)
          .set({
            googlePendiente: false,
            googleEventoId,
            googleEtag,
            // El id de Google forma parte del evento que ven los demás equipos: si cambia, sube la versión.
            ...(idNuevo && { version: sql`${citas.version} + 1`, modificadoEn: new Date() }),
          })
          .where(and(eq(citas.id, cita.id), eq(citas.usuarioId, usuarioId), eq(citas.version, cita.version)))
          .returning({ id: citas.id, version: citas.version });
        if (fila && idNuevo) {
          await registrarCambio(tx, contexto, { tabla: 'citas', registroId: fila.id, version: fila.version, operacion: 'actualizar' });
        }
      });
    }
  }

  async function aplicarEvento(usuarioId: string, evento: EventoGoogle, vistos: Set<string>) {
    const contexto: Contexto = { usuarioId, dispositivoId: null };
    const [local] = await db
      .select()
      .from(citas)
      .where(and(eq(citas.usuarioId, usuarioId), eq(citas.googleEventoId, evento.id)));

    if (evento.status === 'cancelled') {
      if (local && !local.borrado && !local.googlePendiente) {
        await transaccion(db, (tx) => tablaCitas.borrar(tx, local.id, undefined, contexto));
      }
      return;
    }
    vistos.add(evento.id);
    const datos = desdeGoogle(evento);
    if (!datos) return;

    if (!local) {
      const limiteAtras = new Date(Date.now() - DIAS_ATRAS * 86_400_000);
      const limiteAdelante = new Date(Date.now() + DIAS_ADELANTE * 86_400_000);
      if (datos.fin < limiteAtras || datos.inicio > limiteAdelante) return;
      const categoria = 'personal' as const;
      const color = colorDesdeGoogle(evento.colorId, { color: null, categoria });
      await transaccion(db, (tx) =>
        tablaCitas.crear(tx, { ...datos, color, googleEventoId: evento.id, googleEtag: evento.etag ?? null, categoria }, contexto),
      );
      return;
    }
    // Si aquí hay un cambio sin enviar o se borró aquí, manda lo de aquí. Si la versión de Google no cambió, nada que hacer.
    if (local.googlePendiente || local.borrado) return;
    if (local.googleEtag && local.googleEtag === evento.etag) return;
    // El icono y la categoría solo existen en la app: no se tocan. El color, solo si en Google cambió.
    const color = colorDesdeGoogle(evento.colorId, local);
    await transaccion(db, (tx) =>
      tablaCitas.actualizar(tx, local.id, undefined, { ...datos, color, googleEtag: evento.etag ?? null }, contexto),
    );
  }

  async function traerCambios(usuarioId: string, token: string) {
    const [cuenta] = await db.select().from(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, usuarioId));
    const syncToken = cuenta?.calendarioSyncToken ?? undefined;
    const completa = !syncToken;
    const timeMin = new Date(Date.now() - DIAS_ATRAS * 86_400_000).toISOString();
    const vistos = new Set<string>();

    let pageToken: string | undefined;
    let siguienteSyncToken: string | undefined;
    for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
      let respuesta;
      try {
        respuesta = await proveedor.listarEventos(token, syncToken ? { syncToken, pageToken } : { timeMin, pageToken });
      } catch (error) {
        if (error instanceof ErrorGoogle && error.estado === 410 && syncToken) {
          // El token de sincronización ya no vale: se empieza de cero.
          await db.update(cuentasGoogle).set({ calendarioSyncToken: null }).where(eq(cuentasGoogle.usuarioId, usuarioId));
          return traerCambios(usuarioId, token);
        }
        throw error;
      }
      for (const evento of respuesta.items ?? []) await aplicarEvento(usuarioId, evento, vistos);
      pageToken = respuesta.nextPageToken;
      siguienteSyncToken = respuesta.nextSyncToken ?? siguienteSyncToken;
      if (!pageToken) break;
    }

    // Si quedaron páginas sin leer (límite de seguridad), no se puede saber qué falta en Google.
    if (completa && !pageToken) {
      // En una sincronización completa, lo que ya no está en Google se borra aquí (si no hay cambios sin enviar).
      const locales = await db
        .select({ id: citas.id, googleEventoId: citas.googleEventoId })
        .from(citas)
        .where(
          and(
            eq(citas.usuarioId, usuarioId),
            eq(citas.borrado, false),
            eq(citas.googlePendiente, false),
            isNotNull(citas.googleEventoId),
            gte(citas.fin, new Date(timeMin)),
          ),
        );
      const desaparecidos = locales.filter((cita) => !vistos.has(cita.googleEventoId!));
      const contexto: Contexto = { usuarioId, dispositivoId: null };
      for (const cita of desaparecidos) {
        await transaccion(db, (tx) => tablaCitas.borrar(tx, cita.id, undefined, contexto));
      }
    }

    await db
      .update(cuentasGoogle)
      .set({ calendarioSyncToken: siguienteSyncToken ?? syncToken ?? null })
      .where(eq(cuentasGoogle.usuarioId, usuarioId));
  }

  /**
   * Trae los festivos de los calendarios de festivos del usuario (p. ej. «Festivos en España»).
   * Si falla, no estropea la sincronización de los eventos: se anota y se reintenta más tarde.
   */
  async function traerFestivos(usuarioId: string, token: string, forzar: boolean) {
    const [cuenta] = await db
      .select({ alcances: cuentasGoogle.alcances, actualizados: cuentasGoogle.festivosActualizadosEn })
      .from(cuentasGoogle)
      .where(eq(cuentasGoogle.usuarioId, usuarioId));
    if (!cuenta?.alcances.split(' ').includes(ALCANCE_LISTA_CALENDARIOS)) return;
    const ahora = Date.now();
    if (!forzar) {
      if (cuenta.actualizados && ahora - cuenta.actualizados.getTime() < CADA_FESTIVOS_MS) return;
      const intento = intentosFestivos.get(usuarioId);
      if (intento && ahora - intento < REINTENTO_FESTIVOS_MS) return;
    }
    intentosFestivos.set(usuarioId, ahora);

    const hoy = fechaLocal();
    const timeMin = instanteLocal(sumarDias(hoy, -DIAS_ATRAS), '00:00').toISOString();
    const timeMax = instanteLocal(sumarDias(hoy, DIAS_ADELANTE), '00:00').toISOString();
    try {
      const calendarios = (await proveedor.listarCalendarios(token))
        .filter((calendario) => !calendario.deleted && ID_CALENDARIO_FESTIVOS.test(calendario.id))
        .slice(0, MAX_CALENDARIOS_FESTIVOS);
      const filas = [];
      for (const calendario of calendarios) {
        const nombre = (calendario.summaryOverride ?? calendario.summary ?? '').trim() || 'Festivos';
        for (const evento of await proveedor.listarFestivos(token, calendario.id, { timeMin, timeMax })) {
          const festivo = festivoDesdeGoogle(evento, calendario.id, nombre);
          if (festivo) filas.push(festivo);
          if (filas.length >= MAX_FESTIVOS) break;
        }
      }
      await reemplazarFestivos(db, usuarioId, filas);
      await db.update(cuentasGoogle).set({ festivosActualizadosEn: new Date() }).where(eq(cuentasGoogle.usuarioId, usuarioId));
      intentosFestivos.delete(usuarioId);
    } catch (error) {
      const motivo = error instanceof ErrorGoogle ? (error.motivo ?? null) : null;
      log?.warn({ usuarioId, estado: error instanceof ErrorGoogle ? error.estado : null, motivo }, 'Fallo al traer los festivos de Google');
      if (MOTIVOS_SIN_PERMISO.has(motivo ?? '')) {
        // Google dice que no hay permiso para ver la lista de calendarios: se pedirá volver a conectar.
        await db
          .update(cuentasGoogle)
          .set({
            alcances: cuenta.alcances
              .split(' ')
              .filter((alcance) => alcance !== ALCANCE_LISTA_CALENDARIOS)
              .join(' '),
          })
          .where(eq(cuentasGoogle.usuarioId, usuarioId));
      }
    }
  }

  async function ejecutar(usuarioId: string, opciones: { festivos?: boolean } = {}) {
    if (!(await calendarioConectado(db, usuarioId))) return;
    try {
      const token = await almacen.tokenDeAcceso(usuarioId);
      await enviarPendientes(usuarioId, token);
      await traerCambios(usuarioId, token);
      const ahora = new Date();
      await db
        .update(cuentasGoogle)
        .set({ ultimaSincronizacion: ahora, ultimoIntento: ahora, ultimoError: null, ultimoErrorMotivo: null })
        .where(eq(cuentasGoogle.usuarioId, usuarioId));
      await traerFestivos(usuarioId, token, opciones.festivos ?? false);
    } catch (error) {
      if (error instanceof SinConexionGoogle) return;
      const mensaje = mensajeDeErrorGoogle(error, proveedor.proyecto);
      const sinPermiso = error instanceof ErrorGoogle && MOTIVOS_SIN_PERMISO.has(error.motivo ?? '');
      log?.warn(
        { usuarioId, estado: error instanceof ErrorGoogle ? error.estado : null, motivo: error instanceof ErrorGoogle ? error.motivo : null },
        'Fallo al sincronizar con Google Calendar',
      );
      await db
        .update(cuentasGoogle)
        .set({
          ultimoError: mensaje,
          ultimoErrorMotivo: error instanceof ErrorGoogle ? (error.motivo ?? error.codigo ?? null) : null,
          ultimoIntento: new Date(),
          ...(sinPermiso && { necesitaReconectar: true }),
        })
        .where(eq(cuentasGoogle.usuarioId, usuarioId));
      throw error;
    }
  }

  const sincronizador: Sincronizador = {
    sincronizar(usuarioId, opciones) {
      // Una sola sincronización a la vez por usuario.
      const actual = enCurso.get(usuarioId);
      if (actual) return actual;
      const promesa = ejecutar(usuarioId, opciones).finally(() => enCurso.delete(usuarioId));
      enCurso.set(usuarioId, promesa);
      return promesa;
    },

    programar(usuarioId) {
      clearTimeout(programados.get(usuarioId));
      programados.set(
        usuarioId,
        setTimeout(() => {
          programados.delete(usuarioId);
          sincronizador.sincronizar(usuarioId).catch(() => undefined);
        }, 1500),
      );
    },

    async sincronizarTodas() {
      const cuentas = await db
        .select({ usuarioId: cuentasGoogle.usuarioId })
        .from(cuentasGoogle)
        .innerJoin(usuarios, eq(usuarios.id, cuentasGoogle.usuarioId))
        .where(
          and(
            isNotNull(cuentasGoogle.refreshTokenCifrado),
            eq(cuentasGoogle.necesitaReconectar, false),
            eq(usuarios.activo, true),
          ),
        );
      for (const { usuarioId } of cuentas) await sincronizador.sincronizar(usuarioId).catch(() => undefined);
    },

    async pendiente() {
      while (programados.size > 0 || enCurso.size > 0) {
        if (enCurso.size > 0) await Promise.allSettled([...enCurso.values()]);
        else await new Promise((resolver) => setTimeout(resolver, 250));
      }
    },

    iniciar(intervaloMs = 5 * 60_000) {
      if (periodico) return;
      const vuelta = () => sincronizador.sincronizarTodas();
      periodico = setInterval(() => void vuelta().catch(() => undefined), intervaloMs);
      periodico.unref?.();
      void vuelta().catch(() => undefined);
    },

    detener() {
      if (periodico) clearInterval(periodico);
      periodico = null;
      for (const temporizador of programados.values()) clearTimeout(temporizador);
      programados.clear();
    },
  };
  return sincronizador;
}


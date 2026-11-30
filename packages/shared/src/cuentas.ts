import { z } from 'zod';
import type { EstadoFestivos } from './festivos';

/** Papel de cada usuario: el administrador invita y gestiona el acceso de los demás. */
export const ROLES = ['admin', 'usuario'] as const;
export type Rol = (typeof ROLES)[number];

/**
 * Modo principal del servidor: 'google' si tiene Google configurado; si no, 'local'.
 * Con Google, en este mismo equipo también se puede entrar en modo local (ver ConfiguracionAcceso).
 */
export const MODOS_ACCESO = ['google', 'local'] as const;
export type ModoAcceso = (typeof MODOS_ACCESO)[number];

/** Correo normalizado: sin espacios y en minúsculas. */
export const CorreoSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('El correo no es válido').max(254, 'El correo es demasiado largo'));

/** Lo que el servidor cuenta de sí mismo antes de iniciar sesión (ruta pública). */
export interface ConfiguracionAcceso {
  modo: ModoAcceso;
  /** Se puede entrar con Google (solo con invitación). */
  google: boolean;
  /** Se puede entrar en modo local: la demo con datos de ejemplo, sin Google y solo desde este equipo. */
  local: boolean;
  /** Solo con invitación (siempre, con Google). */
  soloInvitacion: boolean;
}

export interface Usuario {
  id: string;
  email: string;
  nombre: string | null;
  fotoUrl: string | null;
  rol: Rol;
  creadoEn: string;
}

/** Estado de la conexión con Google Calendar. */
export interface EstadoCalendarioGoogle {
  conectado: boolean;
  /** La conexión existe pero Google la rechaza: hay que volver a entrar con Google. */
  necesitaReconectar: boolean;
  ultimaSincronizacion: string | null;
  /** Último intento de sincronizar (bien o mal): dice si el error es de ahora o de antes. */
  ultimoIntento: string | null;
  ultimoError: string | null;
  /** Si el error tiene arreglo fuera de la app: qué hacer y dónde (p. ej. habilitar la API en Google Cloud). */
  ayuda: { texto: string; url: string } | null;
  /** Los festivos de tus calendarios de festivos de Google. */
  festivos: EstadoFestivos;
}

export interface Yo {
  usuario: Usuario;
  dispositivoId: string;
  /** Es la demo del modo local (no una cuenta de Google). */
  local: boolean;
  calendario: EstadoCalendarioGoogle;
}

/** Un equipo con la sesión abierta. */
export interface Sesion {
  id: string;
  nombre: string;
  plataforma: string | null;
  creadoEn: string;
  ultimoAcceso: string | null;
  /** Es el equipo desde el que se hace la consulta. */
  actual: boolean;
  /** false: se cerró la sesión, pero el equipo se recuerda y puede volver a entrar sin Google. */
  activa: boolean;
}

/** Plataformas desde las que se puede iniciar sesión. */
export const PLATAFORMAS = ['mac', 'windows', 'linux', 'web', 'movil'] as const;
export type Plataforma = (typeof PLATAFORMAS)[number];

const NombreDispositivoSchema = z.string().trim().min(1).max(80);

/**
 * Inicio de sesión con Google desde la app de escritorio.
 * - puerto: puerto local (127.0.0.1) donde la app espera la vuelta del navegador.
 * - desafio: SHA-256 (base64url) de un secreto que solo conoce la app; lo presenta al canjear.
 */
export const IniciarGoogleSchema = z.object({
  puerto: z.number().int().min(1024).max(65535),
  desafio: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'El desafío no es válido'),
  dispositivo: NombreDispositivoSchema,
  plataforma: z.enum(PLATAFORMAS),
  /** Enseñar otra vez la pantalla de permisos de Google (para volver a conectar el calendario). */
  permisos: z.boolean().default(false),
});
export type IniciarGoogle = z.input<typeof IniciarGoogleSchema>;

export interface InicioGoogle {
  solicitudId: string;
  url: string;
}

/** Cambiar el código de un solo uso que llega por el navegador por una sesión. */
export const CanjearSchema = z.object({
  solicitudId: z.uuid(),
  codigo: z.string().min(20).max(200),
  verificador: z.string().regex(/^[A-Za-z0-9_-]{43,128}$/, 'El verificador no es válido'),
  /** Recordar este equipo: al cerrar sesión se podrá volver a entrar sin pasar por Google. */
  recordar: z.boolean().default(true),
});
export type Canjear = z.input<typeof CanjearSchema>;

/** Clave de "este equipo te recuerda": 256 bits aleatorios. El servidor solo guarda su huella. */
export const RecordatorioSchema = z.string().regex(/^apr_[A-Za-z0-9_-]{43}$/, 'No es válido');

/** Volver a entrar en un equipo recordado, sin pasar por Google. */
export const EntrarRecordadoSchema = z.object({
  recordatorio: RecordatorioSchema,
  dispositivo: NombreDispositivoSchema,
  plataforma: z.enum(PLATAFORMAS),
});
export type EntrarRecordado = z.infer<typeof EntrarRecordadoSchema>;

export const OlvidarEquipoSchema = z.object({ recordatorio: RecordatorioSchema });

/** Cerrar sesión en este equipo. Con olvidar, también deja de recordarlo. */
export const SalirSchema = z.object({ olvidar: z.boolean().default(false) });

export const EntrarLocalSchema = z.object({
  dispositivo: NombreDispositivoSchema,
  plataforma: z.enum(PLATAFORMAS),
});
export type EntrarLocal = z.infer<typeof EntrarLocalSchema>;

/** Lo que recibe la app al iniciar sesión. El token solo lo guarda el proceso principal. */
export interface SesionIniciada {
  token: string;
  usuario: Usuario;
  /** Para volver a entrar en este equipo sin Google (cambia cada vez que se usa). null si no se recuerda. */
  recordatorio: string | null;
}

/** Motivos por los que no se pudo iniciar sesión, para mostrar un mensaje claro. */
export const ERRORES_ACCESO = [
  'no_invitado',
  'correo_no_verificado',
  'cuenta_desactivada',
  'cancelado',
  'caducado',
  'error_google',
  'recordatorio_no_valido',
] as const;
export type ErrorAcceso = (typeof ERRORES_ACCESO)[number];

// --- Invitaciones (solo administradores) ---

export const InvitarSchema = z.object({ email: CorreoSchema });
export type Invitar = z.infer<typeof InvitarSchema>;

export const ESTADOS_INVITACION = ['pendiente', 'aceptada', 'revocada', 'caducada'] as const;
export type EstadoInvitacion = (typeof ESTADOS_INVITACION)[number];

export interface Invitacion {
  id: string;
  email: string;
  estado: EstadoInvitacion;
  creadaEn: string;
  caducaEn: string;
  aceptadaEn: string | null;
}

/** Días que dura una invitación sin usar. */
export const DIAS_INVITACION = 30;

export interface UsuarioAdmin extends Usuario {
  activo: boolean;
  ultimoAcceso: string | null;
}

export const UsuarioAdminEditarSchema = z.object({ activo: z.boolean() });
export type UsuarioAdminEditar = z.infer<typeof UsuarioAdminEditarSchema>;

import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  CategoriaCita,
  Color,
  Consultas,
  Icono,
  IconoHabito,
  Operacion,
  Prioridad,
  RecordatorioTarea,
  Rol,
  TablaSincronizada,
  TipoFestivo,
  TipoPuntos,
} from '@asistente/shared';

const marcaDeTiempo = (nombre: string) => timestamp(nombre, { withTimezone: true, mode: 'date' });

/**
 * El usuario del modo local: la demo, con los datos de ejemplo, solo en este equipo.
 * La migración 0002 le asignó los datos que ya había (0.2.x). Nunca tiene cuenta de Google: el
 * administrador (ADMIN_EMAIL) entra con una cuenta propia y vacía (desde la 0.3.4, migración 0003).
 */
export const ID_PROPIETARIO = '00000000-0000-4000-8000-000000000001';
export const EMAIL_PROPIETARIO = 'propietario@local';

// --- Cuentas (solo viven en el servidor) ---

export const usuarios = pgTable('usuarios', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** Siempre en minúsculas. */
  email: text('email').notNull().unique(),
  nombre: text('nombre'),
  fotoUrl: text('foto_url'),
  /** Identificador estable de la cuenta de Google ("sub"): el correo puede cambiar, esto no. */
  googleSub: text('google_sub').unique(),
  rol: text('rol').$type<Rol>().notNull().default('usuario'),
  activo: boolean('activo').notNull().default(true),
  creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  ultimoAcceso: marcaDeTiempo('ultimo_acceso'),
});

/** Solo entra quien tiene invitación. Las crea un administrador. */
export const invitaciones = pgTable(
  'invitaciones',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    invitadoPor: uuid('invitado_por')
      .notNull()
      .references(() => usuarios.id),
    creadaEn: marcaDeTiempo('creada_en').notNull().defaultNow(),
    caducaEn: marcaDeTiempo('caduca_en').notNull(),
    aceptadaEn: marcaDeTiempo('aceptada_en'),
    aceptadaPor: uuid('aceptada_por').references(() => usuarios.id),
    revocada: boolean('revocada').notNull().default(false),
  },
  (t) => [index('invitaciones_email_idx').on(t.email)],
);

/**
 * Conexión con Google de cada usuario. El token de refresco va cifrado (AES-256-GCM) con
 * CLAVE_CIFRADO; el de acceso, que dura una hora, solo se guarda en memoria.
 */
export const cuentasGoogle = pgTable('cuentas_google', {
  usuarioId: uuid('usuario_id')
    .primaryKey()
    .references(() => usuarios.id, { onDelete: 'cascade' }),
  refreshTokenCifrado: text('refresh_token_cifrado'),
  alcances: text('alcances').notNull(),
  conectadaEn: marcaDeTiempo('conectada_en').notNull().defaultNow(),
  /** Token de sincronización incremental del calendario principal. */
  calendarioSyncToken: text('calendario_sync_token'),
  ultimaSincronizacion: marcaDeTiempo('ultima_sincronizacion'),
  ultimoError: text('ultimo_error'),
  /** Código del motivo del último error de Google (p. ej. SERVICE_DISABLED), para saber cómo arreglarlo. */
  ultimoErrorMotivo: text('ultimo_error_motivo'),
  /** Último intento de sincronizar, haya ido bien o mal. */
  ultimoIntento: marcaDeTiempo('ultimo_intento'),
  /** Google rechazó el token: hay que volver a entrar con Google. */
  necesitaReconectar: boolean('necesita_reconectar').notNull().default(false),
  /** Última vez que se trajeron los festivos de sus calendarios de festivos. */
  festivosActualizadosEn: marcaDeTiempo('festivos_actualizados_en'),
});

/** Cada equipo con sesión abierta. Nunca se guarda el token, solo su huella (SHA-256). */
export const dispositivos = pgTable(
  'dispositivos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    usuarioId: uuid('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    nombre: text('nombre').notNull(),
    plataforma: text('plataforma'),
    tokenHash: text('token_hash').notNull().unique(),
    creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
    ultimoAcceso: marcaDeTiempo('ultimo_acceso'),
    caducaEn: marcaDeTiempo('caduca_en').notNull(),
    revocado: boolean('revocado').notNull().default(false),
    /** false: se cerró la sesión, pero el equipo sigue recordado (ver recordatorio). */
    sesionActiva: boolean('sesion_activa').notNull().default(true),
    /** Huella de la clave para volver a entrar en este equipo sin Google. Cambia en cada uso. */
    recordatorioHash: text('recordatorio_hash').unique(),
    /** Se olvida a los 90 días sin usar el equipo. */
    recordatorioCaduca: marcaDeTiempo('recordatorio_caduca'),
  },
  (t) => [index('dispositivos_usuario_idx').on(t.usuarioId)],
);

// --- Datos de cada usuario ---

/** Dueño de cada registro. Todas las consultas filtran por él (ver SEGURIDAD.md). */
const duenio = () =>
  uuid('usuario_id')
    .notNull()
    .references(() => usuarios.id);

/**
 * Campos comunes de las tablas que se sincronizan con los dispositivos.
 * Preparan el modo sin conexión desde el principio (ver "Modelo de datos" en el plan).
 */
const camposSincronizados = () => ({
  id: uuid('id').primaryKey().defaultRandom(),
  usuarioId: duenio(),
  creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  modificadoEn: marcaDeTiempo('modificado_en').notNull().defaultNow(),
  version: integer('version').notNull().default(1),
  borrado: boolean('borrado').notNull().default(false),
});

/** Todo lo que escribes, tal cual, antes de interpretarlo (R5). */
export const capturas = pgTable(
  'capturas',
  {
    ...camposSincronizados(),
    textoOriginal: text('texto_original').notNull(),
    origen: text('origen').$type<'app' | 'whatsapp' | 'telegram'>().notNull().default('app'),
    estado: text('estado')
      .$type<'pendiente' | 'interpretada' | 'error'>()
      .notNull()
      .default('pendiente'),
    resultadoTipo: text('resultado_tipo').$type<'nota' | 'recordatorio' | 'cita' | 'tarea' | 'habito'>(),
    resultadoId: uuid('resultado_id'),
    error: text('error'),
    dispositivoId: uuid('dispositivo_id'),
  },
  (t) => [index('capturas_modificado_idx').on(t.usuarioId, t.modificadoEn)],
);

export const notas = pgTable(
  'notas',
  {
    ...camposSincronizados(),
    texto: text('texto').notNull(),
    etiquetas: text('etiquetas')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    capturaId: uuid('captura_id').references(() => capturas.id),
  },
  (t) => [
    index('notas_modificado_idx').on(t.usuarioId, t.modificadoEn),
    index('notas_etiquetas_idx').using('gin', t.etiquetas),
  ],
);

export const recordatorios = pgTable(
  'recordatorios',
  {
    ...camposSincronizados(),
    texto: text('texto').notNull(),
    cuando: marcaDeTiempo('cuando').notNull(),
    estado: text('estado')
      .$type<'pendiente' | 'enviado' | 'cancelado'>()
      .notNull()
      .default('pendiente'),
    capturaId: uuid('captura_id').references(() => capturas.id),
  },
  (t) => [index('recordatorios_pendientes_idx').on(t.estado, t.cuando)],
);

/** Eventos del calendario. Los de Google Calendar llevan su id y su etag de Google. */
export const citas = pgTable(
  'citas',
  {
    ...camposSincronizados(),
    /** Vacío si el evento no está en Google Calendar. */
    googleEventoId: text('google_evento_id'),
    /** Versión del evento en Google: si no cambia, no hay nada que traer. */
    googleEtag: text('google_etag'),
    /** Hay un cambio hecho aquí que falta enviar a Google Calendar. */
    googlePendiente: boolean('google_pendiente').notNull().default(false),
    titulo: text('titulo').notNull(),
    inicio: marcaDeTiempo('inicio').notNull(),
    fin: marcaDeTiempo('fin').notNull(),
    lugar: text('lugar'),
    capturaId: uuid('captura_id').references(() => capturas.id),
    descripcion: text('descripcion'),
    categoria: text('categoria').$type<CategoriaCita>().notNull().default('personal'),
    /** Vacío: el color de la categoría. */
    color: text('color').$type<Color>(),
    /** Vacío: el icono de la categoría. Solo existe en la app (Google no tiene iconos). */
    icono: text('icono').$type<Icono>(),
    todoElDia: boolean('todo_el_dia').notNull().default(false),
  },
  (t) => [
    index('citas_inicio_idx').on(t.usuarioId, t.inicio),
    uniqueIndex('citas_google_idx').on(t.usuarioId, t.googleEventoId),
  ],
);

/**
 * Festivos de los calendarios de festivos de Google del usuario. Solo lectura: se sustituyen
 * enteros cada vez que se traen, así que no llevan versión ni registro de cambios.
 */
export const festivos = pgTable(
  'festivos',
  {
    usuarioId: uuid('usuario_id')
      .notNull()
      .references(() => usuarios.id, { onDelete: 'cascade' }),
    /** Huella del calendario y del evento de Google (o del festivo de ejemplo). */
    id: text('id').notNull(),
    nombre: text('nombre').notNull(),
    detalle: text('detalle'),
    tipo: text('tipo').$type<TipoFestivo>().notNull(),
    fecha: date('fecha', { mode: 'string' }).notNull(),
    fechaFin: date('fecha_fin', { mode: 'string' }).notNull(),
    calendario: text('calendario').notNull(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.id] }), index('festivos_fecha_idx').on(t.usuarioId, t.fecha)],
);

/** Lista de tareas pendientes (to-do). */
export const tareas = pgTable(
  'tareas',
  {
    ...camposSincronizados(),
    titulo: text('titulo').notNull(),
    descripcion: text('descripcion'),
    lista: text('lista').notNull().default('Personal'),
    prioridad: text('prioridad').$type<Prioridad>().notNull().default('media'),
    /** Día límite (AAAA-MM-DD), sin hora. */
    fechaLimite: date('fecha_limite', { mode: 'string' }),
    /** Aviso diario o semanal; solo en tareas sin fecha. */
    recordatorio: jsonb('recordatorio').$type<RecordatorioTarea>(),
    completada: boolean('completada').notNull().default(false),
    completadaEn: marcaDeTiempo('completada_en'),
    capturaId: uuid('captura_id').references(() => capturas.id),
  },
  (t) => [index('tareas_pendientes_idx').on(t.usuarioId, t.completada, t.fechaLimite)],
);

/** Tareas diarias permanentes: hábitos que se repiten ciertos días de la semana. */
export const habitos = pgTable(
  'habitos',
  {
    ...camposSincronizados(),
    nombre: text('nombre').notNull(),
    objetivo: text('objetivo'),
    icono: text('icono').$type<IconoHabito>().notNull().default('heart'),
    color: text('color').$type<Color>().notNull().default('verde'),
    /** Días de la semana en que toca (1 = lunes … 7 = domingo). */
    dias: integer('dias')
      .array()
      .notNull()
      .default(sql`'{1,2,3,4,5,6,7}'::integer[]`),
    archivado: boolean('archivado').notNull().default(false),
    orden: integer('orden').notNull().default(0),
  },
  (t) => [index('habitos_usuario_idx').on(t.usuarioId)],
);

/** Cada día que se cumple un hábito. Desmarcarlo lo marca como borrado. */
export const habitoRegistros = pgTable(
  'habito_registros',
  {
    ...camposSincronizados(),
    habitoId: uuid('habito_id')
      .notNull()
      .references(() => habitos.id),
    fecha: date('fecha', { mode: 'string' }).notNull(),
  },
  (t) => [
    uniqueIndex('habito_registros_dia_idx').on(t.habitoId, t.fecha),
    index('habito_registros_usuario_idx').on(t.usuarioId, t.fecha),
  ],
);

/** Temas de noticias que interesan al usuario, con su búsqueda en cada idioma. */
export const intereses = pgTable(
  'intereses',
  {
    ...camposSincronizados(),
    nombre: text('nombre').notNull(),
    /** Qué se busca en cada uno de tus idiomas (al crear el tema, su nombre traducido). */
    consultas: jsonb('consultas').$type<Consultas>().notNull().default({}),
    color: text('color').$type<Color>().notNull().default('azul'),
    activo: boolean('activo').notNull().default(true),
    orden: integer('orden').notNull().default(0),
  },
  (t) => [index('intereses_usuario_idx').on(t.usuarioId)],
);

/**
 * Noticias que el usuario ha quitado de su feed ("No me interesa"), para que no vuelvan a salir.
 * Solo vive en el servidor; se olvidan a los 30 días (para entonces la noticia ya no sale).
 */
export const noticiasDescartadas = pgTable(
  'noticias_descartadas',
  {
    usuarioId: duenio(),
    /** Huella del enlace de la noticia (16 cifras hexadecimales). */
    noticiaId: text('noticia_id').notNull(),
    descartadaEn: marcaDeTiempo('descartada_en').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.noticiaId] }), index('noticias_descartadas_fecha_idx').on(t.descartadaEn)],
);

/** Puntos de experiencia ganados con cada acción (gamificación). Solo vive en el servidor. */
export const puntos = pgTable(
  'puntos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    usuarioId: duenio(),
    tipo: text('tipo').$type<TipoPuntos>().notNull(),
    puntos: integer('puntos').notNull(),
    descripcion: text('descripcion').notNull(),
    /** Registro que dio los puntos (tarea, registro de hábito…), para poder retirarlos. */
    referenciaId: uuid('referencia_id'),
    creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  },
  (t) => [
    index('puntos_creado_idx').on(t.usuarioId, t.creadoEn),
    index('puntos_referencia_idx').on(t.referenciaId),
  ],
);

/** Ajustes sencillos de clave y valor de cada usuario (nombre, datos de demostración cargados…). */
export const ajustes = pgTable(
  'ajustes',
  {
    usuarioId: duenio(),
    clave: text('clave').notNull(),
    valor: jsonb('valor').notNull(),
    modificadoEn: marcaDeTiempo('modificado_en').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.clave] })],
);

/**
 * Registro de cambios que alimenta la sincronización. Solo vive en el servidor.
 * Cada app recuerda la última secuencia que ha visto y pide las posteriores (solo las suyas).
 */
export const cambios = pgTable(
  'cambios',
  {
    secuencia: bigserial('secuencia', { mode: 'number' }).primaryKey(),
    usuarioId: duenio(),
    tabla: text('tabla').$type<TablaSincronizada>().notNull(),
    registroId: uuid('registro_id').notNull(),
    version: integer('version').notNull(),
    operacion: text('operacion').$type<Operacion>().notNull(),
    dispositivoId: uuid('dispositivo_id'),
    creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  },
  (t) => [
    index('cambios_registro_idx').on(t.tabla, t.registroId),
    index('cambios_usuario_idx').on(t.usuarioId, t.secuencia),
  ],
);

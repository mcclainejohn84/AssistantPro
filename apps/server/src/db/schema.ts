import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type {
  CategoriaCita,
  Color,
  Consultas,
  Icono,
  IconoHabito,
  Idioma,
  Operacion,
  Plataforma,
  Prioridad,
  RecordatorioTarea,
  Rol,
  TablaSincronizada,
  TipoFestivo,
  TipoPuntos,
} from '@asistente/shared';
import type { Titular as TitularGuardado } from '../noticias/rss';

/**
 * Base de datos SQLite: D1 de Cloudflare en la nube; libSQL en el Mac (modo local) y en las pruebas.
 * Los instantes se guardan en milisegundos; los días (AAAA-MM-DD) y los JSON, como texto.
 */
const marcaDeTiempo = (nombre: string) => integer(nombre, { mode: 'timestamp_ms' });
const booleano = (nombre: string) => integer(nombre, { mode: 'boolean' });
const uuid = (nombre: string) => text(nombre);
const dia = (nombre: string) => text(nombre);
const json = (nombre: string) => text(nombre, { mode: 'json' });

/**
 * El usuario del modo local: la demo, con los datos de ejemplo, solo en este equipo.
 * La migración 0002 le asignó los datos que ya había (0.2.x). Nunca tiene cuenta de Google: el
 * administrador (ADMIN_EMAIL) entra con una cuenta propia y vacía (desde la 0.3.4, migración 0003).
 */
export const ID_PROPIETARIO = '00000000-0000-4000-8000-000000000001';
export const EMAIL_PROPIETARIO = 'propietario@local';

// --- Cuentas (solo viven en el servidor) ---

export const usuarios = sqliteTable('usuarios', {
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  /** Siempre en minúsculas. */
  email: text('email').notNull().unique(),
  nombre: text('nombre'),
  fotoUrl: text('foto_url'),
  /** Identificador estable de la cuenta de Google ("sub"): el correo puede cambiar, esto no. */
  googleSub: text('google_sub').unique(),
  rol: text('rol').$type<Rol>().notNull().default('usuario'),
  activo: booleano('activo').notNull().default(true),
  creadoEn: marcaDeTiempo('creado_en').notNull().$defaultFn(() => new Date()),
  ultimoAcceso: marcaDeTiempo('ultimo_acceso'),
});

/** Solo entra quien tiene invitación. Las crea un administrador. */
export const invitaciones = sqliteTable(
  'invitaciones',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    email: text('email').notNull(),
    invitadoPor: uuid('invitado_por')
      .notNull()
      .references(() => usuarios.id),
    creadaEn: marcaDeTiempo('creada_en').notNull().$defaultFn(() => new Date()),
    caducaEn: marcaDeTiempo('caduca_en').notNull(),
    aceptadaEn: marcaDeTiempo('aceptada_en'),
    aceptadaPor: uuid('aceptada_por').references(() => usuarios.id),
    revocada: booleano('revocada').notNull().default(false),
  },
  (t) => [index('invitaciones_email_idx').on(t.email)],
);

/**
 * Conexión con Google de cada usuario. El token de refresco va cifrado (AES-256-GCM) con
 * CLAVE_CIFRADO; el de acceso, que dura una hora, solo se guarda en memoria.
 */
export const cuentasGoogle = sqliteTable('cuentas_google', {
  usuarioId: uuid('usuario_id')
    .primaryKey()
    .references(() => usuarios.id, { onDelete: 'cascade' }),
  refreshTokenCifrado: text('refresh_token_cifrado'),
  alcances: text('alcances').notNull(),
  conectadaEn: marcaDeTiempo('conectada_en').notNull().$defaultFn(() => new Date()),
  /** Token de sincronización incremental del calendario principal. */
  calendarioSyncToken: text('calendario_sync_token'),
  ultimaSincronizacion: marcaDeTiempo('ultima_sincronizacion'),
  ultimoError: text('ultimo_error'),
  /** Código del motivo del último error de Google (p. ej. SERVICE_DISABLED), para saber cómo arreglarlo. */
  ultimoErrorMotivo: text('ultimo_error_motivo'),
  /** Último intento de sincronizar, haya ido bien o mal. */
  ultimoIntento: marcaDeTiempo('ultimo_intento'),
  /** Google rechazó el token: hay que volver a entrar con Google. */
  necesitaReconectar: booleano('necesita_reconectar').notNull().default(false),
  /** Última vez que se trajeron los festivos de sus calendarios de festivos. */
  festivosActualizadosEn: marcaDeTiempo('festivos_actualizados_en'),
});

/** Cada equipo con sesión abierta. Nunca se guarda el token, solo su huella (SHA-256). */
export const dispositivos = sqliteTable(
  'dispositivos',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    usuarioId: uuid('usuario_id')
      .notNull()
      .references(() => usuarios.id),
    nombre: text('nombre').notNull(),
    plataforma: text('plataforma'),
    tokenHash: text('token_hash').notNull().unique(),
    creadoEn: marcaDeTiempo('creado_en').notNull().$defaultFn(() => new Date()),
    ultimoAcceso: marcaDeTiempo('ultimo_acceso'),
    caducaEn: marcaDeTiempo('caduca_en').notNull(),
    revocado: booleano('revocado').notNull().default(false),
    /** false: se cerró la sesión, pero el equipo sigue recordado (ver recordatorio). */
    sesionActiva: booleano('sesion_activa').notNull().default(true),
    /** Huella de la clave para volver a entrar en este equipo sin Google. Cambia en cada uso. */
    recordatorioHash: text('recordatorio_hash').unique(),
    /** Se olvida a los 90 días sin usar el equipo. */
    recordatorioCaduca: marcaDeTiempo('recordatorio_caduca'),
  },
  (t) => [index('dispositivos_usuario_idx').on(t.usuarioId)],
);

/**
 * Inicios de sesión con Google a medias (10 minutos como mucho). En la base de datos y no en memoria
 * porque en la nube cada paso puede llegar a una copia distinta del servidor. Del `state` solo se
 * guarda la huella, y del código de un solo uso también.
 */
export const solicitudesAcceso = sqliteTable(
  'solicitudes_acceso',
  {
    id: uuid('id').primaryKey(),
    /** Huella del `state`; se borra al volver de Google (solo sirve una vez). */
    stateHash: text('state_hash').unique(),
    nonce: text('nonce').notNull(),
    verificadorGoogle: text('verificador_google').notNull(),
    desafio: text('desafio').notNull(),
    puerto: integer('puerto').notNull(),
    dispositivo: text('dispositivo').notNull(),
    plataforma: text('plataforma').$type<Plataforma>().notNull(),
    creadaEn: marcaDeTiempo('creada_en').notNull(),
    codigoHash: text('codigo_hash'),
    usuarioId: uuid('usuario_id').references(() => usuarios.id, { onDelete: 'cascade' }),
    resultadoEn: marcaDeTiempo('resultado_en'),
  },
  (t) => [index('solicitudes_acceso_creada_idx').on(t.creadaEn)],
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
  id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
  usuarioId: duenio(),
  creadoEn: marcaDeTiempo('creado_en').notNull().$defaultFn(() => new Date()),
  modificadoEn: marcaDeTiempo('modificado_en').notNull().$defaultFn(() => new Date()),
  version: integer('version').notNull().default(1),
  borrado: booleano('borrado').notNull().default(false),
});

/** Todo lo que escribes, tal cual, antes de interpretarlo (R5). */
export const capturas = sqliteTable(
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

export const notas = sqliteTable(
  'notas',
  {
    ...camposSincronizados(),
    texto: text('texto').notNull(),
    etiquetas: json('etiquetas').$type<string[]>().notNull().$defaultFn(() => []),
    capturaId: uuid('captura_id').references(() => capturas.id),
  },
  (t) => [
    index('notas_modificado_idx').on(t.usuarioId, t.modificadoEn),
  ],
);

export const recordatorios = sqliteTable(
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
export const citas = sqliteTable(
  'citas',
  {
    ...camposSincronizados(),
    /** Vacío si el evento no está en Google Calendar. */
    googleEventoId: text('google_evento_id'),
    /** Versión del evento en Google: si no cambia, no hay nada que traer. */
    googleEtag: text('google_etag'),
    /** Hay un cambio hecho aquí que falta enviar a Google Calendar. */
    googlePendiente: booleano('google_pendiente').notNull().default(false),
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
    todoElDia: booleano('todo_el_dia').notNull().default(false),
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
export const festivos = sqliteTable(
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
    fecha: dia('fecha').notNull(),
    fechaFin: dia('fecha_fin').notNull(),
    calendario: text('calendario').notNull(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.id] }), index('festivos_fecha_idx').on(t.usuarioId, t.fecha)],
);

/** Lista de tareas pendientes (to-do). */
export const tareas = sqliteTable(
  'tareas',
  {
    ...camposSincronizados(),
    titulo: text('titulo').notNull(),
    descripcion: text('descripcion'),
    lista: text('lista').notNull().default('Personal'),
    prioridad: text('prioridad').$type<Prioridad>().notNull().default('media'),
    /** Día límite (AAAA-MM-DD), sin hora. */
    fechaLimite: dia('fecha_limite'),
    /** Aviso diario o semanal; solo en tareas sin fecha. */
    recordatorio: json('recordatorio').$type<RecordatorioTarea>(),
    completada: booleano('completada').notNull().default(false),
    completadaEn: marcaDeTiempo('completada_en'),
    capturaId: uuid('captura_id').references(() => capturas.id),
  },
  (t) => [index('tareas_pendientes_idx').on(t.usuarioId, t.completada, t.fechaLimite)],
);

/** Tareas diarias permanentes: hábitos que se repiten ciertos días de la semana. */
export const habitos = sqliteTable(
  'habitos',
  {
    ...camposSincronizados(),
    nombre: text('nombre').notNull(),
    objetivo: text('objetivo'),
    icono: text('icono').$type<IconoHabito>().notNull().default('heart'),
    color: text('color').$type<Color>().notNull().default('verde'),
    /** Días de la semana en que toca (1 = lunes … 7 = domingo). */
    dias: json('dias').$type<number[]>().notNull().$defaultFn(() => [1, 2, 3, 4, 5, 6, 7]),
    archivado: booleano('archivado').notNull().default(false),
    orden: integer('orden').notNull().default(0),
  },
  (t) => [index('habitos_usuario_idx').on(t.usuarioId)],
);

/** Cada día que se cumple un hábito. Desmarcarlo lo marca como borrado. */
export const habitoRegistros = sqliteTable(
  'habito_registros',
  {
    ...camposSincronizados(),
    habitoId: uuid('habito_id')
      .notNull()
      .references(() => habitos.id),
    fecha: dia('fecha').notNull(),
  },
  (t) => [
    uniqueIndex('habito_registros_dia_idx').on(t.habitoId, t.fecha),
    index('habito_registros_usuario_idx').on(t.usuarioId, t.fecha),
  ],
);

/** Temas de noticias que interesan al usuario, con su búsqueda en cada idioma. */
export const intereses = sqliteTable(
  'intereses',
  {
    ...camposSincronizados(),
    nombre: text('nombre').notNull(),
    /** Qué se busca en cada uno de tus idiomas (al crear el tema, su nombre traducido). */
    consultas: json('consultas').$type<Consultas>().notNull().$defaultFn(() => ({})),
    color: text('color').$type<Color>().notNull().default('azul'),
    activo: booleano('activo').notNull().default(true),
    orden: integer('orden').notNull().default(0),
  },
  (t) => [index('intereses_usuario_idx').on(t.usuarioId)],
);

/**
 * Búsquedas de noticias ya hechas, con las noticias que encajan con el tema. En la nube cada petición
 * solo hace las que faltan (pocas) y el cron renueva las demás poco a poco. Se borran solas cuando el
 * tema cambia o deja de usarse.
 */
export const busquedasNoticias = sqliteTable(
  'busquedas_noticias',
  {
    usuarioId: duenio(),
    clave: text('clave').notNull(),
    interesId: uuid('interes_id')
      .notNull()
      .references(() => intereses.id, { onDelete: 'cascade' }),
    idioma: text('idioma').$type<Idioma>().notNull(),
    texto: text('texto').notNull(),
    noticias: json('noticias').$type<TitularGuardado[]>().notNull().$defaultFn(() => []),
    /** 0 = todavía sin hacer. */
    actualizadoEn: marcaDeTiempo('actualizado_en').notNull(),
    /** Última vez que se pidió el feed con esta búsqueda: lo que nadie mira no se renueva. */
    pedidaEn: marcaDeTiempo('pedida_en').notNull(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.clave] }), index('busquedas_noticias_renovar_idx').on(t.actualizadoEn)],
);

/**
 * Noticias que el usuario ha quitado de su feed ("No me interesa"), para que no vuelvan a salir.
 * Solo vive en el servidor; se olvidan a los 30 días (para entonces la noticia ya no sale).
 */
export const noticiasDescartadas = sqliteTable(
  'noticias_descartadas',
  {
    usuarioId: duenio(),
    /** Huella del enlace de la noticia (16 cifras hexadecimales). */
    noticiaId: text('noticia_id').notNull(),
    descartadaEn: marcaDeTiempo('descartada_en').notNull().$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.noticiaId] }), index('noticias_descartadas_fecha_idx').on(t.descartadaEn)],
);

/** Puntos de experiencia ganados con cada acción (gamificación). Solo vive en el servidor. */
export const puntos = sqliteTable(
  'puntos',
  {
    id: uuid('id').primaryKey().$defaultFn(() => crypto.randomUUID()),
    usuarioId: duenio(),
    tipo: text('tipo').$type<TipoPuntos>().notNull(),
    puntos: integer('puntos').notNull(),
    descripcion: text('descripcion').notNull(),
    /** Registro que dio los puntos (tarea, registro de hábito…), para poder retirarlos. */
    referenciaId: uuid('referencia_id'),
    creadoEn: marcaDeTiempo('creado_en').notNull().$defaultFn(() => new Date()),
  },
  (t) => [
    index('puntos_creado_idx').on(t.usuarioId, t.creadoEn),
    index('puntos_referencia_idx').on(t.referenciaId),
  ],
);

/** Ajustes sencillos de clave y valor de cada usuario (nombre, datos de demostración cargados…). */
export const ajustes = sqliteTable(
  'ajustes',
  {
    usuarioId: duenio(),
    clave: text('clave').notNull(),
    valor: json('valor').$type<unknown>().notNull(),
    modificadoEn: marcaDeTiempo('modificado_en').notNull().$defaultFn(() => new Date()),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.clave] })],
);

/**
 * Registro de cambios que alimenta la sincronización. Solo vive en el servidor.
 * Cada app recuerda la última secuencia que ha visto y pide las posteriores (solo las suyas).
 */
export const cambios = sqliteTable(
  'cambios',
  {
    secuencia: integer('secuencia').primaryKey({ autoIncrement: true }),
    usuarioId: duenio(),
    tabla: text('tabla').$type<TablaSincronizada>().notNull(),
    registroId: uuid('registro_id').notNull(),
    version: integer('version').notNull(),
    operacion: text('operacion').$type<Operacion>().notNull(),
    dispositivoId: uuid('dispositivo_id'),
    creadoEn: marcaDeTiempo('creado_en').notNull().$defaultFn(() => new Date()),
  },
  (t) => [
    index('cambios_registro_idx').on(t.tabla, t.registroId),
    index('cambios_usuario_idx').on(t.usuarioId, t.secuencia),
  ],
);

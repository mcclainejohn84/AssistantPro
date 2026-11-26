import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  CategoriaCita,
  Color,
  IconoHabito,
  Operacion,
  Prioridad,
  TablaSincronizada,
  TipoPuntos,
} from '@asistente/shared';

const marcaDeTiempo = (nombre: string) => timestamp(nombre, { withTimezone: true, mode: 'date' });

/**
 * Campos comunes de las tablas que se sincronizan con los dispositivos.
 * Preparan el modo sin conexión desde el principio (ver "Modelo de datos" en el plan).
 */
const camposSincronizados = () => ({
  id: uuid('id').primaryKey().defaultRandom(),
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
  (t) => [index('capturas_modificado_idx').on(t.modificadoEn)],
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
    index('notas_modificado_idx').on(t.modificadoEn),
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

/** Enlace con los eventos de Google Calendar, que es quien manda en las citas. */
export const citas = pgTable(
  'citas',
  {
    ...camposSincronizados(),
    /** Vacío hasta que la cita se crea en Google Calendar. */
    googleEventoId: text('google_evento_id').unique(),
    titulo: text('titulo').notNull(),
    inicio: marcaDeTiempo('inicio').notNull(),
    fin: marcaDeTiempo('fin').notNull(),
    lugar: text('lugar'),
    capturaId: uuid('captura_id').references(() => capturas.id),
    descripcion: text('descripcion'),
    categoria: text('categoria').$type<CategoriaCita>().notNull().default('personal'),
    todoElDia: boolean('todo_el_dia').notNull().default(false),
  },
  (t) => [index('citas_inicio_idx').on(t.inicio)],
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
    completada: boolean('completada').notNull().default(false),
    completadaEn: marcaDeTiempo('completada_en'),
    capturaId: uuid('captura_id').references(() => capturas.id),
  },
  (t) => [index('tareas_pendientes_idx').on(t.completada, t.fechaLimite)],
);

/** Tareas diarias permanentes: hábitos que se repiten ciertos días de la semana. */
export const habitos = pgTable('habitos', {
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
});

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
  (t) => [uniqueIndex('habito_registros_dia_idx').on(t.habitoId, t.fecha)],
);

/** Temas de noticias que interesan al usuario, con su búsqueda en cada idioma. */
export const intereses = pgTable('intereses', {
  ...camposSincronizados(),
  nombre: text('nombre').notNull(),
  consultaEs: text('consulta_es'),
  consultaEn: text('consulta_en'),
  color: text('color').$type<Color>().notNull().default('azul'),
  activo: boolean('activo').notNull().default(true),
  orden: integer('orden').notNull().default(0),
});

/** Puntos de experiencia ganados con cada acción (gamificación). Solo vive en el servidor. */
export const puntos = pgTable(
  'puntos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tipo: text('tipo').$type<TipoPuntos>().notNull(),
    puntos: integer('puntos').notNull(),
    descripcion: text('descripcion').notNull(),
    /** Registro que dio los puntos (tarea, registro de hábito…), para poder retirarlos. */
    referenciaId: uuid('referencia_id'),
    creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  },
  (t) => [index('puntos_creado_idx').on(t.creadoEn), index('puntos_referencia_idx').on(t.referenciaId)],
);

/** Ajustes sencillos de clave y valor (nombre del usuario, datos de demostración cargados…). */
export const ajustes = pgTable('ajustes', {
  clave: text('clave').primaryKey(),
  valor: jsonb('valor').notNull(),
  modificadoEn: marcaDeTiempo('modificado_en').notNull().defaultNow(),
});

/** Cada equipo con sesión abierta (se usa a partir del hito 3). Solo vive en el servidor. */
export const dispositivos = pgTable('dispositivos', {
  id: uuid('id').primaryKey().defaultRandom(),
  nombre: text('nombre').notNull(),
  /** Nunca se guarda el token, solo su huella (hash). */
  tokenHash: text('token_hash').notNull().unique(),
  creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  ultimoAcceso: marcaDeTiempo('ultimo_acceso'),
  revocado: boolean('revocado').notNull().default(false),
});

/**
 * Registro de cambios que alimenta la sincronización. Solo vive en el servidor.
 * Cada app recuerda la última secuencia que ha visto y pide las posteriores.
 */
export const cambios = pgTable(
  'cambios',
  {
    secuencia: bigserial('secuencia', { mode: 'number' }).primaryKey(),
    tabla: text('tabla').$type<TablaSincronizada>().notNull(),
    registroId: uuid('registro_id').notNull(),
    version: integer('version').notNull(),
    operacion: text('operacion').$type<Operacion>().notNull(),
    dispositivoId: uuid('dispositivo_id'),
    creadoEn: marcaDeTiempo('creado_en').notNull().defaultNow(),
  },
  (t) => [index('cambios_registro_idx').on(t.tabla, t.registroId)],
);

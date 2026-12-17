import { and, desc, eq, or, sql, type SQL } from 'drizzle-orm';
import { PUNTOS, type Nota, type NotaCrear, type NotaEditar, type NotasConsulta } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { notas } from '../db/schema';
import { otorgarPuntos } from '../progreso/puntos';
import { camposComunes, deUsuario, tablaSincronizada, type Contexto } from '../sincronizado';
import { transaccion } from '../db/conexion';

export type { Contexto };

const tabla = tablaSincronizada(notas, 'notas', 'La nota');

type FilaNota = typeof notas.$inferSelect;

function aNota(fila: FilaNota): Nota {
  return {
    ...camposComunes(fila),
    texto: fila.texto,
    etiquetas: fila.etiquetas,
    capturaId: fila.capturaId,
  };
}

/** Escapa los comodines de LIKE para buscar el texto tal cual. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, '\\$&');
}

/** Notas no borradas del usuario, de la más reciente a la más antigua. */
export async function listarNotas(db: BaseDeDatos, contexto: Contexto, consulta: NotasConsulta): Promise<Nota[]> {
  const condiciones: SQL[] = [deUsuario(notas, contexto), eq(notas.borrado, false)];

  if (consulta.q) {
    const patron = `%${escaparLike(consulta.q)}%`;
    // LIKE de SQLite no distingue mayúsculas (en letras sin tilde); las etiquetas van en JSON.
    const busqueda = or(
      sql`lower(${notas.texto}) like lower(${patron}) escape '\\'`,
      sql`lower(${notas.etiquetas}) like lower(${patron}) escape '\\'`,
    );
    if (busqueda) condiciones.push(busqueda);
  }
  if (consulta.etiqueta) {
    condiciones.push(sql`exists (select 1 from json_each(${notas.etiquetas}) where value = ${consulta.etiqueta})`);
  }

  const filas = await db
    .select()
    .from(notas)
    .where(and(...condiciones))
    .orderBy(desc(notas.modificadoEn), desc(notas.id))
    .limit(consulta.limite);
  return filas.map(aNota);
}

export async function obtenerNota(db: BaseDeDatos, contexto: Contexto, id: string): Promise<Nota> {
  return aNota(await tabla.obtener(db, id, contexto));
}

export async function crearNota(
  db: BaseDeDatos,
  datos: NotaCrear,
  contexto: Contexto,
  opciones: { capturaId?: string; creadoEn?: Date } = {},
): Promise<Nota> {
  return transaccion(db, async (tx) => {
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        texto: datos.texto,
        etiquetas: datos.etiquetas,
        capturaId: opciones.capturaId ?? null,
        ...(opciones.creadoEn && { creadoEn: opciones.creadoEn, modificadoEn: opciones.creadoEn }),
      },
      contexto,
    );
    await otorgarPuntos(tx, contexto, {
      tipo: 'nota',
      puntos: PUNTOS.nota,
      descripcion: 'Nota guardada',
      referenciaId: fila.id,
      creadoEn: opciones.creadoEn,
    });
    return aNota(fila);
  });
}

export async function editarNota(db: BaseDeDatos, id: string, datos: NotaEditar, contexto: Contexto): Promise<Nota> {
  return transaccion(db, async (tx) =>
    aNota(
      await tabla.actualizar(
        tx,
        id,
        datos.version,
        {
          ...(datos.texto !== undefined && { texto: datos.texto }),
          ...(datos.etiquetas !== undefined && { etiquetas: datos.etiquetas }),
        },
        contexto,
      ),
    ),
  );
}

/** Borrado lógico: la nota sigue en la base de datos para que el borrado se sincronice. */
export async function borrarNota(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto): Promise<void> {
  await transaccion(db, (tx) => tabla.borrar(tx, id, version, contexto));
}

export async function contarNotas(db: BaseDeDatos, contexto: Contexto): Promise<number> {
  const [fila] = await db
    .select({ total: sql<string>`count(*)` })
    .from(notas)
    .where(and(deUsuario(notas, contexto), eq(notas.borrado, false)));
  return Number(fila?.total ?? 0);
}

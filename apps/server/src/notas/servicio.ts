import { and, arrayContains, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { PUNTOS, type Nota, type NotaCrear, type NotaEditar, type NotasConsulta } from '@asistente/shared';
import { registrarCambio } from '../cambios/registro';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { notas } from '../db/schema';
import { conflictoDeVersion, ErrorApi, noEncontrado } from '../errores';
import { otorgarPuntos } from '../progreso/puntos';
import type { Contexto } from '../sincronizado';

export type { Contexto };

type FilaNota = typeof notas.$inferSelect;

function aNota(fila: FilaNota): Nota {
  return {
    id: fila.id,
    texto: fila.texto,
    etiquetas: fila.etiquetas,
    capturaId: fila.capturaId,
    creadoEn: fila.creadoEn.toISOString(),
    modificadoEn: fila.modificadoEn.toISOString(),
    version: fila.version,
    borrado: fila.borrado,
  };
}

/** Escapa los comodines de LIKE para buscar el texto tal cual. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, '\\$&');
}

/** Notas no borradas, de la más reciente a la más antigua. */
export async function listarNotas(db: BaseDeDatos, consulta: NotasConsulta): Promise<Nota[]> {
  const condiciones: SQL[] = [eq(notas.borrado, false)];

  if (consulta.q) {
    const patron = `%${escaparLike(consulta.q)}%`;
    const busqueda = or(
      ilike(notas.texto, patron),
      ilike(sql`array_to_string(${notas.etiquetas}, ' ')`, patron),
    );
    if (busqueda) condiciones.push(busqueda);
  }
  if (consulta.etiqueta) {
    condiciones.push(arrayContains(notas.etiquetas, [consulta.etiqueta]));
  }

  const filas = await db
    .select()
    .from(notas)
    .where(and(...condiciones))
    .orderBy(desc(notas.modificadoEn), desc(notas.id))
    .limit(consulta.limite);
  return filas.map(aNota);
}

export async function obtenerNota(db: BaseDeDatos, id: string): Promise<Nota> {
  const [fila] = await db
    .select()
    .from(notas)
    .where(and(eq(notas.id, id), eq(notas.borrado, false)));
  if (!fila) throw noEncontrado('La nota');
  return aNota(fila);
}

export async function crearNota(
  db: BaseDeDatos,
  datos: NotaCrear,
  contexto: Contexto,
  opciones: { capturaId?: string; creadoEn?: Date } = {},
): Promise<Nota> {
  return db.transaction(async (tx) => {
    const [fila] = await tx
      .insert(notas)
      .values({
        id: datos.id,
        texto: datos.texto,
        etiquetas: datos.etiquetas,
        capturaId: opciones.capturaId ?? null,
        ...(opciones.creadoEn && { creadoEn: opciones.creadoEn, modificadoEn: opciones.creadoEn }),
      })
      .onConflictDoNothing({ target: notas.id })
      .returning();
    if (!fila) {
      throw new ErrorApi(409, 'id_duplicado', 'Ya existe una nota con ese id');
    }

    await registrarCambio(tx, {
      tabla: 'notas',
      registroId: fila.id,
      version: fila.version,
      operacion: 'crear',
      dispositivoId: contexto.dispositivoId,
    });
    await otorgarPuntos(tx, {
      tipo: 'nota',
      puntos: PUNTOS.nota,
      descripcion: 'Nota guardada',
      referenciaId: fila.id,
      creadoEn: opciones.creadoEn,
    });
    return aNota(fila);
  });
}

export async function editarNota(
  db: BaseDeDatos,
  id: string,
  datos: NotaEditar,
  contexto: Contexto,
): Promise<Nota> {
  return db.transaction(async (tx) => {
    const [fila] = await tx
      .update(notas)
      .set({
        ...(datos.texto !== undefined && { texto: datos.texto }),
        ...(datos.etiquetas !== undefined && { etiquetas: datos.etiquetas }),
        version: sql`${notas.version} + 1`,
        modificadoEn: sql`now()`,
      })
      .where(condicionDeEscritura(id, datos.version))
      .returning();
    if (!fila) throw await errorDeEscritura(tx, id);

    await registrarCambio(tx, {
      tabla: 'notas',
      registroId: fila.id,
      version: fila.version,
      operacion: 'actualizar',
      dispositivoId: contexto.dispositivoId,
    });
    return aNota(fila);
  });
}

/** Borrado lógico: la nota sigue en la base de datos para que el borrado se sincronice. */
export async function borrarNota(
  db: BaseDeDatos,
  id: string,
  version: number | undefined,
  contexto: Contexto,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [fila] = await tx
      .update(notas)
      .set({ borrado: true, version: sql`${notas.version} + 1`, modificadoEn: sql`now()` })
      .where(condicionDeEscritura(id, version))
      .returning({ id: notas.id, version: notas.version });
    if (!fila) throw await errorDeEscritura(tx, id);

    await registrarCambio(tx, {
      tabla: 'notas',
      registroId: fila.id,
      version: fila.version,
      operacion: 'borrar',
      dispositivoId: contexto.dispositivoId,
    });
  });
}

/** Solo se escribe sobre notas no borradas y, si se indica, en la versión esperada. */
function condicionDeEscritura(id: string, version: number | undefined): SQL | undefined {
  return and(
    eq(notas.id, id),
    eq(notas.borrado, false),
    version === undefined ? undefined : eq(notas.version, version),
  );
}

/** Explica por qué no se pudo escribir: la nota no existe o tiene otra versión. */
async function errorDeEscritura(tx: Transaccion, id: string): Promise<ErrorApi> {
  const [actual] = await tx
    .select({ version: notas.version, borrado: notas.borrado })
    .from(notas)
    .where(eq(notas.id, id));
  if (!actual || actual.borrado) return noEncontrado('La nota');
  return conflictoDeVersion(actual.version);
}

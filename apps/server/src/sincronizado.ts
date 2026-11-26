import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { TablaSincronizada } from '@asistente/shared';
import { registrarCambio } from './cambios/registro';
import type { BaseDeDatos, Transaccion } from './db/conexion';
import { capturas, citas, habitos, intereses, notas, tareas } from './db/schema';
import { conflictoDeVersion, ErrorApi, noEncontrado } from './errores';

/** Quién hace el cambio. El dispositivo se rellenará cuando haya inicio de sesión por dispositivo. */
export interface Contexto {
  dispositivoId: string | null;
}

export const SIN_DISPOSITIVO: Contexto = { dispositivoId: null };

type TablaConSincronizacion =
  | typeof notas
  | typeof tareas
  | typeof citas
  | typeof habitos
  | typeof intereses
  | typeof capturas;

/**
 * Operaciones comunes a las tablas sincronizadas: crear, cambiar y borrar (borrado lógico),
 * con control de versiones y su anotación en el registro de cambios, en la misma transacción.
 */
export function tablaSincronizada<T extends TablaConSincronizacion>(
  tabla: T,
  nombre: TablaSincronizada,
  /** "La tarea", "El evento"… para los mensajes de error. */
  etiqueta: string,
) {
  type Fila = T['$inferSelect'];
  type Valores = T['$inferInsert'];
  // Todas comparten id, version y borrado; se usa una de ellas para que Drizzle conozca esas columnas.
  const columnas = tabla as unknown as typeof notas;

  async function errorDeEscritura(tx: Transaccion, id: string): Promise<ErrorApi> {
    const [actual] = await tx
      .select({ version: columnas.version, borrado: columnas.borrado })
      .from(columnas)
      .where(eq(columnas.id, id));
    if (!actual || actual.borrado) return noEncontrado(etiqueta);
    return conflictoDeVersion(actual.version);
  }

  function condicion(id: string, version: number | undefined): SQL | undefined {
    return and(
      eq(columnas.id, id),
      eq(columnas.borrado, false),
      version === undefined ? undefined : eq(columnas.version, version),
    );
  }

  return {
    async obtener(db: BaseDeDatos | Transaccion, id: string): Promise<Fila> {
      const [fila] = await db
        .select()
        .from(columnas)
        .where(and(eq(columnas.id, id), eq(columnas.borrado, false)));
      if (!fila) throw noEncontrado(etiqueta);
      return fila as unknown as Fila;
    },

    async crear(tx: Transaccion, valores: Valores, contexto: Contexto): Promise<Fila> {
      const [fila] = await tx
        .insert(columnas)
        .values(valores as typeof notas.$inferInsert)
        .onConflictDoNothing({ target: columnas.id })
        .returning();
      if (!fila) throw new ErrorApi(409, 'id_duplicado', `Ya existe un registro con ese id`);
      await registrarCambio(tx, {
        tabla: nombre,
        registroId: fila.id,
        version: fila.version,
        operacion: 'crear',
        dispositivoId: contexto.dispositivoId,
      });
      return fila as unknown as Fila;
    },

    async actualizar(
      tx: Transaccion,
      id: string,
      version: number | undefined,
      valores: Partial<Valores>,
      contexto: Contexto,
    ): Promise<Fila> {
      const [fila] = await tx
        .update(columnas)
        .set({
          ...(valores as Partial<typeof notas.$inferInsert>),
          version: sql`${columnas.version} + 1`,
          modificadoEn: sql`now()`,
        })
        .where(condicion(id, version))
        .returning();
      if (!fila) throw await errorDeEscritura(tx, id);
      await registrarCambio(tx, {
        tabla: nombre,
        registroId: fila.id,
        version: fila.version,
        operacion: 'actualizar',
        dispositivoId: contexto.dispositivoId,
      });
      return fila as unknown as Fila;
    },

    async borrar(tx: Transaccion, id: string, version: number | undefined, contexto: Contexto): Promise<void> {
      const [fila] = await tx
        .update(columnas)
        .set({ borrado: true, version: sql`${columnas.version} + 1`, modificadoEn: sql`now()` })
        .where(condicion(id, version))
        .returning({ id: columnas.id, version: columnas.version });
      if (!fila) throw await errorDeEscritura(tx, id);
      await registrarCambio(tx, {
        tabla: nombre,
        registroId: fila.id,
        version: fila.version,
        operacion: 'borrar',
        dispositivoId: contexto.dispositivoId,
      });
    },
  };
}

/** Campos sincronizados en formato de la API (fechas como texto ISO). */
export function camposComunes(fila: {
  id: string;
  creadoEn: Date;
  modificadoEn: Date;
  version: number;
  borrado: boolean;
}) {
  return {
    id: fila.id,
    creadoEn: fila.creadoEn.toISOString(),
    modificadoEn: fila.modificadoEn.toISOString(),
    version: fila.version,
    borrado: fila.borrado,
  };
}

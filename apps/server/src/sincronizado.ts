import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { TablaSincronizada } from '@asistente/shared';
import { registrarCambio } from './cambios/registro';
import type { BaseDeDatos, Transaccion } from './db/conexion';
import { capturas, citas, habitos, intereses, notas, tareas } from './db/schema';
import { conflictoDeVersion, ErrorApi, noEncontrado } from './errores';

/**
 * Quién hace la operación. Sale siempre de la sesión verificada, nunca de la petición.
 * Todas las consultas de datos de usuario filtran por `usuarioId` (ver SEGURIDAD.md).
 */
export interface Contexto {
  usuarioId: string;
  dispositivoId: string | null;
}

type TablaConSincronizacion =
  | typeof notas
  | typeof tareas
  | typeof citas
  | typeof habitos
  | typeof intereses
  | typeof capturas;

/** Condición "el registro es de este usuario" para cualquier tabla con dueño. */
export function deUsuario(tabla: { usuarioId: AnySQLiteColumn }, contexto: Contexto): SQL {
  return eq(tabla.usuarioId, contexto.usuarioId);
}

/**
 * Operaciones comunes a las tablas sincronizadas: leer, crear, cambiar y borrar (borrado lógico),
 * siempre dentro de los datos del usuario del contexto, con control de versiones y su anotación
 * en el registro de cambios (en SQLite, la secuencia del registro ya sigue el orden de escritura).
 */
export function tablaSincronizada<T extends TablaConSincronizacion>(
  tabla: T,
  nombre: TablaSincronizada,
  /** "La tarea", "El evento"… para los mensajes de error. */
  etiqueta: string,
) {
  type Fila = T['$inferSelect'];
  type Valores = Omit<T['$inferInsert'], 'usuarioId'>;
  // Todas comparten id, usuarioId, version y borrado; se usa una de ellas para que Drizzle conozca esas columnas.
  const columnas = tabla as unknown as typeof notas;

  /** El registro, solo si es del usuario. Lo de otro usuario no existe para él. */
  function suyo(id: string, contexto: Contexto): SQL | undefined {
    return and(eq(columnas.id, id), deUsuario(columnas, contexto));
  }

  async function errorDeEscritura(tx: Transaccion, id: string, contexto: Contexto): Promise<ErrorApi> {
    const [actual] = await tx
      .select({ version: columnas.version, borrado: columnas.borrado })
      .from(columnas)
      .where(suyo(id, contexto));
    if (!actual || actual.borrado) return noEncontrado(etiqueta);
    return conflictoDeVersion(actual.version);
  }

  function condicion(id: string, version: number | undefined, contexto: Contexto): SQL | undefined {
    return and(
      suyo(id, contexto),
      eq(columnas.borrado, false),
      version === undefined ? undefined : eq(columnas.version, version),
    );
  }

  return {
    async obtener(db: BaseDeDatos | Transaccion, id: string, contexto: Contexto): Promise<Fila> {
      const [fila] = await db
        .select()
        .from(columnas)
        .where(and(suyo(id, contexto), eq(columnas.borrado, false)));
      if (!fila) throw noEncontrado(etiqueta);
      return fila as unknown as Fila;
    },

    async crear(tx: Transaccion, valores: Valores, contexto: Contexto): Promise<Fila> {
      const [fila] = await tx
        .insert(columnas)
        // El dueño siempre es el usuario de la sesión: se pone el último para que nada lo sustituya.
        .values({ ...(valores as Omit<typeof notas.$inferInsert, 'usuarioId'>), usuarioId: contexto.usuarioId })
        .onConflictDoNothing({ target: columnas.id })
        .returning();
      if (!fila) throw new ErrorApi(409, 'id_duplicado', `Ya existe un registro con ese id`);
      await registrarCambio(tx, contexto, {
        tabla: nombre,
        registroId: fila.id,
        version: fila.version,
        operacion: 'crear',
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
      const { usuarioId: _ignorado, ...permitidos } = valores as Partial<typeof notas.$inferInsert>;
      const [fila] = await tx
        .update(columnas)
        .set({
          ...permitidos,
          version: sql`${columnas.version} + 1`,
          modificadoEn: new Date(),
        })
        .where(condicion(id, version, contexto))
        .returning();
      if (!fila) throw await errorDeEscritura(tx, id, contexto);
      await registrarCambio(tx, contexto, {
        tabla: nombre,
        registroId: fila.id,
        version: fila.version,
        operacion: 'actualizar',
      });
      return fila as unknown as Fila;
    },

    async borrar(tx: Transaccion, id: string, version: number | undefined, contexto: Contexto): Promise<void> {
      const [fila] = await tx
        .update(columnas)
        .set({ borrado: true, version: sql`${columnas.version} + 1`, modificadoEn: new Date() })
        .where(condicion(id, version, contexto))
        .returning({ id: columnas.id, version: columnas.version });
      if (!fila) throw await errorDeEscritura(tx, id, contexto);
      await registrarCambio(tx, contexto, {
        tabla: nombre,
        registroId: fila.id,
        version: fila.version,
        operacion: 'borrar',
      });
    },
  };
}

/** Campos sincronizados en formato de la API (fechas como texto ISO). El dueño no se devuelve. */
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

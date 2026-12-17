import type { PGlite } from '@electric-sql/pglite';
import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { SQLiteTable, getTableConfig, type SQLiteColumn } from 'drizzle-orm/sqlite-core';
import * as schema from '../db/schema';

/**
 * Pasa los datos de la base de datos del Mac (PGlite, versiones 0.3.x) a la de la nube (D1, 0.4.0).
 * Devuelve las sentencias SQL para `wrangler d1 execute --file`. Copia todo menos lo que se rehace
 * solo (las búsquedas de noticias guardadas).
 */

/** Tablas que no se copian: se rellenan solas. */
const SIN_COPIAR = new Set(['busquedas_noticias']);

/** Las tablas, de forma que cada una vaya después de aquellas a las que apunta. */
export function tablasEnOrden(): SQLiteTable[] {
  const tablas = (Object.values(schema) as unknown[]).filter((valor): valor is SQLiteTable => is(valor, SQLiteTable));
  const nombre = (tabla: SQLiteTable) => getTableName(tabla);
  const depende = new Map(
    tablas.map((tabla) => [
      nombre(tabla),
      new Set(getTableConfig(tabla).foreignKeys.map((clave) => getTableName(clave.reference().foreignTable)).filter((otra) => otra !== nombre(tabla))),
    ]),
  );
  const orden: SQLiteTable[] = [];
  const pendientes = [...tablas];
  while (pendientes.length > 0) {
    const lista = pendientes.findIndex((tabla) => [...depende.get(nombre(tabla))!].every((otra) => orden.some((hecha) => nombre(hecha) === otra)));
    if (lista < 0) throw new Error('Hay un ciclo de claves ajenas entre las tablas');
    orden.push(...pendientes.splice(lista, 1));
  }
  return orden;
}

/** Un valor como literal de SQLite. */
function literal(valor: unknown, columna: SQLiteColumn): string {
  if (valor === null || valor === undefined) return 'NULL';
  switch (columna.columnType) {
    case 'SQLiteTimestamp': {
      const fecha = valor instanceof Date ? valor : new Date(String(valor));
      if (Number.isNaN(fecha.getTime())) throw new Error(`Fecha no válida en ${columna.name}`);
      return String(fecha.getTime());
    }
    case 'SQLiteBoolean':
      return valor ? '1' : '0';
    case 'SQLiteTextJson':
      return texto(JSON.stringify(valor));
    case 'SQLiteInteger':
      if (typeof valor === 'number' || typeof valor === 'bigint') return String(valor);
      if (typeof valor === 'string' && /^-?\d+$/.test(valor)) return valor;
      throw new Error(`Número no válido en ${columna.name}`);
    default:
      // Días (date de Postgres): AAAA-MM-DD. PGlite los da como fecha a medianoche UTC.
      if (valor instanceof Date) return texto(valor.toISOString().slice(0, 10));
      return texto(String(valor));
  }
}

const texto = (valor: string) => `'${valor.replaceAll("'", "''")}'`;

export interface Exportacion {
  sql: string;
  filas: Record<string, number>;
}

export async function exportarDesdePglite(pg: PGlite): Promise<Exportacion> {
  const existentes = new Set(
    (await pg.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public'`)).rows.map(
      (fila) => fila.table_name,
    ),
  );
  if (!existentes.has('usuarios') || !existentes.has('tareas')) {
    throw new Error('Esta base de datos no parece de AssistantPro (no tiene las tablas de usuarios y tareas).');
  }
  const sentencias: string[] = ['PRAGMA defer_foreign_keys = true;'];
  const filas: Record<string, number> = {};
  for (const tabla of tablasEnOrden()) {
    const nombre = getTableName(tabla);
    if (SIN_COPIAR.has(nombre) || !existentes.has(nombre)) continue;
    const columnas = Object.values(getTableColumns(tabla)) as SQLiteColumn[];
    const enPostgres = new Set(
      (
        await pg.query<{ column_name: string }>(
          `select column_name from information_schema.columns where table_schema = 'public' and table_name = $1`,
          [nombre],
        )
      ).rows.map((fila) => fila.column_name),
    );
    const copiables = columnas.filter((columna) => enPostgres.has(columna.name));
    const faltan = columnas.filter((columna) => !enPostgres.has(columna.name) && columna.notNull && !columna.hasDefault);
    if (faltan.length > 0) throw new Error(`A la tabla ${nombre} del Mac le faltan columnas: ${faltan.map((c) => c.name).join(', ')}`);
    const lista = copiables.map((columna) => `"${columna.name}"`).join(', ');
    const { rows } = await pg.query<Record<string, unknown>>(`select ${lista} from "${nombre}"`);
    filas[nombre] = rows.length;
    // El usuario de la demo ya lo crea la migración: el del Mac lo sustituye.
    const verbo = nombre === 'usuarios' ? 'INSERT OR REPLACE' : 'INSERT';
    for (const fila of rows) {
      sentencias.push(
        `${verbo} INTO "${nombre}" (${lista}) VALUES (${copiables.map((columna) => literal(fila[columna.name], columna)).join(', ')});`,
      );
    }
  }
  return { sql: `${sentencias.join('\n')}\n`, filas };
}

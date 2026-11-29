import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { afterAll, describe, expect, it } from 'vitest';

const MIGRACIONES = path.resolve(import.meta.dirname, '../drizzle');
const temporales: string[] = [];
afterAll(() => {
  for (const carpeta of temporales) rmSync(carpeta, { recursive: true, force: true });
});

/** Copia de las migraciones hasta la número `hasta` (incluida), como si fuera una versión anterior. */
function migracionesHasta(hasta: number): string {
  const carpeta = mkdtempSync(path.join(tmpdir(), 'migraciones-'));
  temporales.push(carpeta);
  cpSync(MIGRACIONES, carpeta, { recursive: true });
  const ruta = path.join(carpeta, 'meta/_journal.json');
  const diario = JSON.parse(readFileSync(ruta, 'utf8')) as { entries: { idx: number }[] };
  diario.entries = diario.entries.filter((entrada) => entrada.idx <= hasta);
  writeFileSync(ruta, JSON.stringify(diario));
  return carpeta;
}

describe('migraciones', () => {
  it('0005: las búsquedas en español e inglés de los temas pasan a "consultas" por idioma', async () => {
    const cliente = new PGlite();
    const db = drizzle(cliente);
    // Una base de datos de la 0.3.5.
    await migrate(db, { migrationsFolder: migracionesHasta(4) });
    const usuario = '00000000-0000-4000-8000-000000000001';
    await cliente.query(
      `insert into intereses (usuario_id, nombre, consulta_es, consulta_en, color) values
        ($1, 'Los dos', 'en español', 'in english', 'azul'),
        ($1, 'Solo español', 'solo es', null, 'verde'),
        ($1, 'Solo inglés', null, 'only en', 'rojo')`,
      [usuario],
    );

    // Se actualiza a esta versión.
    await migrate(db, { migrationsFolder: MIGRACIONES });
    const { rows } = await cliente.query<{ nombre: string; consultas: unknown }>('select nombre, consultas from intereses order by nombre');
    expect(rows).toEqual([
      { nombre: 'Los dos', consultas: { es: 'en español', en: 'in english' } },
      { nombre: 'Solo español', consultas: { es: 'solo es' } },
      { nombre: 'Solo inglés', consultas: { en: 'only en' } },
    ]);
    const columnas = await cliente.query<{ column_name: string }>(
      `select column_name from information_schema.columns where table_name = 'intereses'`,
    );
    expect(columnas.rows.map((fila) => fila.column_name)).not.toContain('consulta_es');
    await cliente.close();
  });
});

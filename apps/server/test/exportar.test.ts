import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@libsql/client';
import { drizzle as drizzlePg } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate as migrarSqlite } from 'drizzle-orm/libsql/migrator';
import { describe, expect, it } from 'vitest';
import { exportarDesdePglite } from '../src/herramientas/exportar';
import * as schema from '../src/db/schema';

const U = '11111111-1111-4111-8111-111111111111';

describe('pasar los datos del Mac (Postgres 0.3.12) a la nube (SQLite)', () => {
  it('copia usuarios, sesiones, tareas, notas, hábitos y citas con sus tipos', async () => {
    const pg = new PGlite();
    await migrate(drizzlePg(pg), { migrationsFolder: path.resolve(import.meta.dirname, 'fixtures/postgres-0.3.12') });
    await pg.exec(`
      insert into usuarios (id, email, rol, google_sub, nombre) values ('${U}', 'ana@ejemplo.com', 'admin', 'sub-ana', 'Ana O''Neill');
      insert into dispositivos (usuario_id, nombre, token_hash, caduca_en) values ('${U}', 'Mac', 'huella', now() + interval '30 days');
      insert into cuentas_google (usuario_id, refresh_token_cifrado, alcances, calendario_sync_token) values ('${U}', 'v1.cifrado', 'openid', 'token-sync');
      insert into tareas (usuario_id, titulo, fecha_limite, recordatorio) values ('${U}', 'Con fecha', '2026-12-24', null);
      insert into tareas (usuario_id, titulo, recordatorio) values ('${U}', 'Sin fecha', '{"frecuencia":"semanal","hora":"09:00","dia":3,"desde":"2026-12-01"}');
      insert into notas (usuario_id, texto, etiquetas) values ('${U}', 'Nota', '{trabajo,ideas}');
      insert into habitos (usuario_id, nombre, dias) values ('${U}', 'Leer', '{1,3,5}');
      insert into citas (usuario_id, titulo, inicio, fin, google_evento_id) values ('${U}', 'Médico', '2026-12-20T09:00:00Z', '2026-12-20T10:00:00Z', 'g1');
      insert into intereses (usuario_id, nombre, consultas) values ('${U}', 'IA', '{"es":"inteligencia artificial"}');
      insert into ajustes (usuario_id, clave, valor) values ('${U}', 'idiomasNoticias', '["es","en"]');
    `);
    const { sql, filas } = await exportarDesdePglite(pg);
    await pg.close();
    if (process.env.GUARDAR_EXPORTACION) (await import('node:fs')).writeFileSync(process.env.GUARDAR_EXPORTACION, sql);
    expect(filas).toMatchObject({ usuarios: 2, tareas: 2, notas: 1, habitos: 1, citas: 1, dispositivos: 1 });
    expect(sql).not.toContain('busquedas_noticias');

    const cliente = createClient({ url: ':memory:' });
    const db = drizzle(cliente, { schema });
    await migrarSqlite(db, { migrationsFolder: path.resolve(import.meta.dirname, '../drizzle') });
    await cliente.executeMultiple(sql);

    const [ana] = await db.select().from(schema.usuarios).where((await import('drizzle-orm')).eq(schema.usuarios.id, U));
    expect(ana).toMatchObject({ email: 'ana@ejemplo.com', nombre: "Ana O'Neill", rol: 'admin', activo: true });
    expect(ana!.creadoEn).toBeInstanceOf(Date);
    const tareas = await db.select().from(schema.tareas);
    expect(tareas.find((t) => t.titulo === 'Con fecha')!.fechaLimite).toBe('2026-12-24');
    expect(tareas.find((t) => t.titulo === 'Sin fecha')!.recordatorio).toEqual({ frecuencia: 'semanal', hora: '09:00', dia: 3, desde: '2026-12-01' });
    expect((await db.select().from(schema.notas))[0]!.etiquetas).toEqual(['trabajo', 'ideas']);
    expect((await db.select().from(schema.habitos))[0]!.dias).toEqual([1, 3, 5]);
    expect((await db.select().from(schema.citas))[0]!.inicio.toISOString()).toBe('2026-12-20T09:00:00.000Z');
    expect((await db.select().from(schema.cuentasGoogle))[0]).toMatchObject({ refreshTokenCifrado: 'v1.cifrado', calendarioSyncToken: 'token-sync' });
    expect((await db.select().from(schema.intereses))[0]!.consultas).toEqual({ es: 'inteligencia artificial' });
    expect((await db.select().from(schema.ajustes))[0]!.valor).toEqual(['es', 'en']);
    expect((await db.select().from(schema.dispositivos))[0]!.revocado).toBe(false);
    cliente.close();
  });
});

describe('primer arranque de la 0.4.0 en el Mac', () => {
  it('pasa sola la base de datos antigua (PGlite) a la nueva, y la deja como copia', async () => {
    const { mkdtempSync, rmSync, existsSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { abrirBaseDeDatos } = await import('../src/db/local');
    const { datosDeLaVersionAnterior } = await import('../src/herramientas/version-anterior');
    const datosDir = mkdtempSync(path.join(tmpdir(), 'datos-'));
    try {
      const pg = new PGlite(datosDir);
      await migrate(drizzlePg(pg), { migrationsFolder: path.resolve(import.meta.dirname, 'fixtures/postgres-0.3.12') });
      await pg.exec(`insert into usuarios (id, email, rol, google_sub) values ('${U}', 'ana@ejemplo.com', 'admin', 'sub-ana');
        insert into tareas (usuario_id, titulo) values ('${U}', 'Tarea de siempre');`);
      await pg.close();

      const abrir = () =>
        abrirBaseDeDatos({
          archivo: path.join(datosDir, 'asistente.db'),
          migracionesDir: path.resolve(import.meta.dirname, '../drizzle'),
          datosIniciales: () => datosDeLaVersionAnterior(datosDir),
        });
      const conexion = await abrir();
      expect((await conexion.db.select().from(schema.tareas)).map((tarea) => tarea.titulo)).toEqual(['Tarea de siempre']);
      await conexion.db.insert(schema.tareas).values({ usuarioId: U, titulo: 'Nueva' });
      await conexion.cerrar();
      expect(existsSync(path.join(datosDir, 'PG_VERSION'))).toBe(true);

      // Al volver a arrancar no se copia otra vez.
      const otraVez = await abrir();
      expect(await otraVez.db.select().from(schema.tareas)).toHaveLength(2);
      await otraVez.cerrar();
    } finally {
      rmSync(datosDir, { recursive: true, force: true });
    }
  });
});

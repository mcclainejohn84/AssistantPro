import path from 'node:path';
import type { InjectOptions } from 'fastify';
import { construirApp } from '../src/app';
import { abrirBaseDeDatos } from '../src/db/conexion';

export const TOKEN = 'token-de-prueba';

/** Servidor con una base de datos PGlite en memoria, recién migrada. */
export async function crearEntorno() {
  const conexion = await abrirBaseDeDatos({
    databaseUrl: undefined,
    datosDir: null,
    migracionesDir: path.resolve(import.meta.dirname, '../drizzle'),
  });
  const app = construirApp({ db: conexion.db, apiToken: TOKEN });
  await app.ready();

  return {
    app,
    db: conexion.db,
    /** Petición autenticada con el token de prueba. */
    peticion: (opciones: InjectOptions) =>
      app.inject({
        ...opciones,
        headers: { authorization: `Bearer ${TOKEN}`, ...opciones.headers },
      }),
    cerrar: async () => {
      await app.close();
      await conexion.cerrar();
    },
  };
}

export type Entorno = Awaited<ReturnType<typeof crearEntorno>>;

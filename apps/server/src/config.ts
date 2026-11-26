import path from 'node:path';

/** Puerto por defecto. El 3000 se evita porque lo usan otras aplicaciones del usuario. */
export const PUERTO_POR_DEFECTO = 3050;

export interface Config {
  puerto: number;
  host: string;
  apiToken: string;
  /** Cadena de conexión de Postgres (Neon). Si falta, se usa PGlite en `datosDir`. */
  databaseUrl: string | undefined;
  datosDir: string;
  migracionesDir: string;
  /** Cargar los datos de demostración en el primer arranque (DATOS_DEMO=no para desactivarlo). */
  datosDemo: boolean;
  produccion: boolean;
}

/** Lee la configuración de las variables de entorno (y del archivo .env si existe). */
export function leerConfig(entorno: NodeJS.ProcessEnv = process.env): Config {
  const produccion = entorno.NODE_ENV === 'production';

  let apiToken = entorno.API_TOKEN?.trim() ?? '';
  if (!apiToken) {
    if (produccion) {
      throw new Error('Falta API_TOKEN. Configúralo antes de arrancar el servidor en producción.');
    }
    apiToken = 'desarrollo';
    console.warn('Aviso: API_TOKEN no está configurado; en desarrollo se usa el token "desarrollo".');
  }

  const puerto = Number(entorno.PUERTO?.trim() || PUERTO_POR_DEFECTO);
  if (!Number.isInteger(puerto) || puerto <= 0) {
    throw new Error(`PUERTO no es válido: ${entorno.PUERTO}`);
  }

  return {
    puerto,
    host: entorno.HOST?.trim() || '127.0.0.1',
    apiToken,
    databaseUrl: entorno.DATABASE_URL?.trim() || undefined,
    datosDir: path.resolve(entorno.DATOS_DIR?.trim() || '.datos-dev'),
    migracionesDir: path.resolve(entorno.MIGRACIONES_DIR?.trim() || 'drizzle'),
    datosDemo: entorno.DATOS_DEMO?.trim().toLowerCase() !== 'no',
    produccion,
  };
}

/** Carga el archivo .env de la carpeta actual, si existe. */
export function cargarArchivoEnv(): void {
  try {
    process.loadEnvFile();
  } catch {
    // Sin .env: se usan las variables de entorno del sistema.
  }
}

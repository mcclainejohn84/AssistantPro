import { construirApp } from './app';
import { cargarArchivoEnv, leerConfig } from './config';
import { abrirBaseDeDatos, type ConexionAbierta } from './db/conexion';

cargarArchivoEnv();
const config = leerConfig();

let conexion: ConexionAbierta;
try {
  conexion = await abrirBaseDeDatos({
    databaseUrl: config.databaseUrl,
    datosDir: config.datosDir,
    migracionesDir: config.migracionesDir,
  });
} catch (error) {
  console.error('No se pudo abrir la base de datos. Revisa DATABASE_URL en el archivo .env.');
  console.error(error);
  process.exit(1);
}

const app = construirApp({
  db: conexion.db,
  apiToken: config.apiToken,
  logger: config.produccion
    ? { level: 'info' }
    : {
        level: 'info',
        transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname', singleLine: true } },
      },
});

async function cerrar(senal: string) {
  app.log.info(`Recibida ${senal}: cerrando el servidor`);
  await app.close();
  await conexion.cerrar();
  process.exit(0);
}
process.once('SIGINT', () => void cerrar('SIGINT'));
process.once('SIGTERM', () => void cerrar('SIGTERM'));

await app.listen({ port: config.puerto, host: config.host });
app.log.info(`Base de datos: ${conexion.descripcion}`);

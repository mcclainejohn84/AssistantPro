import { construirApp } from './app';
import { cargarArchivoEnv, leerConfig } from './config';
import { abrirBaseDeDatos, type ConexionAbierta } from './db/conexion';
import { cargarDemoSiHaceFalta } from './demo/cargar';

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

if (config.datosDemo && (await cargarDemoSiHaceFalta(conexion.db))) {
  console.log('Primer arranque: datos de demostración cargados (se pueden restablecer desde Ajustes).');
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

try {
  await app.listen({ port: config.puerto, host: config.host });
} catch (error) {
  if ((error as NodeJS.ErrnoException).code === 'EADDRINUSE') {
    console.error(
      `\nEl puerto ${config.puerto} ya está en uso. Seguramente el servidor ya está arrancado en otra ventana de Terminal, o ese puerto lo usa otro programa.` +
        '\nCierra el otro o usa otro puerto: pon, por ejemplo, PUERTO=3051 en apps/server/.env\n',
    );
  } else {
    console.error('No se pudo arrancar el servidor:', error);
  }
  await conexion.cerrar();
  process.exit(1);
}
app.log.info(`Base de datos: ${conexion.descripcion}`);

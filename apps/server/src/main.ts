import { construirApp } from './app';
import { claveLocal, crearCifrador } from './cifrado';
import { cargarArchivoEnv, leerConfig, type Config } from './config';
import { abrirBaseDeDatos, type ConexionAbierta } from './db/conexion';
import { ID_PROPIETARIO } from './db/schema';
import { cargarDemoSiHaceFalta } from './demo/cargar';
import { crearProveedorGoogle } from './google/proveedor';

cargarArchivoEnv();
let config: Config;
try {
  config = leerConfig();
} catch (error) {
  console.error(`\nNo se puede arrancar el servidor: ${(error as Error).message}\n`);
  process.exit(1);
}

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

// Los datos de ejemplo son de la demo del modo local. Las cuentas de Google empiezan vacías.
if (config.entradaLocal && config.datosDemo && (await cargarDemoSiHaceFalta(conexion.db, { usuarioId: ID_PROPIETARIO, dispositivoId: null }))) {
  console.log('Primer arranque: datos de demostración cargados (se pueden restablecer desde Ajustes).');
}

const google = config.google
  ? {
      proveedor: crearProveedorGoogle(config.google),
      cifrador: crearCifrador(config.claveCifrado ?? claveLocal(config.datosDir)),
      adminEmail: config.adminEmail,
      urlPublica: config.urlPublica,
    }
  : undefined;

const { app } = construirApp({
  db: conexion.db,
  modo: config.modo,
  entradaLocal: config.entradaLocal,
  google,
  hostsPermitidos: config.hostsPermitidos,
  sincronizacionPeriodica: true,
  logger: {
    level: 'info',
    // Nunca se registran las cabeceras (llevan el token) ni la parte "?…" de la URL (en la vuelta
    // de Google lleva el código de autorización).
    serializers: {
      req: (peticion: { method: string; url: string }) => ({ method: peticion.method, url: peticion.url.split('?')[0] }),
    },
    ...(!config.produccion && {
      transport: { target: 'pino-pretty', options: { ignore: 'pid,hostname', singleLine: true } },
    }),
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
app.log.info(
  config.modo === 'google'
    ? `Acceso con Google (solo con invitación). Administrador: ${config.adminEmail}` +
        (config.entradaLocal ? '. En este equipo también se puede entrar en modo local (la demo).' : '')
    : 'Modo local: sin Google configurado, solo la demo y solo desde este equipo',
);

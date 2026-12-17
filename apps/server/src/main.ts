import type { IncomingMessage } from 'node:http';
import { serve } from '@hono/node-server';
import { construirApp } from './app';
import { crearCifrador } from './cifrado';
import { claveLocal } from './clave-local';
import { cargarArchivoEnv, leerConfig, type Config } from './config';
import { abrirBaseDeDatos, type ConexionAbierta } from './db/local';
import { registroConsola } from './http/enrutador';
import { datosDeLaVersionAnterior } from './herramientas/version-anterior';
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
    archivo: config.archivoBaseDeDatos,
    datosIniciales: () => datosDeLaVersionAnterior(config.datosDir),
    migracionesDir: config.migracionesDir,
  });
} catch (error) {
  console.error(`No se pudo abrir la base de datos (${config.archivoBaseDeDatos}).`);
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
  log: registroConsola,
  // Solo se confía en la IP de la conexión: nadie puede hacerse pasar por 127.0.0.1 con cabeceras.
  ipDe: (c) => (c.env as { incoming?: IncomingMessage }).incoming?.socket.remoteAddress ?? 'desconocida',
});
await app.ready();

const servidorHttp = serve({ fetch: app.fetch, port: config.puerto, hostname: config.host }, () => {
  app.log.info(`Servidor escuchando en http://${config.host}:${config.puerto}`);
  app.log.info(`Base de datos: ${conexion.descripcion}`);
  app.log.info(
    config.modo === 'google'
      ? `Acceso con Google (solo con invitación). Administrador: ${config.adminEmail}` +
          (config.entradaLocal ? '. En este equipo también se puede entrar en modo local (la demo).' : '')
      : 'Modo local: sin Google configurado, solo la demo y solo desde este equipo',
  );
});

servidorHttp.on('error', async (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `\nEl puerto ${config.puerto} ya está en uso. Seguramente el servidor ya está arrancado en otra ventana de Terminal, o ese puerto lo usa otro programa.` +
        '\nCierra el otro o usa otro puerto: pon, por ejemplo, PUERTO=3051 en apps/server/.env\n',
    );
  } else {
    console.error('No se pudo arrancar el servidor:', error);
  }
  await conexion.cerrar();
  process.exit(1);
});

async function cerrar(senal: string) {
  app.log.info(`Recibida ${senal}: cerrando el servidor`);
  servidorHttp.close();
  await app.close();
  await conexion.cerrar();
  process.exit(0);
}
process.once('SIGINT', () => void cerrar('SIGINT'));
process.once('SIGTERM', () => void cerrar('SIGTERM'));

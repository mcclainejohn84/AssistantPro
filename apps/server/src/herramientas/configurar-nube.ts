/**
 * pnpm nube:configurar  (desde la carpeta del proyecto, en el Mac)
 *
 * Pone en marcha el servidor en Cloudflare, paso a paso:
 * 1. Inicia sesión en Cloudflare (se abre el navegador), si hace falta.
 * 2. Crea las tablas en la base de datos de la nube (D1).
 * 3. Sube el servidor (Worker) y averigua su dirección.
 * 4. Guarda los secretos en Cloudflare leyéndolos de apps/server/.env y de .datos-dev: no se
 *    escriben en pantalla ni pasan por ningún chat ni por GitHub.
 * 5. Copia tus datos del Mac a la nube (solo si la nube está vacía).
 * 6. Apunta la dirección en apps/server/.env (NUBE_URL) para que la app de escritorio la use.
 *
 * Se puede repetir: lo que ya está hecho no se rehace (los datos solo se copian una vez).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

const carpeta = path.resolve(import.meta.dirname, '../..');
const rutaEnv = path.join(carpeta, '.env');
const datosDir = path.join(carpeta, '.datos-dev');

function wrangler(argumentos: string[], opciones: { entrada?: string; capturar?: boolean } = {}) {
  const resultado = spawnSync('pnpm', ['exec', 'wrangler', ...argumentos], {
    cwd: carpeta,
    input: opciones.entrada,
    stdio: [opciones.entrada !== undefined ? 'pipe' : 'inherit', opciones.capturar ? 'pipe' : 'inherit', 'inherit'],
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  });
  return { ok: resultado.status === 0, salida: resultado.stdout ?? '' };
}

function paso(texto: string) {
  console.log(`\n▶ ${texto}`);
}

function parar(texto: string): never {
  console.error(`\n✘ ${texto}\n`);
  process.exit(1);
}

// --- Configuración del Mac (sin enseñar ningún valor) ---
if (!existsSync(rutaEnv)) parar(`No encuentro ${rutaEnv}.`);
const textoEnv = readFileSync(rutaEnv, 'utf8');
const env = parseEnv(textoEnv) as Record<string, string | undefined>;
const leer = (nombre: string) => env[nombre]?.trim() || undefined;
const faltan = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'ADMIN_EMAIL'].filter((nombre) => !leer(nombre));
if (faltan.length > 0) parar(`Faltan en apps/server/.env: ${faltan.join(', ')}`);
// La clave que cifra los tokens de Google tiene que ser la misma, o los datos copiados no servirían.
const archivoClave = path.join(datosDir, 'clave-cifrado');
const clave = leer('CLAVE_CIFRADO') ?? (existsSync(archivoClave) ? readFileSync(archivoClave, 'utf8').trim() : undefined);
if (!clave) parar('No encuentro la clave de cifrado (CLAVE_CIFRADO en .env o .datos-dev/clave-cifrado).');

// --- 1. Sesión en Cloudflare ---
paso('Cuenta de Cloudflare');
if (/not authenticated|not logged in/i.test(wrangler(['whoami'], { capturar: true }).salida)) {
  console.log('Se abre el navegador para que entres en Cloudflare y des permiso.');
  if (!wrangler(['login']).ok) parar('No se pudo iniciar sesión en Cloudflare.');
}

// --- 2. Tablas ---
paso('Base de datos de la nube: crear o actualizar las tablas');
if (!wrangler(['d1', 'migrations', 'apply', 'DB', '--remote']).ok) parar('No se pudieron crear las tablas en D1.');

// --- 3. Servidor ---
paso('Subir el servidor');
const despliegue = wrangler(['deploy'], { capturar: true });
process.stdout.write(despliegue.salida);
if (!despliegue.ok) parar('No se pudo subir el servidor.');
const url = /https:\/\/assistantpro\.[a-z0-9-]+\.workers\.dev/i.exec(despliegue.salida)?.[0];
if (!url) parar('El servidor se ha subido, pero no encuentro su dirección en la salida de wrangler.');

// --- 4. Secretos ---
paso('Guardar los secretos en Cloudflare (sin enseñarlos)');
const secretos = {
  GOOGLE_CLIENT_ID: leer('GOOGLE_CLIENT_ID'),
  GOOGLE_CLIENT_SECRET: leer('GOOGLE_CLIENT_SECRET'),
  ADMIN_EMAIL: leer('ADMIN_EMAIL'),
  URL_PUBLICA: url,
  CLAVE_CIFRADO: clave,
};
if (!wrangler(['secret', 'bulk'], { entrada: JSON.stringify(secretos), capturar: true }).ok) parar('No se pudieron guardar los secretos.');
console.log(`Guardados: ${Object.keys(secretos).join(', ')}`);

// --- 5. Datos ---
paso('Tus datos');
const cuenta = wrangler(['d1', 'execute', 'DB', '--remote', '--json', '--command', 'SELECT count(*) AS n FROM usuarios WHERE google_sub IS NOT NULL'], {
  capturar: true,
});
const usuariosEnNube = Number(/"n":\s*(\d+)/.exec(cuenta.salida)?.[1] ?? 'NaN');
if (!cuenta.ok || Number.isNaN(usuariosEnNube)) parar('No se pudo consultar la base de datos de la nube.');
if (usuariosEnNube > 0) {
  console.log('La nube ya tiene datos: no se copia nada (para no duplicar).');
} else if (!existsSync(path.join(datosDir, 'PG_VERSION'))) {
  console.log('No hay datos en el Mac que copiar: la nube empieza vacía.');
} else {
  const exportar = spawnSync('pnpm', ['exec', 'tsx', 'src/herramientas/exportar-a-nube.ts'], { cwd: carpeta, stdio: 'inherit' });
  if (exportar.status !== 0) parar('No se pudieron preparar los datos del Mac.');
  if (!wrangler(['d1', 'execute', 'DB', '--remote', '--file', path.join(datosDir, 'nube-datos.sql')]).ok) {
    parar('No se pudieron copiar los datos a la nube. Tus datos del Mac siguen intactos.');
  }
  console.log('Datos copiados. Los del Mac se quedan como copia de seguridad.');
}

// --- 6. La app de escritorio usa la nube ---
const linea = `NUBE_URL=${url}`;
const nuevoEnv = /^NUBE_URL=.*$/m.test(textoEnv)
  ? textoEnv.replace(/^NUBE_URL=.*$/m, linea)
  : `${textoEnv.replace(/\n?$/, '\n')}\n# Servidor en Cloudflare: la app de escritorio lo usa (bórralo para volver al servidor del Mac).\n${linea}\n`;
writeFileSync(rutaEnv, nuevoEnv);

console.log(`
✔ Servidor en la nube: ${url}

Falta un paso en Google Cloud (una sola vez): en «APIs y servicios → Credenciales», abre tu
cliente OAuth y añade en «URIs de redirección autorizados»:

    ${url}/auth/google/callback

Después abre la app con:  pnpm app
`);

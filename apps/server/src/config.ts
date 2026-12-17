import path from 'node:path';
import { CorreoSchema, type ModoAcceso } from '@asistente/shared';

/** Puerto por defecto. El 3000 se evita porque lo usan otras aplicaciones del usuario. */
export const PUERTO_POR_DEFECTO = 3050;

const HOSTS_LOCALES = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

export interface Config {
  puerto: number;
  host: string;
  /**
   * google: se entra con Google y solo con invitación.
   * local: sin Google configurado; un único usuario y el servidor solo escucha en este equipo.
   */
  modo: ModoAcceso;
  /**
   * Se puede entrar en modo local (la demo, sin Google), además de con Google si está configurado.
   * Solo cuando el servidor escucha en este equipo y no es producción. ENTRADA_LOCAL=no lo quita.
   */
  entradaLocal: boolean;
  google: { clientId: string; clientSecret: string } | null;
  /** Correo del administrador (modo Google): entra sin invitación y puede invitar. */
  adminEmail: string | null;
  /** Dirección por la que se llega al servidor (para la vuelta de Google). */
  urlPublica: string;
  /** Hosts aceptados en la cabecera Host (protege del "DNS rebinding"). */
  hostsPermitidos: string[];
  /** Clave de cifrado de los tokens de Google (base64, 32 bytes). En desarrollo puede faltar. */
  claveCifrado: string | null;
  /** Carpeta de los datos locales: la base de datos SQLite y la clave de cifrado de desarrollo. */
  datosDir: string;
  /** Archivo SQLite de la base de datos local. */
  archivoBaseDeDatos: string;
  migracionesDir: string;
  /** Cargar los datos de demostración en el primer arranque (DATOS_DEMO=no para desactivarlo). */
  datosDemo: boolean;
  produccion: boolean;
}

const leer = (entorno: NodeJS.ProcessEnv, nombre: string) => entorno[nombre]?.trim() || undefined;

/** Lee la configuración de las variables de entorno (y del archivo .env si existe) y la valida. */
export function leerConfig(entorno: NodeJS.ProcessEnv = process.env): Config {
  const produccion = entorno.NODE_ENV === 'production';

  const puerto = Number(leer(entorno, 'PUERTO') ?? PUERTO_POR_DEFECTO);
  if (!Number.isInteger(puerto) || puerto <= 0 || puerto > 65535) {
    throw new Error(`PUERTO no es válido: ${entorno.PUERTO}`);
  }
  const host = leer(entorno, 'HOST') ?? '127.0.0.1';

  const clientId = leer(entorno, 'GOOGLE_CLIENT_ID');
  const clientSecret = leer(entorno, 'GOOGLE_CLIENT_SECRET');
  if (!!clientId !== !!clientSecret) {
    throw new Error('Para entrar con Google hacen falta GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET (los dos).');
  }
  const modo: ModoAcceso = clientId ? 'google' : 'local';

  let adminEmail: string | null = null;
  const adminTexto = leer(entorno, 'ADMIN_EMAIL');
  if (adminTexto) {
    const correo = CorreoSchema.safeParse(adminTexto);
    if (!correo.success) throw new Error(`ADMIN_EMAIL no es un correo válido: ${adminTexto}`);
    adminEmail = correo.data;
  }
  if (modo === 'google' && !adminEmail) {
    throw new Error('Falta ADMIN_EMAIL: el correo de Google del administrador, que es quien puede invitar.');
  }

  if (modo === 'local' && produccion) {
    throw new Error('En producción hay que configurar el acceso con Google (GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET).');
  }
  if (modo === 'local' && !HOSTS_LOCALES.has(host)) {
    throw new Error(
      `Sin acceso con Google configurado, el servidor solo puede escuchar en este equipo (HOST=127.0.0.1), no en ${host}.`,
    );
  }

  const urlPublica = (leer(entorno, 'URL_PUBLICA') ?? `http://127.0.0.1:${puerto}`).replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(urlPublica);
  } catch {
    throw new Error(`URL_PUBLICA no es una dirección válida: ${urlPublica}`);
  }
  if (url.protocol !== 'https:' && !HOSTS_LOCALES.has(url.hostname)) {
    throw new Error('URL_PUBLICA tiene que usar https:// (solo se permite http:// en este equipo).');
  }

  if (!HOSTS_LOCALES.has(host) && url.protocol !== 'https:') {
    throw new Error(
      `Para escuchar fuera de este equipo (HOST=${host}), URL_PUBLICA tiene que ser la dirección https:// pública: sin cifrar, las sesiones viajarían a la vista.`,
    );
  }

  // La entrada local da la demo sin contraseña: solo si el servidor no es accesible desde fuera.
  // Eso es: escucha solo en este equipo, su dirección pública también es de este equipo (si no,
  // habría un proxy o un túnel delante y todo parecería venir de 127.0.0.1) y no es producción.
  const entradaLocalTexto = leer(entorno, 'ENTRADA_LOCAL')?.toLowerCase();
  if (entradaLocalTexto && !['si', 'sí', 'no'].includes(entradaLocalTexto)) {
    throw new Error(`ENTRADA_LOCAL tiene que ser "si" o "no", no "${entorno.ENTRADA_LOCAL}".`);
  }
  const puedeEntradaLocal = HOSTS_LOCALES.has(host) && HOSTS_LOCALES.has(url.hostname) && !produccion;
  if (modo === 'local' && !puedeEntradaLocal) {
    throw new Error('Sin acceso con Google configurado, el servidor solo puede usarse en este equipo: URL_PUBLICA tiene que ser http://127.0.0.1.');
  }
  if (entradaLocalTexto && entradaLocalTexto !== 'no' && !puedeEntradaLocal) {
    throw new Error(
      'ENTRADA_LOCAL solo se puede activar con el servidor solo en este equipo (HOST y URL_PUBLICA en 127.0.0.1) y fuera de producción.',
    );
  }
  const entradaLocal = puedeEntradaLocal && entradaLocalTexto !== 'no';
  if (modo === 'local' && !entradaLocal) {
    throw new Error('Sin Google configurado y con ENTRADA_LOCAL=no no habría forma de entrar. Configura Google o quita ENTRADA_LOCAL.');
  }

  const hostsPermitidos = [
    url.host,
    ...['127.0.0.1', 'localhost', '[::1]'].map((nombre) => `${nombre}:${puerto}`),
  ];

  const claveCifrado = leer(entorno, 'CLAVE_CIFRADO') ?? null;
  if (produccion && !claveCifrado) {
    throw new Error('Falta CLAVE_CIFRADO (genera una con: openssl rand -base64 32).');
  }

  const datosDir = path.resolve(leer(entorno, 'DATOS_DIR') ?? '.datos-dev');
  return {
    puerto,
    host,
    modo,
    entradaLocal,
    google: clientId && clientSecret ? { clientId, clientSecret } : null,
    adminEmail,
    urlPublica,
    hostsPermitidos: [...new Set(hostsPermitidos)],
    claveCifrado,
    datosDir,
    archivoBaseDeDatos: path.join(datosDir, 'asistente.db'),
    migracionesDir: path.resolve(leer(entorno, 'MIGRACIONES_DIR') ?? 'drizzle'),
    datosDemo: leer(entorno, 'DATOS_DEMO')?.toLowerCase() !== 'no',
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

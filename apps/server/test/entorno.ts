import { createHash, randomBytes } from 'node:crypto';
import path from 'node:path';
import type { IdentidadGoogle } from '../src/google/proveedor';
import { construirApp } from '../src/app';
import { crearSesion } from '../src/auth/sesiones';
import { crearCifrador, generarClave } from '../src/cifrado';
import { abrirBaseDeDatos } from '../src/db/local';
import type { OpcionesInyectar } from '../src/http/enrutador';
import { ID_PROPIETARIO, usuarios } from '../src/db/schema';
import type { Descargar } from '../src/noticias/servicio';
import type { Traducir } from '../src/noticias/traductor';
import { crearGoogleFalso } from './google-falso';

export const ADMIN = 'admin@ejemplo.com';
export const URL_PUBLICA = 'http://127.0.0.1:3050';

/** Sin conexión por defecto: las pruebas nunca dependen de internet. */
const sinConexion: Descargar = async () => {
  throw new Error('Sin conexión en las pruebas');
};

interface OpcionesEntorno {
  descargar?: Descargar;
  /** Traductor de los temas (por defecto, sin conexión: no traduce nada). */
  traducir?: Traducir;
  modo?: 'google' | 'local';
  /** Con Google, permitir también la entrada local (como en el Mac con Google configurado). */
  entradaLocal?: boolean;
  hostsPermitidos?: string[] | null;
  /** Búsquedas de noticias por petición (como en la nube). Por defecto, todas. */
  presupuestoNoticias?: number;
  /** Límites reales de peticiones (por defecto se multiplican para poder repetir flujos). */
  limitesReales?: boolean;
}

/**
 * Servidor con una base de datos SQLite temporal, recién migrada, y un Google de mentira.
 * `peticion` va con la sesión del usuario propietario (el de los datos de la 0.2.x).
 */
export async function crearEntorno({
  descargar = sinConexion,
  traducir = async () => null,
  modo = 'google',
  entradaLocal = modo === 'local',
  hostsPermitidos = null,
  limitesReales = false,
  presupuestoNoticias,
}: OpcionesEntorno = {}) {
  const conexion = await abrirBaseDeDatos({
    archivo: null,
    migracionesDir: path.resolve(import.meta.dirname, '../drizzle'),
  });
  const google = crearGoogleFalso();
  const construida = construirApp({
    db: conexion.db,
    modo,
    entradaLocal,
    google:
      modo === 'google'
        ? { proveedor: google.proveedor, cifrador: crearCifrador(generarClave()), adminEmail: ADMIN, urlPublica: URL_PUBLICA }
        : undefined,
    hostsPermitidos,
    limitePeticiones: limitesReales ? 600 : 100_000,
    multiplicadorLimites: limitesReales ? 1 : 1000,
    noticias: { descargar, presupuesto: presupuestoNoticias },
    traducir,
  });
  const { app } = construida;
  await app.ready();

  const { token } = await crearSesion(conexion.db, { usuarioId: ID_PROPIETARIO, nombre: 'Pruebas', plataforma: 'mac' });

  const conToken =
    (tokenDeSesion: string) =>
    (opciones: OpcionesInyectar) =>
      app.inject({ ...opciones, headers: { authorization: `Bearer ${tokenDeSesion}`, ...opciones.headers } });

  /** Crea un usuario con su sesión, sin pasar por Google (para probar el aislamiento). */
  async function nuevoUsuario(email: string, rol: 'admin' | 'usuario' = 'usuario') {
    const [usuario] = await conexion.db.insert(usuarios).values({ email, rol, googleSub: `sub-${email}` }).returning();
    const sesion = await crearSesion(conexion.db, { usuarioId: usuario!.id, nombre: 'Pruebas', plataforma: 'mac' });
    return { usuarioId: usuario!.id, token: sesion.token, peticion: conToken(sesion.token) };
  }

  /** Recorre el inicio de sesión con Google entero, como la app de escritorio. */
  async function entrarConGoogle(quien: IdentidadGoogle, opciones: { alcances?: string[] } = {}) {
    const verificador = randomBytes(32).toString('base64url');
    const desafio = createHash('sha256').update(verificador).digest('base64url');
    const inicio = await app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 45_678, desafio, dispositivo: 'Mac de pruebas', plataforma: 'mac' },
    });
    const { solicitudId, url } = inicio.json() as { solicitudId: string; url: string };
    const { state, code } = google.autorizar(url, quien, opciones.alcances);
    const vuelta = await app.inject({ method: 'GET', url: `/auth/google/callback?${new URLSearchParams({ state, code })}` });
    const destino = vuelta.headers.location ? new URL(String(vuelta.headers.location)) : null;
    const codigo = destino?.searchParams.get('codigo') ?? null;
    const error = destino?.searchParams.get('error') ?? null;
    const canjear = (datos: { codigo?: string; verificador?: string } = {}) =>
      app.inject({
        method: 'POST',
        url: '/auth/google/canjear',
        payload: { solicitudId, codigo: datos.codigo ?? codigo, verificador: datos.verificador ?? verificador },
      });
    let token: string | null = null;
    let recordatorio: string | null = null;
    if (codigo) {
      const respuesta = await canjear();
      if (respuesta.statusCode === 200) ({ token, recordatorio } = respuesta.json());
    }
    return { solicitudId, state, code, vuelta, destino, codigo, error, verificador, canjear, token, recordatorio, peticion: token ? conToken(token) : null };
  }

  return {
    app,
    db: conexion.db,
    google,
    construida,
    token,
    /** Petición autenticada como el usuario propietario. */
    peticion: conToken(token),
    conToken,
    nuevoUsuario,
    entrarConGoogle,
    cerrar: async () => {
      await app.close();
      await conexion.cerrar();
    },
  };
}

export type Entorno = Awaited<ReturnType<typeof crearEntorno>>;

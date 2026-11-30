import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type { ModoAcceso } from '@asistente/shared';
import paquete from '../package.json' with { type: 'json' };
import { exigirSesion } from './auth/peticion';
import { cerrarSesionesSinEntrada } from './auth/sesiones';
import { rutasAccesoPrivadas, rutasAccesoPublicas } from './auth/rutas';
import { rutasCambios } from './cambios/rutas';
import type { Cifrador } from './cifrado';
import { rutasCitas } from './citas/rutas';
import { rutasAdministracion } from './cuentas/rutas';
import { rutasFestivos } from './festivos/rutas';
import type { BaseDeDatos } from './db/conexion';
import { ErrorApi } from './errores';
import { crearAccesoGoogle, type AccesoGoogle } from './google/acceso';
import { crearAlmacenGoogle, crearSincronizador, type AlmacenGoogle, type Sincronizador } from './google/calendario';
import type { ProveedorGoogle } from './google/proveedor';
import { rutasCalendarioGoogle } from './google/rutas';
import { rutasHabitos } from './habitos/rutas';
import { rutaInicio } from './inicio';
import { rutasIntereses } from './intereses/rutas';
import { crearLimite } from './limites';
import { rutasNotas } from './notas/rutas';
import { rutasNoticias } from './noticias/rutas';
import { crearServicioNoticias, type ServicioNoticias } from './noticias/servicio';
import { crearTraductor, type Traducir } from './noticias/traductor';
import { rutasProgreso } from './progreso/rutas';
import { rutasTareas } from './tareas/rutas';
import { rutasVarias } from './varias/rutas';

/** Cabeceras que añade un proxy inverso al reenviar una petición. */
const CABECERAS_DE_PROXY = ['x-forwarded-for', 'x-forwarded-host', 'x-forwarded-proto', 'forwarded', 'x-real-ip'];

export interface OpcionesApp {
  db: BaseDeDatos;
  modo: ModoAcceso;
  /**
   * Se puede entrar en modo local (la demo, sin Google, solo desde este equipo). Por defecto, solo
   * en modo local; con Google, el servidor lo activa si escucha solo en este equipo (ver config.ts).
   */
  entradaLocal?: boolean;
  /** Solo en modo Google. */
  google?: {
    proveedor: ProveedorGoogle;
    cifrador: Cifrador;
    adminEmail: string | null;
    urlPublica: string;
  };
  /** Hosts aceptados en la cabecera Host. `null` = sin comprobar (solo en las pruebas). */
  hostsPermitidos: string[] | null;
  /** Peticiones por minuto y por IP para todo el servidor. */
  limitePeticiones?: number;
  /** Multiplica los límites de las rutas delicadas (solo en las pruebas). */
  multiplicadorLimites?: number;
  /** Sincronizar Google Calendar cada pocos minutos (no en las pruebas). */
  sincronizacionPeriodica?: boolean;
  logger?: FastifyServerOptions['logger'];
  /** Se puede sustituir en las pruebas para no depender de internet. */
  noticias?: ServicioNoticias;
  /** Traduce los temas de noticias a tus idiomas. */
  traducir?: Traducir;
}

export interface AppConstruida {
  app: FastifyInstance;
  acceso: AccesoGoogle | null;
  almacen: AlmacenGoogle | null;
  sincronizador: Sincronizador | null;
}

/** Construye el servidor sin ponerlo a escuchar (así las pruebas lo usan directamente). */
export function construirApp({
  db,
  modo,
  entradaLocal = modo === 'local',
  google,
  hostsPermitidos,
  limitePeticiones = 600,
  multiplicadorLimites = 1,
  sincronizacionPeriodica = false,
  logger = false,
  noticias = crearServicioNoticias(),
  traducir = crearTraductor(),
}: OpcionesApp): AppConstruida {
  if (modo === 'google' && !google) throw new Error('El modo Google necesita su configuración');
  if (modo === 'local' && !entradaLocal) throw new Error('Sin Google, la entrada local es la única forma de entrar');
  const entradas = { google: modo === 'google', local: entradaLocal };
  const limite = crearLimite(multiplicadorLimites);

  const app = Fastify({
    logger,
    bodyLimit: 256 * 1024,
    // Solo se confía en la IP de la conexión: nadie puede hacerse pasar por 127.0.0.1 con cabeceras.
    trustProxy: false,
  });

  app.decorateRequest('sesion', null);

  const almacen = google ? crearAlmacenGoogle({ db, proveedor: google.proveedor, cifrador: google.cifrador }) : null;
  const sincronizador =
    google && almacen ? crearSincronizador({ db, proveedor: google.proveedor, almacen, log: app.log }) : null;
  const acceso =
    google && almacen
      ? crearAccesoGoogle({
          db,
          proveedor: google.proveedor,
          almacen,
          sincronizador: sincronizador ?? undefined,
          adminEmail: google.adminEmail,
          urlPublica: google.urlPublica,
          log: app.log,
        })
      : null;
  // Las sesiones de una forma de entrar que este servidor ya no ofrece dejan de valer.
  app.addHook('onReady', async () => {
    const cerradas = await cerrarSesionesSinEntrada(db, entradas);
    if (cerradas > 0) {
      app.log.info(
        entradas.local
          ? `Cerradas ${cerradas} sesiones de cuentas de Google: sin Google configurado solo se entra en modo local.`
          : `Cerradas ${cerradas} sesiones del modo local: en este servidor solo se entra con Google.`,
      );
    }
  });
  if (sincronizador && sincronizacionPeriodica) app.addHook('onReady', async () => sincronizador.iniciar());
  app.addHook('onClose', async () => sincronizador?.detener());

  app.setErrorHandler((error, peticion, respuesta) => {
    if (error instanceof ErrorApi) {
      return respuesta.code(error.estado).send({
        error: { codigo: error.codigo, mensaje: error.message, detalles: error.detalles },
      });
    }
    // Errores de Fastify por una petición mal formada (por ejemplo, JSON no válido).
    const estado = (error as { statusCode?: number }).statusCode;
    if (estado !== undefined && estado >= 400 && estado < 500) {
      return respuesta.code(estado).send({
        error: { codigo: 'peticion_no_valida', mensaje: (error as Error).message },
      });
    }
    // Al usuario, un mensaje genérico; el detalle, solo al registro del servidor.
    peticion.log.error(error);
    return respuesta.code(500).send({
      error: { codigo: 'error_interno', mensaje: 'Error interno del servidor' },
    });
  });

  app.setNotFoundHandler((peticion, respuesta) =>
    respuesta.code(404).send({
      error: { codigo: 'ruta_no_encontrada', mensaje: `No existe ${peticion.method} ${peticion.url.split('?')[0]}` },
    }),
  );

  // Contra el "DNS rebinding": una web maliciosa no puede hablar con el servidor de tu equipo
  // usando su propio dominio, porque la cabecera Host no coincidiría.
  if (hostsPermitidos) {
    const permitidos = new Set(hostsPermitidos.map((host) => host.toLowerCase()));
    app.addHook('onRequest', async (peticion) => {
      if (!permitidos.has((peticion.headers.host ?? '').toLowerCase())) {
        throw new ErrorApi(400, 'host_no_permitido', 'Esta dirección no es la del servidor');
      }
    });
  }

  // La entrada local confía en "viene de 127.0.0.1". Detrás de un proxy inverso eso sería falso (todo
  // llegaría desde el proxy), así que con entrada local se rechaza cualquier petición reenviada por uno.
  if (entradaLocal) {
    app.addHook('onRequest', async (peticion) => {
      if (CABECERAS_DE_PROXY.some((cabecera) => peticion.headers[cabecera] !== undefined)) {
        throw new ErrorApi(403, 'proxy_no_permitido', 'La entrada local no se puede usar detrás de un proxy. Configura el acceso con Google y pon ENTRADA_LOCAL=no.');
      }
    });
  }

  // Cabeceras de seguridad en todas las respuestas. Los datos son personales: nada se guarda en cachés.
  app.addHook('onSend', async (_peticion, respuesta, cuerpo) => {
    respuesta.header('x-content-type-options', 'nosniff');
    respuesta.header('x-frame-options', 'DENY');
    respuesta.header('referrer-policy', 'no-referrer');
    respuesta.header('cross-origin-resource-policy', 'same-origin');
    respuesta.header(
      'content-security-policy',
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    if (!respuesta.hasHeader('cache-control')) respuesta.header('cache-control', 'no-store');
    return cuerpo;
  });

  void app.register(rateLimit, {
    global: true,
    max: limitePeticiones,
    timeWindow: '1 minute',
    errorResponseBuilder: () =>
      new ErrorApi(429, 'demasiadas_peticiones', 'Demasiadas peticiones seguidas. Espera un momento y vuelve a intentarlo.'),
  });

  // Públicas: estado del servidor, página de inicio e inicio de sesión.
  app.get('/salud', async () => ({ estado: 'ok', version: paquete.version }));
  void app.register(rutaInicio(paquete.version, modo, entradas));
  void app.register(rutasAccesoPublicas({ db, modo, entradas, acceso, limite }));

  // Todo lo demás exige una sesión válida, y cada consulta se limita a los datos de quien la tiene.
  void app.register(async (privado) => {
    privado.addHook('onRequest', exigirSesion(db));
    await privado.register(rutasAccesoPrivadas({ db, almacen }));
    await privado.register(rutasAdministracion(db, limite, almacen));
    await privado.register(rutasCalendarioGoogle({ almacen, sincronizador, limite }));
    await privado.register(rutasNotas(db));
    await privado.register(rutasTareas(db));
    await privado.register(rutasCitas(db, sincronizador ?? undefined));
    await privado.register(rutasFestivos(db));
    await privado.register(rutasHabitos(db));
    await privado.register(rutasIntereses(db, traducir, limite));
    await privado.register(rutasNoticias(db, noticias, traducir, limite));
    await privado.register(rutasProgreso(db));
    await privado.register(rutasVarias(db, limite, sincronizador ?? undefined, traducir));
    await privado.register(rutasCambios(db));
  });

  return { app, acceso, almacen, sincronizador };
}

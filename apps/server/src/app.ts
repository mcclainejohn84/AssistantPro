import type { Context } from 'hono';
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
import { Servidor, type Registro } from './http/enrutador';
import { rutaInicio } from './inicio';
import { rutasIntereses } from './intereses/rutas';
import { crearLimite } from './limites';
import { rutasNotas } from './notas/rutas';
import { rutasNoticias } from './noticias/rutas';
import { crearAlmacenBusquedas } from './noticias/almacen';
import { crearServicioNoticias, type OpcionesNoticias, type ServicioNoticias } from './noticias/servicio';
import { leerIdiomasNoticias } from './ajustes/servicio';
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
  /** Registro del servidor (por defecto, ninguno). */
  log?: Registro;
  /** IP de la conexión. En Node, la del socket; en Workers, la que da Cloudflare. */
  ipDe?: (c: Context) => string;
  /** Cómo se buscan las noticias (en las pruebas, sin internet; en la nube, con un presupuesto por petición). */
  noticias?: Omit<OpcionesNoticias, 'almacen'>;
  /** Traduce los temas de noticias a tus idiomas. */
  traducir?: Traducir;
}

/** El servidor ya montado. `iniciar` y `cerrar` hacen las tareas de arranque y parada. */
export interface ServidorApp {
  fetch: Servidor['fetch'];
  inject: Servidor['inject'];
  hasRoute: Servidor['hasRoute'];
  log: Registro;
  /** Tareas de arranque (cerrar sesiones de formas de entrar que ya no hay…). Se puede llamar varias veces. */
  ready(): Promise<void>;
  close(): Promise<void>;
}

export interface AppConstruida {
  app: ServidorApp;
  acceso: AccesoGoogle | null;
  almacen: AlmacenGoogle | null;
  sincronizador: Sincronizador | null;
  noticias: ServicioNoticias;
  /** Renueva las búsquedas de noticias más antiguas (el cron de la nube). */
  renovarNoticias(limite: number): Promise<number>;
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
  log,
  ipDe = () => 'desconocida',
  noticias: opcionesNoticias = {},
  traducir = crearTraductor(),
}: OpcionesApp): AppConstruida {
  if (modo === 'google' && !google) throw new Error('El modo Google necesita su configuración');
  if (modo === 'local' && !entradaLocal) throw new Error('Sin Google, la entrada local es la única forma de entrar');
  const entradas = { google: modo === 'google', local: entradaLocal };
  const limite = crearLimite(multiplicadorLimites);

  const servidor = new Servidor({ log, limitePeticiones, ipDe });
  const noticias = crearServicioNoticias({ ...opcionesNoticias, almacen: crearAlmacenBusquedas(db) });
  const registro = servidor.log;

  const almacen = google ? crearAlmacenGoogle({ db, proveedor: google.proveedor, cifrador: google.cifrador }) : null;
  const sincronizador =
    google && almacen ? crearSincronizador({ db, proveedor: google.proveedor, almacen, log: registro }) : null;
  const acceso =
    google && almacen
      ? crearAccesoGoogle({
          db,
          proveedor: google.proveedor,
          almacen,
          sincronizador: sincronizador ?? undefined,
          adminEmail: google.adminEmail,
          urlPublica: google.urlPublica,
          log: registro,
        })
      : null;

  // Contra el "DNS rebinding": una web maliciosa no puede hablar con el servidor de tu equipo
  // usando su propio dominio, porque la cabecera Host no coincidiría.
  if (hostsPermitidos) {
    const permitidos = new Set(hostsPermitidos.map((host) => host.toLowerCase()));
    servidor.alRecibir.push((cabeceras) => {
      if (!permitidos.has((cabeceras.get('host') ?? '').toLowerCase())) {
        throw new ErrorApi(400, 'host_no_permitido', 'Esta dirección no es la del servidor');
      }
    });
  }

  // La entrada local confía en "viene de 127.0.0.1". Detrás de un proxy inverso eso sería falso (todo
  // llegaría desde el proxy), así que con entrada local se rechaza cualquier petición reenviada por uno.
  if (entradaLocal) {
    servidor.alRecibir.push((cabeceras) => {
      if (CABECERAS_DE_PROXY.some((cabecera) => cabeceras.has(cabecera))) {
        throw new ErrorApi(403, 'proxy_no_permitido', 'La entrada local no se puede usar detrás de un proxy. Configura el acceso con Google y pon ENTRADA_LOCAL=no.');
      }
    });
  }

  // Cabeceras de seguridad en todas las respuestas. Los datos son personales: nada se guarda en cachés.
  servidor.alResponder.push((cabeceras) => {
    cabeceras.set('x-content-type-options', 'nosniff');
    cabeceras.set('x-frame-options', 'DENY');
    cabeceras.set('referrer-policy', 'no-referrer');
    cabeceras.set('cross-origin-resource-policy', 'same-origin');
    cabeceras.set(
      'content-security-policy',
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
    if (!cabeceras.has('cache-control')) cabeceras.set('cache-control', 'no-store');
  });

  const app = servidor.app;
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

  let preparado: Promise<void> | null = null;
  const servidorApp: ServidorApp = {
    fetch: servidor.fetch,
    inject: (opciones) => servidor.inject(opciones),
    hasRoute: (ruta) => servidor.hasRoute(ruta),
    log: registro,
    ready() {
      preparado ??= (async () => {
        await servidor.rutasListas();
        // Las sesiones de una forma de entrar que este servidor ya no ofrece dejan de valer.
        const cerradas = await cerrarSesionesSinEntrada(db, entradas);
        if (cerradas > 0) {
          registro.info(
            entradas.local
              ? `Cerradas ${cerradas} sesiones de cuentas de Google: sin Google configurado solo se entra en modo local.`
              : `Cerradas ${cerradas} sesiones del modo local: en este servidor solo se entra con Google.`,
          );
        }
        if (sincronizador && sincronizacionPeriodica) sincronizador.iniciar();
      })();
      return preparado;
    },
    async close() {
      sincronizador?.detener();
    },
  };

  return {
    app: servidorApp,
    acceso,
    almacen,
    sincronizador,
    noticias,
    renovarNoticias: (limite) =>
      noticias.renovar(limite, (usuarioId) => leerIdiomasNoticias(db, { usuarioId, dispositivoId: null })),
  };
}

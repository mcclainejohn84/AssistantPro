import { Hono, type Context } from 'hono';
import type { SesionActiva } from '../auth/sesiones';
import { ErrorApi } from '../errores';

/**
 * Capa HTTP del servidor, sobre Hono: funciona igual en Cloudflare Workers y en Node (modo local y
 * pruebas). Las rutas se escriben como antes con Fastify: `app.get(ruta, [opciones], manejador)`,
 * ganchos por grupo (`addHook`) y grupos con `register`.
 */

/** Registro del servidor. Nunca recibe tokens, cabeceras ni cuerpos completos. */
export interface Registro {
  info(datos: unknown, mensaje?: string): void;
  warn(datos: unknown, mensaje?: string): void;
  error(datos: unknown, mensaje?: string): void;
}

export const registroSilencioso: Registro = { info: () => undefined, warn: () => undefined, error: () => undefined };

const linea = (datos: unknown, mensaje?: string) => {
  const detalle =
    datos instanceof Error ? `${datos.name}: ${datos.message}\n${datos.stack ?? ''}` : typeof datos === 'string' ? datos : JSON.stringify(datos);
  return mensaje ? `${mensaje} ${detalle}` : detalle;
};

/** Registro en la consola, una línea por mensaje (en Workers lo recogen sus registros). */
export const registroConsola: Registro = {
  info: (datos, mensaje) => console.log(linea(datos, mensaje)),
  warn: (datos, mensaje) => console.warn(linea(datos, mensaje)),
  error: (datos, mensaje) => console.error(linea(datos, mensaje)),
};

export interface Peticion {
  method: string;
  /** Ruta con la parte «?…». */
  url: string;
  /** Cabeceras, en minúsculas. */
  headers: Record<string, string | undefined>;
  query: Record<string, string | string[]>;
  params: Record<string, string>;
  body: unknown;
  /** IP de la conexión (nunca de una cabecera que pueda poner el cliente, salvo en Cloudflare). */
  ip: string;
  /** Sesión verificada. Solo existe dentro de las rutas privadas. */
  sesion: SesionActiva | null;
  log: Registro;
}

export interface Respuesta {
  code(estado: number): Respuesta;
  status(estado: number): Respuesta;
  header(nombre: string, valor: string): Respuesta;
  hasHeader(nombre: string): boolean;
  type(tipo: string): Respuesta;
  send(cuerpo?: unknown): Respuesta;
  redirect(url: string, estado?: number): Respuesta;
}

export type Manejador = (peticion: Peticion, respuesta: Respuesta) => unknown;
export type Gancho = (peticion: Peticion, respuesta: Respuesta) => Promise<void> | void;

export interface OpcionesRuta {
  config?: { rateLimit?: { max: number; timeWindow: string } };
  preHandler?: Gancho | Gancho[];
}

export interface Enrutador {
  get(ruta: string, ...resto: [Manejador] | [OpcionesRuta, Manejador]): void;
  post(ruta: string, ...resto: [Manejador] | [OpcionesRuta, Manejador]): void;
  patch(ruta: string, ...resto: [Manejador] | [OpcionesRuta, Manejador]): void;
  put(ruta: string, ...resto: [Manejador] | [OpcionesRuta, Manejador]): void;
  delete(ruta: string, ...resto: [Manejador] | [OpcionesRuta, Manejador]): void;
  addHook(fase: 'onRequest' | 'preHandler', gancho: Gancho): void;
  register(plugin: Plugin): Promise<void>;
  log: Registro;
}

export type Plugin = (app: Enrutador) => Promise<void> | void;

interface Grupo {
  padre: Grupo | null;
  onRequest: Gancho[];
  preHandler: Gancho[];
}

/** Límite de peticiones por IP en una ventana fija. En Workers es aproximado (cada copia lleva su cuenta). */
class Contador {
  private readonly cuentas = new Map<string, { hasta: number; cuantas: number }>();

  superado(clave: string, max: number, ventanaMs: number, ahora = Date.now()): boolean {
    const actual = this.cuentas.get(clave);
    if (!actual || actual.hasta <= ahora) {
      if (this.cuentas.size > 10_000) this.limpiar(ahora);
      this.cuentas.set(clave, { hasta: ahora + ventanaMs, cuantas: 1 });
      return false;
    }
    actual.cuantas += 1;
    return actual.cuantas > max;
  }

  private limpiar(ahora: number) {
    for (const [clave, cuenta] of this.cuentas) if (cuenta.hasta <= ahora) this.cuentas.delete(clave);
  }
}

const VENTANAS: Record<string, number> = { minute: 60_000, hour: 3_600_000, second: 1000 };
function ventanaEnMs(texto: string): number {
  const [cantidad, unidad] = texto.trim().split(/\s+/);
  const numero = Number(cantidad);
  const base = VENTANAS[(unidad ?? 'minute').replace(/s$/, '')] ?? 60_000;
  return (Number.isFinite(numero) && numero > 0 ? numero : 1) * base;
}

const MAX_CUERPO = 256 * 1024;

export interface OpcionesServidor {
  log?: Registro;
  /** Peticiones por minuto y por IP para todo el servidor. */
  limitePeticiones: number;
  /** IP de la conexión. Cada entorno (Node, Workers) la sabe a su manera. */
  ipDe: (c: Context) => string;
}

export interface RespuestaInyectada {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
  payload: string;
  json<T = any>(): T;
}

export interface OpcionesInyectar {
  method?: string;
  url: string;
  payload?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  /** IP de la conexión simulada (por defecto, 127.0.0.1, como en Fastify). */
  remoteAddress?: string;
}

/** El servidor: rutas, ganchos, errores y cabeceras comunes. */
export class Servidor {
  readonly hono = new Hono();
  readonly log: Registro;
  private readonly raiz: Grupo = { padre: null, onRequest: [], preHandler: [] };
  private readonly contador = new Contador();
  private readonly rutas = new Set<string>();
  /** Grupos de rutas que se están registrando: hay que esperarlos antes de atender la primera petición. */
  private readonly registrando: Promise<void>[] = [];
  /** IP de las peticiones simuladas con `inject` (solo existen dentro del proceso). */
  private readonly ipsInyectadas = new WeakMap<Request, string>();
  /** Comprobaciones de las cabeceras antes que nada, en todas las peticiones (también las que no existen). */
  readonly alRecibir: ((cabeceras: Headers) => void)[] = [];
  /** Añaden cabeceras a todas las respuestas. */
  readonly alResponder: ((cabeceras: Headers) => void)[] = [];

  constructor(private readonly opciones: OpcionesServidor) {
    this.log = opciones.log ?? registroSilencioso;
    this.hono.use('*', async (c, next) => {
      for (const comprobar of this.alRecibir) comprobar(c.req.raw.headers);
      await next();
    });
    this.hono.notFound((c) => this.responderError(c, new ErrorApi(404, 'ruta_no_encontrada', `No existe ${c.req.method} ${c.req.path}`)));
    this.hono.onError((error, c) => this.responderError(c, error));
  }

  /** El enrutador raíz, para registrar rutas y grupos. */
  get app(): Enrutador {
    return this.enrutador(this.raiz);
  }

  hasRoute({ method, url }: { method: string; url: string }): boolean {
    return this.rutas.has(`${method.toUpperCase()} ${url}`);
  }

  /** Atiende una petición (Workers y Node). */
  fetch = async (peticion: Request, env?: unknown, ctx?: unknown): Promise<Response> => {
    if (this.registrando.length > 0) await this.rutasListas();
    return this.hono.fetch(peticion, env as never, ctx as never);
  };

  /** Espera a que estén registradas todas las rutas. */
  async rutasListas(): Promise<void> {
    while (this.registrando.length > 0) await Promise.all(this.registrando.splice(0));
  }

  /** Como `app.inject` de Fastify: para las pruebas, sin red. */
  async inject({ method = 'GET', url, payload, headers = {}, remoteAddress = '127.0.0.1' }: OpcionesInyectar): Promise<RespuestaInyectada> {
    const cabeceras = new Headers();
    for (const [nombre, valor] of Object.entries(headers)) {
      if (valor !== undefined) cabeceras.set(nombre, Array.isArray(valor) ? valor.join(', ') : valor);
    }
    if (!cabeceras.has('host')) cabeceras.set('host', 'localhost:80');
    let cuerpo: string | undefined;
    if (payload !== undefined) {
      cuerpo = typeof payload === 'string' ? payload : JSON.stringify(payload);
      if (!cabeceras.has('content-type')) cabeceras.set('content-type', 'application/json');
    }
    const peticion = new Request(`http://${cabeceras.get('host')}${url}`, { method, headers: cabeceras, body: cuerpo });
    this.ipsInyectadas.set(peticion, remoteAddress);
    const respuesta = await this.fetch(peticion);
    const texto = await respuesta.text();
    const lista: Record<string, string> = {};
    respuesta.headers.forEach((valor, nombre) => (lista[nombre] = valor));
    return { statusCode: respuesta.status, headers: lista, body: texto, payload: texto, json: () => JSON.parse(texto) };
  }

  private enrutador(grupo: Grupo): Enrutador {
    const ruta =
      (metodo: string) =>
      (camino: string, ...resto: [Manejador] | [OpcionesRuta, Manejador]) => {
        const [opciones, manejador] = resto.length === 1 ? [{}, resto[0]] : resto;
        this.rutas.add(`${metodo} ${camino}`);
        this.hono.on(metodo, camino, (c) => this.atender(c, `${metodo} ${camino}`, grupo, opciones, manejador));
      };
    return {
      get: ruta('GET'),
      post: ruta('POST'),
      patch: ruta('PATCH'),
      put: ruta('PUT'),
      delete: ruta('DELETE'),
      addHook: (fase, gancho) => grupo[fase].push(gancho),
      register: (plugin) => {
        const registro = Promise.resolve(plugin(this.enrutador({ padre: grupo, onRequest: [], preHandler: [] })));
        this.registrando.push(registro);
        return registro;
      },
      log: this.log,
    };
  }

  private ganchos(grupo: Grupo, fase: 'onRequest' | 'preHandler'): Gancho[] {
    const cadena: Grupo[] = [];
    for (let actual: Grupo | null = grupo; actual; actual = actual.padre) cadena.unshift(actual);
    return cadena.flatMap((g) => g[fase]);
  }

  private async atender(c: Context, clave: string, grupo: Grupo, opciones: OpcionesRuta, manejador: Manejador): Promise<Response> {
    const ip = this.ipsInyectadas.get(c.req.raw) ?? this.opciones.ipDe(c);
    const url = new URL(c.req.url);
    const headers: Record<string, string> = {};
    c.req.raw.headers.forEach((valor, nombre) => (headers[nombre.toLowerCase()] = valor));
    const query: Record<string, string | string[]> = {};
    for (const [nombre, valor] of url.searchParams) {
      const anterior = query[nombre];
      query[nombre] = anterior === undefined ? valor : [...(Array.isArray(anterior) ? anterior : [anterior]), valor];
    }
    const peticion: Peticion = {
      method: c.req.method,
      url: `${url.pathname}${url.search}`,
      headers,
      query,
      params: c.req.param() as Record<string, string>,
      body: undefined,
      ip,
      sesion: null,
      log: this.log,
    };
    const salida = new Salida();

    if (this.contador.superado(`*|${ip}`, this.opciones.limitePeticiones, 60_000)) throw demasiadas();
    const limite = opciones.config?.rateLimit;
    if (limite && this.contador.superado(`${clave}|${ip}`, limite.max, ventanaEnMs(limite.timeWindow))) {
      throw demasiadas();
    }
    peticion.body = await leerCuerpo(c.req.raw);

    for (const gancho of this.ganchos(grupo, 'onRequest')) await gancho(peticion, salida);
    for (const gancho of [...this.ganchos(grupo, 'preHandler'), ...[opciones.preHandler ?? []].flat()]) await gancho(peticion, salida);
    const devuelto = await manejador(peticion, salida);
    if (!salida.enviada && devuelto !== undefined) salida.send(devuelto);
    return this.terminar(salida.aResponse());
  }

  private terminar(respuesta: Response): Response {
    for (const poner of this.alResponder) poner(respuesta.headers);
    return respuesta;
  }

  private responderError(c: Context, error: unknown): Response {
    const salida = new Salida();
    if (error instanceof ErrorApi) {
      salida.code(error.estado).send({ error: { codigo: error.codigo, mensaje: error.message, detalles: error.detalles } });
    } else {
      // Al usuario, un mensaje genérico; el detalle, solo al registro del servidor.
      this.log.error(error, `Error en ${c.req.method} ${c.req.path}`);
      salida.code(500).send({ error: { codigo: 'error_interno', mensaje: 'Error interno del servidor' } });
    }
    return this.terminar(salida.aResponse());
  }
}

const demasiadas = () => new ErrorApi(429, 'demasiadas_peticiones', 'Demasiadas peticiones seguidas. Espera un momento y vuelve a intentarlo.');

/** Cuerpo JSON de la petición (o nada). Rechaza lo que no sea JSON válido o pase de 256 KB. */
async function leerCuerpo(peticion: Request): Promise<unknown> {
  if (peticion.method === 'GET' || peticion.method === 'HEAD' || !peticion.body) return undefined;
  const largo = Number(peticion.headers.get('content-length') ?? 0);
  if (largo > MAX_CUERPO) throw new ErrorApi(413, 'peticion_no_valida', 'La petición es demasiado grande');
  const texto = await peticion.text();
  if (texto.length > MAX_CUERPO) throw new ErrorApi(413, 'peticion_no_valida', 'La petición es demasiado grande');
  if (texto.trim() === '') return undefined;
  const tipo = peticion.headers.get('content-type') ?? '';
  if (!tipo.includes('application/json')) {
    throw new ErrorApi(415, 'peticion_no_valida', 'El cuerpo de la petición tiene que ser JSON');
  }
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    throw new ErrorApi(400, 'peticion_no_valida', 'El cuerpo de la petición no es JSON válido');
  }
}

/** La respuesta que va construyendo una ruta. */
class Salida implements Respuesta {
  enviada = false;
  private estado = 200;
  private readonly cabeceras = new Headers();
  private cuerpo: string | null = null;

  code(estado: number) {
    this.estado = estado;
    return this;
  }

  status(estado: number) {
    return this.code(estado);
  }

  header(nombre: string, valor: string) {
    this.cabeceras.set(nombre, valor);
    return this;
  }

  hasHeader(nombre: string) {
    return this.cabeceras.has(nombre);
  }

  type(tipo: string) {
    return this.header('content-type', tipo);
  }

  send(cuerpo?: unknown) {
    this.enviada = true;
    if (cuerpo === undefined || cuerpo === null) {
      this.cuerpo = null;
    } else if (typeof cuerpo === 'string' && this.cabeceras.has('content-type')) {
      this.cuerpo = cuerpo;
    } else {
      this.cuerpo = JSON.stringify(cuerpo);
      this.cabeceras.set('content-type', 'application/json; charset=utf-8');
    }
    return this;
  }

  redirect(url: string, estado = 302) {
    this.estado = estado;
    this.cabeceras.set('location', url);
    this.enviada = true;
    return this;
  }

  aResponse(): Response {
    const sinCuerpo = this.estado === 204 || this.estado === 304;
    return new Response(sinCuerpo ? null : this.cuerpo, { status: this.estado, headers: this.cabeceras });
  }
}

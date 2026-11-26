export class ErrorDeApi extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorDeApi';
  }
}

type Metodo = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * Llama al servidor. Dentro de Electron va por el proceso principal (que añade el token);
 * en un navegador, por el proxy /api del servidor de desarrollo.
 */
export async function llamar<T>(metodo: Metodo, ruta: string, cuerpo?: unknown): Promise<T> {
  let estado: number;
  let datos: unknown;

  if (window.asistente) {
    ({ estado, datos } = await window.asistente.api(metodo, ruta, cuerpo));
  } else {
    try {
      const respuesta = await fetch(`/api${ruta}`, {
        method: metodo,
        headers: cuerpo === undefined ? {} : { 'content-type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
      estado = respuesta.status;
      const texto = await respuesta.text();
      datos = texto ? JSON.parse(texto) : null;
    } catch {
      estado = 0;
      datos = { error: { codigo: 'sin_conexion', mensaje: 'No se puede conectar con el servidor' } };
    }
  }

  if (estado >= 200 && estado < 300) return datos as T;
  const error = (datos as { error?: { codigo?: string; mensaje?: string; detalles?: unknown } } | null)?.error;
  throw new ErrorDeApi(estado, error?.codigo ?? 'desconocido', error?.mensaje ?? 'Algo ha fallado', error?.detalles);
}

export function abrirEnlace(enlace: string): void {
  if (window.asistente) void window.asistente.abrirEnlace(enlace);
  else window.open(enlace, '_blank', 'noopener');
}

/** Mensaje legible de un error, con el primer campo no válido si lo hay. */
export function mensajeDeError(error: unknown): string {
  if (error instanceof ErrorDeApi) {
    const detalles = Array.isArray(error.detalles) ? (error.detalles as { mensaje?: string }[]) : [];
    return detalles[0]?.mensaje ?? error.message;
  }
  return error instanceof Error ? error.message : 'Algo ha fallado';
}

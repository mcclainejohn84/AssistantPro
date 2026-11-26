import type { z } from 'zod';
import { ErrorApi } from './errores';

/** Valida unos datos con un esquema de Zod o responde 400 con el detalle de cada campo. */
export function validar<T extends z.ZodType>(esquema: T, datos: unknown): z.output<T> {
  const resultado = esquema.safeParse(datos);
  if (!resultado.success) {
    throw new ErrorApi(
      400,
      'datos_no_validos',
      'Los datos enviados no son válidos',
      resultado.error.issues.map((problema) => ({
        campo: problema.path.join('.') || null,
        mensaje: problema.message,
      })),
    );
  }
  return resultado.data;
}

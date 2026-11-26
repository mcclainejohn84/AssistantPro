import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Dónde está el servidor y con qué token se le habla.
 * En desarrollo se lee el `.env` del servidor (apps/server/.env), así la app siempre coincide con él.
 * Se puede forzar con ASISTENTE_SERVIDOR y ASISTENTE_TOKEN.
 */
export function leerConfiguracionServidor(carpetaDesktop: string): { servidor: string; token: string } {
  const rutaEnv = join(carpetaDesktop, '..', 'server', '.env');
  const env: Record<string, string | undefined> = existsSync(rutaEnv)
    ? (parseEnv(readFileSync(rutaEnv, 'utf8')) as Record<string, string>)
    : {};
  const puerto = env.PUERTO?.trim() || '3050';
  return {
    servidor: process.env.ASISTENTE_SERVIDOR ?? `http://127.0.0.1:${puerto}`,
    token: process.env.ASISTENTE_TOKEN ?? (env.API_TOKEN?.trim() || 'desarrollo'),
  };
}

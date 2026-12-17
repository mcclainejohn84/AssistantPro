import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Dónde está el servidor. En desarrollo se lee el `.env` del servidor (apps/server/.env), así la
 * app siempre coincide con él. Se puede forzar con ASISTENTE_SERVIDOR.
 *
 * La app ya no usa un token fijo: cada equipo inicia sesión (con Google o, en modo local, solo).
 * ASISTENTE_TOKEN solo sirve para abrir la interfaz en un navegador durante el desarrollo.
 */
export function leerConfiguracionServidor(carpetaDesktop: string): { servidor: string; tokenNavegador: string | null } {
  const rutaEnv = join(carpetaDesktop, '..', 'server', '.env');
  const env: Record<string, string | undefined> = existsSync(rutaEnv)
    ? (parseEnv(readFileSync(rutaEnv, 'utf8')) as Record<string, string>)
    : {};
  const puerto = env.PUERTO?.trim() || '3050';
  const urlPublica = env.URL_PUBLICA?.trim().replace(/\/+$/, '');
  const nube = env.NUBE_URL?.trim().replace(/\/+$/, '') || undefined;
  // La sesión viaja en cada petición: a un servidor de fuera, solo cifrado.
  if (nube && !nube.startsWith('https://')) throw new Error('NUBE_URL tiene que empezar por https://');
  return {
    // Con el servidor en Cloudflare (NUBE_URL, lo pone `pnpm nube:configurar`), la app usa la nube.
    servidor: process.env.ASISTENTE_SERVIDOR ?? nube ?? urlPublica ?? `http://127.0.0.1:${puerto}`,
    tokenNavegador: process.env.ASISTENTE_TOKEN?.trim() || null,
  };
}

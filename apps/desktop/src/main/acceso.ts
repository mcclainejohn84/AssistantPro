import { createHash, randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { hostname } from 'node:os';
import { shell } from 'electron';

/** Resultado de intentar entrar. `error` es un código que la interfaz traduce a un mensaje. */
export type ResultadoEntrar = { ok: true; token: string; usuario: UsuarioRecordable; recordatorio: string | null } | { ok: false; error: string };

/** Lo que la app guarda de una cuenta para enseñar «Continuar como…» (sin datos sensibles). */
export interface UsuarioRecordable {
  id: string;
  email: string;
  nombre: string | null;
  fotoUrl: string | null;
}

const MINUTOS_ESPERA = 10;

/** Nombre legible del equipo para la lista de sesiones ("Mac de John" en vez de "john-mac.local"). */
export function nombreDelEquipo(): string {
  return hostname().replace(/\.local$/i, '').slice(0, 80) || 'Mi equipo';
}

export function plataformaActual(): 'mac' | 'windows' | 'linux' {
  if (process.platform === 'darwin') return 'mac';
  if (process.platform === 'win32') return 'windows';
  return 'linux';
}

function pagina(titulo: string, texto: string): string {
  // Sin datos del usuario: solo textos fijos. Política de contenido estricta.
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>AssistantPro</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#12110f;color:#f4efe6;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:460px;padding:24px;text-align:center}h1{font-size:26px;margin:0 0 8px}p{color:#a8a092;margin:0}.marca{color:#ffb547;font-weight:600;letter-spacing:.08em;text-transform:uppercase;font-size:12px;margin-bottom:18px}</style>
</head><body><main><div class="marca">AssistantPro</div><h1>${titulo}</h1><p>${texto}</p></main></body></html>`;
}

/**
 * Inicio de sesión con Google desde el escritorio (RFC 8252):
 * 1. Se abre un puerto solo en 127.0.0.1 y se crea un secreto que nunca sale de este proceso.
 * 2. El servidor da la URL de Google; se abre en el navegador del sistema (nunca dentro de la app).
 * 3. Al terminar, el navegador vuelve a 127.0.0.1:<puerto> con un código de un solo uso.
 * 4. Se canjea el código junto con el secreto por la sesión.
 */
export function crearInicioConGoogle(servidor: string, alVolver: () => void) {
  let enCurso: { cancelar: () => void } | null = null;

  async function pedir<T>(ruta: string, cuerpo: unknown): Promise<{ estado: number; datos: T | { error?: { codigo?: string } } }> {
    const respuesta = await fetch(`${servidor}${ruta}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    });
    return { estado: respuesta.status, datos: (await respuesta.json()) as T };
  }

  return {
    cancelar(): void {
      enCurso?.cancelar();
    },

    /** Con permisos, Google vuelve a enseñar la pantalla de permisos (para reconectar el calendario). */
    async entrar({ permisos = false }: { permisos?: boolean } = {}): Promise<ResultadoEntrar> {
      enCurso?.cancelar();
      const verificador = randomBytes(32).toString('base64url');
      const desafio = createHash('sha256').update(verificador).digest('base64url');

      let servidorLocal: Server | null = null;
      let temporizador: NodeJS.Timeout | null = null;
      const cerrar = () => {
        if (temporizador) clearTimeout(temporizador);
        servidorLocal?.close();
        servidorLocal = null;
        enCurso = null;
      };

      try {
        // Esperamos la vuelta del navegador en un puerto libre, solo en este equipo.
        let resolverVuelta!: (valor: { solicitud: string; codigo?: string; error?: string }) => void;
        const vuelta = new Promise<{ solicitud: string; codigo?: string; error?: string }>((resolver) => {
          resolverVuelta = resolver;
        });
        servidorLocal = createServer((peticion, respuesta) => {
          const url = new URL(peticion.url ?? '/', 'http://127.0.0.1');
          if (peticion.method !== 'GET' || url.pathname !== '/vuelta') {
            respuesta.writeHead(404).end();
            return;
          }
          const error = url.searchParams.get('error') ?? undefined;
          respuesta.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
          respuesta.end(
            error
              ? pagina('No se ha podido entrar', 'Vuelve a AssistantPro para ver qué ha pasado. Ya puedes cerrar esta pestaña.')
              : pagina('¡Listo!', 'Ya has entrado. Vuelve a AssistantPro; puedes cerrar esta pestaña.'),
          );
          resolverVuelta({ solicitud: url.searchParams.get('solicitud') ?? '', codigo: url.searchParams.get('codigo') ?? undefined, error });
        });
        const puerto = await new Promise<number>((resolver, rechazar) => {
          servidorLocal!.once('error', rechazar);
          servidorLocal!.listen(0, '127.0.0.1', () => {
            const direccion = servidorLocal!.address();
            resolver(typeof direccion === 'object' && direccion ? direccion.port : 0);
          });
        });

        const inicio = await pedir<{ solicitudId: string; url: string }>('/auth/google/iniciar', {
          puerto,
          desafio,
          dispositivo: nombreDelEquipo(),
          plataforma: plataformaActual(),
          permisos,
        });
        if (inicio.estado !== 200 || !('solicitudId' in inicio.datos)) {
          cerrar();
          return { ok: false, error: (inicio.datos as { error?: { codigo?: string } }).error?.codigo ?? 'error_google' };
        }
        const { solicitudId, url } = inicio.datos;
        // Solo se abre la página de Google: si el servidor devolviera otra cosa, no se abre.
        if (new URL(url).origin !== 'https://accounts.google.com') {
          cerrar();
          return { ok: false, error: 'error_google' };
        }
        try {
          await shell.openExternal(url);
        } catch {
          cerrar();
          return { ok: false, error: 'sin_navegador' };
        }

        const resultado = await Promise.race([
          vuelta,
          new Promise<'cancelado' | 'caducado'>((resolver) => {
            enCurso = { cancelar: () => resolver('cancelado') };
            temporizador = setTimeout(() => resolver('caducado'), MINUTOS_ESPERA * 60_000);
          }),
        ]);
        if (resultado === 'cancelado' || resultado === 'caducado') {
          cerrar();
          return { ok: false, error: resultado };
        }
        alVolver();
        if (resultado.solicitud !== solicitudId) {
          cerrar();
          return { ok: false, error: 'error_google' };
        }
        if (resultado.error || !resultado.codigo) {
          cerrar();
          return { ok: false, error: resultado.error ?? 'error_google' };
        }

        const canje = await pedir<{ token: string; usuario: UsuarioRecordable; recordatorio: string | null }>('/auth/google/canjear', {
          solicitudId,
          codigo: resultado.codigo,
          verificador,
          recordar: true,
        });
        cerrar();
        if (canje.estado !== 200 || !('token' in canje.datos)) {
          return { ok: false, error: (canje.datos as { error?: { codigo?: string } }).error?.codigo ?? 'error_google' };
        }
        return { ok: true, token: canje.datos.token, usuario: canje.datos.usuario, recordatorio: canje.datos.recordatorio ?? null };
      } catch {
        cerrar();
        return { ok: false, error: 'sin_conexion' };
      }
    },
  };
}

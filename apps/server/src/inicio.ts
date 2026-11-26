import type { FastifyPluginAsync } from 'fastify';

/** Una ruta de la API, tal como se muestra en la página de inicio. */
export interface RutaPublicada {
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  ruta: string;
  descripcion: string;
  conToken: boolean;
}

/** Rutas que ofrece el servidor. Una prueba comprueba que todas existen de verdad. */
export const RUTAS: RutaPublicada[] = [
  { metodo: 'GET', ruta: '/salud', descripcion: 'Dice si el servidor está vivo y qué versión ejecuta', conToken: false },
  { metodo: 'GET', ruta: '/notas', descripcion: 'Lista y busca notas (?q=, ?etiqueta=, ?limite=)', conToken: true },
  { metodo: 'GET', ruta: '/notas/:id', descripcion: 'Lee una nota', conToken: true },
  { metodo: 'POST', ruta: '/notas', descripcion: 'Crea una nota', conToken: true },
  { metodo: 'PATCH', ruta: '/notas/:id', descripcion: 'Cambia el texto o las etiquetas de una nota', conToken: true },
  { metodo: 'DELETE', ruta: '/notas/:id', descripcion: 'Borra una nota', conToken: true },
  { metodo: 'GET', ruta: '/cambios', descripcion: 'Cambios posteriores a una secuencia, para sincronizar (?desde=, ?limite=)', conToken: true },
];

/** Página de inicio: HTML para el navegador y JSON para los programas. No pide token. */
export const rutaInicio =
  (version: string): FastifyPluginAsync =>
  async (app) => {
    app.get('/', async (peticion, respuesta) => {
      if (peticion.headers.accept?.includes('text/html')) {
        return respuesta.type('text/html; charset=utf-8').send(paginaDeInicio(version));
      }
      return { nombre: 'Asistente personal', version, estado: 'ok', rutas: RUTAS };
    });
  };

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (caracter) => `&#${caracter.charCodeAt(0)};`);
}

function paginaDeInicio(version: string): string {
  const filas = RUTAS.map(
    (ruta) =>
      `<tr><td class="metodo">${ruta.metodo}</td><td><code>${escaparHtml(ruta.ruta)}</code></td>` +
      `<td>${escaparHtml(ruta.descripcion)}</td><td>${ruta.conToken ? 'Sí' : 'No'}</td></tr>`,
  ).join('');

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Asistente personal</title>
<style>
  :root { color-scheme: light dark; --fondo: #fafaf9; --texto: #1c1917; --suave: #78716c; --borde: #e7e5e4; --acento: #2563eb; }
  @media (prefers-color-scheme: dark) { :root { --fondo: #1c1917; --texto: #f5f5f4; --suave: #a8a29e; --borde: #44403c; --acento: #60a5fa; } }
  body { margin: 0; background: var(--fondo); color: var(--texto); font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  main { max-width: 760px; margin: 48px auto; padding: 0 16px; }
  h1 { font-size: 28px; margin: 0 0 4px; }
  .version { color: var(--suave); margin: 0 0 32px; }
  .tabla { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 8px 16px 8px 0; border-bottom: 1px solid var(--borde); vertical-align: top; }
  th { color: var(--suave); font-weight: 600; }
  code { font-family: ui-monospace, Menlo, monospace; font-size: 13px; white-space: nowrap; }
  .metodo { font-weight: 600; color: var(--acento); }
  .nota { color: var(--suave); font-size: 14px; margin-top: 24px; }
</style>
</head>
<body>
<main>
  <h1>Asistente personal</h1>
  <p class="version">Servidor en marcha · versión ${escaparHtml(version)}</p>
  <div class="tabla">
    <table>
      <thead><tr><th>Método</th><th>Ruta</th><th>Qué hace</th><th>Token</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
  </div>
  <p class="nota">Las rutas con token necesitan la cabecera <code>Authorization: Bearer &lt;token&gt;</code>. Cómo configurarlo y ejemplos de uso: README del proyecto.</p>
</main>
</body>
</html>
`;
}

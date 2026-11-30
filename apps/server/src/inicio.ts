import type { FastifyPluginAsync } from 'fastify';

/** Una ruta de la API, tal como se muestra en la página de inicio. */
export interface RutaPublicada {
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  ruta: string;
  descripcion: string;
  /** Pide sesión iniciada (cabecera Authorization). */
  conToken: boolean;
  /** Solo existe con esa forma de entrar. */
  modo?: 'google' | 'local';
  /** Solo para administradores. */
  admin?: boolean;
}

/** Rutas que ofrece el servidor. Una prueba comprueba que todas existen de verdad. */
export const RUTAS: RutaPublicada[] = [
  { metodo: 'GET', ruta: '/salud', descripcion: 'Dice si el servidor está vivo y qué versión ejecuta', conToken: false },
  { metodo: 'GET', ruta: '/auth/configuracion', descripcion: 'Cómo se entra: con Google (solo con invitación) o en modo local', conToken: false },
  { metodo: 'POST', ruta: '/auth/google/iniciar', descripcion: 'Empieza el inicio de sesión con Google desde la app', conToken: false, modo: 'google' },
  { metodo: 'GET', ruta: '/auth/google/callback', descripcion: 'Vuelta de Google tras iniciar sesión', conToken: false, modo: 'google' },
  { metodo: 'POST', ruta: '/auth/google/canjear', descripcion: 'Cambia el código de un solo uso por la sesión', conToken: false, modo: 'google' },
  { metodo: 'POST', ruta: '/auth/equipo', descripcion: 'Volver a entrar en un equipo recordado, sin Google', conToken: false, modo: 'google' },
  { metodo: 'POST', ruta: '/auth/equipo/olvidar', descripcion: 'Dejar de recordar un equipo', conToken: false, modo: 'google' },
  { metodo: 'POST', ruta: '/auth/local', descripcion: 'Sesión en modo local: la demo (sin Google; solo desde este equipo)', conToken: false, modo: 'local' },
  { metodo: 'GET', ruta: '/auth/yo', descripcion: 'Tu usuario y el estado de Google Calendar', conToken: true },
  { metodo: 'POST', ruta: '/auth/salir', descripcion: 'Cierra la sesión de este equipo', conToken: true },
  { metodo: 'GET', ruta: '/auth/sesiones', descripcion: 'Equipos con tu sesión abierta', conToken: true },
  { metodo: 'DELETE', ruta: '/auth/sesiones/:id', descripcion: 'Cierra la sesión de otro de tus equipos', conToken: true },
  { metodo: 'GET', ruta: '/invitaciones', descripcion: 'Invitaciones enviadas', conToken: true, admin: true },
  { metodo: 'POST', ruta: '/invitaciones', descripcion: 'Invita a un correo de Google', conToken: true, admin: true },
  { metodo: 'DELETE', ruta: '/invitaciones/:id', descripcion: 'Anula una invitación sin usar', conToken: true, admin: true },
  { metodo: 'GET', ruta: '/usuarios', descripcion: 'Usuarios con acceso', conToken: true, admin: true },
  { metodo: 'PATCH', ruta: '/usuarios/:id', descripcion: 'Quita o devuelve el acceso a un usuario', conToken: true, admin: true },
  { metodo: 'GET', ruta: '/calendario/google', descripcion: 'Estado de la sincronización con Google Calendar', conToken: true },
  { metodo: 'POST', ruta: '/calendario/google/sincronizar', descripcion: 'Sincroniza ahora con Google Calendar', conToken: true },
  { metodo: 'DELETE', ruta: '/calendario/google', descripcion: 'Desconecta Google Calendar', conToken: true },
  { metodo: 'GET', ruta: '/notas', descripcion: 'Lista y busca notas (?q=, ?etiqueta=, ?limite=)', conToken: true },
  { metodo: 'GET', ruta: '/notas/:id', descripcion: 'Lee una nota', conToken: true },
  { metodo: 'POST', ruta: '/notas', descripcion: 'Crea una nota', conToken: true },
  { metodo: 'PATCH', ruta: '/notas/:id', descripcion: 'Cambia el texto o las etiquetas de una nota', conToken: true },
  { metodo: 'DELETE', ruta: '/notas/:id', descripcion: 'Borra una nota', conToken: true },
  { metodo: 'GET', ruta: '/tareas', descripcion: 'Lista tareas (?vista=hoy|proximas|pendientes|completadas|todas, ?lista=, ?q=)', conToken: true },
  { metodo: 'GET', ruta: '/tareas/listas', descripcion: 'Listas de tareas con sus pendientes', conToken: true },
  { metodo: 'GET', ruta: '/tareas/resumen', descripcion: 'Resumen de hoy: para hoy, atrasadas y completadas', conToken: true },
  { metodo: 'POST', ruta: '/tareas', descripcion: 'Crea una tarea', conToken: true },
  { metodo: 'PATCH', ruta: '/tareas/:id', descripcion: 'Cambia una tarea', conToken: true },
  { metodo: 'POST', ruta: '/tareas/:id/completar', descripcion: 'Marca o desmarca una tarea (da o retira puntos)', conToken: true },
  { metodo: 'DELETE', ruta: '/tareas/:id', descripcion: 'Borra una tarea', conToken: true },
  { metodo: 'GET', ruta: '/citas', descripcion: 'Eventos del calendario entre dos días (?desde=, ?hasta=)', conToken: true },
  { metodo: 'POST', ruta: '/citas', descripcion: 'Crea un evento', conToken: true },
  { metodo: 'PATCH', ruta: '/citas/:id', descripcion: 'Cambia un evento', conToken: true },
  { metodo: 'DELETE', ruta: '/citas/:id', descripcion: 'Borra un evento', conToken: true },
  { metodo: 'GET', ruta: '/festivos', descripcion: 'Festivos de tus calendarios de festivos de Google entre dos días (?desde=, ?hasta=)', conToken: true },
  { metodo: 'GET', ruta: '/habitos', descripcion: 'Hábitos diarios con rachas y cumplimiento', conToken: true },
  { metodo: 'POST', ruta: '/habitos', descripcion: 'Crea un hábito', conToken: true },
  { metodo: 'PATCH', ruta: '/habitos/:id', descripcion: 'Cambia o archiva un hábito', conToken: true },
  { metodo: 'POST', ruta: '/habitos/:id/marcar', descripcion: 'Marca o desmarca un hábito en un día', conToken: true },
  { metodo: 'DELETE', ruta: '/habitos/:id', descripcion: 'Borra un hábito', conToken: true },
  { metodo: 'GET', ruta: '/intereses', descripcion: 'Temas de noticias que te interesan', conToken: true },
  { metodo: 'POST', ruta: '/intereses', descripcion: 'Añade un tema (se traduce solo a tus idiomas)', conToken: true },
  { metodo: 'PATCH', ruta: '/intereses/:id', descripcion: 'Cambia o desactiva un tema', conToken: true },
  { metodo: 'DELETE', ruta: '/intereses/:id', descripcion: 'Borra un tema', conToken: true },
  { metodo: 'GET', ruta: '/noticias', descripcion: 'Feed de noticias de tus temas en tus idiomas, con foto (?interes=, ?limite=)', conToken: true },
  { metodo: 'POST', ruta: '/noticias/descartadas', descripcion: 'No me interesa: quita una noticia de tu feed', conToken: true },
  { metodo: 'DELETE', ruta: '/noticias/descartadas/:id', descripcion: 'Deshace quitar una noticia', conToken: true },
  { metodo: 'GET', ruta: '/progreso', descripcion: 'Nivel, puntos, rachas y logros', conToken: true },
  { metodo: 'POST', ruta: '/captura', descripcion: 'Captura rápida: interpreta una frase y crea lo que corresponda', conToken: true },
  { metodo: 'GET', ruta: '/ajustes', descripcion: 'Ajustes (nombre y tus idiomas de noticias)', conToken: true },
  { metodo: 'PATCH', ruta: '/ajustes', descripcion: 'Cambia los ajustes', conToken: true },
  { metodo: 'POST', ruta: '/demo/restablecer', descripcion: 'Vuelve a cargar los datos de ejemplo de la demo (solo en modo local)', conToken: true },
  { metodo: 'GET', ruta: '/cambios', descripcion: 'Cambios posteriores a una secuencia, para sincronizar (?desde=, ?limite=)', conToken: true },
];

/** Página de inicio: HTML para el navegador y JSON para los programas. No pide token. */
export const rutaInicio =
  (version: string, modo: 'google' | 'local', entradas: Entradas = { google: modo === 'google', local: modo === 'local' }): FastifyPluginAsync =>
  async (app) => {
    const rutas = rutasDelModo(entradas);
    app.get('/', async (peticion, respuesta) => {
      if (peticion.headers.accept?.includes('text/html')) {
        return respuesta.type('text/html; charset=utf-8').send(paginaDeInicio(version, rutas));
      }
      return { nombre: 'AssistantPro', version, estado: 'ok', modo, rutas };
    });
  };

/** Formas de entrar que ofrece el servidor. */
export interface Entradas {
  google: boolean;
  local: boolean;
}

/** Las rutas que existen con estas formas de entrar. */
export function rutasDelModo(entradas: Entradas): RutaPublicada[] {
  return RUTAS.filter((ruta) => !ruta.modo || entradas[ruta.modo]);
}

const ESTILO = `<style>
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
  .caja { max-width: 480px; margin: 18vh auto; padding: 0 24px; text-align: center; }
  .caja p { color: var(--suave); }
</style>`;

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (caracter) => `&#${caracter.charCodeAt(0)};`);
}

function paginaDeInicio(version: string, rutas: RutaPublicada[]): string {
  const filas = rutas.map(
    (ruta) =>
      `<tr><td class="metodo">${ruta.metodo}</td><td><code>${escaparHtml(ruta.ruta)}</code></td>` +
      `<td>${escaparHtml(ruta.descripcion)}</td><td>${ruta.admin ? 'Admin' : ruta.conToken ? 'Sí' : 'No'}</td></tr>`,
  ).join('');

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AssistantPro</title>
${ESTILO}
</head>
<body>
<main>
  <h1>AssistantPro</h1>
  <p class="version">Servidor en marcha · versión ${escaparHtml(version)}</p>
  <div class="tabla">
    <table>
      <thead><tr><th>Método</th><th>Ruta</th><th>Qué hace</th><th>Sesión</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
  </div>
  <p class="nota">Las rutas con sesión necesitan la cabecera <code>Authorization: Bearer &lt;token&gt;</code>, que la app obtiene al entrar con Google. Seguridad y configuración: SEGURIDAD.md y README del proyecto.</p>
</main>
</body>
</html>
`;
}

/** Página corta para el navegador (por ejemplo, al volver de Google). Todo el texto se escapa. */
export function paginaSencilla(titulo: string, texto: string): string {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaparHtml(titulo)} · AssistantPro</title>
${ESTILO}
</head>
<body>
<main class="caja">
  <h1>${escaparHtml(titulo)}</h1>
  <p>${escaparHtml(texto)}</p>
</main>
</body>
</html>
`;
}

import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import { leerConfiguracionServidor } from '../../configuracion';
import { crearInicioConGoogle, nombreDelEquipo, plataformaActual } from './acceso';
import { crearAlmacenSesion, type AlmacenSesion } from './sesion';

const { servidor } = leerConfiguracionServidor(app.getAppPath());
app.setName('AssistantPro');

let sesion: AlmacenSesion;
let ventanaPrincipal: BrowserWindow | null = null;

interface PeticionApi {
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  ruta: string;
  cuerpo?: unknown;
}

const METODOS = new Set(['GET', 'POST', 'PATCH', 'DELETE']);
const sinConexion = {
  estado: 0,
  datos: {
    error: {
      codigo: 'sin_conexion',
      mensaje: `No se puede conectar con el servidor en ${servidor}. ¿Está arrancado (pnpm dev)?`,
    },
  },
};

/** Avisa a la interfaz de que la sesión ha cambiado (entrar, salir o caducar). */
function avisarCambioDeSesion(): void {
  ventanaPrincipal?.webContents.send('sesion:cambio');
}

/**
 * Puente con el servidor. La interfaz nunca ve el token: pide aquí cada llamada
 * y el proceso principal la hace con la cabecera de autorización.
 */
ipcMain.handle('api', async (_evento, { metodo, ruta, cuerpo }: PeticionApi) => {
  if (!METODOS.has(metodo) || typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('..')) {
    return { estado: 400, datos: { error: { codigo: 'ruta_no_valida', mensaje: 'Ruta no válida' } } };
  }
  const token = sesion.leer();
  if (!token) return { estado: 401, datos: { error: { codigo: 'no_autorizado', mensaje: 'Inicia sesión para continuar' } } };
  try {
    const respuesta = await fetch(`${servidor}${ruta}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${token}`,
        ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    const texto = await respuesta.text();
    if (respuesta.status === 401) {
      // Sesión caducada, cerrada desde otro equipo o acceso retirado: se vuelve a la pantalla de entrada.
      sesion.borrar();
      avisarCambioDeSesion();
    }
    return { estado: respuesta.status, datos: texto ? JSON.parse(texto) : null };
  } catch {
    return sinConexion;
  }
});

interface ConfiguracionServidor {
  modo: 'google' | 'local';
  google: boolean;
  local: boolean;
}

/** Cómo se entra en el servidor (los servidores anteriores a la 0.3.4 solo dicen el modo). */
async function leerConfiguracion(): Promise<ConfiguracionServidor> {
  const respuesta = await fetch(`${servidor}/auth/configuracion`, { signal: AbortSignal.timeout(5000) });
  const datos = (await respuesta.json()) as Partial<ConfiguracionServidor>;
  const modo = datos.modo === 'local' ? 'local' : 'google';
  return { modo, google: datos.google ?? modo === 'google', local: datos.local ?? modo === 'local' };
}

/** Cómo se entra en este servidor y si este equipo ya tiene sesión. */
ipcMain.handle('sesion:estado', async () => {
  try {
    return { conectado: true, ...(await leerConfiguracion()), conSesion: !!sesion.leer() };
  } catch {
    return { conectado: false, modo: null, google: false, local: false, conSesion: !!sesion.leer() };
  }
});

const inicioConGoogle = crearInicioConGoogle(servidor, () => {
  // Al volver del navegador, la app pasa al frente.
  if (ventanaPrincipal) {
    if (ventanaPrincipal.isMinimized()) ventanaPrincipal.restore();
    ventanaPrincipal.focus();
  }
  app.focus({ steal: true });
});

/** Entrar con Google o en modo local (la demo). La interfaz elige; el servidor dice qué se puede. */
ipcMain.handle('sesion:entrar', async (_evento, forma: unknown) => {
  if (forma !== 'google' && forma !== 'local') return { ok: false, error: 'no_disponible' };
  let configuracion: ConfiguracionServidor;
  try {
    configuracion = await leerConfiguracion();
  } catch {
    return { ok: false, error: 'sin_conexion' };
  }
  if (!configuracion[forma]) return { ok: false, error: 'no_disponible' };

  if (forma === 'local') {
    try {
      const respuesta = await fetch(`${servidor}/auth/local`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-assistantpro': '1' },
        body: JSON.stringify({ dispositivo: nombreDelEquipo(), plataforma: plataformaActual() }),
        signal: AbortSignal.timeout(10_000),
      });
      const datos = (await respuesta.json()) as { token?: string; error?: { codigo?: string } };
      if (!respuesta.ok || !datos.token) return { ok: false, error: datos.error?.codigo ?? 'error_google' };
      sesion.guardar(datos.token);
      avisarCambioDeSesion();
      return { ok: true };
    } catch {
      return { ok: false, error: 'sin_conexion' };
    }
  }

  const resultado = await inicioConGoogle.entrar();
  if (!resultado.ok) return resultado;
  sesion.guardar(resultado.token);
  avisarCambioDeSesion();
  return { ok: true };
});

ipcMain.handle('sesion:cancelar', () => inicioConGoogle.cancelar());

ipcMain.handle('sesion:salir', async () => {
  const token = sesion.leer();
  if (token) {
    try {
      await fetch(`${servidor}/auth/salir`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Sin conexión: la sesión se borra aquí igualmente y caducará en el servidor.
    }
  }
  sesion.borrar();
  avisarCambioDeSesion();
});

ipcMain.handle('abrir-enlace', async (_evento, enlace: string) => {
  try {
    const url = new URL(enlace);
    if (url.protocol === 'https:' || url.protocol === 'http:') await shell.openExternal(url.toString());
  } catch {
    // Enlace no válido: no se abre.
  }
});

ipcMain.handle('info', () => ({ servidor, version: app.getVersion(), plataforma: process.platform }));

function crearVentana(): void {
  const esMac = process.platform === 'darwin';
  const ventana = new BrowserWindow({
    width: 1680,
    height: 1050,
    minWidth: 1280,
    minHeight: 800,
    show: false,
    title: 'AssistantPro',
    backgroundColor: '#12110f',
    ...(esMac ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 18, y: 20 } } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
    },
  });

  ventanaPrincipal = ventana;
  ventana.on('closed', () => {
    if (ventanaPrincipal === ventana) ventanaPrincipal = null;
  });
  ventana.once('ready-to-show', () => ventana.show());

  // Los enlaces externos se abren en el navegador, nunca dentro de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  // La ventana solo puede mostrar la propia interfaz (comparando el origen exacto, no el principio del texto).
  const origenPermitido = process.env.ELECTRON_RENDERER_URL ? new URL(process.env.ELECTRON_RENDERER_URL).origin : null;
  ventana.webContents.on('will-navigate', (evento, url) => {
    try {
      const destino = new URL(url);
      if (destino.protocol === 'file:' || (origenPermitido && destino.origin === origenPermitido)) return;
    } catch {
      // URL no válida: se bloquea.
    }
    evento.preventDefault();
  });

  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) {
    void ventana.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    void ventana.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

/**
 * Con `pnpm dev` el servidor y la app arrancan a la vez y el servidor tarda unos
 * segundos en estar listo. Esperamos hasta 20 s para que la primera pantalla ya
 * salga con datos; si no responde, la app se abre igual y muestra el aviso.
 */
async function esperarServidor(limiteMs = 20_000): Promise<void> {
  const fin = Date.now() + limiteMs;
  while (Date.now() < fin) {
    try {
      const respuesta = await fetch(`${servidor}/salud`, { signal: AbortSignal.timeout(1500) });
      if (respuesta.ok) return;
    } catch {
      // Aún no está arrancado.
    }
    await new Promise((resolver) => setTimeout(resolver, 400));
  }
}

void app.whenReady().then(async () => {
  sesion = crearAlmacenSesion();
  // La app no necesita cámara, micrófono, ubicación ni notificaciones del navegador: se niegan todos
  // los permisos salvo copiar al portapapeles (para el mensaje de invitación).
  session.defaultSession.setPermissionRequestHandler((_contenido, permiso, responder) =>
    responder(permiso === 'clipboard-sanitized-write'),
  );
  await esperarServidor();
  crearVentana();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) crearVentana();
  });
});

// Nunca se incrustan otras páginas dentro de la app.
app.on('web-contents-created', (_evento, contenido) => {
  contenido.on('will-attach-webview', (evento) => evento.preventDefault());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

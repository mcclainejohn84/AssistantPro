import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { leerConfiguracionServidor } from '../../configuracion';

const { servidor, token } = leerConfiguracionServidor(app.getAppPath());

interface PeticionApi {
  metodo: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  ruta: string;
  cuerpo?: unknown;
}

/**
 * Puente con el servidor. La interfaz nunca ve el token: pide aquí cada llamada
 * y el proceso principal la hace con la cabecera de autorización.
 */
ipcMain.handle('api', async (_evento, { metodo, ruta, cuerpo }: PeticionApi) => {
  if (typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.includes('..')) {
    return { estado: 400, datos: { error: { codigo: 'ruta_no_valida', mensaje: 'Ruta no válida' } } };
  }
  try {
    const respuesta = await fetch(`${servidor}${ruta}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${token}`,
        ...(cuerpo === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20_000),
    });
    const texto = await respuesta.text();
    return { estado: respuesta.status, datos: texto ? JSON.parse(texto) : null };
  } catch {
    return {
      estado: 0,
      datos: {
        error: {
          codigo: 'sin_conexion',
          mensaje: `No se puede conectar con el servidor en ${servidor}. ¿Está arrancado (pnpm dev)?`,
        },
      },
    };
  }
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

  ventana.once('ready-to-show', () => ventana.show());

  // Los enlaces externos se abren en el navegador, nunca dentro de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
  ventana.webContents.on('will-navigate', (evento, url) => {
    if (!url.startsWith('http://localhost') && !url.startsWith('file://')) evento.preventDefault();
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

app.setName('AssistantPro');

void app.whenReady().then(async () => {
  await esperarServidor();
  crearVentana();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) crearVentana();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, Notification, session, shell } from 'electron';
import { leerConfiguracionServidor } from '../../configuracion';
import { crearInicioConGoogle, nombreDelEquipo, plataformaActual } from './acceso';
import { crearAlmacenCuentas, crearAlmacenSesion, type AlmacenCuentas, type AlmacenSesion } from './sesion';

const { servidor } = leerConfiguracionServidor(app.getAppPath());
app.setName('AssistantPro');

let sesion: AlmacenSesion;
let cuentas: AlmacenCuentas;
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
      mensaje: servidor.startsWith('https://')
        ? `No se puede conectar con el servidor en ${servidor}. Revisa tu conexión a internet.`
        : `No se puede conectar con el servidor en ${servidor}. ¿Está arrancado (pnpm dev)?`,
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
      // (Si el equipo sigue recordado, se podrá volver a entrar sin Google.)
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

/** Las cuentas que este equipo recuerda, sin sus claves (la interfaz nunca las ve). */
const recordadasParaInterfaz = () =>
  cuentas.deServidor(servidor).map(({ usuarioId, email, nombre, fotoUrl }) => ({ usuarioId, email, nombre, fotoUrl }));

/** Cómo se entra en este servidor, si este equipo ya tiene sesión y qué cuentas recuerda. */
ipcMain.handle('sesion:estado', async () => {
  try {
    return { conectado: true, ...(await leerConfiguracion()), conSesion: !!sesion.leer(), recordadas: recordadasParaInterfaz() };
  } catch {
    return { conectado: false, modo: null, google: false, local: false, conSesion: !!sesion.leer(), recordadas: recordadasParaInterfaz() };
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

/** POST sin sesión al servidor. */
async function enviar(ruta: string, cuerpo: unknown, cabeceras: Record<string, string> = {}) {
  const respuesta = await fetch(`${servidor}${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...cabeceras },
    body: JSON.stringify(cuerpo),
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  const texto = await respuesta.text();
  return { estado: respuesta.status, datos: (texto ? JSON.parse(texto) : {}) as Record<string, unknown> & { error?: { codigo?: string } } };
}

/** Deja de recordar una cuenta en el servidor (sin esperar) y aquí. */
function olvidarCuenta(usuarioId: string): void {
  const cuenta = cuentas.buscar(servidor, usuarioId);
  if (!cuenta) return;
  cuentas.quitar(servidor, usuarioId);
  void enviar('/auth/equipo/olvidar', { recordatorio: cuenta.recordatorio }).catch(() => undefined);
}

interface OpcionesEntrar {
  /** Para 'recordada': qué cuenta. */
  usuarioId?: string;
  /** Para 'google': volver a enseñar la pantalla de permisos (reconectar el calendario). */
  permisos?: boolean;
}

/**
 * Entrar:
 * - 'google': con Google. El equipo queda recordado para la próxima vez.
 * - 'recordada': con una cuenta que este equipo recuerda, sin pasar por Google.
 * - 'local': en modo local (la demo).
 */
ipcMain.handle('sesion:entrar', async (_evento, forma: unknown, opciones: OpcionesEntrar = {}) => {
  if (forma !== 'google' && forma !== 'local' && forma !== 'recordada') return { ok: false, error: 'no_disponible' };
  let configuracion: ConfiguracionServidor;
  try {
    configuracion = await leerConfiguracion();
  } catch {
    return { ok: false, error: 'sin_conexion' };
  }
  if (!configuracion[forma === 'recordada' ? 'google' : forma]) return { ok: false, error: 'no_disponible' };

  if (forma === 'local') {
    try {
      const { estado, datos } = await enviar(
        '/auth/local',
        { dispositivo: nombreDelEquipo(), plataforma: plataformaActual() },
        { 'x-assistantpro': '1' },
      );
      if (estado !== 200 || typeof datos.token !== 'string') return { ok: false, error: datos.error?.codigo ?? 'error_google' };
      sesion.guardar(datos.token, (datos.usuario as { id?: string } | undefined)?.id ?? null);
      avisarCambioDeSesion();
      return { ok: true };
    } catch {
      return { ok: false, error: 'sin_conexion' };
    }
  }

  if (forma === 'recordada') {
    const cuenta = typeof opciones.usuarioId === 'string' ? cuentas.buscar(servidor, opciones.usuarioId) : undefined;
    if (!cuenta) return { ok: false, error: 'recordatorio_no_valido' };
    try {
      const { estado, datos } = await enviar('/auth/equipo', {
        recordatorio: cuenta.recordatorio,
        dispositivo: nombreDelEquipo(),
        plataforma: plataformaActual(),
      });
      if (estado === 401 || estado === 400) {
        // Olvidado, caducado o cerrado desde otro equipo: hay que volver a pasar por Google.
        cuentas.quitar(servidor, cuenta.usuarioId);
        return { ok: false, error: 'recordatorio_no_valido' };
      }
      if (estado !== 200 || typeof datos.token !== 'string' || typeof datos.recordatorio !== 'string') {
        return { ok: false, error: datos.error?.codigo ?? 'error_google' };
      }
      const usuario = datos.usuario as { id: string; email: string; nombre: string | null; fotoUrl: string | null };
      cuentas.guardar({ usuarioId: usuario.id, email: usuario.email, nombre: usuario.nombre, fotoUrl: usuario.fotoUrl, recordatorio: datos.recordatorio, servidor });
      sesion.guardar(datos.token, usuario.id);
      avisarCambioDeSesion();
      return { ok: true };
    } catch {
      return { ok: false, error: 'sin_conexion' };
    }
  }

  const resultado = await inicioConGoogle.entrar({ permisos: opciones.permisos === true });
  if (!resultado.ok) return resultado;
  const { usuario, recordatorio } = resultado;
  // Si este equipo ya recordaba esa cuenta, la clave antigua se olvida: queda solo la nueva.
  const anterior = cuentas.buscar(servidor, usuario.id);
  if (anterior && anterior.recordatorio !== recordatorio) olvidarCuenta(usuario.id);
  if (recordatorio) {
    cuentas.guardar({ usuarioId: usuario.id, email: usuario.email, nombre: usuario.nombre, fotoUrl: usuario.fotoUrl, recordatorio, servidor });
  }
  sesion.guardar(resultado.token, usuario.id);
  avisarCambioDeSesion();
  return { ok: true };
});

ipcMain.handle('sesion:cancelar', () => inicioConGoogle.cancelar());

/** Cerrar sesión. El equipo sigue recordando la cuenta, salvo que se pida olvidarla. */
ipcMain.handle('sesion:salir', async (_evento, olvidar: unknown) => {
  const token = sesion.leer();
  const usuarioId = sesion.usuarioId();
  if (token) {
    try {
      await fetch(`${servidor}/auth/salir`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ olvidar: olvidar === true }),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      // Sin conexión: la sesión se borra aquí igualmente y caducará en el servidor.
    }
  }
  if (olvidar === true && usuarioId) cuentas.quitar(servidor, usuarioId);
  sesion.borrar();
  avisarCambioDeSesion();
});

/** Olvidar una cuenta desde la pantalla de entrada. */
ipcMain.handle('sesion:olvidar', (_evento, usuarioId: unknown) => {
  if (typeof usuarioId === 'string') olvidarCuenta(usuarioId);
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

const ID_TAREA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Avisos en pantalla que siguen vivos (si no se guardan, el sistema puede olvidar su clic). */
const avisosAbiertos = new Set<Notification>();

/**
 * Aviso del sistema para el recordatorio de una tarea. Al pulsarlo, la app se pone delante y abre
 * la tarea. Solo texto: título y una línea, recortados.
 */
ipcMain.handle('avisos:mostrar', (_evento, aviso: unknown) => {
  if (!Notification.isSupported() || typeof aviso !== 'object' || aviso === null) return false;
  const { tareaId, titulo, cuerpo } = aviso as Record<string, unknown>;
  if (typeof tareaId !== 'string' || !ID_TAREA.test(tareaId) || typeof titulo !== 'string' || typeof cuerpo !== 'string') return false;
  const notificacion = new Notification({ title: titulo.slice(0, 120), body: cuerpo.slice(0, 200) });
  avisosAbiertos.add(notificacion);
  notificacion.on('click', () => {
    if (ventanaPrincipal) {
      if (ventanaPrincipal.isMinimized()) ventanaPrincipal.restore();
      ventanaPrincipal.show();
      ventanaPrincipal.focus();
      ventanaPrincipal.webContents.send('avisos:abrir', tareaId);
    }
    avisosAbiertos.delete(notificacion);
  });
  notificacion.on('close', () => avisosAbiertos.delete(notificacion));
  notificacion.show();
  return true;
});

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
  cuentas = crearAlmacenCuentas();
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

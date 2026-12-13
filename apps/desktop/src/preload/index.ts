import { contextBridge, ipcRenderer } from 'electron';

/**
 * Lo único que la interfaz puede pedir al sistema: llamar al servidor, abrir enlaces, enseñar avisos,
 * gestionar la sesión y leer datos de la app. El token nunca llega a la interfaz.
 */
contextBridge.exposeInMainWorld('asistente', {
  api: (metodo: string, ruta: string, cuerpo?: unknown) => ipcRenderer.invoke('api', { metodo, ruta, cuerpo }),
  abrirEnlace: (enlace: string) => ipcRenderer.invoke('abrir-enlace', enlace),
  info: () => ipcRenderer.invoke('info'),
  plataforma: process.platform,
  avisos: {
    mostrar: (aviso: { tareaId: string; titulo: string; cuerpo: string }) => ipcRenderer.invoke('avisos:mostrar', aviso),
    /** Cuando se pulsa un aviso: la tarea que hay que abrir. */
    alAbrir: (escuchar: (tareaId: string) => void) => {
      const manejador = (_evento: unknown, tareaId: unknown) => {
        if (typeof tareaId === 'string') escuchar(tareaId);
      };
      ipcRenderer.on('avisos:abrir', manejador);
      return () => ipcRenderer.removeListener('avisos:abrir', manejador);
    },
  },
  sesion: {
    estado: () => ipcRenderer.invoke('sesion:estado'),
    entrar: (forma: 'google' | 'local' | 'recordada', opciones?: { usuarioId?: string; permisos?: boolean }) =>
      ipcRenderer.invoke('sesion:entrar', forma, opciones ?? {}),
    cancelar: () => ipcRenderer.invoke('sesion:cancelar'),
    salir: (olvidar?: boolean) => ipcRenderer.invoke('sesion:salir', olvidar === true),
    olvidar: (usuarioId: string) => ipcRenderer.invoke('sesion:olvidar', usuarioId),
    alCambiar: (escuchar: () => void) => {
      const manejador = () => escuchar();
      ipcRenderer.on('sesion:cambio', manejador);
      return () => ipcRenderer.removeListener('sesion:cambio', manejador);
    },
  },
});

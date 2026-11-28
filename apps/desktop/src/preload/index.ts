import { contextBridge, ipcRenderer } from 'electron';

/**
 * Lo único que la interfaz puede pedir al sistema: llamar al servidor, abrir enlaces, gestionar la
 * sesión y leer datos de la app. El token nunca llega a la interfaz.
 */
contextBridge.exposeInMainWorld('asistente', {
  api: (metodo: string, ruta: string, cuerpo?: unknown) => ipcRenderer.invoke('api', { metodo, ruta, cuerpo }),
  abrirEnlace: (enlace: string) => ipcRenderer.invoke('abrir-enlace', enlace),
  info: () => ipcRenderer.invoke('info'),
  plataforma: process.platform,
  sesion: {
    estado: () => ipcRenderer.invoke('sesion:estado'),
    entrar: (forma: 'google' | 'local') => ipcRenderer.invoke('sesion:entrar', forma),
    cancelar: () => ipcRenderer.invoke('sesion:cancelar'),
    salir: () => ipcRenderer.invoke('sesion:salir'),
    alCambiar: (escuchar: () => void) => {
      const manejador = () => escuchar();
      ipcRenderer.on('sesion:cambio', manejador);
      return () => ipcRenderer.removeListener('sesion:cambio', manejador);
    },
  },
});

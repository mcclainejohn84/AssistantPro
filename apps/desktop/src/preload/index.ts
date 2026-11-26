import { contextBridge, ipcRenderer } from 'electron';

/** Lo único que la interfaz puede pedir al sistema: llamar al servidor, abrir enlaces y leer datos de la app. */
contextBridge.exposeInMainWorld('asistente', {
  api: (metodo: string, ruta: string, cuerpo?: unknown) => ipcRenderer.invoke('api', { metodo, ruta, cuerpo }),
  abrirEnlace: (enlace: string) => ipcRenderer.invoke('abrir-enlace', enlace),
  info: () => ipcRenderer.invoke('info'),
  plataforma: process.platform,
});

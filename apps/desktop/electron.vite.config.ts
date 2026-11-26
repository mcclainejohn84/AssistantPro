import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { leerConfiguracionServidor } from './configuracion';

const { servidor, token } = leerConfiguracionServidor(process.cwd());

// Si la interfaz se abre en un navegador (sin Electron), /api se redirige al servidor con el token.
const proxy = {
  '/api': {
    target: servidor,
    changeOrigin: true,
    rewrite: (ruta: string) => ruta.replace(/^\/api/, ''),
    headers: { authorization: `Bearer ${token}` },
  },
};

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: { alias: { '@': resolve(process.cwd(), 'src/renderer/src') } },
    plugins: [react(), tailwindcss()],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
  },
});

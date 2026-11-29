import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import { leerConfiguracionServidor } from './configuracion';

const { servidor, tokenNavegador } = leerConfiguracionServidor(process.cwd());

// Si la interfaz se abre en un navegador (sin Electron, solo en desarrollo), /api se redirige al
// servidor con el token de ASISTENTE_TOKEN.
const proxy = {
  '/api': {
    target: servidor,
    changeOrigin: true,
    rewrite: (ruta: string) => ruta.replace(/^\/api/, ''),
    headers: tokenNavegador ? { authorization: `Bearer ${tokenNavegador}` } : {},
  },
};

/**
 * Política de seguridad del contenido en la app compilada: solo código propio, sin scripts en
 * línea ni conexiones a otros sitios. (En desarrollo no se aplica porque Vite inyecta scripts.)
 */
const politicaDeContenido = (): Plugin => ({
  name: 'politica-de-contenido',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.googleusercontent.com https://www.bing.com https://*.bing.com; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none'" />`,
    ),
});

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: { alias: { '@': resolve(process.cwd(), 'src/renderer/src') } },
    plugins: [react(), tailwindcss(), politicaDeContenido()],
    server: { port: 5173, proxy },
    preview: { port: 4173, proxy },
  },
});

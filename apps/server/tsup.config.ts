import { defineConfig } from 'tsup';

// Empaqueta el servidor en un solo archivo, incluido el paquete compartido.
export default defineConfig({
  entry: ['src/main.ts'],
  format: ['esm'],
  target: 'node22',
  platform: 'node',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: ['@asistente/shared'],
});

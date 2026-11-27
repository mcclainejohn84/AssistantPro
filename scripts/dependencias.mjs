// Antes de arrancar: si una versión nueva trae dependencias nuevas (cambió package.json o
// pnpm-lock.yaml desde la última instalación), las instala. Si no, no hace nada y no tarda.
import { spawnSync } from 'node:child_process';
import { existsSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const marca = path.join(raiz, 'node_modules', '.asistente-instalado');
const VIGILADOS = [
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'package.json',
  'apps/server/package.json',
  'apps/desktop/package.json',
  'packages/shared/package.json',
];

const momento = (archivo) => (existsSync(archivo) ? statSync(archivo).mtimeMs : 0);
const instalado = Math.max(momento(marca), momento(path.join(raiz, 'node_modules', '.modules.yaml')) * Number(!existsSync(marca)));
const cambiado = VIGILADOS.some((archivo) => momento(path.join(raiz, archivo)) > instalado);
if (!cambiado) process.exit(0);

console.log('Hay dependencias nuevas: instalándolas (solo esta vez)…');
// El mismo pnpm que ejecuta este script (instalado con npm o con el instalador oficial).
const pnpm = process.env.npm_execpath;
const [orden, argumentos] =
  pnpm && /\.[cm]?js$/.test(pnpm) ? [process.execPath, [pnpm]] : [pnpm || 'pnpm', []];
const resultado = spawnSync(orden, [...argumentos, 'install', '--frozen-lockfile'], {
  cwd: raiz,
  stdio: 'inherit',
  shell: process.platform === 'win32' && !pnpm,
});
if (resultado.status !== 0) {
  console.error('\nNo se pudieron instalar las dependencias. Prueba a ejecutar "pnpm install" y vuelve a arrancar.');
  process.exit(resultado.status ?? 1);
}
writeFileSync(marca, `${new Date().toISOString()}\n`);

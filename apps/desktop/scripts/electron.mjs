// Descarga el programa de Electron si todavía no está.
//
// Desde Electron 45, `pnpm install` solo instala el paquete, no el programa: hay que
// descargarlo aparte. Este script lo hace solo, la primera vez, antes de `pnpm dev`
// y `pnpm start`, y también al terminar `pnpm install`.
//
// Uso: node scripts/electron.mjs            (si falla, se detiene)
//      node scripts/electron.mjs instalar   (si falla, solo avisa: no rompe pnpm install)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const alInstalar = process.argv[2] === 'instalar';
const carpeta = dirname(require.resolve('electron/package.json'));

function instalado() {
  try {
    const ejecutable = readFileSync(join(carpeta, 'path.txt'), 'utf8').trim();
    return existsSync(join(carpeta, 'dist', ejecutable));
  } catch {
    return false;
  }
}

if (process.env.ELECTRON_SKIP_BINARY_DOWNLOAD === '1' || instalado()) process.exit(0);

console.log('Descargando Electron (unos 100 MB, solo la primera vez)…');
const resultado = spawnSync(process.execPath, [join(carpeta, 'install.js')], { stdio: 'inherit' });

if (resultado.status === 0 && instalado()) {
  console.log('Electron listo.');
  process.exit(0);
}

console.error('\nNo se ha podido descargar Electron. Comprueba la conexión a internet y vuelve a ejecutar el comando.');
process.exit(alInstalar ? 0 : 1);

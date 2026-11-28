// Antes de las pruebas: comprueba que en Git no hay ni un .env ni nada que parezca un secreto.
// Revisa los archivos que Git sigue y los nuevos que se subirían con "git add" (no los ignorados).
// Si encuentra algo, falla y dice dónde, sin enseñar el secreto.
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');

const git = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: raiz,
  encoding: 'utf8',
});
if (git.status !== 0) {
  console.log('Control de secretos: no es un repositorio de Git, se omite.');
  process.exit(0);
}
const archivos = [...new Set(git.stdout.split('\0').filter(Boolean))];

/** Archivos de configuración con secretos: nunca en Git (salvo los de ejemplo). */
const ES_ENV = /(^|\/)\.env(\.[^/]+)?$/;
const ES_EJEMPLO = /(^|\/)\.env\.example$/;

/** Formatos de secretos reales. Los de ejemplo del README (GOCSPX-…) no coinciden. */
const SECRETOS = [
  ['secreto de cliente de Google', /GOCSPX-[A-Za-z0-9_-]{20,}/],
  ['clave de la API de Claude', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['token de GitHub', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/],
  ['clave de AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['clave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['token de sesión de AssistantPro', /\bap_[A-Za-z0-9_-]{43}\b/],
  ['contraseña de la base de datos', /postgres(ql)?:\/\/[^:\s/]+:[^@\s]{8,}@[^\s'"]+/],
];

const ESTE_SCRIPT = path.relative(raiz, import.meta.filename).split(path.sep).join('/');
const problemas = [];

for (const archivo of archivos) {
  if (ES_ENV.test(archivo) && !ES_EJEMPLO.test(archivo)) {
    problemas.push(`${archivo}: es un archivo .env y no puede estar en Git`);
    continue;
  }
  if (archivo === ESTE_SCRIPT) continue;
  const ruta = path.join(raiz, archivo);
  let contenido;
  try {
    if (statSync(ruta).size > 2_000_000) continue;
    contenido = readFileSync(ruta);
  } catch {
    continue; // Borrado del disco pero aún en el índice.
  }
  if (contenido.subarray(0, 8000).includes(0)) continue; // Binario.
  const lineas = contenido.toString('utf8').split('\n');
  lineas.forEach((linea, i) => {
    for (const [nombre, patron] of SECRETOS) {
      if (patron.test(linea)) problemas.push(`${archivo}:${i + 1}: parece un ${nombre}`);
    }
  });
}

if (problemas.length > 0) {
  console.error('\nControl de secretos: hay algo que no puede ir a Git.\n');
  for (const problema of problemas) console.error(`  - ${problema}`);
  console.error(
    '\nLos secretos van solo en apps/server/.env, que Git ignora. Quítalo del archivo (y de Git con "git rm --cached" si es un .env).' +
      '\nSi ya se subió a GitHub, cambia el secreto: borrarlo no basta.\n',
  );
  process.exit(1);
}
console.log(`Control de secretos: ${archivos.length} archivos revisados, ningún secreto.`);

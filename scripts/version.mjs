#!/usr/bin/env node
// Versión única para todo el proyecto (SemVer).
//
//   pnpm version:nueva 0.2.0   → pone esa versión en todos los package.json
//   pnpm version:comprobar     → falla si los paquetes no tienen la misma versión
//                                o si CHANGELOG.md y ESTADO.md no la recogen
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** package.json de la raíz y de cada paquete del espacio de trabajo (apps/* y packages/*). */
function paquetes() {
  const lista = [path.join(raiz, 'package.json')];
  for (const grupo of ['apps', 'packages']) {
    const carpeta = path.join(raiz, grupo);
    if (!existsSync(carpeta)) continue;
    for (const nombre of readdirSync(carpeta).sort()) {
      const archivo = path.join(carpeta, nombre, 'package.json');
      if (existsSync(archivo)) lista.push(archivo);
    }
  }
  return lista;
}

const leer = (archivo) => JSON.parse(readFileSync(archivo, 'utf8'));
const relativo = (archivo) => path.relative(raiz, archivo);

function comprobar() {
  const version = leer(path.join(raiz, 'package.json')).version;
  const problemas = [];

  for (const archivo of paquetes()) {
    const suya = leer(archivo).version;
    if (suya !== version) problemas.push(`${relativo(archivo)} tiene la versión ${suya} y debería tener ${version}`);
  }

  const changelog = readFileSync(path.join(raiz, 'CHANGELOG.md'), 'utf8');
  if (!changelog.includes(`## [${version}]`)) {
    problemas.push(`CHANGELOG.md no tiene la entrada "## [${version}]"`);
  }

  const estado = readFileSync(path.join(raiz, 'ESTADO.md'), 'utf8');
  if (!estado.includes(`Versión actual: ${version}`)) {
    problemas.push(`ESTADO.md no dice "Versión actual: ${version}"`);
  }

  if (problemas.length > 0) {
    console.error('La versión no está al día:');
    for (const problema of problemas) console.error(`  - ${problema}`);
    process.exit(1);
  }
  console.log(`Versión ${version}: paquetes, CHANGELOG.md y ESTADO.md al día.`);
}

function fijar(version) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    console.error(`"${version}" no es una versión válida. Usa el formato X.Y.Z, por ejemplo 0.2.0`);
    process.exit(1);
  }
  for (const archivo of paquetes()) {
    const contenido = leer(archivo);
    contenido.version = version;
    writeFileSync(archivo, `${JSON.stringify(contenido, null, 2)}\n`);
    console.log(`${relativo(archivo)} → ${version}`);
  }
  console.log('\nAhora actualiza CHANGELOG.md, ESTADO.md y, si hace falta, README.md.');
  console.log(`Al hacer el commit, crea la etiqueta: git tag -a v${version} -m "Versión ${version}"`);
}

const argumento = process.argv[2];
if (argumento === '--comprobar') comprobar();
else if (argumento) fijar(argumento);
else {
  console.error('Uso: node scripts/version.mjs <X.Y.Z> | --comprobar');
  process.exit(1);
}

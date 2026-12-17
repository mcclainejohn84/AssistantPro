import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { generarClave } from './cifrado';

/**
 * Solo en desarrollo: si no hay CLAVE_CIFRADO, se crea una y se guarda junto a la base de datos
 * local, legible solo por tu usuario. En producción la clave es obligatoria (ver config.ts).
 */
export function claveLocal(datosDir: string): string {
  const archivo = path.join(datosDir, 'clave-cifrado');
  if (existsSync(archivo)) return readFileSync(archivo, 'utf8').trim();
  mkdirSync(datosDir, { recursive: true });
  const clave = generarClave();
  writeFileSync(archivo, `${clave}\n`, { mode: 0o600 });
  chmodSync(archivo, 0o600);
  return clave;
}

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Cifrado autenticado (AES-256-GCM) para los secretos que hay que guardar, como el token de
 * refresco de Google. Si alguien copia la base de datos, sin la clave no puede usarlos, y
 * cualquier manipulación del texto cifrado se detecta al descifrar.
 */
export interface Cifrador {
  cifrar(texto: string): string;
  descifrar(cifrado: string): string;
}

const VERSION = 'v1';
const DATOS_ASOCIADOS = Buffer.from('assistantpro:v1');

export function crearCifrador(claveBase64: string): Cifrador {
  const clave = Buffer.from(claveBase64, 'base64');
  if (clave.length !== 32) {
    throw new Error('CLAVE_CIFRADO debe ser una clave de 32 bytes en base64 (genera una con: openssl rand -base64 32)');
  }
  return {
    cifrar(texto) {
      const iv = randomBytes(12);
      const cifra = createCipheriv('aes-256-gcm', clave, iv);
      cifra.setAAD(DATOS_ASOCIADOS);
      const cuerpo = Buffer.concat([cifra.update(texto, 'utf8'), cifra.final()]);
      return `${VERSION}.${Buffer.concat([iv, cifra.getAuthTag(), cuerpo]).toString('base64url')}`;
    },
    descifrar(cifrado) {
      const [version, datos] = cifrado.split('.');
      if (version !== VERSION || !datos) throw new Error('Formato de texto cifrado desconocido');
      const bytes = Buffer.from(datos, 'base64url');
      if (bytes.length < 29) throw new Error('Texto cifrado incompleto');
      const descifra = createDecipheriv('aes-256-gcm', clave, bytes.subarray(0, 12));
      descifra.setAAD(DATOS_ASOCIADOS);
      descifra.setAuthTag(bytes.subarray(12, 28));
      return Buffer.concat([descifra.update(bytes.subarray(28)), descifra.final()]).toString('utf8');
    },
  };
}

export function generarClave(): string {
  return randomBytes(32).toString('base64');
}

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

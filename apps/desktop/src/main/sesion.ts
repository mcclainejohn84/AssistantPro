import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, safeStorage } from 'electron';

/**
 * El token de la sesión de este equipo. Se guarda cifrado con el almacén seguro del sistema
 * (el Llavero en el Mac, DPAPI en Windows) y solo lo lee el proceso principal: la interfaz nunca
 * lo ve. Si el sistema no ofrece cifrado, el token solo vive en memoria (hay que entrar cada vez).
 */
export function crearAlmacenSesion() {
  const archivo = join(app.getPath('userData'), 'sesion.bin');
  let token: string | null = null;
  let cargado = false;

  return {
    leer(): string | null {
      if (cargado) return token;
      cargado = true;
      try {
        if (existsSync(archivo) && safeStorage.isEncryptionAvailable()) {
          token = safeStorage.decryptString(readFileSync(archivo));
        }
      } catch {
        // Archivo dañado o de otro equipo: se ignora y se vuelve a entrar.
        token = null;
      }
      return token;
    },

    guardar(nuevo: string): void {
      token = nuevo;
      cargado = true;
      if (!safeStorage.isEncryptionAvailable()) return;
      writeFileSync(archivo, safeStorage.encryptString(nuevo), { mode: 0o600 });
      chmodSync(archivo, 0o600);
    },

    borrar(): void {
      token = null;
      cargado = true;
      rmSync(archivo, { force: true });
    },
  };
}

export type AlmacenSesion = ReturnType<typeof crearAlmacenSesion>;

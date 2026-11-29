import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, safeStorage } from 'electron';

/**
 * Archivo cifrado con el almacén seguro del sistema (el Llavero en el Mac, DPAPI en Windows).
 * Solo lo lee el proceso principal: la interfaz nunca ve lo que hay dentro. Si el sistema no
 * ofrece cifrado, el contenido solo vive en memoria.
 */
function archivoCifrado(nombre: string) {
  const archivo = join(app.getPath('userData'), nombre);
  return {
    leer(): string | null {
      try {
        if (existsSync(archivo) && safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(readFileSync(archivo));
      } catch {
        // Archivo dañado o de otro equipo: se ignora.
      }
      return null;
    },
    guardar(contenido: string): void {
      if (!safeStorage.isEncryptionAvailable()) return;
      writeFileSync(archivo, safeStorage.encryptString(contenido), { mode: 0o600 });
      chmodSync(archivo, 0o600);
    },
    borrar(): void {
      rmSync(archivo, { force: true });
    },
  };
}

/** La sesión abierta de este equipo: su token y de quién es. */
export function crearAlmacenSesion() {
  const archivo = archivoCifrado('sesion.bin');
  let actual: { token: string; usuarioId: string | null } | null = null;
  let cargado = false;

  const cargar = () => {
    if (cargado) return;
    cargado = true;
    const contenido = archivo.leer();
    if (!contenido) return;
    try {
      const datos = JSON.parse(contenido) as { token?: unknown; usuarioId?: unknown };
      if (typeof datos.token === 'string') {
        actual = { token: datos.token, usuarioId: typeof datos.usuarioId === 'string' ? datos.usuarioId : null };
      }
    } catch {
      // Versiones anteriores guardaban solo el token.
      actual = { token: contenido, usuarioId: null };
    }
  };

  return {
    leer(): string | null {
      cargar();
      return actual?.token ?? null;
    },
    usuarioId(): string | null {
      cargar();
      return actual?.usuarioId ?? null;
    },
    guardar(token: string, usuarioId: string | null): void {
      actual = { token, usuarioId };
      cargado = true;
      archivo.guardar(JSON.stringify(actual));
    },
    borrar(): void {
      actual = null;
      cargado = true;
      archivo.borrar();
    },
  };
}

export type AlmacenSesion = ReturnType<typeof crearAlmacenSesion>;

/** Una cuenta que este equipo recuerda: con su clave se vuelve a entrar sin pasar por Google. */
export interface CuentaRecordada {
  usuarioId: string;
  email: string;
  nombre: string | null;
  fotoUrl: string | null;
  /** Clave para volver a entrar. Cambia en cada uso. Nunca sale del proceso principal. */
  recordatorio: string;
  /** Servidor al que pertenece la clave. */
  servidor: string;
  usadaEn: string;
}

/** Como mucho, las últimas cuentas usadas en este equipo. */
const MAX_CUENTAS = 5;

export function crearAlmacenCuentas() {
  const archivo = archivoCifrado('cuentas.bin');
  let cuentas: CuentaRecordada[] | null = null;

  const todas = (): CuentaRecordada[] => {
    if (cuentas) return cuentas;
    try {
      const datos = JSON.parse(archivo.leer() ?? '[]') as unknown;
      cuentas = Array.isArray(datos) ? (datos as CuentaRecordada[]).filter((c) => c && typeof c.recordatorio === 'string') : [];
    } catch {
      cuentas = [];
    }
    return cuentas;
  };
  const escribir = (nuevas: CuentaRecordada[]) => {
    cuentas = nuevas;
    if (nuevas.length === 0) archivo.borrar();
    else archivo.guardar(JSON.stringify(nuevas));
  };

  return {
    /** Las de este servidor, la usada más recientemente primero. */
    deServidor(servidor: string): CuentaRecordada[] {
      return todas()
        .filter((cuenta) => cuenta.servidor === servidor)
        .sort((a, b) => b.usadaEn.localeCompare(a.usadaEn));
    },
    buscar(servidor: string, usuarioId: string): CuentaRecordada | undefined {
      return todas().find((cuenta) => cuenta.servidor === servidor && cuenta.usuarioId === usuarioId);
    },
    guardar(cuenta: Omit<CuentaRecordada, 'usadaEn'>): void {
      const resto = todas().filter((otra) => !(otra.servidor === cuenta.servidor && otra.usuarioId === cuenta.usuarioId));
      escribir([{ ...cuenta, usadaEn: new Date().toISOString() }, ...resto].slice(0, MAX_CUENTAS));
    },
    quitar(servidor: string, usuarioId: string): void {
      escribir(todas().filter((cuenta) => !(cuenta.servidor === servidor && cuenta.usuarioId === usuarioId)));
    },
  };
}

export type AlmacenCuentas = ReturnType<typeof crearAlmacenCuentas>;

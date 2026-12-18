import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Todo el código del servidor, salvo lo que solo corre en el Mac (Node). */
function archivos(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(carpeta, entrada.name);
    return entrada.isDirectory() ? archivos(ruta) : entrada.name.endsWith('.ts') ? [ruta] : [];
  });
}

describe('el servidor funciona en Cloudflare Workers', () => {
  it("no usa fetch con redirect: 'error' (Workers lo rechaza: solo admite 'follow' y 'manual')", () => {
    const src = path.resolve(import.meta.dirname, '../src');
    const conError = archivos(src).filter((archivo) => /redirect:\s*['"]error['"]/.test(readFileSync(archivo, 'utf8')));
    expect(conError.map((archivo) => path.relative(src, archivo))).toEqual([]);
  });
});

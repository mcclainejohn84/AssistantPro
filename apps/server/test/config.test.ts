import { describe, expect, it } from 'vitest';
import { leerConfig, PUERTO_POR_DEFECTO } from '../src/config';

const base = { API_TOKEN: 'prueba' };

describe('configuración', () => {
  it('usa el puerto 3050 por defecto', () => {
    expect(PUERTO_POR_DEFECTO).toBe(3050);
    expect(leerConfig(base).puerto).toBe(3050);
  });

  it('usa el puerto de PUERTO si está configurado', () => {
    expect(leerConfig({ ...base, PUERTO: '3051' }).puerto).toBe(3051);
  });

  it('usa el puerto por defecto si PUERTO está vacío', () => {
    expect(leerConfig({ ...base, PUERTO: '  ' }).puerto).toBe(3050);
  });

  it('rechaza un puerto que no es un número', () => {
    expect(() => leerConfig({ ...base, PUERTO: 'abc' })).toThrow('PUERTO no es válido');
  });
});

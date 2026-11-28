import { describe, expect, it } from 'vitest';
import { leerConfig, PUERTO_POR_DEFECTO } from '../src/config';

const google = {
  GOOGLE_CLIENT_ID: 'cliente.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'secreto',
  ADMIN_EMAIL: 'Admin@Ejemplo.com ',
};

describe('configuración', () => {
  it('usa el puerto 3050 por defecto', () => {
    expect(PUERTO_POR_DEFECTO).toBe(3050);
    expect(leerConfig({}).puerto).toBe(3050);
  });

  it('usa el puerto de PUERTO si está configurado', () => {
    expect(leerConfig({ PUERTO: '3051' }).puerto).toBe(3051);
  });

  it('usa el puerto por defecto si PUERTO está vacío', () => {
    expect(leerConfig({ PUERTO: '  ' }).puerto).toBe(3050);
  });

  it('rechaza un puerto que no es un número', () => {
    expect(() => leerConfig({ PUERTO: 'abc' })).toThrow('PUERTO no es válido');
  });

  it('sin Google está en modo local y solo en este equipo', () => {
    const config = leerConfig({});
    expect(config).toMatchObject({ modo: 'local', host: '127.0.0.1', google: null, urlPublica: 'http://127.0.0.1:3050' });
    expect(config.hostsPermitidos).toEqual(expect.arrayContaining(['127.0.0.1:3050', 'localhost:3050']));
    expect(() => leerConfig({ HOST: '0.0.0.0' })).toThrow('solo puede escuchar en este equipo');
  });

  it('con Google está en modo Google y normaliza el correo del administrador', () => {
    const config = leerConfig(google);
    expect(config).toMatchObject({ modo: 'google', adminEmail: 'admin@ejemplo.com' });
  });

  it('exige el administrador y las dos credenciales de Google', () => {
    expect(() => leerConfig({ ...google, ADMIN_EMAIL: '' })).toThrow('Falta ADMIN_EMAIL');
    expect(() => leerConfig({ GOOGLE_CLIENT_ID: 'x' })).toThrow('los dos');
    expect(() => leerConfig({ ...google, ADMIN_EMAIL: 'no-es-un-correo' })).toThrow('no es un correo válido');
  });

  it('exige https fuera de este equipo', () => {
    expect(() => leerConfig({ ...google, HOST: '0.0.0.0', URL_PUBLICA: 'http://asistente.ejemplo.com' })).toThrow('https://');
    const config = leerConfig({ ...google, HOST: '0.0.0.0', URL_PUBLICA: 'https://asistente.ejemplo.com/' });
    expect(config.urlPublica).toBe('https://asistente.ejemplo.com');
    expect(config.hostsPermitidos).toContain('asistente.ejemplo.com');
  });

  it('no escucha fuera de este equipo sin https', () => {
    expect(() => leerConfig({ ...google, HOST: '0.0.0.0' })).toThrow('https://');
    expect(leerConfig({ ...google, HOST: '0.0.0.0', URL_PUBLICA: 'https://asistente.ejemplo.com' }).host).toBe('0.0.0.0');
  });

  it('en producción exige Google y la clave de cifrado', () => {
    expect(() => leerConfig({ NODE_ENV: 'production' })).toThrow('producción');
    expect(() => leerConfig({ ...google, NODE_ENV: 'production' })).toThrow('CLAVE_CIFRADO');
    expect(leerConfig({ ...google, NODE_ENV: 'production', CLAVE_CIFRADO: 'clave' }).claveCifrado).toBe('clave');
  });

  it('con Google en este equipo también se puede entrar en modo local (la demo)', () => {
    expect(leerConfig({}).entradaLocal).toBe(true);
    expect(leerConfig({ ...google }).entradaLocal).toBe(true);
    expect(leerConfig({ ...google, ENTRADA_LOCAL: 'no' }).entradaLocal).toBe(false);
    expect(leerConfig({ ...google, ENTRADA_LOCAL: 'Sí' }).entradaLocal).toBe(true);
  });

  it('la entrada local nunca existe con el servidor accesible desde fuera ni en producción', () => {
    const fuera = { ...google, HOST: '0.0.0.0', URL_PUBLICA: 'https://asistente.ejemplo.com' };
    expect(leerConfig(fuera).entradaLocal).toBe(false);
    // Escuchando en 127.0.0.1 pero con una dirección pública: hay un proxy o un túnel delante.
    const tunel = { ...google, URL_PUBLICA: 'https://asistente.ejemplo.com' };
    expect(leerConfig(tunel).entradaLocal).toBe(false);
    expect(() => leerConfig({ ...tunel, ENTRADA_LOCAL: 'si' })).toThrow('ENTRADA_LOCAL');
    expect(() => leerConfig({ URL_PUBLICA: 'https://asistente.ejemplo.com' })).toThrow('solo puede usarse en este equipo');
    expect(leerConfig({ ...google, NODE_ENV: 'production', CLAVE_CIFRADO: 'clave' }).entradaLocal).toBe(false);
    // Pedirla a la fuerza en esos casos no arranca.
    expect(() => leerConfig({ ...fuera, ENTRADA_LOCAL: 'si' })).toThrow('ENTRADA_LOCAL');
    expect(() => leerConfig({ ...google, NODE_ENV: 'production', CLAVE_CIFRADO: 'clave', ENTRADA_LOCAL: 'si' })).toThrow('ENTRADA_LOCAL');
  });

  it('ENTRADA_LOCAL solo admite si o no, y sin Google no se puede quitar', () => {
    expect(() => leerConfig({ ...google, ENTRADA_LOCAL: 'quizá' })).toThrow('ENTRADA_LOCAL');
    expect(() => leerConfig({ ENTRADA_LOCAL: 'no' })).toThrow('no habría forma de entrar');
  });
});

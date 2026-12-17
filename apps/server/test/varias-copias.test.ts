import { createHash, randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { construirApp } from '../src/app';
import { crearCifrador, generarClave } from '../src/cifrado';
import { ADMIN, crearEntorno, URL_PUBLICA, type Entorno } from './entorno';
import { identidad } from './google-falso';

let entorno: Entorno | null = null;
afterEach(async () => {
  await entorno?.cerrar();
  entorno = null;
});

/** En la nube, cada petición puede llegar a una copia distinta del servidor (con la misma base de datos). */
describe('varias copias del servidor', () => {
  it('se puede empezar a entrar con Google en una copia y terminar en otra', async () => {
    entorno = await crearEntorno();
    const cifrador = crearCifrador(generarClave());
    const otraCopia = construirApp({
      db: entorno.db,
      modo: 'google',
      google: { proveedor: entorno.google.proveedor, cifrador, adminEmail: ADMIN, urlPublica: URL_PUBLICA },
      hostsPermitidos: null,
      multiplicadorLimites: 1000,
    }).app;
    await otraCopia.ready();

    const verificador = randomBytes(32).toString('base64url');
    const desafio = createHash('sha256').update(verificador).digest('base64url');
    const inicio = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 45_678, desafio, dispositivo: 'Móvil', plataforma: 'mac' },
    });
    const { solicitudId, url } = inicio.json();
    const { state, code } = entorno.google.autorizar(url, identidad(ADMIN, 'sub-admin'));

    const vuelta = await otraCopia.inject({ method: 'GET', url: `/auth/google/callback?${new URLSearchParams({ state, code })}` });
    const codigo = new URL(String(vuelta.headers.location)).searchParams.get('codigo');
    expect(codigo).toBeTruthy();

    // El state no sirve dos veces, ni en la otra copia.
    const repetida = await entorno.app.inject({ method: 'GET', url: `/auth/google/callback?${new URLSearchParams({ state, code })}` });
    expect(repetida.statusCode).toBe(400);

    const canje = await entorno.app.inject({ method: 'POST', url: '/auth/google/canjear', payload: { solicitudId, codigo, verificador } });
    expect(canje.statusCode).toBe(200);
    expect(canje.json().usuario.email).toBe(ADMIN);
    // Y el código no se puede canjear otra vez.
    const otraVez = await otraCopia.inject({ method: 'POST', url: '/auth/google/canjear', payload: { solicitudId, codigo, verificador } });
    expect(otraVez.statusCode).toBe(400);
  });
});

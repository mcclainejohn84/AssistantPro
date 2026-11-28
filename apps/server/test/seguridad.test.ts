import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearEntorno, type Entorno } from './entorno';

describe('modo local (sin Google configurado)', () => {
  let entorno: Entorno;
  beforeAll(async () => {
    entorno = await crearEntorno({ modo: 'local' });
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  const entrar = (headers: Record<string, string> = { 'x-assistantpro': '1' }, remoteAddress = '127.0.0.1') =>
    entorno.app.inject({
      method: 'POST',
      url: '/auth/local',
      headers,
      remoteAddress,
      payload: { dispositivo: 'Mac', plataforma: 'mac' },
    });

  it('da una sesión del único usuario desde la app en este equipo', async () => {
    expect((await entorno.app.inject({ method: 'GET', url: '/auth/configuracion' })).json()).toEqual({
      modo: 'local',
      google: false,
      local: true,
      soloInvitacion: false,
    });
    const respuesta = await entrar();
    expect(respuesta.statusCode).toBe(200);
    const { token, usuario } = respuesta.json();
    // La demo local no administra nada: invitar es cosa de la cuenta de Google.
    expect(usuario.rol).toBe('usuario');
    const notas = await entorno.conToken(token)({ method: 'GET', url: '/notas' });
    expect(notas.statusCode).toBe(200);
  });

  it('no la da sin la cabecera de la app (protección frente a webs maliciosas)', async () => {
    expect((await entrar({})).statusCode).toBe(403);
  });

  it('no la da a otro equipo', async () => {
    expect((await entrar({ 'x-assistantpro': '1' }, '192.168.1.20')).statusCode).toBe(403);
  });

  it('no funciona detrás de un proxy (todo parecería venir de 127.0.0.1)', async () => {
    for (const cabecera of ['x-forwarded-for', 'x-real-ip', 'forwarded', 'x-forwarded-host']) {
      const respuesta = await entrar({ 'x-assistantpro': '1', [cabecera]: '203.0.113.9' });
      expect(respuesta.statusCode, cabecera).toBe(403);
      expect(respuesta.json().error.codigo).toBe('proxy_no_permitido');
    }
    const salud = await entorno.app.inject({ method: 'GET', url: '/salud', headers: { 'x-forwarded-for': '203.0.113.9' } });
    expect(salud.statusCode).toBe(403);
  });

  it('no existen las rutas de Google', async () => {
    const respuesta = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 50_000, desafio: 'a'.repeat(43), dispositivo: 'PC', plataforma: 'windows' },
    });
    expect(respuesta.statusCode).toBe(404);
    expect((await entorno.peticion({ method: 'GET', url: '/calendario/google' })).statusCode).toBe(404);
  });
});

describe('protecciones generales', () => {
  let entorno: Entorno;
  beforeAll(async () => {
    entorno = await crearEntorno({ hostsPermitidos: ['127.0.0.1:3050', 'localhost:3050'] });
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  it('rechaza peticiones con un Host ajeno (DNS rebinding)', async () => {
    const ajeno = await entorno.app.inject({ method: 'GET', url: '/salud', headers: { host: 'malicioso.ejemplo.com' } });
    expect(ajeno.statusCode).toBe(400);
    expect(ajeno.json().error.codigo).toBe('host_no_permitido');
    const bueno = await entorno.app.inject({ method: 'GET', url: '/salud', headers: { host: '127.0.0.1:3050' } });
    expect(bueno.statusCode).toBe(200);
  });

  it('pone cabeceras de seguridad y no deja guardar datos en cachés', async () => {
    const respuesta = await entorno.peticion({ method: 'GET', url: '/notas', headers: { host: 'localhost:3050' } });
    expect(respuesta.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
    });
    expect(String(respuesta.headers['content-security-policy'])).toContain("default-src 'none'");
    // Sin CORS: una web de otro sitio no puede leer las respuestas.
    expect(respuesta.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('las rutas de 404 no repiten la parte "?…" de la URL', async () => {
    const respuesta = await entorno.app.inject({ method: 'GET', url: '/no-existe?token=secreto', headers: { host: 'localhost:3050' } });
    expect(respuesta.json().error.mensaje).not.toContain('secreto');
  });

  it('rechaza cuerpos demasiado grandes', async () => {
    const respuesta = await entorno.peticion({
      method: 'POST',
      url: '/notas',
      headers: { host: 'localhost:3050' },
      payload: { texto: 'x'.repeat(300 * 1024) },
    });
    expect(respuesta.statusCode).toBe(413);
  });
});

describe('límites de peticiones', () => {
  it('frena los inicios de sesión repetidos', async () => {
    const entorno = await crearEntorno({ limitesReales: true });
    try {
      const pedir = () =>
        entorno.app.inject({
          method: 'POST',
          url: '/auth/google/iniciar',
          payload: { puerto: 50_000, desafio: 'a'.repeat(43), dispositivo: 'PC', plataforma: 'windows' },
        });
      const estados: number[] = [];
      for (let i = 0; i < 12; i++) estados.push((await pedir()).statusCode);
      expect(estados.slice(0, 10).every((estado) => estado === 200)).toBe(true);
      expect(estados.at(-1)).toBe(429);
      expect((await pedir()).json().error.codigo).toBe('demasiadas_peticiones');
    } finally {
      await entorno.cerrar();
    }
  });
});

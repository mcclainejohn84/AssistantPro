import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import paquete from '../package.json' with { type: 'json' };
import { rutasDelModo } from '../src/inicio';
import { crearEntorno, type Entorno } from './entorno';

let entorno: Entorno;

beforeAll(async () => {
  entorno = await crearEntorno();
});
afterAll(async () => {
  await entorno.cerrar();
});

describe('página de inicio', () => {
  it('responde en JSON, sin token, con la versión y las rutas', async () => {
    const respuesta = await entorno.app.inject({ method: 'GET', url: '/' });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toMatchObject({
      nombre: 'AssistantPro',
      version: paquete.version,
      estado: 'ok',
    });
    expect(respuesta.json().rutas).toHaveLength(rutasDelModo('google').length);
    expect(respuesta.json().modo).toBe('google');
  });

  it('muestra una página HTML cuando la pide el navegador', async () => {
    const respuesta = await entorno.app.inject({
      method: 'GET',
      url: '/',
      headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.headers['content-type']).toContain('text/html');
    expect(respuesta.body).toContain('AssistantPro');
    expect(respuesta.body).toContain(`versión ${paquete.version}`);
    expect(respuesta.body).toContain('/notas/:id');
  });

  it('solo anuncia rutas que existen de verdad', () => {
    for (const ruta of rutasDelModo('google')) {
      expect(entorno.app.hasRoute({ method: ruta.metodo, url: ruta.ruta }), `${ruta.metodo} ${ruta.ruta}`).toBe(true);
    }
  });

  it('en modo local anuncia sus rutas y no las de Google', async () => {
    const local = await crearEntorno({ modo: 'local' });
    try {
      for (const ruta of rutasDelModo('local')) {
        expect(local.app.hasRoute({ method: ruta.metodo, url: ruta.ruta }), `${ruta.metodo} ${ruta.ruta}`).toBe(true);
      }
      expect(local.app.hasRoute({ method: 'POST', url: '/auth/google/iniciar' })).toBe(false);
    } finally {
      await local.cerrar();
    }
  });
});

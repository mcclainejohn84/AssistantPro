import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import paquete from '../package.json' with { type: 'json' };
import { RUTAS } from '../src/inicio';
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
      nombre: 'Asistente personal',
      version: paquete.version,
      estado: 'ok',
    });
    expect(respuesta.json().rutas).toHaveLength(RUTAS.length);
  });

  it('muestra una página HTML cuando la pide el navegador', async () => {
    const respuesta = await entorno.app.inject({
      method: 'GET',
      url: '/',
      headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8' },
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.headers['content-type']).toContain('text/html');
    expect(respuesta.body).toContain('Asistente personal');
    expect(respuesta.body).toContain(`versión ${paquete.version}`);
    expect(respuesta.body).toContain('/notas/:id');
  });

  it('solo anuncia rutas que existen de verdad', () => {
    for (const ruta of RUTAS) {
      expect(entorno.app.hasRoute({ method: ruta.metodo, url: ruta.ruta }), `${ruta.metodo} ${ruta.ruta}`).toBe(true);
    }
  });
});

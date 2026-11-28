import { afterEach, describe, expect, it } from 'vitest';
import { construirApp } from '../src/app';
import { crearSesion } from '../src/auth/sesiones';
import { crearCifrador, generarClave } from '../src/cifrado';
import type { BaseDeDatos } from '../src/db/conexion';
import { ID_PROPIETARIO } from '../src/db/schema';
import { ADMIN, crearEntorno, URL_PUBLICA, type Entorno } from './entorno';
import { crearGoogleFalso } from './google-falso';

/** Arranca otro servidor sobre la misma base de datos, como al reiniciar `pnpm dev` con otro `.env`. */
async function rearrancar(db: BaseDeDatos, modo: 'google' | 'local') {
  const { app } = construirApp({
    db,
    modo,
    google:
      modo === 'google'
        ? { proveedor: crearGoogleFalso().proveedor, cifrador: crearCifrador(generarClave()), adminEmail: ADMIN, urlPublica: URL_PUBLICA }
        : undefined,
    hostsPermitidos: null,
  });
  await app.ready();
  const conToken = (token: string) =>
    app.inject({ method: 'GET', url: '/auth/yo', headers: { authorization: `Bearer ${token}` } });
  return { app, conToken };
}

const abiertos: Array<{ close(): Promise<unknown> }> = [];
let entorno: Entorno | null = null;
afterEach(async () => {
  for (const app of abiertos.splice(0)) await app.close();
  await entorno?.cerrar();
  entorno = null;
});

describe('al cambiar de modo', () => {
  it('de local a Google: la sesión del modo local deja de valer y hay que entrar con Google', async () => {
    entorno = await crearEntorno({ modo: 'local' });
    expect((await entorno.peticion({ method: 'GET', url: '/auth/yo' })).statusCode).toBe(200);

    const google = await rearrancar(entorno.db, 'google');
    abiertos.push(google.app);
    expect((await google.conToken(entorno.token)).statusCode).toBe(401);
  });

  it('reiniciar en modo Google no cierra las sesiones de quien entró con Google', async () => {
    entorno = await crearEntorno({ modo: 'google' });
    const invitado = await entorno.nuevoUsuario('invitado@ejemplo.com');

    const otraVez = await rearrancar(entorno.db, 'google');
    abiertos.push(otraVez.app);
    expect((await otraVez.conToken(invitado.token)).statusCode).toBe(200);
  });

  it('de Google a local: solo sigue valiendo la sesión del propietario', async () => {
    entorno = await crearEntorno({ modo: 'google' });
    const invitado = await entorno.nuevoUsuario('invitado@ejemplo.com');
    const propietario = await crearSesion(entorno.db, { usuarioId: ID_PROPIETARIO, nombre: 'Mac', plataforma: 'mac' });

    const local = await rearrancar(entorno.db, 'local');
    abiertos.push(local.app);
    expect((await local.conToken(invitado.token)).statusCode).toBe(401);
    expect((await local.conToken(propietario.token)).statusCode).toBe(200);
  });
});

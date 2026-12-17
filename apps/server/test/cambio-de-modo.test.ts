import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { construirApp } from '../src/app';
import { crearSesion } from '../src/auth/sesiones';
import { crearCifrador, generarClave } from '../src/cifrado';
import type { BaseDeDatos } from '../src/db/conexion';
import { citas, cuentasGoogle, dispositivos, ID_PROPIETARIO, usuarios } from '../src/db/schema';
import { ADMIN, crearEntorno, URL_PUBLICA, type Entorno } from './entorno';
import { crearGoogleFalso, identidad } from './google-falso';

/** Arranca otro servidor sobre la misma base de datos, como al reiniciar `pnpm dev` con otro `.env`. */
async function rearrancar(db: BaseDeDatos, modo: 'google' | 'local', entradaLocal = modo === 'local') {
  const { app } = construirApp({
    db,
    modo,
    entradaLocal,
    google:
      modo === 'google'
        ? { proveedor: crearGoogleFalso().proveedor, cifrador: crearCifrador(generarClave()), adminEmail: ADMIN, urlPublica: URL_PUBLICA }
        : undefined,
    hostsPermitidos: null,
  });
  await app.ready();
  abiertos.push(app);
  const conToken = (token: string) =>
    app.inject({ method: 'GET', url: '/auth/yo', headers: { authorization: `Bearer ${token}` } });
  return { app, conToken };
}

/** Entrar en modo local como lo hace la app: desde este equipo y con su cabecera. */
const entrarEnLocal = (entorno: Entorno, cabeceras: Record<string, string> = { 'x-assistantpro': '1' }, ip = '127.0.0.1') =>
  entorno.app.inject({
    method: 'POST',
    url: '/auth/local',
    remoteAddress: ip,
    headers: cabeceras,
    payload: { dispositivo: 'Mac', plataforma: 'mac' },
  });

const abiertos: Array<{ close(): Promise<unknown> }> = [];
let entorno: Entorno | null = null;
afterEach(async () => {
  for (const app of abiertos.splice(0)) await app.close();
  await entorno?.cerrar();
  entorno = null;
});

describe('Google y modo local a la vez (en este equipo)', () => {
  it('se puede entrar de las dos formas, y cada una es una cuenta distinta', async () => {
    entorno = await crearEntorno({ modo: 'google', entradaLocal: true });
    expect((await entorno.app.inject({ method: 'GET', url: '/auth/configuracion' })).json()).toEqual({
      modo: 'google',
      google: true,
      local: true,
      soloInvitacion: true,
    });

    const local = await entrarEnLocal(entorno);
    expect(local.statusCode).toBe(200);
    const demo = entorno.conToken(local.json().token);
    expect((await demo({ method: 'GET', url: '/auth/yo' })).json()).toMatchObject({
      local: true,
      usuario: { id: ID_PROPIETARIO, rol: 'usuario' },
      calendario: { conectado: false },
    });

    const google = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect((await google.peticion!({ method: 'GET', url: '/auth/yo' })).json()).toMatchObject({
      local: false,
      usuario: { email: ADMIN, rol: 'admin' },
    });
    await google.peticion!({ method: 'POST', url: '/notas', payload: { texto: 'Nota de verdad' } });
    const notasDemo = (await demo({ method: 'GET', url: '/notas' })).json().notas;
    expect(notasDemo.map((nota: { texto: string }) => nota.texto)).not.toContain('Nota de verdad');
  });

  it('la demo local no puede invitar ni gestionar a nadie', async () => {
    entorno = await crearEntorno({ modo: 'google', entradaLocal: true });
    const demo = entorno.conToken((await entrarEnLocal(entorno)).json().token);
    expect((await demo({ method: 'GET', url: '/invitaciones' })).statusCode).toBe(403);
    expect((await demo({ method: 'POST', url: '/invitaciones', payload: { email: 'x@ejemplo.com' } })).statusCode).toBe(403);
    expect((await demo({ method: 'GET', url: '/usuarios' })).statusCode).toBe(403);
  });

  it('el administrador no puede quitarle el acceso a la demo local', async () => {
    entorno = await crearEntorno({ modo: 'google', entradaLocal: true });
    const admin = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const respuesta = await admin.peticion!({ method: 'PATCH', url: `/usuarios/${ID_PROPIETARIO}`, payload: { activo: false } });
    expect(respuesta.statusCode).toBe(404);
    expect((await entrarEnLocal(entorno)).statusCode).toBe(200);
  });

  it('la entrada local sigue siendo solo para la app en este equipo, nunca a través de un proxy', async () => {
    entorno = await crearEntorno({ modo: 'google', entradaLocal: true });
    expect((await entrarEnLocal(entorno, {})).statusCode).toBe(403);
    expect((await entrarEnLocal(entorno, { 'x-assistantpro': '1' }, '192.168.1.20')).statusCode).toBe(403);
    const conProxy = await entrarEnLocal(entorno, { 'x-assistantpro': '1', 'x-forwarded-for': '203.0.113.9' });
    expect(conProxy.statusCode).toBe(403);
    expect(conProxy.json().error.codigo).toBe('proxy_no_permitido');
  });

  it('sin entrada local (en la nube), /auth/local no existe', async () => {
    entorno = await crearEntorno({ modo: 'google' });
    expect((await entrarEnLocal(entorno)).statusCode).toBe(404);
  });
});

describe('al cambiar la configuración y reiniciar', () => {
  it('de solo local a Google en este equipo: la demo sigue con su sesión', async () => {
    entorno = await crearEntorno({ modo: 'local' });
    const mac = await rearrancar(entorno.db, 'google', true);
    expect((await mac.conToken(entorno.token)).statusCode).toBe(200);
  });

  it('a Google sin entrada local (en la nube): la sesión de la demo deja de valer', async () => {
    entorno = await crearEntorno({ modo: 'local' });
    const nube = await rearrancar(entorno.db, 'google', false);
    expect((await nube.conToken(entorno.token)).statusCode).toBe(401);
  });

  it('reiniciar con Google no cierra las sesiones de quien entró con Google', async () => {
    entorno = await crearEntorno({ modo: 'google' });
    const invitado = await entorno.nuevoUsuario('invitado@ejemplo.com');
    const otraVez = await rearrancar(entorno.db, 'google', true);
    expect((await otraVez.conToken(invitado.token)).statusCode).toBe(200);
  });

  it('de Google a solo local: las cuentas de Google dejan de valer y la demo sigue', async () => {
    entorno = await crearEntorno({ modo: 'google' });
    const invitado = await entorno.nuevoUsuario('invitado@ejemplo.com');
    const propietario = await crearSesion(entorno.db, { usuarioId: ID_PROPIETARIO, nombre: 'Mac', plataforma: 'mac' });
    const local = await rearrancar(entorno.db, 'local');
    expect((await local.conToken(invitado.token)).statusCode).toBe(401);
    expect((await local.conToken(propietario.token)).statusCode).toBe(200);
  });
});

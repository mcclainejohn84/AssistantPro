import { readFileSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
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

describe('migración 0003: la demo vuelve al modo local', () => {
  /** Vuelve a ejecutar la migración (las pruebas ya la ejecutaron sobre una base de datos vacía). */
  async function migrar(db: BaseDeDatos) {
    const archivo = readFileSync(path.resolve(import.meta.dirname, '../drizzle/0003_demo_local.sql'), 'utf8');
    for (const sentencia of archivo.split('--> statement-breakpoint')) {
      if (sentencia.trim()) await db.execute(sql.raw(sentencia));
    }
  }

  it('si el administrador se había quedado con la demo (0.3.0–0.3.3), se la devuelve al modo local', async () => {
    entorno = await crearEntorno({ modo: 'google', entradaLocal: true });
    const { db } = entorno;
    // Como quedaba tras entrar con Google en la 0.3.3: la demo enlazada a la cuenta del administrador.
    await entorno.peticion({ method: 'POST', url: '/notas', payload: { texto: 'Nota de la demo' } });
    await db.update(usuarios).set({ googleSub: 'sub-admin', email: ADMIN, nombre: 'Ana', rol: 'admin' }).where(eq(usuarios.id, ID_PROPIETARIO));
    await db.insert(cuentasGoogle).values({ usuarioId: ID_PROPIETARIO, refreshTokenCifrado: 'v1.cifrado', alcances: 'openid' });
    const inicio = new Date();
    const fin = new Date(inicio.getTime() + 3_600_000);
    await db.insert(citas).values([
      { usuarioId: ID_PROPIETARIO, titulo: 'De Google', inicio, fin, googleEventoId: 'g1', googleEtag: 'e1' },
      { usuarioId: ID_PROPIETARIO, titulo: 'Hecho en la app', inicio, fin, googlePendiente: true },
    ]);

    await migrar(db);

    const [demo] = await db.select().from(usuarios).where(eq(usuarios.id, ID_PROPIETARIO));
    expect(demo).toMatchObject({ googleSub: null, email: 'propietario@local', nombre: null, rol: 'usuario', activo: true });
    expect(await db.select().from(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, ID_PROPIETARIO))).toEqual([]);
    const quedan = await db.select().from(citas).where(eq(citas.usuarioId, ID_PROPIETARIO));
    expect(quedan.map((cita) => cita.titulo)).toEqual(['Hecho en la app']);
    expect(quedan[0]!.googlePendiente).toBe(false);
    // Sus sesiones eran de la cuenta de Google: dejan de valer.
    const sesiones = await db.select().from(dispositivos).where(eq(dispositivos.usuarioId, ID_PROPIETARIO));
    expect(sesiones.every((sesion) => sesion.revocado)).toBe(true);

    // Al entrar con Google, el administrador estrena cuenta; la demo conserva lo suyo.
    const admin = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const yo = (await admin.peticion!({ method: 'GET', url: '/auth/yo' })).json();
    expect(yo.usuario.id).not.toBe(ID_PROPIETARIO);
    expect((await admin.peticion!({ method: 'GET', url: '/notas' })).json().notas).toEqual([]);
    const demoOtraVez = entorno.conToken((await entrarEnLocal(entorno)).json().token);
    const notas = (await demoOtraVez({ method: 'GET', url: '/notas' })).json().notas;
    expect(notas.map((nota: { texto: string }) => nota.texto)).toContain('Nota de la demo');
  });

  it('si la demo nunca se enlazó con Google, no le cierra las sesiones', async () => {
    entorno = await crearEntorno({ modo: 'google', entradaLocal: true });
    await migrar(entorno.db);
    expect((await entorno.peticion({ method: 'GET', url: '/auth/yo' })).statusCode).toBe(200);
  });
});

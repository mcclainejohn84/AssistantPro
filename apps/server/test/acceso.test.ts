import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { cuentasGoogle, ID_PROPIETARIO, invitaciones, usuarios } from '../src/db/schema';
import { ADMIN, crearEntorno, type Entorno } from './entorno';
import { identidad } from './google-falso';

let entorno: Entorno;

beforeAll(async () => {
  entorno = await crearEntorno();
});
afterAll(async () => {
  await entorno.cerrar();
});

describe('entrar con Google', () => {
  it('dice cómo se entra sin necesidad de sesión', async () => {
    const respuesta = await entorno.app.inject({ method: 'GET', url: '/auth/configuracion' });
    expect(respuesta.json()).toEqual({ modo: 'google', google: true, local: false, soloInvitacion: true });
  });

  it('el administrador entra sin invitación, con una cuenta nueva y vacía (la demo no se toca)', async () => {
    // Una nota de la demo del modo local.
    await entorno.peticion({ method: 'POST', url: '/notas', payload: { texto: 'Nota de la demo' } });

    const admin = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin', { nombre: 'Ana Admin' }));
    expect(admin.error).toBeNull();
    expect(admin.token).toMatch(/^ap_/);
    // La vuelta va siempre a este mismo equipo (127.0.0.1), al puerto que pidió la app.
    expect(admin.destino?.origin).toBe('http://127.0.0.1:45678');

    const yo = (await admin.peticion!({ method: 'GET', url: '/auth/yo' })).json();
    expect(yo.usuario).toMatchObject({ email: ADMIN, rol: 'admin', nombre: 'Ana Admin' });
    expect(yo.usuario.id).not.toBe(ID_PROPIETARIO);
    expect(yo.local).toBe(false);
    expect(yo.calendario.conectado).toBe(true);
    // Empieza de cero: ni notas ni tareas de la demo, pero con los temas de noticias de serie.
    expect((await admin.peticion!({ method: 'GET', url: '/notas' })).json().notas).toEqual([]);
    expect((await admin.peticion!({ method: 'GET', url: '/tareas' })).json().tareas).toEqual([]);
    expect((await admin.peticion!({ method: 'GET', url: '/intereses' })).json().intereses.length).toBeGreaterThan(0);

    // La demo sigue igual y con su sesión.
    const demo = (await entorno.peticion({ method: 'GET', url: '/notas' })).json().notas;
    expect(demo.map((nota: { texto: string }) => nota.texto)).toContain('Nota de la demo');
    expect((await entorno.peticion({ method: 'GET', url: '/auth/yo' })).json()).toMatchObject({
      local: true,
      usuario: { id: ID_PROPIETARIO, email: 'propietario@local', rol: 'usuario' },
    });
  });

  it('al volver a entrar, el administrador sigue en su cuenta (no en la demo)', async () => {
    const otraVez = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin', { nombre: 'Ana Admin' }));
    const yo = (await otraVez.peticion!({ method: 'GET', url: '/auth/yo' })).json();
    expect(yo.usuario.id).not.toBe(ID_PROPIETARIO);
    expect((await otraVez.peticion!({ method: 'GET', url: '/notas' })).json().notas).toEqual([]);
  });

  it('sin invitación no se entra', async () => {
    const intruso = await entorno.entrarConGoogle(identidad('intruso@ejemplo.com'));
    expect(intruso.error).toBe('no_invitado');
    expect(intruso.codigo).toBeNull();
    const [usuario] = await entorno.db.select().from(usuarios).where(eq(usuarios.email, 'intruso@ejemplo.com'));
    expect(usuario).toBeUndefined();
  });

  it('el correo tiene que estar verificado por Google', async () => {
    const resultado = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-otro', { emailVerificado: false }));
    expect(resultado.error).toBe('correo_no_verificado');
  });

  it('con invitación se entra una vez y después sin ella', async () => {
    const admin = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const invitar = await admin.peticion!({ method: 'POST', url: '/invitaciones', payload: { email: '  Laura@Ejemplo.com ' } });
    expect(invitar.statusCode).toBe(201);
    expect(invitar.json()).toMatchObject({ email: 'laura@ejemplo.com', estado: 'pendiente' });

    const laura = await entorno.entrarConGoogle(identidad('laura@ejemplo.com', 'sub-laura'));
    expect(laura.error).toBeNull();
    const yo = (await laura.peticion!({ method: 'GET', url: '/auth/yo' })).json();
    expect(yo.usuario).toMatchObject({ email: 'laura@ejemplo.com', rol: 'usuario' });
    // Empieza con sus temas de noticias y sin los datos de nadie más.
    expect((await laura.peticion!({ method: 'GET', url: '/intereses' })).json().intereses).toHaveLength(5);
    expect((await laura.peticion!({ method: 'GET', url: '/notas' })).json().notas).toHaveLength(0);

    const [invitacion] = await entorno.db.select().from(invitaciones).where(eq(invitaciones.email, 'laura@ejemplo.com'));
    expect(invitacion!.aceptadaEn).not.toBeNull();

    // Segunda vez: la invitación ya se gastó, pero su cuenta de Google ya es suya.
    const otraVez = await entorno.entrarConGoogle(identidad('laura@ejemplo.com', 'sub-laura'));
    expect(otraVez.token).not.toBeNull();
    expect((await otraVez.peticion!({ method: 'GET', url: '/auth/yo' })).json().usuario.id).toBe(yo.usuario.id);

    // Otra cuenta de Google con el mismo correo no puede usar la invitación gastada.
    const impostor = await entorno.entrarConGoogle(identidad('laura@ejemplo.com', 'sub-impostor'));
    expect(impostor.error).toBe('no_invitado');
  });

  it('el código de la vuelta solo sirve una vez y solo con el secreto de la app', async () => {
    const primero = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect(primero.token).not.toBeNull();
    const repetido = await primero.canjear();
    expect(repetido.statusCode).toBe(400);
    expect(repetido.json().error.codigo).toBe('codigo_no_valido');

    // Alguien que intercepta el código pero no tiene el secreto de la app no consigue nada…
    const verificadorFalso = 'x'.repeat(43);
    const robado = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect(robado.token).not.toBeNull(); // (la app legítima ya lo canjeó)
    const sinSecreto = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const atacante = await sinSecreto.canjear({ verificador: verificadorFalso });
    expect(atacante.statusCode).toBe(400);
  });

  it('un intento fallido gasta el código (no se puede probar a ciegas)', async () => {
    const quien = identidad(ADMIN, 'sub-admin');
    const inicio = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 50_000, desafio: 'a'.repeat(43), dispositivo: 'PC', plataforma: 'windows' },
    });
    const { solicitudId, url } = inicio.json();
    const { state, code } = entorno.google.autorizar(url, quien);
    const vuelta = await entorno.app.inject({ method: 'GET', url: `/auth/google/callback?state=${state}&code=${code}` });
    const codigo = new URL(String(vuelta.headers.location)).searchParams.get('codigo')!;
    const malo = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/canjear',
      payload: { solicitudId, codigo: `${codigo}x`, verificador: 'b'.repeat(43) },
    });
    expect(malo.statusCode).toBe(400);
    const bueno = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/canjear',
      payload: { solicitudId, codigo, verificador: 'b'.repeat(43) },
    });
    expect(bueno.statusCode).toBe(400);
  });

  it('el state de Google solo sirve una vez', async () => {
    const intento = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const repetir = await entorno.app.inject({ method: 'GET', url: `/auth/google/callback?state=${intento.state}&code=otro` });
    expect(repetir.statusCode).toBe(400);
    expect(repetir.headers['content-type']).toContain('text/html');
    expect(repetir.body).toContain('ya no vale');
    const inventado = await entorno.app.inject({ method: 'GET', url: '/auth/google/callback?state=inventado&code=x' });
    expect(inventado.statusCode).toBe(400);
  });

  it('si cancelas en Google, la app lo sabe', async () => {
    const inicio = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 50_001, desafio: 'c'.repeat(43), dispositivo: 'PC', plataforma: 'windows' },
    });
    const state = new URL(inicio.json().url).searchParams.get('state');
    const vuelta = await entorno.app.inject({ method: 'GET', url: `/auth/google/callback?state=${state}&error=access_denied` });
    expect(vuelta.statusCode).toBe(302);
    expect(new URL(String(vuelta.headers.location)).searchParams.get('error')).toBe('cancelado');
  });

  it('valida lo que manda la app al empezar', async () => {
    const puertoMalo = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 80, desafio: 'a'.repeat(43), dispositivo: 'PC', plataforma: 'windows' },
    });
    expect(puertoMalo.statusCode).toBe(400);
    const desafioMalo = await entorno.app.inject({
      method: 'POST',
      url: '/auth/google/iniciar',
      payload: { puerto: 50_000, desafio: 'corto', dispositivo: 'PC', plataforma: 'windows' },
    });
    expect(desafioMalo.statusCode).toBe(400);
  });
});

describe('sesiones', () => {
  it('sin token, con un token inventado o con uno mal formado: 401', async () => {
    expect((await entorno.app.inject({ method: 'GET', url: '/notas' })).statusCode).toBe(401);
    for (const cabecera of ['Bearer ap_inventado', 'Bearer', 'Basic abc', `Bearer ${entorno.token} extra`]) {
      const respuesta = await entorno.app.inject({ method: 'GET', url: '/notas', headers: { authorization: cabecera } });
      expect(respuesta.statusCode, cabecera).toBe(401);
    }
  });

  it('lista tus equipos, cierra otro y cierra el tuyo', async () => {
    const enMac = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const enPc = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const sesiones = (await enMac.peticion!({ method: 'GET', url: '/auth/sesiones' })).json().sesiones;
    expect(sesiones.filter((sesion: { actual: boolean }) => sesion.actual)).toHaveLength(1);

    const yoPc = (await enPc.peticion!({ method: 'GET', url: '/auth/yo' })).json();
    const cerrarPc = await enMac.peticion!({ method: 'DELETE', url: `/auth/sesiones/${yoPc.dispositivoId}` });
    expect(cerrarPc.statusCode).toBe(204);
    expect((await enPc.peticion!({ method: 'GET', url: '/notas' })).statusCode).toBe(401);

    expect((await enMac.peticion!({ method: 'POST', url: '/auth/salir' })).statusCode).toBe(204);
    expect((await enMac.peticion!({ method: 'GET', url: '/notas' })).statusCode).toBe(401);
  });

  it('nadie puede cerrar las sesiones de otro', async () => {
    const otro = await entorno.nuevoUsuario('otro@ejemplo.com');
    const victima = await entorno.nuevoUsuario('victima@ejemplo.com');
    const yo = (await victima.peticion({ method: 'GET', url: '/auth/yo' })).json();
    const respuesta = await otro.peticion({ method: 'DELETE', url: `/auth/sesiones/${yo.dispositivoId}` });
    expect(respuesta.statusCode).toBe(404);
    expect((await victima.peticion({ method: 'GET', url: '/notas' })).statusCode).toBe(200);
  });
});

describe('invitaciones y usuarios (solo administradores)', () => {
  it('un usuario normal no puede invitar ni ver usuarios', async () => {
    const usuario = await entorno.nuevoUsuario('normal@ejemplo.com');
    for (const peticion of [
      { method: 'GET' as const, url: '/invitaciones' },
      { method: 'POST' as const, url: '/invitaciones', payload: { email: 'amigo@ejemplo.com' } },
      { method: 'GET' as const, url: '/usuarios' },
    ]) {
      const respuesta = await usuario.peticion(peticion);
      expect(respuesta.statusCode, `${peticion.method} ${peticion.url}`).toBe(403);
    }
  });

  it('invitar, renovar, anular y no invitar a quien ya tiene acceso', async () => {
    const admin = await entorno.nuevoUsuario('jefa@ejemplo.com', 'admin');
    const primera = (await admin.peticion({ method: 'POST', url: '/invitaciones', payload: { email: 'pepe@ejemplo.com' } })).json();
    const segunda = (await admin.peticion({ method: 'POST', url: '/invitaciones', payload: { email: 'pepe@ejemplo.com' } })).json();
    const lista = (await admin.peticion({ method: 'GET', url: '/invitaciones' })).json().invitaciones;
    const estado = (id: string) => lista.find((invitacion: { id: string }) => invitacion.id === id).estado;
    expect(estado(primera.id)).toBe('revocada');
    expect(estado(segunda.id)).toBe('pendiente');

    expect((await admin.peticion({ method: 'DELETE', url: `/invitaciones/${segunda.id}` })).statusCode).toBe(204);
    const pepe = await entorno.entrarConGoogle(identidad('pepe@ejemplo.com'));
    expect(pepe.error).toBe('no_invitado');

    const yaEsta = await admin.peticion({ method: 'POST', url: '/invitaciones', payload: { email: 'normal@ejemplo.com' } });
    expect(yaEsta.statusCode).toBe(409);
    const malo = await admin.peticion({ method: 'POST', url: '/invitaciones', payload: { email: 'no-es-un-correo' } });
    expect(malo.statusCode).toBe(400);
  });

  it('quitar el acceso cierra todas sus sesiones al momento', async () => {
    const admin = await entorno.nuevoUsuario('jefe2@ejemplo.com', 'admin');
    const victima = await entorno.nuevoUsuario('baja@ejemplo.com');
    expect((await victima.peticion({ method: 'GET', url: '/notas' })).statusCode).toBe(200);

    const quitar = await admin.peticion({ method: 'PATCH', url: `/usuarios/${victima.usuarioId}`, payload: { activo: false } });
    expect(quitar.json().activo).toBe(false);
    expect((await victima.peticion({ method: 'GET', url: '/notas' })).statusCode).toBe(401);

    const aMiMismo = await admin.peticion({ method: 'PATCH', url: `/usuarios/${admin.usuarioId}`, payload: { activo: false } });
    expect(aMiMismo.statusCode).toBe(400);
    const usuariosVisibles = (await admin.peticion({ method: 'GET', url: '/usuarios' })).json().usuarios;
    expect(usuariosVisibles.some((usuario: { email: string }) => usuario.email === 'baja@ejemplo.com')).toBe(true);
  });

  it('una cuenta desactivada no puede volver a entrar con Google', async () => {
    const admin = await entorno.nuevoUsuario('jefe3@ejemplo.com', 'admin');
    await admin.peticion({ method: 'POST', url: '/invitaciones', payload: { email: 'temporal@ejemplo.com' } });
    const temporal = await entorno.entrarConGoogle(identidad('temporal@ejemplo.com', 'sub-temporal'));
    const yo = (await temporal.peticion!({ method: 'GET', url: '/auth/yo' })).json();
    expect(yo.calendario.conectado).toBe(true);
    await admin.peticion({ method: 'PATCH', url: `/usuarios/${yo.usuario.id}`, payload: { activo: false } });
    // Sin acceso, el servidor retira el permiso de su Google Calendar y olvida sus tokens.
    expect(entorno.google.llamadas).toContain('revocar');
    const cuentas = await entorno.db.select().from(cuentasGoogle).where(eq(cuentasGoogle.usuarioId, yo.usuario.id));
    expect(cuentas).toHaveLength(0);
    const otraVez = await entorno.entrarConGoogle(identidad('temporal@ejemplo.com', 'sub-temporal'));
    expect(otraVez.error).toBe('cuenta_desactivada');
  });
});

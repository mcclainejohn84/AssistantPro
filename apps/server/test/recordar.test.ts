import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dispositivos } from '../src/db/schema';
import { huellaToken } from '../src/auth/sesiones';
import { ADMIN, crearEntorno, type Entorno } from './entorno';
import { identidad } from './google-falso';

describe('recordar el equipo: volver a entrar sin Google', () => {
  let entorno: Entorno;
  beforeAll(async () => {
    entorno = await crearEntorno();
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  const entrarRecordado = (recordatorio: string, dispositivo = 'Mac de Ana') =>
    entorno.app.inject({ method: 'POST', url: '/auth/equipo', payload: { recordatorio, dispositivo, plataforma: 'mac' } });
  const yo = (token: string) => entorno.conToken(token)({ method: 'GET', url: '/auth/yo' });
  const salir = (token: string, olvidar?: boolean) =>
    entorno.conToken(token)({ method: 'POST', url: '/auth/salir', payload: olvidar === undefined ? undefined : { olvidar } });

  it('al entrar con Google, el equipo recibe una clave para volver; al cerrar sesión se puede volver sin Google', async () => {
    const google = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect(google.recordatorio).toMatch(/^apr_[A-Za-z0-9_-]{43}$/);
    // En la base de datos solo está su huella.
    const [fila] = await entorno.db.select().from(dispositivos).where(eq(dispositivos.recordatorioHash, huellaToken(google.recordatorio!)));
    expect(fila).toBeDefined();
    expect(JSON.stringify(fila)).not.toContain(google.recordatorio!);

    expect((await salir(google.token!)).statusCode).toBe(204);
    expect((await yo(google.token!)).statusCode).toBe(401);

    const vuelta = await entrarRecordado(google.recordatorio!);
    expect(vuelta.statusCode).toBe(200);
    const { token, recordatorio, usuario } = vuelta.json();
    expect(usuario.email).toBe(ADMIN);
    expect((await yo(token)).statusCode).toBe(200);
    // La clave cambia en cada uso: la antigua ya no vale.
    expect(recordatorio).not.toBe(google.recordatorio);
    expect((await entrarRecordado(google.recordatorio!)).statusCode).toBe(401);
    // Es el mismo equipo, no uno nuevo.
    const equipos = (await entorno.conToken(token)({ method: 'GET', url: '/auth/sesiones' })).json().sesiones;
    expect(equipos.filter((equipo: { id: string }) => equipo.id === fila!.id)).toHaveLength(1);
  });

  it('en Tus equipos, uno con la sesión cerrada sale como recordado; cerrarlo desde otro hace que deje de valer', async () => {
    const enMac = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const enPc = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    await salir(enMac.token!);

    const equipos = (await enPc.peticion!({ method: 'GET', url: '/auth/sesiones' })).json().sesiones as { id: string; activa: boolean; actual: boolean }[];
    const mac = equipos.find((equipo) => !equipo.actual && !equipo.activa);
    expect(mac).toBeDefined();
    expect(equipos.find((equipo) => equipo.actual)?.activa).toBe(true);

    expect((await enPc.peticion!({ method: 'DELETE', url: `/auth/sesiones/${mac!.id}` })).statusCode).toBe(204);
    expect((await entrarRecordado(enMac.recordatorio!)).statusCode).toBe(401);
  });

  it('«Salir y olvidar este equipo» no deja volver sin Google', async () => {
    const google = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect((await salir(google.token!, true)).statusCode).toBe(204);
    expect((await entrarRecordado(google.recordatorio!)).statusCode).toBe(401);
  });

  it('«Olvidar» desde la pantalla de entrada, sin sesión', async () => {
    const google = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    await salir(google.token!);
    const olvidar = await entorno.app.inject({ method: 'POST', url: '/auth/equipo/olvidar', payload: { recordatorio: google.recordatorio } });
    expect(olvidar.statusCode).toBe(204);
    expect((await entrarRecordado(google.recordatorio!)).statusCode).toBe(401);
    // Con una clave que no existe responde igual (no dice si valía).
    const otra = `apr_${'A'.repeat(43)}`;
    expect((await entorno.app.inject({ method: 'POST', url: '/auth/equipo/olvidar', payload: { recordatorio: otra } })).statusCode).toBe(204);
  });

  it('se olvida a los 90 días sin usar el equipo; usarlo alarga el plazo', async () => {
    const google = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const huella = huellaToken(google.recordatorio!);
    // Usarlo (pasada una hora desde el último acceso) alarga el recuerdo.
    await entorno.db
      .update(dispositivos)
      .set({ ultimoAcceso: new Date(Date.now() - 2 * 3_600_000), recordatorioCaduca: new Date(Date.now() + 86_400_000) })
      .where(eq(dispositivos.recordatorioHash, huella));
    await yo(google.token!);
    const [alargado] = await entorno.db.select().from(dispositivos).where(eq(dispositivos.recordatorioHash, huella));
    expect(alargado!.recordatorioCaduca!.getTime()).toBeGreaterThan(Date.now() + 80 * 86_400_000);

    await salir(google.token!);
    await entorno.db.update(dispositivos).set({ recordatorioCaduca: new Date(Date.now() - 1000) }).where(eq(dispositivos.recordatorioHash, huella));
    expect((await entrarRecordado(google.recordatorio!)).statusCode).toBe(401);
  });

  it('si al usuario le quitan el acceso, sus equipos dejan de recordarse', async () => {
    const admin = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    const invitado = await entorno.nuevoUsuario('invitado@ejemplo.com');
    const suyo = await entorno.entrarConGoogle(identidad('invitado@ejemplo.com', 'sub-invitado@ejemplo.com'));
    await salir(suyo.token!);
    expect(suyo.recordatorio).toBeTruthy();
    const quitar = await admin.peticion!({ method: 'PATCH', url: `/usuarios/${invitado.usuarioId}`, payload: { activo: false } });
    expect(quitar.statusCode).toBe(200);
    expect((await entrarRecordado(suyo.recordatorio!)).statusCode).toBe(401);
  });

  it('rechaza claves con mala forma y la entrada local nunca da clave', async () => {
    for (const recordatorio of ['', 'ap_x', `apr_${'A'.repeat(10)}`, `apr_${'!'.repeat(43)}`]) {
      expect((await entrarRecordado(recordatorio)).statusCode, recordatorio).toBe(400);
    }
    const local = await crearEntorno({ modo: 'google', entradaLocal: true });
    try {
      const respuesta = await local.app.inject({
        method: 'POST',
        url: '/auth/local',
        remoteAddress: '127.0.0.1',
        headers: { 'x-assistantpro': '1' },
        payload: { dispositivo: 'Mac', plataforma: 'mac' },
      });
      expect(respuesta.json().recordatorio).toBeNull();
    } finally {
      await local.cerrar();
    }
  });

  it('al entrar con Google ya no se fuerza la pantalla de permisos; para reconectar el calendario, sí', async () => {
    const iniciar = (permisos?: boolean) =>
      entorno.app.inject({
        method: 'POST',
        url: '/auth/google/iniciar',
        payload: { puerto: 45678, desafio: 'a'.repeat(43), dispositivo: 'Mac', plataforma: 'mac', ...(permisos !== undefined && { permisos }) },
      });
    expect(new URL((await iniciar()).json().url).searchParams.get('permisos')).toBe('false');
    expect(new URL((await iniciar(true)).json().url).searchParams.get('permisos')).toBe('true');
  });
});

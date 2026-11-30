import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, sumarDias, type Cita } from '@asistente/shared';
import { ALCANCE_CALENDARIO } from '../src/google/proveedor';
import { ADMIN, crearEntorno, type Entorno } from './entorno';
import { identidad } from './google-falso';

let entorno: Entorno;
type Peticion = NonNullable<Awaited<ReturnType<Entorno['entrarConGoogle']>>['peticion']>;
let peticion: Peticion;
let usuarioId: string;
const hoy = fechaLocal();
const manana = sumarDias(hoy, 1);

const sincronizar = () => entorno.construida.sincronizador!.sincronizar(usuarioId);
async function citas(): Promise<Cita[]> {
  return (await peticion({ method: 'GET', url: `/citas?desde=${sumarDias(hoy, -2)}&hasta=${sumarDias(hoy, 10)}` })).json().citas;
}

beforeAll(async () => {
  entorno = await crearEntorno();
  // Lo que ya había en Google Calendar antes de conectar.
  entorno.google.ponerEvento({
    id: 'reunion',
    summary: 'Reunión con el banco',
    location: 'Oficina',
    start: { dateTime: new Date(`${manana}T09:00:00`).toISOString() },
    end: { dateTime: new Date(`${manana}T10:00:00`).toISOString() },
  });
  entorno.google.ponerEvento({ id: 'cumple', summary: 'Cumpleaños de Lucas', start: { date: hoy }, end: { date: manana } });
  entorno.google.ponerEvento({
    id: 'viejo',
    summary: 'Evento de hace un año',
    start: { dateTime: new Date(Date.now() - 365 * 86_400_000).toISOString() },
    end: { dateTime: new Date(Date.now() - 365 * 86_400_000 + 3_600_000).toISOString() },
  });

  const entrada = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
  peticion = entrada.peticion!;
  usuarioId = (await peticion({ method: 'GET', url: '/auth/yo' })).json().usuario.id;
});
afterAll(async () => {
  await entorno.cerrar();
});

describe('Google Calendar en los dos sentidos', () => {
  it('trae los eventos de Google (con hora y de día completo), pero no los muy antiguos', async () => {
    await sincronizar();
    const lista = await citas();
    const reunion = lista.find((cita) => cita.googleEventoId === 'reunion');
    expect(reunion).toMatchObject({ titulo: 'Reunión con el banco', lugar: 'Oficina', todoElDia: false });
    const cumple = lista.find((cita) => cita.googleEventoId === 'cumple');
    expect(cumple).toMatchObject({ titulo: 'Cumpleaños de Lucas', todoElDia: true });
    expect(fechaLocal(new Date(cumple!.inicio))).toBe(hoy);
    expect(fechaLocal(new Date(cumple!.fin))).toBe(hoy);

    const estado = (await peticion({ method: 'GET', url: '/calendario/google' })).json();
    expect(estado).toMatchObject({ conectado: true, necesitaReconectar: false, ultimoError: null });
    expect(estado.ultimaSincronizacion).not.toBeNull();
  });

  it('lo que creas, cambias y borras en la app llega a Google', async () => {
    const crear = await peticion({
      method: 'POST',
      url: '/citas',
      payload: { titulo: 'Dentista', inicio: new Date(`${manana}T17:30:00`).toISOString(), fin: new Date(`${manana}T18:15:00`).toISOString() },
    });
    const { cita } = crear.json() as { cita: Cita };
    await sincronizar();
    const enGoogle = entorno.google.eventos().find((evento) => evento.summary === 'Dentista');
    expect(enGoogle).toBeDefined();
    expect((await citas()).find((c) => c.id === cita.id)?.googleEventoId).toBe(enGoogle!.id);

    await peticion({ method: 'PATCH', url: `/citas/${cita.id}`, payload: { titulo: 'Dentista (revisión)' } });
    await sincronizar();
    expect(entorno.google.eventos().find((evento) => evento.id === enGoogle!.id)?.summary).toBe('Dentista (revisión)');

    await peticion({ method: 'DELETE', url: `/citas/${cita.id}` });
    await sincronizar();
    expect(entorno.google.eventos().find((evento) => evento.id === enGoogle!.id)).toBeUndefined();
  });

  it('los eventos de día completo se envían como día completo', async () => {
    await peticion({ method: 'POST', url: '/captura', payload: { texto: 'Cumpleaños de mamá el día 28' } });
    await sincronizar();
    const enGoogle = entorno.google.eventos().find((evento) => evento.summary?.includes('mamá'));
    expect(enGoogle?.start?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(enGoogle?.end?.date).toBe(sumarDias(enGoogle!.start!.date!, 1));
  });

  it('el color del evento va y viene con Google; el icono se queda en la app', async () => {
    const inicio = new Date(`${manana}T11:00:00`).toISOString();
    const fin = new Date(`${manana}T12:00:00`).toISOString();
    const { cita } = (
      await peticion({ method: 'POST', url: '/citas', payload: { titulo: 'Revisión trimestral', categoria: 'trabajo', inicio, fin } })
    ).json() as { cita: Cita };
    expect(cita).toMatchObject({ color: null, icono: null });
    await sincronizar();
    // Sin color propio va con el de su categoría: Trabajo es violeta → Uva (3).
    const enGoogle = () => entorno.google.eventos().find((evento) => evento.summary?.startsWith('Revisión trimestral'))!;
    expect(enGoogle().colorId).toBe('3');

    // Arena va a Grafito (8) y, al volver, sigue siendo arena (no gris).
    await peticion({ method: 'PATCH', url: `/citas/${cita.id}`, payload: { color: 'arena', icono: 'coffee' } });
    await sincronizar();
    expect(enGoogle().colorId).toBe('8');
    entorno.google.ponerEvento({ ...enGoogle(), summary: 'Revisión trimestral con Ana' });
    await sincronizar();
    const deVuelta = () => citas().then((lista) => lista.find((c) => c.id === cita.id)!);
    expect(await deVuelta()).toMatchObject({ titulo: 'Revisión trimestral con Ana', color: 'arena', icono: 'coffee' });

    // Cambiar el color en Google (Tomate) lo cambia en la app; el icono no se toca.
    entorno.google.ponerEvento({ ...enGoogle(), colorId: '11' });
    await sincronizar();
    expect(await deVuelta()).toMatchObject({ color: 'rojo', icono: 'coffee' });

    // Quitarle el color en Google lo deja con el de su categoría.
    const { colorId: _quitado, ...sinColor } = enGoogle();
    entorno.google.ponerEvento(sinColor);
    await sincronizar();
    expect(await deVuelta()).toMatchObject({ color: null, icono: 'coffee', categoria: 'trabajo' });

    // Un evento nuevo de Google con color llega con ese color.
    entorno.google.ponerEvento({
      id: 'yoga',
      summary: 'Yoga',
      colorId: '10',
      start: { dateTime: new Date(`${manana}T19:00:00`).toISOString() },
      end: { dateTime: new Date(`${manana}T20:00:00`).toISOString() },
    });
    await sincronizar();
    expect((await citas()).find((c) => c.googleEventoId === 'yoga')).toMatchObject({ color: 'lima', icono: null, categoria: 'personal' });
  });

  it('lo que cambias o borras en Google llega a la app', async () => {
    entorno.google.ponerEvento({
      id: 'reunion',
      summary: 'Reunión con el banco (aplazada)',
      start: { dateTime: new Date(`${manana}T12:00:00`).toISOString() },
      end: { dateTime: new Date(`${manana}T13:00:00`).toISOString() },
    });
    entorno.google.cancelarEvento('cumple');
    await sincronizar();
    const lista = await citas();
    expect(lista.find((cita) => cita.googleEventoId === 'reunion')?.titulo).toBe('Reunión con el banco (aplazada)');
    expect(lista.find((cita) => cita.googleEventoId === 'cumple')).toBeUndefined();
  });

  it('si el token de sincronización caduca, vuelve a empezar sin duplicar nada', async () => {
    entorno.google.caducarSyncToken();
    await sincronizar();
    const reuniones = (await citas()).filter((cita) => cita.googleEventoId === 'reunion');
    expect(reuniones).toHaveLength(1);
  });

  it('si la API de Google Calendar no está habilitada, dice qué hacer; al habilitarla, se recupera', async () => {
    entorno.google.fallarConMotivo('SERVICE_DISABLED');
    await expect(sincronizar()).rejects.toThrow();
    const conError = (await peticion({ method: 'GET', url: '/calendario/google' })).json();
    expect(conError.ultimoError).toMatch(/API de Google Calendar no está habilitada/);
    // Dice en qué proyecto (el del ID de cliente) y lleva directo a su página.
    expect(conError.ultimoError).toContain('123456789');
    expect(conError.ultimoError).not.toMatch(/PERMISSION_DENIED/);
    expect(conError.necesitaReconectar).toBe(false);
    expect(conError.ayuda).toEqual({
      texto: expect.any(String),
      url: 'https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=123456789',
    });
    expect(Date.now() - new Date(conError.ultimoIntento).getTime()).toBeLessThan(60_000);
    await sincronizar();
    const arreglado = (await peticion({ method: 'GET', url: '/calendario/google' })).json();
    expect(arreglado).toMatchObject({ ultimoError: null, ayuda: null });
    expect(arreglado.ultimoIntento).toBe(arreglado.ultimaSincronizacion);
  });

  it('si Google dice que falta el permiso del calendario, pide volver a conectarlo', async () => {
    entorno.google.fallarConMotivo('ACCESS_TOKEN_SCOPE_INSUFFICIENT');
    await expect(sincronizar()).rejects.toThrow();
    expect((await peticion({ method: 'GET', url: '/calendario/google' })).json()).toMatchObject({
      conectado: false,
      necesitaReconectar: true,
      ultimoError: expect.stringMatching(/Vuelve a conectar Google Calendar/),
    });
    await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect((await peticion({ method: 'GET', url: '/calendario/google' })).json()).toMatchObject({
      conectado: true,
      necesitaReconectar: false,
    });
  });

  it('si Google retira el permiso, pide volver a entrar; al volver a entrar, se recupera', async () => {
    entorno.google.revocarTodo('refresco-sub-admin');
    entorno.construida.almacen!.olvidar(usuarioId); // como si el servidor se hubiera reiniciado
    await sincronizar();
    expect((await peticion({ method: 'GET', url: '/calendario/google' })).json()).toMatchObject({
      conectado: false,
      necesitaReconectar: true,
    });
    // Mientras tanto, los eventos nuevos no se marcan para enviar.
    await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
    expect((await peticion({ method: 'GET', url: '/calendario/google' })).json()).toMatchObject({
      conectado: true,
      necesitaReconectar: false,
    });
  });

  it('se puede desconectar: Google pierde el permiso y la app deja de enviar cambios', async () => {
    const desconectar = await peticion({ method: 'DELETE', url: '/calendario/google' });
    expect(desconectar.statusCode).toBe(204);
    expect(entorno.google.llamadas).toContain('revocar');
    expect((await peticion({ method: 'GET', url: '/calendario/google' })).json().conectado).toBe(false);

    const antes = entorno.google.eventos().length;
    await peticion({
      method: 'POST',
      url: '/citas',
      payload: { titulo: 'Solo en la app', inicio: new Date(`${manana}T20:00:00`).toISOString(), fin: new Date(`${manana}T21:00:00`).toISOString() },
    });
    await sincronizar();
    expect(entorno.google.eventos()).toHaveLength(antes);
    // Los eventos que ya se trajeron se quedan.
    expect((await citas()).some((cita) => cita.googleEventoId === 'reunion')).toBe(true);
  });

  it('sin el permiso del calendario se entra igual, pero el calendario no se conecta', async () => {
    const otro = await crearEntorno();
    try {
      const entrada = await otro.entrarConGoogle(identidad(ADMIN, 'sub-admin'), { alcances: ['openid', 'email', 'profile'] });
      const yo = (await entrada.peticion!({ method: 'GET', url: '/auth/yo' })).json();
      expect(yo.calendario).toMatchObject({ conectado: false, necesitaReconectar: true });
      expect(ALCANCE_CALENDARIO).toContain('calendar.events');
    } finally {
      await otro.cerrar();
    }
  });
});

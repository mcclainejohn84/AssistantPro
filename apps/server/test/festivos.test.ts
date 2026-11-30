import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, sumarDias, type EstadoCalendarioGoogle, type Festivo } from '@asistente/shared';
import { ALCANCE_CALENDARIO } from '../src/google/proveedor';
import { ADMIN, crearEntorno, type Entorno } from './entorno';
import { identidad } from './google-falso';

let entorno: Entorno;
type Peticion = NonNullable<Awaited<ReturnType<Entorno['entrarConGoogle']>>['peticion']>;
let peticion: Peticion;
let usuarioId: string;
const hoy = fechaLocal();
const ESPANA = 'es.spain#holiday@group.v.calendar.google.com';
const CRISTIANOS = 'es.christian#holiday@group.v.calendar.google.com';

const diaCompleto = (id: string, nombre: string, dia: string, descripcion: string, dias = 1) => ({
  id,
  summary: nombre,
  description: descripcion,
  start: { date: dia },
  end: { date: sumarDias(dia, dias) },
});

const sincronizar = () => entorno.construida.sincronizador!.sincronizar(usuarioId);
const festivos = async (desde = sumarDias(hoy, -2), hasta = sumarDias(hoy, 30)): Promise<Festivo[]> =>
  (await peticion({ method: 'GET', url: `/festivos?desde=${desde}&hasta=${hasta}` })).json().festivos;
const estado = async (): Promise<EstadoCalendarioGoogle> => (await peticion({ method: 'GET', url: '/calendario/google' })).json();
const llamadasA = (prefijo: string) => entorno.google.llamadas.filter((llamada) => llamada.startsWith(prefijo)).length;

beforeAll(async () => {
  entorno = await crearEntorno();
  entorno.google.ponerCalendario(ESPANA, 'Festivos en España', [
    diaCompleto('constitucion', 'Día de la Constitución', sumarDias(hoy, 6), 'Festivo público'),
    diaCompleto('nochebuena', 'Nochebuena', sumarDias(hoy, 7), 'Celebración\nPara ocultar las celebraciones, ve a la configuración'),
    diaCompleto('puente', 'Fiestas de la ciudad', sumarDias(hoy, 10), 'Festivo regional (Madrid)', 3),
    diaCompleto('lejano', 'Festivo de dentro de dos años', sumarDias(hoy, 700), 'Festivo público'),
  ]);
  entorno.google.ponerCalendario(CRISTIANOS, 'Festivos cristianos', [diaCompleto('epifania', 'Epifanía', sumarDias(hoy, 8), 'Observance')]);
  // Ni un calendario normal ni un id con forma rara se leen nunca.
  entorno.google.ponerCalendario('familia123@group.calendar.google.com', 'Familia', [diaCompleto('cena', 'Cena familiar', hoy, '')]);
  entorno.google.ponerCalendario('../../otra#holiday@group.v.calendar.google.com', 'Trampa', [diaCompleto('x', 'Trampa', hoy, '')]);

  const entrada = await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'));
  peticion = entrada.peticion!;
  usuarioId = (await peticion({ method: 'GET', url: '/auth/yo' })).json().usuario.id;
});
afterAll(async () => {
  await entorno.cerrar();
});

describe('festivos de Google Calendar', () => {
  it('trae los festivos de tus calendarios de festivos, y solo de esos', async () => {
    await sincronizar();
    const lista = await festivos();
    expect(lista.map((festivo) => festivo.nombre)).toEqual([
      'Día de la Constitución',
      'Nochebuena',
      'Epifanía',
      'Fiestas de la ciudad',
    ]);
    expect(lista[0]).toMatchObject({ tipo: 'festivo', detalle: 'Festivo público', calendario: 'Festivos en España', fecha: sumarDias(hoy, 6), fechaFin: sumarDias(hoy, 6) });
    expect(lista[1]).toMatchObject({ tipo: 'celebracion', detalle: 'Celebración' });
    expect(lista[2]).toMatchObject({ tipo: 'celebracion', calendario: 'Festivos cristianos' });
    // Tres días: el último día de Google es exclusivo.
    expect(lista[3]).toMatchObject({ fecha: sumarDias(hoy, 10), fechaFin: sumarDias(hoy, 12), detalle: 'Festivo regional (Madrid)' });

    // Un festivo de varios días sale también al pedir solo uno de sus días.
    expect((await festivos(sumarDias(hoy, 11), sumarDias(hoy, 11))).map((festivo) => festivo.nombre)).toEqual(['Fiestas de la ciudad']);
    // Los de dentro de dos años no se traen.
    expect(await festivos(sumarDias(hoy, 600), sumarDias(hoy, 800))).toEqual([]);

    const leidos = entorno.google.llamadas.filter((llamada) => llamada.startsWith('listar-festivos:'));
    expect(leidos.sort()).toEqual([`listar-festivos:${CRISTIANOS}`, `listar-festivos:${ESPANA}`]);
  });

  it('el estado dice de qué calendarios vienen y cuándo se trajeron', async () => {
    expect((await estado()).festivos).toMatchObject({
      permiso: true,
      calendarios: ['Festivos cristianos', 'Festivos en España'],
      actualizadoEn: expect.any(String),
    });
  });

  it('no se piden en cada sincronización; al pulsar Sincronizar, sí', async () => {
    const antes = llamadasA('listar-calendarios');
    await sincronizar();
    expect(llamadasA('listar-calendarios')).toBe(antes);

    entorno.google.quitarCalendario(CRISTIANOS);
    await peticion({ method: 'POST', url: '/calendario/google/sincronizar' });
    expect(llamadasA('listar-calendarios')).toBe(antes + 1);
    expect((await festivos()).map((festivo) => festivo.nombre)).not.toContain('Epifanía');
    expect((await estado()).festivos.calendarios).toEqual(['Festivos en España']);
  });

  it('si Google dice que falta el permiso, lo pide de nuevo sin estropear los eventos', async () => {
    entorno.google.fallarFestivosConMotivo('ACCESS_TOKEN_SCOPE_INSUFFICIENT');
    const despues = await (await peticion({ method: 'POST', url: '/calendario/google/sincronizar' })).json();
    expect(despues).toMatchObject({ conectado: true, necesitaReconectar: false, ultimoError: null });
    expect(despues.festivos.permiso).toBe(false);
    // Los que ya había se quedan hasta que se puedan volver a traer.
    expect((await festivos()).length).toBeGreaterThan(0);
  });

  it('sin el permiso para ver tus calendarios, se entra igual y no se piden', async () => {
    const antes = llamadasA('listar-calendarios');
    // Vuelve a entrar sin marcar «Ver la lista de tus calendarios».
    const yo = (await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'), { alcances: ['openid', 'email', 'profile', ALCANCE_CALENDARIO] }))
      .peticion!;
    const estadoSinPermiso = (await yo({ method: 'POST', url: '/calendario/google/sincronizar' })).json();
    expect(estadoSinPermiso.conectado).toBe(true);
    expect(estadoSinPermiso.festivos.permiso).toBe(false);
    expect(llamadasA('listar-calendarios')).toBe(antes);
  });

  it('valida las fechas que se piden', async () => {
    expect((await peticion({ method: 'GET', url: '/festivos' })).statusCode).toBe(400);
    expect((await peticion({ method: 'GET', url: `/festivos?desde=${hoy}&hasta=${sumarDias(hoy, -1)}` })).statusCode).toBe(400);
    expect((await peticion({ method: 'GET', url: `/festivos?desde=${hoy}&hasta=${sumarDias(hoy, 500)}` })).statusCode).toBe(400);
  });

  it('al desconectar Google Calendar, los festivos se quitan', async () => {
    // Se vuelve a dar el permiso completo y se traen otra vez.
    peticion = (await entorno.entrarConGoogle(identidad(ADMIN, 'sub-admin'))).peticion!;
    await peticion({ method: 'POST', url: '/calendario/google/sincronizar' });
    expect((await festivos()).length).toBeGreaterThan(0);
    expect((await peticion({ method: 'DELETE', url: '/calendario/google' })).statusCode).toBe(204);
    expect(await festivos()).toEqual([]);
  });
});

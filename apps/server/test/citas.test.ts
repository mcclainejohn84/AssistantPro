import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, instanteLocal, PUNTOS, sumarDias, type Cita } from '@asistente/shared';
import { crearEntorno, type Entorno } from './entorno';

let entorno: Entorno;
const hoy = fechaLocal();

beforeAll(async () => {
  entorno = await crearEntorno();
});
afterAll(async () => {
  await entorno.cerrar();
});

const evento = (titulo: string, dia: string, desde: string, hasta: string) => ({
  titulo,
  inicio: instanteLocal(dia, desde).toISOString(),
  fin: instanteLocal(dia, hasta).toISOString(),
});

describe('eventos del calendario', () => {
  it('crea un evento y da puntos', async () => {
    const respuesta = await entorno.peticion({
      method: 'POST',
      url: '/citas',
      payload: { ...evento('Dentista', hoy, '17:30', '18:15'), categoria: 'salud', lugar: 'Clínica' },
    });
    expect(respuesta.statusCode).toBe(201);
    const { cita, recompensa } = respuesta.json();
    expect(cita).toMatchObject({ titulo: 'Dentista', categoria: 'salud', lugar: 'Clínica', todoElDia: false });
    expect(recompensa.puntos).toBe(PUNTOS.cita);
  });

  it('lista los eventos de un rango de días', async () => {
    await entorno.peticion({ method: 'POST', url: '/citas', payload: evento('Mañana', sumarDias(hoy, 1), '10:00', '11:00') });
    await entorno.peticion({ method: 'POST', url: '/citas', payload: evento('Dentro de un mes', sumarDias(hoy, 30), '10:00', '11:00') });

    const semana = (await entorno.peticion({ method: 'GET', url: `/citas?desde=${hoy}&hasta=${sumarDias(hoy, 6)}` })).json().citas;
    expect(semana.map((cita: Cita) => cita.titulo)).toEqual(['Dentista', 'Mañana']);
  });

  it('rechaza un fin anterior al inicio', async () => {
    const respuesta = await entorno.peticion({ method: 'POST', url: '/citas', payload: evento('Al revés', hoy, '12:00', '11:00') });
    expect(respuesta.statusCode).toBe(400);
  });

  it('edita y borra un evento (y retira sus puntos)', async () => {
    const creada = (await entorno.peticion({ method: 'POST', url: '/citas', payload: evento('Reunión', hoy, '09:00', '10:00') })).json();
    const editada = await entorno.peticion({
      method: 'PATCH',
      url: `/citas/${creada.cita.id}`,
      payload: { titulo: 'Reunión movida', inicio: instanteLocal(hoy, '11:00').toISOString(), fin: instanteLocal(hoy, '12:00').toISOString() },
    });
    expect(editada.json()).toMatchObject({ titulo: 'Reunión movida', version: 2 });

    const xpAntes = (await entorno.peticion({ method: 'GET', url: '/progreso' })).json().xpTotal;
    expect((await entorno.peticion({ method: 'DELETE', url: `/citas/${creada.cita.id}` })).statusCode).toBe(204);
    const xpDespues = (await entorno.peticion({ method: 'GET', url: '/progreso' })).json().xpTotal;
    expect(xpDespues).toBe(xpAntes - PUNTOS.cita);
  });
});

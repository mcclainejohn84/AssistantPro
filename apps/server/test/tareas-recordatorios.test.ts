import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  describirRecordatorio,
  diaSemanaIso,
  fechaLocal,
  instanteLocal,
  sumarDias,
  ultimoAviso,
  type RecordatorioTarea,
  type Tarea,
} from '@asistente/shared';
import { crearEntorno, type Entorno } from './entorno';

let entorno: Entorno;
const hoy = fechaLocal();
const crear = async (datos: Record<string, unknown>) =>
  entorno.peticion({ method: 'POST', url: '/tareas', payload: { titulo: 'Tarea', ...datos } });
const editar = async (id: string, datos: Record<string, unknown>) => entorno.peticion({ method: 'PATCH', url: `/tareas/${id}`, payload: datos });
const deHoy = async (): Promise<Tarea[]> => (await entorno.peticion({ method: 'GET', url: '/tareas?vista=hoy' })).json().tareas;

beforeAll(async () => {
  entorno = await crearEntorno();
});
afterAll(async () => {
  await entorno.cerrar();
});

describe('recordatorios de tareas sin fecha', () => {
  it('una tarea con fecha puede quedarse sin fecha', async () => {
    const tarea: Tarea = (await crear({ titulo: 'Renovar el DNI', fechaLimite: sumarDias(hoy, 3) })).json();
    const editada: Tarea = (await editar(tarea.id, { fechaLimite: null })).json();
    expect(editada.fechaLimite).toBeNull();
  });

  it('cada día o cada semana, con la hora y el día', async () => {
    const diaria: Tarea = (await crear({ titulo: 'Revisar el correo', recordatorio: { frecuencia: 'diario', hora: '09:00', dia: 3 } })).json();
    expect(diaria.recordatorio).toMatchObject({ frecuencia: 'diario', hora: '09:00', dia: null, desde: expect.any(String) });

    const semanal: Tarea = (await crear({ titulo: 'Llamar a la abuela', recordatorio: { frecuencia: 'semanal', hora: '18:30', dia: 7 } })).json();
    expect(semanal.recordatorio).toMatchObject({ frecuencia: 'semanal', hora: '18:30', dia: 7 });
    expect(describirRecordatorio(semanal.recordatorio!)).toBe('Cada domingo a las 18:30');
    expect(describirRecordatorio(diaria.recordatorio!)).toBe('Cada día a las 9:00');
  });

  it('no se puede tener fecha y recordatorio; poner fecha quita el recordatorio', async () => {
    const recordatorio = { frecuencia: 'diario', hora: '08:00' };
    expect((await crear({ fechaLimite: hoy, recordatorio })).statusCode).toBe(400);

    const tarea: Tarea = (await crear({ titulo: 'Pedir cita', recordatorio })).json();
    expect((await editar(tarea.id, { fechaLimite: hoy, recordatorio })).statusCode).toBe(400);
    const conFecha: Tarea = (await editar(tarea.id, { fechaLimite: sumarDias(hoy, 2) })).json();
    expect(conFecha).toMatchObject({ fechaLimite: sumarDias(hoy, 2), recordatorio: null });
    // Al quitar la fecha no vuelve solo: se pone otra vez si se quiere.
    expect((await editar(tarea.id, { fechaLimite: null })).json().recordatorio).toBeNull();
  });

  it('cambiar otra cosa no reinicia el recordatorio; cambiar la hora, sí; null lo quita', async () => {
    const tarea: Tarea = (await crear({ titulo: 'Regar las plantas', recordatorio: { frecuencia: 'semanal', hora: '10:00', dia: 6 } })).json();
    const desde = tarea.recordatorio!.desde;
    await new Promise((resolver) => setTimeout(resolver, 5));

    const renombrada: Tarea = (await editar(tarea.id, { titulo: 'Regar las plantas del balcón', recordatorio: { frecuencia: 'semanal', hora: '10:00', dia: 6 } })).json();
    expect(renombrada.recordatorio!.desde).toBe(desde);
    const otraHora: Tarea = (await editar(tarea.id, { recordatorio: { frecuencia: 'semanal', hora: '11:00', dia: 6 } })).json();
    expect(otraHora.recordatorio!.desde).not.toBe(desde);
    expect((await editar(tarea.id, { recordatorio: null })).json().recordatorio).toBeNull();
  });

  it('las que tocan hoy salen en la vista de hoy y cuentan en el resumen', async () => {
    const otroDia = (diaSemanaIso(hoy) % 7) + 1;
    const hoyToca: Tarea = (await crear({ titulo: 'Toca hoy', recordatorio: { frecuencia: 'semanal', hora: '07:00', dia: diaSemanaIso(hoy) } })).json();
    const noToca: Tarea = (await crear({ titulo: 'No toca hoy', recordatorio: { frecuencia: 'semanal', hora: '07:00', dia: otroDia } })).json();
    const titulos = (await deHoy()).map((tarea) => tarea.titulo);
    expect(titulos).toContain('Toca hoy');
    expect(titulos).toContain('Revisar el correo');
    expect(titulos).not.toContain('No toca hoy');

    const antes = (await entorno.peticion({ method: 'GET', url: '/tareas/resumen' })).json().paraHoy;
    await entorno.peticion({ method: 'POST', url: `/tareas/${hoyToca.id}/completar`, payload: { completada: true } });
    expect((await entorno.peticion({ method: 'GET', url: '/tareas/resumen' })).json().paraHoy).toBe(antes - 1);
    expect(noToca.recordatorio!.dia).toBe(otroDia);
  });

  it('valida el recordatorio', async () => {
    for (const recordatorio of [
      { frecuencia: 'mensual', hora: '09:00' },
      { frecuencia: 'diario', hora: '25:00' },
      { frecuencia: 'diario', hora: '9:00' },
      { frecuencia: 'semanal', hora: '09:00' },
      { frecuencia: 'semanal', hora: '09:00', dia: 8 },
    ]) {
      expect((await crear({ recordatorio })).statusCode, JSON.stringify(recordatorio)).toBe(400);
    }
  });
});

describe('ultimoAviso', () => {
  const recordatorio = (datos: Partial<RecordatorioTarea>): RecordatorioTarea => ({
    frecuencia: 'diario',
    hora: '09:00',
    dia: null,
    desde: instanteLocal(sumarDias(hoy, -30), '00:00').toISOString(),
    ...datos,
  });
  const a = (dia: string, hora: string) => instanteLocal(dia, hora);

  it('diario: hoy a su hora, o ayer si aún no ha llegado', () => {
    expect(ultimoAviso(recordatorio({}), a(hoy, '10:00'))).toEqual(a(hoy, '09:00'));
    expect(ultimoAviso(recordatorio({}), a(hoy, '08:59'))).toEqual(a(sumarDias(hoy, -1), '09:00'));
  });

  it('semanal: el último día de la semana elegido', () => {
    const dia = diaSemanaIso(sumarDias(hoy, -2));
    expect(ultimoAviso(recordatorio({ frecuencia: 'semanal', dia }), a(hoy, '12:00'))).toEqual(a(sumarDias(hoy, -2), '09:00'));
  });

  it('no avisa de antes de ponerlo', () => {
    const puesto = recordatorio({ desde: a(hoy, '10:00').toISOString() });
    expect(ultimoAviso(puesto, a(hoy, '11:00'))).toBeNull();
    expect(ultimoAviso(puesto, a(sumarDias(hoy, 1), '09:30'))).toEqual(a(sumarDias(hoy, 1), '09:00'));
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, PUNTOS, sumarDias, type HabitoConEstadisticas } from '@asistente/shared';
import { calcularEstadisticas } from '../src/habitos/estadisticas';
import { crearEntorno, type Entorno } from './entorno';

const TODOS = [1, 2, 3, 4, 5, 6, 7];

describe('estadísticas de hábitos', () => {
  // Jueves 26 de noviembre de 2026
  const hoy = '2026-11-26';
  const dias = (...atras: number[]) => new Set(atras.map((n) => sumarDias(hoy, -n)));

  it('hoy sin hacer no rompe la racha', () => {
    const resultado = calcularEstadisticas(TODOS, dias(1, 2, 3), hoy, '2026-11-01');
    expect(resultado).toMatchObject({ hechoHoy: false, rachaActual: 3, tocaHoy: true });
  });

  it('un día que tocaba y no se hizo rompe la racha', () => {
    expect(calcularEstadisticas(TODOS, dias(0, 1, 3, 4, 5, 6), hoy, '2026-11-01')).toMatchObject({
      rachaActual: 2,
      mejorRacha: 4,
    });
  });

  it('los días que no tocan no rompen la racha', () => {
    // De lunes a viernes; el sábado 21 y el domingo 22 no tocan.
    const entreSemana = [1, 2, 3, 4, 5];
    const hechos = new Set(['2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25']);
    expect(calcularEstadisticas(entreSemana, hechos, hoy, '2026-11-01').rachaActual).toBe(5);
  });

  it('calcula el cumplimiento de los últimos 30 días', () => {
    const resultado = calcularEstadisticas(TODOS, dias(1, 2, 3, 4, 5), hoy, sumarDias(hoy, -9));
    // Tocaban 9 días (sin contar hoy, que aún no está hecho) y se hicieron 5.
    expect(resultado.cumplimiento30).toBe(56);
  });
});

describe('API de hábitos', () => {
  let entorno: Entorno;
  const hoy = fechaLocal();

  beforeAll(async () => {
    entorno = await crearEntorno();
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  it('crea, marca y desmarca un hábito con sus puntos', async () => {
    const creado = await entorno.peticion({
      method: 'POST',
      url: '/habitos',
      payload: { nombre: '15 minutos de ejercicio', icono: 'dumbbell', color: 'verde' },
    });
    expect(creado.statusCode).toBe(201);
    const habito: HabitoConEstadisticas = creado.json();
    expect(habito).toMatchObject({ dias: TODOS, rachaActual: 0, hechoHoy: false });

    const marcar = await entorno.peticion({ method: 'POST', url: `/habitos/${habito.id}/marcar`, payload: { hecho: true } });
    expect(marcar.statusCode).toBe(200);
    expect(marcar.json().habito).toMatchObject({ hechoHoy: true, rachaActual: 1 });
    expect(marcar.json().recompensa.puntos).toBe(PUNTOS.habito);

    const desmarcar = await entorno.peticion({ method: 'POST', url: `/habitos/${habito.id}/marcar`, payload: { hecho: false } });
    expect(desmarcar.json().habito).toMatchObject({ hechoHoy: false, rachaActual: 0 });
    expect(desmarcar.json().recompensa.puntos).toBe(-PUNTOS.habito);

    // Volver a marcarlo reutiliza el registro del día
    const otraVez = await entorno.peticion({ method: 'POST', url: `/habitos/${habito.id}/marcar`, payload: { hecho: true } });
    expect(otraVez.json().habito.hechoHoy).toBe(true);
  });

  it('no deja marcar días futuros', async () => {
    const habito = (await entorno.peticion({ method: 'POST', url: '/habitos', payload: { nombre: 'Leer' } })).json();
    const futuro = await entorno.peticion({
      method: 'POST',
      url: `/habitos/${habito.id}/marcar`,
      payload: { fecha: sumarDias(hoy, 1), hecho: true },
    });
    expect(futuro.statusCode).toBe(400);
  });

  it('lista los hábitos sin los archivados', async () => {
    const habito = (await entorno.peticion({ method: 'POST', url: '/habitos', payload: { nombre: 'Archivar', dias: [1, 3, 5] } })).json();
    expect(habito.dias).toEqual([1, 3, 5]);
    await entorno.peticion({ method: 'PATCH', url: `/habitos/${habito.id}`, payload: { archivado: true } });

    const lista = (await entorno.peticion({ method: 'GET', url: '/habitos' })).json().habitos;
    expect(lista.map((h: HabitoConEstadisticas) => h.nombre)).not.toContain('Archivar');
    const todos = (await entorno.peticion({ method: 'GET', url: '/habitos?archivados=si' })).json().habitos;
    expect(todos.map((h: HabitoConEstadisticas) => h.nombre)).toContain('Archivar');
  });
});

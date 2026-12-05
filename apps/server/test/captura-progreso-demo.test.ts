import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, nivelDeXp, PUNTOS, sumarDias, xpParaNivel, type Progreso, type ResultadoCaptura } from '@asistente/shared';
import { cargarDemo } from '../src/demo/cargar';
import { ID_PROPIETARIO } from '../src/db/schema';
import { crearEntorno, type Entorno } from './entorno';

describe('niveles', () => {
  it('sube de nivel a 100, 300, 600… puntos', () => {
    expect([0, 99, 100, 299, 300, 600, 1000].map(nivelDeXp)).toEqual([1, 1, 2, 2, 3, 4, 5]);
    expect(xpParaNivel(6)).toBe(1500);
  });
});

describe('captura rápida', () => {
  let entorno: Entorno;
  beforeAll(async () => {
    entorno = await crearEntorno();
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  async function capturar(texto: string): Promise<ResultadoCaptura> {
    const respuesta = await entorno.peticion({ method: 'POST', url: '/captura', payload: { texto } });
    expect(respuesta.statusCode).toBe(201);
    return respuesta.json();
  }

  it('crea un evento, una tarea, un hábito o una nota según la frase', async () => {
    const evento = await capturar('Dentista el martes a las 17:30');
    expect(evento.interpretacion.tipo).toBe('cita');
    expect(evento.recompensa?.puntos).toBe(5);

    const tarea = await capturar('Recuérdame pagar el seguro el día 1');
    expect(tarea.interpretacion.tipo).toBe('tarea');
    const tareas = (await entorno.peticion({ method: 'GET', url: '/tareas?vista=todas' })).json().tareas;
    expect(tareas[0]).toMatchObject({ titulo: 'Pagar el seguro', capturaId: tarea.capturaId });

    const habito = await capturar('Meditar 10 minutos de lunes a viernes');
    expect(habito.interpretacion.tipo).toBe('habito');
    const habitos = (await entorno.peticion({ method: 'GET', url: '/habitos' })).json().habitos;
    expect(habitos[0]).toMatchObject({ nombre: 'Meditar 10 minutos', dias: [1, 2, 3, 4, 5] });

    const nota = await capturar('Idea: regalar a Laura un curso de cerámica');
    expect(nota.interpretacion.tipo).toBe('nota');
    const notas = (await entorno.peticion({ method: 'GET', url: '/notas' })).json().notas;
    expect(notas[0].texto).toBe('Idea: regalar a Laura un curso de cerámica');
  });
});

describe('datos de demostración y progreso', () => {
  let entorno: Entorno;
  beforeAll(async () => {
    entorno = await crearEntorno();
    await cargarDemo(entorno.db, { usuarioId: ID_PROPIETARIO, dispositivoId: null });
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  it('cargan hábitos con rachas, tareas, eventos, notas y temas', async () => {
    const habitos = (await entorno.peticion({ method: 'GET', url: '/habitos' })).json().habitos;
    expect(habitos).toHaveLength(5);
    expect(habitos[0]).toMatchObject({ nombre: '15 minutos de ejercicio', rachaActual: 13, hechoHoy: false });

    const hoy = (await entorno.peticion({ method: 'GET', url: '/tareas?vista=hoy' })).json().tareas;
    expect(hoy.length).toBeGreaterThanOrEqual(3);

    expect((await entorno.peticion({ method: 'GET', url: '/notas' })).json().notas).toHaveLength(10);
    expect((await entorno.peticion({ method: 'GET', url: '/intereses' })).json().intereses).toHaveLength(5);
  });

  it('el progreso refleja la actividad', async () => {
    const progreso: Progreso = (await entorno.peticion({ method: 'GET', url: '/progreso' })).json();
    expect(progreso.xpTotal).toBeGreaterThan(1000);
    expect(progreso.nivel).toBe(nivelDeXp(progreso.xpTotal));
    expect(progreso.rachaDias).toBeGreaterThanOrEqual(10);
    expect(progreso.historial).toHaveLength(14);
    expect(progreso.logros.find((logro) => logro.id === 'constante')?.conseguido).toBe(true);
    expect(progreso.logros.find((logro) => logro.id === 'habito-de-hierro')?.conseguido).toBe(false);
    expect(progreso.actividad.length).toBeGreaterThan(0);
  });

  it('marcar el ejercicio hoy completa la racha de 14 días y da el extra', async () => {
    const habitos = (await entorno.peticion({ method: 'GET', url: '/habitos' })).json().habitos;
    const respuesta = await entorno.peticion({
      method: 'POST',
      url: `/habitos/${habitos[0].id}/marcar`,
      payload: { hecho: true },
    });
    const { habito, recompensa } = respuesta.json();
    expect(habito.rachaActual).toBe(14);
    expect(recompensa.puntos).toBe(PUNTOS.habito + PUNTOS.rachaSemanal);
    expect(recompensa.motivo).toContain('Racha de 14 días');
  });

  it('se pueden restablecer', async () => {
    await entorno.peticion({ method: 'POST', url: '/tareas', payload: { titulo: 'Extra' } });
    const sinConfirmar = await entorno.peticion({ method: 'POST', url: '/demo/restablecer', payload: {} });
    expect(sinConfirmar.statusCode).toBe(400);
    const restablecer = await entorno.peticion({ method: 'POST', url: '/demo/restablecer', payload: { confirmar: true } });
    expect(restablecer.statusCode).toBe(200);
    const todas = (await entorno.peticion({ method: 'GET', url: '/tareas?vista=todas' })).json().tareas;
    expect(todas.map((tarea: { titulo: string }) => tarea.titulo)).not.toContain('Extra');
    // La demo trae festivos de ejemplo (en un año siempre cae una Navidad), sin repetirlos al restablecer.
    const hoy = fechaLocal();
    const festivos = (await entorno.peticion({ method: 'GET', url: `/festivos?desde=${hoy}&hasta=${sumarDias(hoy, 365)}` })).json().festivos;
    expect(festivos.filter((festivo: { nombre: string }) => festivo.nombre === 'Navidad')).toHaveLength(1);
  });

  it('guarda el nombre en los ajustes', async () => {
    const respuesta = await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { nombre: 'John' } });
    expect(respuesta.json()).toEqual({ nombre: 'John', idiomasNoticias: ['es', 'en'], fuentesOcultas: [] });
  });
});

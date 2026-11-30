import { describe, expect, it } from 'vitest';
import { interpretarCaptura } from '../src';

// Jueves 26 de noviembre de 2026, 10:00
const AHORA = new Date(2026, 10, 26, 10, 0);
const interpretar = (texto: string) => interpretarCaptura(texto, AHORA);

describe('interpretarCaptura', () => {
  it('entiende un evento con día de la semana y hora', () => {
    expect(interpretar('Dentista el martes a las 17:30')).toMatchObject({
      tipo: 'cita',
      titulo: 'Dentista',
      fecha: '2026-12-01',
      hora: '17:30',
      categoria: 'salud',
    });
  });

  it('entiende un recordatorio como tarea con fecha', () => {
    expect(interpretar('Recuérdame pagar el seguro el día 1')).toMatchObject({
      tipo: 'tarea',
      titulo: 'Pagar el seguro',
      fechaLimite: '2026-12-01',
      prioridad: 'media',
    });
  });

  it('entiende una idea como nota y conserva el texto', () => {
    expect(interpretar('Idea: regalar a Laura un curso de cerámica')).toMatchObject({
      tipo: 'nota',
      texto: 'Idea: regalar a Laura un curso de cerámica',
    });
  });

  it('entiende un hábito diario', () => {
    expect(interpretar('Hacer 15 minutos de ejercicio todos los días')).toMatchObject({
      tipo: 'habito',
      nombre: 'Hacer 15 minutos de ejercicio',
      dias: [1, 2, 3, 4, 5, 6, 7],
    });
  });

  it('entiende un hábito entre semana', () => {
    expect(interpretar('Meditar 10 minutos de lunes a viernes')).toMatchObject({
      tipo: 'habito',
      nombre: 'Meditar 10 minutos',
      dias: [1, 2, 3, 4, 5],
    });
  });

  it('distingue "mañana" (día) de "de la mañana" (hora)', () => {
    expect(interpretar('Reunión con Marta mañana a las 9 de la mañana')).toMatchObject({
      tipo: 'cita',
      titulo: 'Reunión con Marta',
      fecha: '2026-11-27',
      hora: '09:00',
      categoria: 'trabajo',
    });
  });

  it('pasa a la tarde las horas bajas sin indicar momento', () => {
    expect(interpretar('Cena con Laura el sábado a las 9 de la noche')).toMatchObject({
      tipo: 'cita',
      fecha: '2026-11-28',
      hora: '21:00',
      categoria: 'social',
    });
    expect(interpretar('Clase de inglés a las 5')).toMatchObject({ tipo: 'cita', hora: '17:00', fecha: '2026-11-26' });
  });

  it('pone a cada evento su categoría', () => {
    const casos: [string, string][] = [
      ['Pádel con Juan el jueves a las 19:00', 'deporte'],
      ['Clase de yoga el lunes a las 8', 'deporte'],
      ['Examen de inglés el 3 de diciembre a las 10', 'estudios'],
      ['Vuelo a Lisboa el viernes a las 7', 'viajes'],
      ['Concierto el sábado a las 21:00', 'ocio'],
      ['Tutoría con la profe de Lucas el martes a las 17', 'familia'],
      ['Viene el fontanero el miércoles a las 9', 'hogar'],
      ['Cita en el banco el lunes a las 12', 'finanzas'],
      ['Peluquería el viernes a las 18', 'personal'],
    ];
    for (const [texto, categoria] of casos) {
      expect(interpretar(texto), texto).toMatchObject({ tipo: 'cita', categoria });
    }
  });

  it('crea un evento de todo el día con fecha y mes', () => {
    expect(interpretar('Cumpleaños de mamá el 15 de diciembre')).toMatchObject({
      tipo: 'cita',
      titulo: 'Cumpleaños de mamá',
      fecha: '2026-12-15',
      hora: null,
      categoria: 'social',
    });
  });

  it('lleva al año siguiente las fechas que ya han pasado', () => {
    expect(interpretar('Renovar el pasaporte el 3 de marzo')).toMatchObject({
      tipo: 'tarea',
      fechaLimite: '2027-03-03',
    });
    expect(interpretar('Revisar la declaración el 10/1')).toMatchObject({ tipo: 'tarea', fechaLimite: '2027-01-10' });
  });

  it('detecta la prioridad alta', () => {
    expect(interpretar('Llamar al gestor el viernes, urgente')).toMatchObject({
      tipo: 'tarea',
      titulo: 'Llamar al gestor',
      fechaLimite: '2026-11-27',
      prioridad: 'alta',
    });
  });

  it('mantiene la hora en el título de una tarea', () => {
    expect(interpretar('Recuérdame llamar a mamá mañana a las 18:00')).toMatchObject({
      tipo: 'tarea',
      titulo: 'Llamar a mamá a las 18:00',
      fechaLimite: '2026-11-27',
    });
  });

  it('una hora que ya pasó hoy, sin fecha, se lleva a mañana', () => {
    expect(interpretar('Gimnasio a las 8:00')).toMatchObject({ tipo: 'cita', fecha: '2026-11-27', hora: '08:00' });
  });

  it('una tarea sin fecha y un texto suelto', () => {
    expect(interpretar('Comprar leche')).toMatchObject({ tipo: 'tarea', titulo: 'Comprar leche', fechaLimite: null });
    expect(interpretar('Libros que me recomendó Ana: Sapiens')).toMatchObject({ tipo: 'nota' });
  });

  it('explica lo que ha entendido', () => {
    expect(interpretar('Dentista el martes a las 17:30').explicacion).toBe('Evento el martes 1 de diciembre a las 17:30');
    expect(interpretar('Comprar pan pasado mañana').explicacion).toBe('Tarea para el sábado 28 de noviembre');
  });
});

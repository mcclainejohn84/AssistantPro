import { z } from 'zod';

/** Días de la semana en orden ISO: 1 = lunes … 7 = domingo. */
export const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
export const TODOS_LOS_DIAS = [1, 2, 3, 4, 5, 6, 7];

export const FechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener el formato AAAA-MM-DD');

const dosCifras = (numero: number) => String(numero).padStart(2, '0');

/** Fecha local (AAAA-MM-DD) de un instante, en la zona horaria del equipo. */
export function fechaLocal(instante: Date = new Date()): string {
  return `${instante.getFullYear()}-${dosCifras(instante.getMonth() + 1)}-${dosCifras(instante.getDate())}`;
}

/** Medianoche local del día indicado. */
export function desdeFechaLocal(fecha: string): Date {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(anio ?? 1970, (mes ?? 1) - 1, dia ?? 1);
}

export function sumarDias(fecha: string, dias: number): string {
  const instante = desdeFechaLocal(fecha);
  instante.setDate(instante.getDate() + dias);
  return fechaLocal(instante);
}

/** Día de la semana ISO (1 = lunes … 7 = domingo). */
export function diaSemanaIso(fecha: string): number {
  const dia = desdeFechaLocal(fecha).getDay();
  return dia === 0 ? 7 : dia;
}

/** Días completos entre dos fechas locales (positivo si `hasta` es posterior). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((desdeFechaLocal(hasta).getTime() - desdeFechaLocal(desde).getTime()) / 86_400_000);
}

/** Instante local a partir de una fecha y una hora (HH:MM). */
export function instanteLocal(fecha: string, hora: string): Date {
  const instante = desdeFechaLocal(fecha);
  const [horas, minutos] = hora.split(':').map(Number);
  instante.setHours(horas ?? 0, minutos ?? 0, 0, 0);
  return instante;
}

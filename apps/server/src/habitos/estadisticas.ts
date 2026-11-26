import { diaSemanaIso, sumarDias } from '@asistente/shared';

export interface EstadisticasHabito {
  tocaHoy: boolean;
  hechoHoy: boolean;
  rachaActual: number;
  mejorRacha: number;
  cumplimiento30: number;
  historial: string[];
}

const LIMITE_DIAS = 400;

/**
 * Calcula rachas y cumplimiento de un hábito.
 * - Solo rompe la racha un día que tocaba y no se hizo. Los días que no tocan no cuentan.
 * - Hoy, si todavía no se ha hecho, no rompe la racha (aún hay tiempo).
 * - Cumplirlo un día que no tocaba suma a la racha.
 */
export function calcularEstadisticas(
  dias: number[],
  hechos: Set<string>,
  hoy: string,
  /** Primer día del hábito (no se cuentan días anteriores). */
  inicio: string,
): EstadisticasHabito {
  const toca = (fecha: string) => dias.includes(diaSemanaIso(fecha));
  const hechoHoy = hechos.has(hoy);

  let rachaActual = 0;
  for (let i = hechoHoy ? 0 : 1; i < LIMITE_DIAS; i++) {
    const fecha = sumarDias(hoy, -i);
    if (fecha < inicio && !hechos.has(fecha)) break;
    if (hechos.has(fecha)) rachaActual += 1;
    else if (toca(fecha)) break;
  }

  // Mejor racha: se recorre la historia hacia delante.
  const primerHecho = [...hechos].sort()[0];
  const desde = primerHecho && primerHecho < inicio ? primerHecho : inicio;
  let mejorRacha = 0;
  let racha = 0;
  for (let fecha = desde < sumarDias(hoy, -LIMITE_DIAS) ? sumarDias(hoy, -LIMITE_DIAS) : desde; fecha <= hoy; fecha = sumarDias(fecha, 1)) {
    if (hechos.has(fecha)) {
      racha += 1;
      mejorRacha = Math.max(mejorRacha, racha);
    } else if (toca(fecha) && fecha !== hoy) {
      racha = 0;
    }
  }

  // Cumplimiento: días que tocaban en los últimos 30 (hoy solo cuenta si ya está hecho).
  let tocaban = 0;
  let cumplidos = 0;
  for (let i = 0; i < 30; i++) {
    const fecha = sumarDias(hoy, -i);
    if (fecha < inicio) break;
    if (!toca(fecha) || (fecha === hoy && !hechoHoy)) continue;
    tocaban += 1;
    if (hechos.has(fecha)) cumplidos += 1;
  }

  const desdeHistorial = sumarDias(hoy, -83);
  return {
    tocaHoy: toca(hoy),
    hechoHoy,
    rachaActual,
    mejorRacha,
    cumplimiento30: tocaban === 0 ? 0 : Math.round((100 * cumplidos) / tocaban),
    historial: [...hechos].filter((fecha) => fecha >= desdeHistorial && fecha <= hoy).sort(),
  };
}

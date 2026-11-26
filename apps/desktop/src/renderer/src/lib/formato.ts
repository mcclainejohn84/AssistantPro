import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday } from 'date-fns';
import { es } from 'date-fns/locale';
import { desdeFechaLocal, diasEntre, fechaLocal } from '@asistente/shared';

export const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** "jueves, 26 de noviembre" */
export function fechaLarga(fecha: Date = new Date()): string {
  return format(fecha, "EEEE, d 'de' MMMM", { locale: es });
}

/** "17:30" */
export function hora(iso: string | Date): string {
  return format(typeof iso === 'string' ? new Date(iso) : iso, 'HH:mm');
}

/** "hace 2 horas" */
export function haceTiempo(iso: string): string {
  if (Date.now() - new Date(iso).getTime() < 60_000) return 'ahora mismo';
  return `hace ${formatDistanceToNowStrict(new Date(iso), { locale: es })}`;
}

/** Para una fecha AAAA-MM-DD: "Hoy", "Mañana", "Ayer", "lun 30 nov". */
export function diaRelativo(fecha: string): string {
  const dia = desdeFechaLocal(fecha);
  if (isToday(dia)) return 'Hoy';
  if (isTomorrow(dia)) return 'Mañana';
  if (isYesterday(dia)) return 'Ayer';
  const diferencia = diasEntre(fechaLocal(), fecha);
  if (diferencia > 0 && diferencia < 7) return conMayuscula(format(dia, 'EEEE', { locale: es }));
  return format(dia, 'EEE d MMM', { locale: es }).replace('.', '');
}

export function numero(valor: number): string {
  return valor.toLocaleString('es-ES');
}

export function saludo(ahora: Date = new Date()): string {
  const horas = ahora.getHours();
  if (horas >= 6 && horas < 13) return 'Buenos días';
  if (horas >= 13 && horas < 21) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Une una lista como "a, b y c". */
export function enumerar(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
}

export function plural(cantidad: number, singular: string, pluralTexto = `${singular}s`): string {
  return `${numero(cantidad)} ${cantidad === 1 ? singular : pluralTexto}`;
}

export function mesYAnio(fecha: Date): string {
  return conMayuscula(format(fecha, "MMMM 'de' yyyy", { locale: es }));
}

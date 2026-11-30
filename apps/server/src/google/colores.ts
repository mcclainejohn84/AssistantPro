import { CATEGORIAS, colorDeCita, type CategoriaCita, type Color } from '@asistente/shared';

/**
 * Google Calendar solo tiene 11 colores de evento (colorId del 1 al 11). Cada color de la app
 * va al más parecido; al volver de Google, cada colorId se convierte en un color de la app.
 */
const HACIA_GOOGLE: Record<Color, string> = {
  rojo: '11', // Tomate
  naranja: '6', // Mandarina
  ambar: '5', // Plátano
  amarillo: '5', // Plátano
  lima: '10', // Albahaca
  verde: '2', // Salvia
  turquesa: '7', // Pavo real
  cielo: '7', // Pavo real
  azul: '9', // Arándano
  indigo: '1', // Lavanda
  violeta: '3', // Uva
  purpura: '3', // Uva
  fucsia: '3', // Uva
  rosa: '4', // Flamenco
  arena: '8', // Grafito
  gris: '8', // Grafito
};

const DESDE_GOOGLE: Record<string, Color> = {
  '1': 'indigo',
  '2': 'verde',
  '3': 'violeta',
  '4': 'rosa',
  '5': 'ambar',
  '6': 'naranja',
  '7': 'cielo',
  '8': 'gris',
  '9': 'azul',
  '10': 'lima',
  '11': 'rojo',
};

/** El colorId de Google para el color con el que se ve el evento (el suyo o el de su categoría). */
export function colorIdDeCita(cita: { color: Color | null; categoria: CategoriaCita }): string {
  return HACIA_GOOGLE[colorDeCita(cita)];
}

/**
 * El color que debe tener el evento en la app después de traerlo de Google.
 * - Sin colorId (el color del calendario): el de la categoría.
 * - El mismo colorId que ya le corresponde: no cambia (así "arena" no se vuelve "gris").
 * - Otro colorId: el color de la app que le corresponde; null si coincide con el de la categoría.
 * - Un colorId desconocido: no cambia.
 */
export function colorDesdeGoogle(
  colorId: string | undefined,
  actual: { color: Color | null; categoria: CategoriaCita },
): Color | null {
  if (!colorId) return null;
  if (colorId === colorIdDeCita(actual)) return actual.color;
  const color = DESDE_GOOGLE[colorId];
  if (!color) return actual.color;
  return color === CATEGORIAS[actual.categoria].color ? null : color;
}

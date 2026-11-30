import { CATEGORIAS, colorDeCita, type CategoriaCita, type Cita, type Color, type Prioridad } from '@asistente/shared';

/** Los mismos valores que las variables --color-… de app.css: tonos suaves que se leen bien sobre el fondo oscuro. */
export const COLOR: Record<Color, string> = {
  rojo: '#ff8a7a',
  naranja: '#ffa463',
  ambar: '#ffc56b',
  amarillo: '#f0dc6e',
  lima: '#c2e078',
  verde: '#7fd6a1',
  turquesa: '#63d3cf',
  cielo: '#72c7f2',
  azul: '#7fb2ff',
  indigo: '#9aa2ff',
  violeta: '#b9a1ff',
  purpura: '#d59cf0',
  fucsia: '#f58bd6',
  rosa: '#ff91b3',
  arena: '#d9c4a3',
  gris: '#aaa59d',
};

export const ACENTO = '#ffb547';

/** Los festivos, en rojo como en los calendarios de papel; las celebraciones (no festivas), discretas. */
export const COLOR_FESTIVO = COLOR.rojo;
export const COLOR_CELEBRACION = COLOR.arena;

/** Nombre y color (en hexadecimal) de cada categoría de evento. */
export const CATEGORIA = Object.fromEntries(
  Object.entries(CATEGORIAS).map(([clave, { nombre, color }]) => [clave, { nombre, color: COLOR[color] }]),
) as Record<CategoriaCita, { nombre: string; color: string }>;

/** Color (en hexadecimal) con el que se pinta un evento: el suyo o el de su categoría. */
export function colorEvento(cita: Pick<Cita, 'color' | 'categoria'>): string {
  return COLOR[colorDeCita(cita)];
}

export const PRIORIDAD: Record<Prioridad, { nombre: string; color: string }> = {
  alta: { nombre: 'Alta', color: '#ff7b6b' },
  media: { nombre: 'Media', color: '#ffc56b' },
  baja: { nombre: 'Baja', color: '#7a746b' },
};

/** Color de una lista de tareas (estable para cada nombre). */
export function colorDeLista(lista: string): string {
  const conocidas: Record<string, string> = {
    Personal: COLOR.azul,
    Trabajo: COLOR.violeta,
    Casa: COLOR.turquesa,
    Finanzas: COLOR.ambar,
  };
  if (conocidas[lista]) return conocidas[lista];
  const paleta = Object.values(COLOR);
  let suma = 0;
  for (const caracter of lista) suma += caracter.charCodeAt(0);
  return paleta[suma % paleta.length] ?? COLOR.azul;
}

/** El mismo color con transparencia, para fondos suaves. */
export function alfa(hex: string, opacidad: number): string {
  const valor = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(valor >> 16) & 255}, ${(valor >> 8) & 255}, ${valor & 255}, ${opacidad})`;
}

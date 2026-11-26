import type { CategoriaCita, Color, Prioridad } from '@asistente/shared';

export const COLOR: Record<Color, string> = {
  verde: '#7fd6a1',
  azul: '#7fb2ff',
  violeta: '#b9a1ff',
  ambar: '#ffc56b',
  rosa: '#ff91b3',
  turquesa: '#63d3cf',
};

export const ACENTO = '#ffb547';

export const CATEGORIA: Record<CategoriaCita, { nombre: string; color: string }> = {
  personal: { nombre: 'Personal', color: COLOR.azul },
  trabajo: { nombre: 'Trabajo', color: COLOR.violeta },
  salud: { nombre: 'Salud', color: COLOR.verde },
  social: { nombre: 'Social', color: COLOR.rosa },
  finanzas: { nombre: 'Finanzas', color: COLOR.ambar },
};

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

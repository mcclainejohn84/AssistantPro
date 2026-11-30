/**
 * Colores e iconos que se pueden elegir en la app (hábitos, eventos del calendario, temas de noticias…).
 * Se guardan por nombre: los valores de color reales y los dibujos de los iconos los pone la app.
 */

/**
 * Paleta, ordenada por tono para que los selectores se vean como un círculo cromático.
 * Los seis primeros de la 0.3.8 (verde, azul, violeta, ámbar, rosa y turquesa) siguen siendo válidos.
 */
export const COLORES = [
  'rojo',
  'naranja',
  'ambar',
  'amarillo',
  'lima',
  'verde',
  'turquesa',
  'cielo',
  'azul',
  'indigo',
  'violeta',
  'purpura',
  'fucsia',
  'rosa',
  'arena',
  'gris',
] as const;
export type Color = (typeof COLORES)[number];

/** Nombre de cada color para leerlo en voz alta (lectores de pantalla) y en las ayudas. */
export const NOMBRE_COLOR: Record<Color, string> = {
  rojo: 'Rojo',
  naranja: 'Naranja',
  ambar: 'Ámbar',
  amarillo: 'Amarillo',
  lima: 'Lima',
  verde: 'Verde',
  turquesa: 'Turquesa',
  cielo: 'Cielo',
  azul: 'Azul',
  indigo: 'Índigo',
  violeta: 'Violeta',
  purpura: 'Púrpura',
  fucsia: 'Fucsia',
  rosa: 'Rosa',
  arena: 'Arena',
  gris: 'Gris',
};

/** Iconos por grupos, en el orden en que se enseñan en los selectores. */
export const GRUPOS_DE_ICONOS = [
  {
    nombre: 'Salud y deporte',
    iconos: ['dumbbell', 'footprints', 'bike', 'activity', 'heart-pulse', 'heart', 'pill', 'stethoscope', 'droplet', 'apple', 'salad', 'bed', 'moon'],
  },
  {
    nombre: 'Mente y estudio',
    iconos: ['brain', 'book', 'pen', 'graduation-cap', 'languages', 'lightbulb', 'target', 'trending-up', 'sparkles', 'list-checks'],
  },
  {
    nombre: 'Trabajo y dinero',
    iconos: ['briefcase', 'laptop', 'presentation', 'phone', 'mail', 'handshake', 'piggy-bank', 'wallet', 'receipt'],
  },
  {
    nombre: 'Casa y familia',
    iconos: ['house', 'users', 'baby', 'paw-print', 'sprout', 'shopping-cart', 'utensils', 'coffee', 'wrench', 'shirt'],
  },
  {
    nombre: 'Ocio y viajes',
    iconos: ['music', 'guitar', 'palette', 'camera', 'gamepad', 'film', 'party-popper', 'gift', 'cake', 'plane', 'car', 'mountain', 'waves', 'tent'],
  },
  {
    nombre: 'Otros',
    iconos: ['sun', 'star', 'clock', 'map-pin', 'smile', 'flame', 'trophy', 'bell', 'smartphone', 'cigarette-off', 'wine-off'],
  },
] as const;

export const ICONOS: readonly Icono[] = GRUPOS_DE_ICONOS.flatMap((grupo) => grupo.iconos);
export type Icono = (typeof GRUPOS_DE_ICONOS)[number]['iconos'][number];

import type { Prioridad } from './tareas';

/** Puntos de experiencia (XP) que da cada acción. */
export const PUNTOS = {
  tarea: { alta: 15, media: 10, baja: 5 } satisfies Record<Prioridad, number>,
  habito: 10,
  /** Extra cada vez que un hábito llega a una racha múltiplo de 7 días. */
  rachaSemanal: 25,
  cita: 5,
  nota: 2,
} as const;

export const TIPOS_PUNTOS = ['tarea', 'habito', 'racha', 'cita', 'nota'] as const;
export type TipoPuntos = (typeof TIPOS_PUNTOS)[number];

/** Nombre de cada nivel. A partir del último, se repite con un número. */
export const NOMBRES_NIVEL = [
  'Principiante',
  'Aprendiz',
  'Constante',
  'Organizado',
  'Disciplinado',
  'Imparable',
  'Maestro del tiempo',
  'Leyenda',
] as const;

/** XP total necesaria para llegar a un nivel: 0, 100, 300, 600, 1000, 1500… */
export function xpParaNivel(nivel: number): number {
  return 50 * nivel * (nivel - 1);
}

export function nivelDeXp(xp: number): number {
  let nivel = 1;
  while (xpParaNivel(nivel + 1) <= xp) nivel += 1;
  return nivel;
}

export function nombreNivel(nivel: number): string {
  const ultimo = NOMBRES_NIVEL.length;
  if (nivel <= ultimo) return NOMBRES_NIVEL[nivel - 1] ?? NOMBRES_NIVEL[0];
  return `${NOMBRES_NIVEL[ultimo - 1]} ${nivel - ultimo + 1}`;
}

/** Lo que se gana con una acción, para mostrarlo en la interfaz. */
export interface Recompensa {
  puntos: number;
  xpTotal: number;
  nivel: number;
  subeNivel: boolean;
  /** Mensaje corto, por ejemplo "Racha de 7 días". */
  motivo: string | null;
}

export interface Logro {
  id: string;
  nombre: string;
  descripcion: string;
  icono: string;
  conseguido: boolean;
  /** Progreso hacia el logro (0–1). */
  progreso: number;
  /** Texto del progreso, por ejemplo "7 de 10". */
  detalle: string;
}

export interface ActividadReciente {
  id: string;
  tipo: TipoPuntos;
  descripcion: string;
  puntos: number;
  creadoEn: string;
}

export interface Progreso {
  xpTotal: number;
  nivel: number;
  nombreNivel: string;
  /** XP conseguida dentro del nivel actual y la que falta para el siguiente. */
  xpEnNivel: number;
  xpNivelSiguiente: number;
  /** Días seguidos con al menos una acción. */
  rachaDias: number;
  /** XP de los últimos 14 días, del más antiguo al más reciente. */
  historial: { fecha: string; xp: number }[];
  logros: Logro[];
  actividad: ActividadReciente[];
  estadisticas: {
    tareasCompletadas: number;
    habitosCumplidos: number;
    eventosCreados: number;
    notasCreadas: number;
  };
}

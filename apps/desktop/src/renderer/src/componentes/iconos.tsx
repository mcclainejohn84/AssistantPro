import {
  Apple,
  BookOpen,
  Brain,
  CalendarCheck,
  Crown,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Moon,
  Music,
  NotebookPen,
  PenLine,
  Rocket,
  Sparkles,
  Sun,
  Sunrise,
  TrendingUp,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { IconoHabito } from '@asistente/shared';

export const ICONO_HABITO: Record<IconoHabito, LucideIcon> = {
  dumbbell: Dumbbell,
  book: BookOpen,
  brain: Brain,
  droplet: Droplet,
  'trending-up': TrendingUp,
  moon: Moon,
  apple: Apple,
  footprints: Footprints,
  pen: PenLine,
  music: Music,
  sun: Sun,
  heart: Heart,
};

const ICONO_LOGRO: Record<string, LucideIcon> = {
  footprints: Footprints,
  flame: Flame,
  sunrise: Sunrise,
  'calendar-check': CalendarCheck,
  sparkles: Sparkles,
  rocket: Rocket,
  zap: Zap,
  crown: Crown,
  'notebook-pen': NotebookPen,
};

export function iconoDeLogro(nombre: string): LucideIcon {
  return ICONO_LOGRO[nombre] ?? Sparkles;
}

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { COLORES, GRUPOS_DE_ICONOS, NOMBRE_COLOR, type Color, type Icono } from '@asistente/shared';
import { COLOR } from '@/lib/colores';
import { ICONO } from './iconos';
import { unir } from './ui';

/** Nombre de cada icono, para las ayudas al pasar el ratón y los lectores de pantalla. */
const NOMBRE_ICONO: Record<Icono, string> = {
  dumbbell: 'Pesas',
  footprints: 'Pasos',
  bike: 'Bici',
  activity: 'Actividad',
  'heart-pulse': 'Pulso',
  heart: 'Corazón',
  pill: 'Pastilla',
  stethoscope: 'Médico',
  droplet: 'Agua',
  apple: 'Fruta',
  salad: 'Ensalada',
  bed: 'Dormir',
  moon: 'Noche',
  brain: 'Mente',
  book: 'Libro',
  pen: 'Escribir',
  'graduation-cap': 'Estudios',
  languages: 'Idiomas',
  lightbulb: 'Idea',
  target: 'Objetivo',
  'trending-up': 'Progreso',
  sparkles: 'Brillo',
  'list-checks': 'Lista',
  briefcase: 'Trabajo',
  laptop: 'Ordenador',
  presentation: 'Presentación',
  phone: 'Teléfono',
  mail: 'Correo',
  handshake: 'Acuerdo',
  'piggy-bank': 'Hucha',
  wallet: 'Cartera',
  receipt: 'Recibo',
  house: 'Casa',
  users: 'Familia',
  baby: 'Bebé',
  'paw-print': 'Mascota',
  sprout: 'Plantas',
  'shopping-cart': 'Compra',
  utensils: 'Comida',
  coffee: 'Café',
  wrench: 'Arreglos',
  shirt: 'Ropa',
  music: 'Música',
  guitar: 'Guitarra',
  palette: 'Pintar',
  camera: 'Fotos',
  gamepad: 'Juegos',
  film: 'Cine',
  'party-popper': 'Fiesta',
  gift: 'Regalo',
  cake: 'Cumpleaños',
  plane: 'Avión',
  car: 'Coche',
  mountain: 'Montaña',
  waves: 'Mar',
  tent: 'Acampada',
  sun: 'Sol',
  star: 'Estrella',
  clock: 'Reloj',
  'map-pin': 'Lugar',
  smile: 'Sonrisa',
  flame: 'Racha',
  trophy: 'Trofeo',
  bell: 'Aviso',
  smartphone: 'Móvil',
  'cigarette-off': 'Sin tabaco',
  'wine-off': 'Sin alcohol',
};

/** Cómo se verá: el icono elegido sobre su color, junto al título del formulario. */
export function MuestraAspecto({ icono: Dibujo, color }: { icono: LucideIcon; color: string }) {
  return (
    <span
      aria-hidden
      className="grid size-14 shrink-0 place-items-center rounded-2xl border transition-colors duration-300"
      style={{ borderColor: `color-mix(in oklab, ${color} 45%, transparent)`, background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
    >
      <Dibujo className="size-6" />
    </span>
  );
}

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={titulo}>
      <p className="mb-1.5 text-[12.5px] font-medium text-tinta-2">{titulo}</p>
      {children}
    </div>
  );
}

/**
 * Elegir un color de la paleta. Con `automatico`, también se puede dejar el de la categoría (null).
 */
export function SelectorColor({
  valor,
  onCambiar,
  automatico,
}: {
  valor: Color | null;
  onCambiar: (color: Color | null) => void;
  automatico?: { color: Color; nombre: string };
}) {
  return (
    <Grupo titulo="Color">
      <div className="flex items-stretch gap-3" role="radiogroup" aria-label="Color">
        {automatico && (
          <button
            type="button"
            role="radio"
            aria-checked={valor === null}
            onClick={() => onCambiar(null)}
            title={`El color de la categoría ${automatico.nombre}`}
            className={unir(
              'flex w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border text-[11px] leading-tight transition',
              valor === null ? 'text-tinta' : 'border-borde border-dashed text-tinta-3 hover:text-tinta',
            )}
            style={valor === null ? { borderColor: COLOR[automatico.color], background: `color-mix(in oklab, ${COLOR[automatico.color]} 12%, transparent)` } : undefined}
          >
            <span className="size-3.5 rounded-full" style={{ background: COLOR[automatico.color] }} />
            Según la categoría
          </button>
        )}
        <div className="grid w-fit grid-cols-8 gap-2 py-1">
          {COLORES.map((color) => (
            <button
              type="button"
              role="radio"
              aria-checked={valor === color}
              key={color}
              onClick={() => onCambiar(color)}
              title={NOMBRE_COLOR[color]}
              aria-label={NOMBRE_COLOR[color]}
              className="size-7 rounded-full transition hover:scale-110"
              style={{
                background: COLOR[color],
                boxShadow: valor === color ? `0 0 0 2.5px var(--color-panel), 0 0 0 4.5px ${COLOR[color]}` : undefined,
              }}
            />
          ))}
        </div>
      </div>
    </Grupo>
  );
}

/**
 * Elegir un icono, por grupos y con desplazamiento. Con `automatico`, también se puede dejar el de la
 * categoría (null). El icono elegido se pinta con `color`.
 */
export function SelectorIcono({
  valor,
  onCambiar,
  color,
  automatico,
}: {
  valor: Icono | null;
  onCambiar: (icono: Icono | null) => void;
  color: string;
  automatico?: { icono: Icono; nombre: string };
}) {
  const caja = useRef<HTMLDivElement>(null);

  // Al abrir, que se vea el icono elegido aunque esté en un grupo de abajo.
  useLayoutEffect(() => {
    const elegido = caja.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (caja.current && elegido) caja.current.scrollTop = Math.max(0, elegido.offsetTop - 44);
    // Solo al montar: después lo mueve quien lo usa.
  }, []);

  const estilo = (activo: boolean) =>
    activo ? { borderColor: color, background: `color-mix(in oklab, ${color} 16%, transparent)`, color } : undefined;

  const IconoAutomatico = automatico ? ICONO[automatico.icono] : null;

  return (
    <Grupo titulo="Icono">
      <div ref={caja} role="radiogroup" aria-label="Icono" className="relative max-h-[216px] overflow-y-auto rounded-xl border border-borde bg-fondo px-3 pb-3">
        {automatico && IconoAutomatico && (
          <button
            type="button"
            role="radio"
            aria-checked={valor === null}
            onClick={() => onCambiar(null)}
            className={unir(
              'mt-3 flex h-9 items-center gap-2 rounded-lg border px-3 text-[12.5px] transition',
              valor === null ? 'text-tinta' : 'border-borde border-dashed text-tinta-3 hover:text-tinta',
            )}
            style={estilo(valor === null)}
          >
            <IconoAutomatico className="size-4" />
            Según la categoría ({automatico.nombre})
          </button>
        )}
        {GRUPOS_DE_ICONOS.map((grupo) => (
          <div key={grupo.nombre}>
            <p className="sticky top-0 z-10 -mx-3 bg-fondo/95 px-3 pt-3 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] text-tinta-3 uppercase backdrop-blur">
              {grupo.nombre}
            </p>
            <div className="grid grid-cols-10 gap-1.5">
              {grupo.iconos.map((icono) => {
                const Dibujo = ICONO[icono];
                const activo = valor === icono;
                return (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    key={icono}
                    onClick={() => onCambiar(icono)}
                    title={NOMBRE_ICONO[icono]}
                    aria-label={NOMBRE_ICONO[icono]}
                    className={unir(
                      'grid h-9 place-items-center rounded-lg border transition',
                      activo ? 'text-tinta' : 'border-transparent text-tinta-3 hover:border-borde hover:bg-hover hover:text-tinta',
                    )}
                    style={estilo(activo)}
                  >
                    <Dibujo className="size-[18px]" />
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </Grupo>
  );
}

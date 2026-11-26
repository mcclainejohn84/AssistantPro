import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';

const unir = (...clases: (string | false | null | undefined)[]) => clases.filter(Boolean).join(' ');
export { unir };

type Variante = 'primario' | 'secundario' | 'fantasma' | 'peligro';

export function Boton({
  variante = 'secundario',
  tamano = 'normal',
  className,
  children,
  ...resto
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante; tamano?: 'normal' | 'pequeno' }) {
  const estilos: Record<Variante, string> = {
    primario: 'bg-acento text-fondo font-semibold hover:brightness-110 shadow-[0_8px_24px_-10px_rgba(255,181,71,0.6)]',
    secundario: 'bg-elevado text-tinta border border-borde hover:bg-hover',
    fantasma: 'text-tinta-2 hover:bg-hover hover:text-tinta',
    peligro: 'bg-peligro/12 text-peligro border border-peligro/25 hover:bg-peligro/20',
  };
  return (
    <button
      className={unir(
        'no-arrastrable inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50',
        tamano === 'pequeno' ? 'h-8 px-3 text-[13px]' : 'h-10 px-4 text-sm',
        estilos[variante],
        className,
      )}
      {...resto}
    >
      {children}
    </button>
  );
}

export function Tarjeta({
  titulo,
  icono,
  accion,
  children,
  className,
  cuerpoClassName,
  retraso = 0,
}: {
  titulo?: ReactNode;
  icono?: ReactNode;
  accion?: ReactNode;
  children: ReactNode;
  className?: string;
  cuerpoClassName?: string;
  /** Retraso de la animación de entrada (ms), para que las tarjetas aparezcan escalonadas. */
  retraso?: number;
}) {
  return (
    <section className={unir('tarjeta flex animate-aparecer flex-col', className)} style={{ animationDelay: `${retraso}ms` }}>
      {(titulo || accion) && (
        <header className="flex items-center justify-between gap-3 px-6 pt-5 pb-3">
          <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-tinta">
            {icono && <span className="text-tinta-3">{icono}</span>}
            {titulo}
          </h2>
          {accion}
        </header>
      )}
      <div className={unir('min-h-0 flex-1', cuerpoClassName ?? 'px-6 pb-6')}>{children}</div>
    </section>
  );
}

export function Pildora({
  children,
  color,
  className,
  title,
}: {
  children: ReactNode;
  color?: string;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={unir('inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-medium whitespace-nowrap', className)}
      style={color ? { color, background: `color-mix(in oklab, ${color} 14%, transparent)` } : undefined}
    >
      {children}
    </span>
  );
}

/** Casilla redonda para marcar tareas y hábitos, con animación al marcar. */
export function Casilla({
  marcada,
  onCambiar,
  color = '#ffb547',
  tamano = 22,
  etiqueta,
}: {
  marcada: boolean;
  onCambiar: (marcada: boolean) => void;
  color?: string;
  tamano?: number;
  etiqueta: string;
}) {
  return (
    <button
      role="checkbox"
      aria-checked={marcada}
      aria-label={etiqueta}
      onClick={(evento) => {
        evento.stopPropagation();
        onCambiar(!marcada);
      }}
      className="no-arrastrable group grid shrink-0 place-items-center rounded-full border-2 transition-all duration-200"
      style={{
        width: tamano,
        height: tamano,
        borderColor: marcada ? color : '#4a453e',
        background: marcada ? color : 'transparent',
      }}
    >
      {marcada ? (
        <Check className="text-fondo" strokeWidth={3.2} style={{ width: tamano * 0.6, height: tamano * 0.6, animation: 'marcar 0.3s ease-out' }} />
      ) : (
        <Check
          className="opacity-0 transition group-hover:opacity-60"
          strokeWidth={3}
          style={{ width: tamano * 0.55, height: tamano * 0.55, color }}
        />
      )}
    </button>
  );
}

export function Modal({
  abierto,
  onCerrar,
  titulo,
  children,
  ancho = 520,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: ReactNode;
  children: ReactNode;
  ancho?: number;
}) {
  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (evento: KeyboardEvent) => evento.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [abierto, onCerrar]);

  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/55 p-6 backdrop-blur-[3px]" onMouseDown={onCerrar}>
      <div
        className="tarjeta max-h-[88vh] w-full animate-aparecer overflow-y-auto shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]"
        style={{ maxWidth: ancho }}
        onMouseDown={(evento) => evento.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex items-center justify-between px-7 pt-6 pb-2">
          <h2 className="titulo-display text-[26px]">{titulo}</h2>
          <button onClick={onCerrar} className="rounded-lg p-1.5 text-tinta-3 hover:bg-hover hover:text-tinta" aria-label="Cerrar">
            <X className="size-5" />
          </button>
        </header>
        <div className="px-7 pt-3 pb-7">{children}</div>
      </div>
    </div>
  );
}

export function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[12.5px] font-medium text-tinta-2">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1.5 block text-xs text-tinta-3">{ayuda}</span>}
    </label>
  );
}

export function Segmentado<T extends string>({
  opciones,
  valor,
  onCambiar,
}: {
  opciones: { valor: T; texto: ReactNode }[];
  valor: T;
  onCambiar: (valor: T) => void;
}) {
  return (
    <div className="no-arrastrable inline-flex rounded-xl border border-borde bg-fondo p-1">
      {opciones.map((opcion) => (
        <button
          key={opcion.valor}
          onClick={() => onCambiar(opcion.valor)}
          className={unir(
            'h-8 rounded-lg px-3.5 text-[13px] font-medium transition',
            valor === opcion.valor ? 'bg-elevado text-tinta shadow-sm' : 'text-tinta-3 hover:text-tinta',
          )}
        >
          {opcion.texto}
        </button>
      ))}
    </div>
  );
}

export function Vacio({ icono, titulo, texto, accion }: { icono: ReactNode; titulo: string; texto?: string; accion?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-elevado text-tinta-3">{icono}</div>
      <p className="font-medium text-tinta">{titulo}</p>
      {texto && <p className="mt-1 max-w-[300px] text-[13px] text-tinta-3">{texto}</p>}
      {accion && <div className="mt-5">{accion}</div>}
    </div>
  );
}

/** Bloques grises mientras se cargan los datos. */
export function Cargando({ filas = 3, alto = 44 }: { filas?: number; alto?: number }) {
  return (
    <div className="flex flex-col gap-2.5">
      {Array.from({ length: filas }, (_, i) => (
        <div
          key={i}
          className="rounded-xl"
          style={{
            height: alto,
            background: 'linear-gradient(90deg, #1f1d1a 25%, #282521 50%, #1f1d1a 75%)',
            backgroundSize: '200% 100%',
            animation: 'brillo 1.6s linear infinite',
          }}
        />
      ))}
    </div>
  );
}

/** Barra de progreso fina. */
export function Barra({ valor, color = '#ffb547', alto = 6 }: { valor: number; color?: string; alto?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-elevado" style={{ height: alto }}>
      <div
        className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${Math.max(0, Math.min(1, valor)) * 100}%`, background: color }}
      />
    </div>
  );
}

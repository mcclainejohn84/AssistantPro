import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, Crown, Sparkles, X } from 'lucide-react';
import { nombreNivel, type Recompensa } from '@asistente/shared';
import { ACENTO } from './colores';
import { numero } from './formato';

type TipoAviso = 'puntos' | 'exito' | 'error' | 'info';

interface Aviso {
  id: number;
  tipo: TipoAviso;
  texto: string;
  detalle?: string;
  puntos?: number;
}

interface ContextoAvisos {
  /** Muestra los puntos ganados y, si se sube de nivel, la celebración. */
  celebrar: (recompensa: Recompensa | null | undefined, texto?: string) => void;
  avisar: (texto: string, tipo?: Exclude<TipoAviso, 'puntos'>, detalle?: string) => void;
}

const Contexto = createContext<ContextoAvisos | null>(null);

export function useAvisos(): ContextoAvisos {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useAvisos debe usarse dentro de ProveedorAvisos');
  return valor;
}

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [nivelNuevo, setNivelNuevo] = useState<number | null>(null);
  const siguienteId = useRef(1);

  const quitar = useCallback((id: number) => setAvisos((actuales) => actuales.filter((aviso) => aviso.id !== id)), []);

  const mostrar = useCallback(
    (aviso: Omit<Aviso, 'id'>) => {
      const id = siguienteId.current++;
      setAvisos((actuales) => [...actuales.slice(-3), { ...aviso, id }]);
      window.setTimeout(() => quitar(id), aviso.tipo === 'error' ? 5000 : 3400);
    },
    [quitar],
  );

  const valor = useMemo<ContextoAvisos>(
    () => ({
      celebrar: (recompensa, texto) => {
        if (!recompensa || recompensa.puntos <= 0) {
          if (texto) mostrar({ tipo: 'exito', texto });
          return;
        }
        mostrar({
          tipo: 'puntos',
          puntos: recompensa.puntos,
          texto: recompensa.motivo ?? texto ?? '¡Bien hecho!',
          detalle: `${numero(recompensa.xpTotal)} XP en total`,
        });
        if (recompensa.subeNivel) window.setTimeout(() => setNivelNuevo(recompensa.nivel), 350);
      },
      avisar: (texto, tipo = 'info', detalle) => mostrar({ tipo, texto, detalle }),
    }),
    [mostrar],
  );

  return (
    <Contexto.Provider value={valor}>
      {children}
      <div className="pointer-events-none fixed right-6 bottom-6 z-50 flex flex-col items-end gap-2.5">
        {avisos.map((aviso) => (
          <TarjetaAviso key={aviso.id} aviso={aviso} onCerrar={() => quitar(aviso.id)} />
        ))}
      </div>
      {nivelNuevo !== null && <CelebracionNivel nivel={nivelNuevo} onCerrar={() => setNivelNuevo(null)} />}
    </Contexto.Provider>
  );
}

function TarjetaAviso({ aviso, onCerrar }: { aviso: Aviso; onCerrar: () => void }) {
  const icono =
    aviso.tipo === 'error' ? (
      <CircleAlert className="size-5 text-peligro" />
    ) : aviso.tipo === 'exito' ? (
      <CircleCheck className="size-5 text-verde" />
    ) : (
      <Sparkles className="size-5 text-acento" />
    );

  return (
    <div
      className="pointer-events-auto flex min-w-[300px] max-w-[420px] animate-aparecer items-center gap-3 rounded-2xl border border-borde bg-elevado/95 py-3 pr-3 pl-4 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)] backdrop-blur"
      role="status"
    >
      {aviso.tipo === 'puntos' ? (
        <div
          className="cifra grid h-11 min-w-11 place-items-center rounded-xl px-2 text-[15px] font-semibold text-fondo"
          style={{ background: `linear-gradient(135deg, ${ACENTO}, #ff8a3d)` }}
        >
          +{aviso.puntos}
        </div>
      ) : (
        icono
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium text-tinta">{aviso.texto}</p>
        {aviso.detalle && <p className="mt-0.5 truncate text-xs text-tinta-3">{aviso.detalle}</p>}
      </div>
      <button onClick={onCerrar} className="rounded-lg p-1 text-tinta-3 hover:bg-hover hover:text-tinta" aria-label="Cerrar">
        <X className="size-4" />
      </button>
    </div>
  );
}

/** Confeti con piezas en posiciones calculadas (sin aleatoriedad para que siempre luzca igual). */
const PIEZAS = Array.from({ length: 36 }, (_, i) => {
  const angulo = (i / 36) * Math.PI * 2;
  const distancia = 170 + ((i * 37) % 90);
  return {
    dx: `${Math.cos(angulo) * distancia}px`,
    dy: `${Math.sin(angulo) * distancia - 40}px`,
    giro: `${(i * 53) % 360}deg`,
    color: ['#ffb547', '#ff8a3d', '#7fd6a1', '#7fb2ff', '#b9a1ff', '#ff91b3'][i % 6],
    retraso: `${(i % 6) * 25}ms`,
  };
});

function CelebracionNivel({ nivel, onCerrar }: { nivel: number; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 backdrop-blur-sm" onClick={onCerrar}>
      <div className="relative animate-aparecer" onClick={(evento) => evento.stopPropagation()}>
        {PIEZAS.map((pieza, i) => (
          <span
            key={i}
            className="absolute top-1/2 left-1/2 h-2.5 w-1.5 rounded-sm"
            style={{
              background: pieza.color,
              animation: `chispa 1.4s cubic-bezier(0.1, 0.7, 0.3, 1) ${pieza.retraso} both`,
              ['--dx' as string]: pieza.dx,
              ['--dy' as string]: pieza.dy,
              ['--giro' as string]: pieza.giro,
            }}
          />
        ))}
        <div className="tarjeta relative w-[420px] overflow-hidden px-10 pt-12 pb-9 text-center">
          <div
            className="pointer-events-none absolute -top-24 left-1/2 size-72 -translate-x-1/2 rounded-full opacity-40 blur-3xl"
            style={{ background: ACENTO }}
          />
          <div
            className="relative mx-auto grid size-24 animate-latido place-items-center rounded-full"
            style={{ background: `conic-gradient(from 200deg, ${ACENTO}, #ff8a3d, ${ACENTO})` }}
          >
            <div className="grid size-[86px] place-items-center rounded-full bg-panel">
              <Crown className="size-9 text-acento" />
            </div>
          </div>
          <p className="relative mt-6 text-xs font-medium tracking-[0.2em] text-acento uppercase">¡Subes de nivel!</p>
          <h2 className="titulo-display relative mt-2 text-[44px] leading-none">Nivel {nivel}</h2>
          <p className="relative mt-3 text-tinta-2">
            Ahora eres <span className="font-medium text-tinta">{nombreNivel(nivel)}</span>. Sigue así.
          </p>
          <button
            onClick={onCerrar}
            className="relative mt-8 rounded-xl bg-acento px-6 py-2.5 font-medium text-fondo transition hover:brightness-110"
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  );
}

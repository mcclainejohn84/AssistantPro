import type { ReactNode } from 'react';
import { Command, Flame, Sparkles, Zap } from 'lucide-react';
import { useProgreso } from '@/lib/consultas';
import { numero, plural } from '@/lib/formato';

/** Cabecera de cada sección: título, acciones y acceso a la captura rápida. */
export function Cabecera({
  titulo,
  subtitulo,
  acciones,
  onCapturar,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  acciones?: ReactNode;
  onCapturar: () => void;
}) {
  const { data: progreso } = useProgreso();
  return (
    <header className="arrastrable flex items-end justify-between gap-6 px-10 pt-9 pb-7">
      <div className="min-w-0">
        <h1 className="titulo-display text-[38px] leading-[1.05] font-medium">{titulo}</h1>
        {subtitulo && <p className="mt-2 text-[14px] text-tinta-2">{subtitulo}</p>}
      </div>
      <div className="no-arrastrable flex shrink-0 items-center gap-3">
        {acciones}
        <button
          onClick={onCapturar}
          className="group flex h-10 w-[300px] items-center gap-2.5 rounded-xl border border-borde bg-panel px-3.5 text-left text-[13.5px] text-tinta-3 transition hover:border-acento/40 hover:text-tinta-2"
        >
          <Sparkles className="size-4 text-acento" />
          <span className="flex-1">Captura rápida…</span>
          <kbd className="flex items-center gap-0.5 rounded-md border border-borde bg-elevado px-1.5 py-0.5 text-[11px] text-tinta-3">
            <Command className="size-3" />K
          </kbd>
        </button>
        {progreso && (
          <>
            <span
              className="flex h-10 items-center gap-2 rounded-xl border border-borde bg-panel px-3 text-[13px]"
              title={`Racha: ${plural(progreso.rachaDias, 'día')} seguidos con actividad`}
            >
              <Flame className="size-4 text-acento-2" fill="currentColor" />
              <span className="cifra font-semibold">{progreso.rachaDias}</span>
            </span>
            <span
              className="flex h-10 items-center gap-2 rounded-xl border border-borde bg-panel px-3 text-[13px]"
              title={`Nivel ${progreso.nivel} · ${progreso.nombreNivel}`}
            >
              <Zap className="size-4 text-acento" fill="currentColor" />
              <span className="cifra font-semibold">{numero(progreso.xpTotal)}</span>
              <span className="text-tinta-3">XP</span>
            </span>
          </>
        )}
      </div>
    </header>
  );
}

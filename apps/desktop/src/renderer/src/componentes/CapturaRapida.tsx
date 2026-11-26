import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, CornerDownLeft, Flame, ListChecks, NotebookPen, Sparkles, type LucideIcon } from 'lucide-react';
import { interpretarCaptura, type Interpretacion } from '@asistente/shared';
import { mensajeDeError } from '@/lib/api';
import { CATEGORIA, COLOR } from '@/lib/colores';
import { useCapturar } from '@/lib/consultas';
import { useAvisos } from '@/lib/recompensas';
import { unir } from './ui';

const TIPOS: Record<Interpretacion['tipo'], { nombre: string; creado: string; icono: LucideIcon; color: string }> = {
  tarea: { nombre: 'Tarea', creado: 'Tarea creada', icono: ListChecks, color: COLOR.azul },
  cita: { nombre: 'Evento', creado: 'Evento añadido', icono: CalendarDays, color: COLOR.rosa },
  habito: { nombre: 'Hábito', creado: 'Hábito creado', icono: Flame, color: COLOR.verde },
  nota: { nombre: 'Nota', creado: 'Nota guardada', icono: NotebookPen, color: COLOR.ambar },
};

const EJEMPLOS = [
  'Dentista el martes a las 17:30',
  'Recuérdame pagar el seguro el día 1',
  'Meditar 10 minutos de lunes a viernes',
  'Idea: regalar a Laura un curso de cerámica',
  'Llamar al gestor el viernes, urgente',
];

function tituloDe(interpretacion: Interpretacion): string {
  switch (interpretacion.tipo) {
    case 'tarea':
    case 'cita':
      return interpretacion.titulo;
    case 'habito':
      return interpretacion.nombre;
    case 'nota':
      return interpretacion.texto;
  }
}

/**
 * Captura rápida (⌘K): escribes con naturalidad y, mientras escribes, se ve lo que el
 * asistente ha entendido. Al pulsar Intro se crea la tarea, el evento, el hábito o la nota.
 */
export function CapturaRapida({
  abierta,
  onCerrar,
  textoInicial = '',
}: {
  abierta: boolean;
  onCerrar: () => void;
  textoInicial?: string;
}) {
  const [texto, setTexto] = useState('');
  const entrada = useRef<HTMLInputElement>(null);
  const capturar = useCapturar();
  const { celebrar } = useAvisos();

  useEffect(() => {
    if (abierta) {
      setTexto(textoInicial);
      window.setTimeout(() => entrada.current?.focus(), 30);
    }
  }, [abierta, textoInicial]);

  const interpretacion = useMemo(() => (texto.trim() ? interpretarCaptura(texto) : null), [texto]);

  if (!abierta) return null;

  const enviar = async () => {
    if (!texto.trim() || capturar.isPending) return;
    try {
      const resultado = await capturar.mutateAsync(texto.trim());
      const tipo = TIPOS[resultado.interpretacion.tipo];
      celebrar(resultado.recompensa, `${tipo.creado}: ${tituloDe(resultado.interpretacion)}`);
      onCerrar();
    } catch (error) {
      // El aviso de error ya lo muestra la consulta.
      console.error(mensajeDeError(error));
    }
  };

  const tipo = interpretacion ? TIPOS[interpretacion.tipo] : null;

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black/55 pt-[16vh] backdrop-blur-[3px]" onMouseDown={onCerrar}>
      <div
        className="tarjeta h-fit w-[720px] animate-aparecer overflow-hidden shadow-[0_40px_120px_-30px_rgba(0,0,0,0.95)]"
        onMouseDown={(evento) => evento.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-linea px-6">
          <Sparkles className="size-5 shrink-0 text-acento" />
          <input
            ref={entrada}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter') void enviar();
              if (evento.key === 'Escape') onCerrar();
            }}
            placeholder="Escribe lo que sea: «Dentista el martes a las 17:30»"
            className="h-[68px] flex-1 bg-transparent text-[19px] outline-none placeholder:text-tinta-3"
          />
          <kbd className="rounded-md border border-borde px-1.5 py-0.5 text-[11px] text-tinta-3">Esc</kbd>
        </div>

        {interpretacion && tipo ? (
          <div className="flex items-center gap-4 px-6 py-5">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${tipo.color} 15%, transparent)`, color: tipo.color }}>
              <tipo.icono className="size-[22px]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11.5px] font-semibold tracking-[0.14em] uppercase" style={{ color: tipo.color }}>
                {tipo.nombre}
                {interpretacion.tipo === 'cita' && (
                  <span className="ml-2 font-medium tracking-normal normal-case text-tinta-3">· {CATEGORIA[interpretacion.categoria].nombre}</span>
                )}
              </p>
              <p className="mt-1 truncate text-[17px] font-medium">{tituloDe(interpretacion) || '…'}</p>
              <p className="mt-0.5 text-[13px] text-tinta-2">{interpretacion.explicacion}</p>
            </div>
            <button
              onClick={() => void enviar()}
              disabled={capturar.isPending}
              className="flex h-10 items-center gap-2 rounded-xl bg-acento px-4 font-semibold text-fondo transition hover:brightness-110 disabled:opacity-60"
            >
              {capturar.isPending ? 'Guardando…' : 'Crear'}
              <CornerDownLeft className="size-4" />
            </button>
          </div>
        ) : (
          <div className="px-6 py-5">
            <p className="mb-3 text-[12px] font-medium tracking-wide text-tinta-3 uppercase">Prueba con</p>
            <div className="flex flex-wrap gap-2">
              {EJEMPLOS.map((ejemplo) => (
                <button
                  key={ejemplo}
                  onClick={() => {
                    setTexto(ejemplo);
                    entrada.current?.focus();
                  }}
                  className="rounded-xl border border-borde bg-fondo px-3 py-2 text-[13px] text-tinta-2 transition hover:border-acento/40 hover:text-tinta"
                >
                  {ejemplo}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-linea bg-fondo/60 px-6 py-3 text-[12px] text-tinta-3">
          <span>El asistente decide si es una tarea, un evento, un hábito o una nota.</span>
          <span className={unir('flex items-center gap-3', !interpretacion && 'opacity-60')}>
            {Object.values(TIPOS).map((valor) => (
              <span key={valor.nombre} className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full" style={{ background: valor.color }} />
                {valor.nombre}
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

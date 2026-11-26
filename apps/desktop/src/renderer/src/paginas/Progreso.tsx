import { CalendarDays, Check, Flame, Gift, ListChecks, Lock, NotebookPen, Share2, Swords, Trophy, Zap } from 'lucide-react';
import { PUNTOS, type TipoPuntos } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Anillo, GraficoXp } from '@/componentes/graficos';
import { iconoDeLogro } from '@/componentes/iconos';
import { Barra, Cargando, Tarjeta, unir } from '@/componentes/ui';
import { ACENTO, COLOR } from '@/lib/colores';
import { useProgreso } from '@/lib/consultas';
import { conMayuscula, haceTiempo, numero } from '@/lib/formato';

const ICONO_TIPO: Record<TipoPuntos, typeof Zap> = {
  tarea: ListChecks,
  habito: Flame,
  racha: Flame,
  cita: CalendarDays,
  nota: NotebookPen,
};

export function Progreso({ onCapturar }: PropsPagina) {
  const { data: progreso } = useProgreso();

  if (!progreso) {
    return (
      <>
        <Cabecera titulo="Progreso" onCapturar={onCapturar} />
        <div className="px-10">
          <Cargando filas={4} alto={140} />
        </div>
      </>
    );
  }

  const conseguidos = progreso.logros.filter((logro) => logro.conseguido).length;
  const avance = progreso.xpEnNivel / progreso.xpNivelSiguiente;
  const estadisticas = [
    { nombre: 'Tareas completadas', valor: progreso.estadisticas.tareasCompletadas, icono: ListChecks, color: COLOR.azul },
    { nombre: 'Hábitos cumplidos', valor: progreso.estadisticas.habitosCumplidos, icono: Flame, color: COLOR.verde },
    { nombre: 'Eventos en agenda', valor: progreso.estadisticas.eventosCreados, icono: CalendarDays, color: COLOR.rosa },
    { nombre: 'Notas guardadas', valor: progreso.estadisticas.notasCreadas, icono: NotebookPen, color: COLOR.ambar },
  ];

  return (
    <>
      <Cabecera titulo="Progreso" subtitulo="Cada cosa que haces suma. Así va tu constancia." onCapturar={onCapturar} />
      <div className="grid grid-cols-12 gap-5 px-10">
        <section className="tarjeta relative col-span-5 flex animate-aparecer items-center gap-8 overflow-hidden p-9">
          <div className="pointer-events-none absolute -top-32 -left-24 size-96 rounded-full opacity-[0.16] blur-3xl" style={{ background: ACENTO }} />
          <Anillo valor={avance} tamano={176} grosor={13}>
            <div className="text-center">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-tinta-3 uppercase">Nivel</p>
              <p className="cifra text-[56px] leading-none font-semibold">{progreso.nivel}</p>
            </div>
          </Anillo>
          <div className="relative min-w-0 flex-1">
            <p className="titulo-display text-[34px] leading-tight">{progreso.nombreNivel}</p>
            <p className="cifra mt-2 text-[13.5px] text-tinta-2">
              {numero(progreso.xpEnNivel)} / {numero(progreso.xpNivelSiguiente)} XP
            </p>
            <div className="mt-3">
              <Barra valor={avance} alto={8} />
            </div>
            <p className="mt-3 text-[13px] text-tinta-3">
              Te faltan <span className="cifra font-semibold text-acento">{numero(progreso.xpNivelSiguiente - progreso.xpEnNivel)} XP</span> para el nivel{' '}
              {progreso.nivel + 1}.
            </p>
            <div className="mt-5 flex gap-3">
              <span className="flex items-center gap-2 rounded-xl border border-linea bg-fondo/50 px-3 py-2 text-[13px]">
                <Zap className="size-4 text-acento" fill="currentColor" />
                <span className="cifra font-semibold">{numero(progreso.xpTotal)}</span> XP
              </span>
              <span className="flex items-center gap-2 rounded-xl border border-linea bg-fondo/50 px-3 py-2 text-[13px]">
                <Flame className="size-4 text-acento-2" fill="currentColor" />
                <span className="cifra font-semibold">{progreso.rachaDias}</span> días de racha
              </span>
            </div>
          </div>
        </section>

        <div className="col-span-7 grid grid-cols-2 gap-5">
          {estadisticas.map((estadistica, i) => (
            <section key={estadistica.nombre} className="tarjeta flex animate-aparecer items-center gap-5 px-7 py-6" style={{ animationDelay: `${40 + i * 40}ms` }}>
              <span className="grid size-12 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${estadistica.color} 15%, transparent)`, color: estadistica.color }}>
                <estadistica.icono className="size-[22px]" />
              </span>
              <div>
                <p className="cifra text-[34px] leading-none font-semibold">{numero(estadistica.valor)}</p>
                <p className="mt-1.5 text-[13px] text-tinta-3">{estadistica.nombre}</p>
              </div>
            </section>
          ))}
        </div>

        <Tarjeta className="col-span-8" titulo="Logros" icono={<Trophy className="size-4" />} retraso={160} accion={<span className="cifra text-[12.5px] text-tinta-3">{conseguidos} de {progreso.logros.length}</span>}>
          <div className="grid grid-cols-3 gap-3">
            {progreso.logros.map((logro) => {
              const Icono = iconoDeLogro(logro.icono);
              return (
                <div
                  key={logro.id}
                  className={unir('relative rounded-2xl border p-5 transition', logro.conseguido ? 'border-acento/30' : 'border-linea bg-fondo/40')}
                  style={logro.conseguido ? { background: 'linear-gradient(160deg, rgba(255,181,71,0.12), rgba(255,138,61,0.03))' } : undefined}
                >
                  <div className="flex items-start justify-between">
                    <span
                      className={unir('grid size-11 place-items-center rounded-2xl', logro.conseguido ? 'text-fondo' : 'bg-elevado text-tinta-3')}
                      style={logro.conseguido ? { background: `linear-gradient(135deg, ${ACENTO}, #ff8a3d)` } : undefined}
                    >
                      <Icono className="size-5" />
                    </span>
                    {logro.conseguido ? (
                      <span className="flex items-center gap-1 rounded-full bg-acento/15 px-2 py-0.5 text-[11px] font-semibold text-acento">
                        <Check className="size-3" strokeWidth={3} /> Conseguido
                      </span>
                    ) : (
                      <Lock className="size-4 text-tinta-3" />
                    )}
                  </div>
                  <p className={unir('mt-4 text-[15px] font-semibold', !logro.conseguido && 'text-tinta-2')}>{logro.nombre}</p>
                  <p className="mt-1 text-[12.5px] leading-snug text-tinta-3">{logro.descripcion}</p>
                  {!logro.conseguido && (
                    <div className="mt-4 flex items-center gap-2.5">
                      <Barra valor={logro.progreso} alto={5} color="#6b5f4e" />
                      <span className="cifra shrink-0 text-[11px] text-tinta-3">{logro.detalle}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Tarjeta>

        <div className="col-span-4 flex flex-col gap-5">
          <Tarjeta titulo="Últimos 14 días" icono={<Zap className="size-4" />} retraso={200}>
            <GraficoXp datos={progreso.historial} alto={170} />
          </Tarjeta>
          <Tarjeta titulo="Actividad reciente" icono={<Flame className="size-4" />} retraso={240}>
            <ul className="flex flex-col gap-3">
              {progreso.actividad.slice(0, 7).map((actividad) => {
                const Icono = ICONO_TIPO[actividad.tipo];
                return (
                  <li key={actividad.id} className="flex items-center gap-3 text-[13px]">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-elevado text-tinta-3">
                      <Icono className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-tinta-2">{actividad.descripcion}</p>
                      <p className="text-[11.5px] text-tinta-3">{conMayuscula(haceTiempo(actividad.creadoEn))}</p>
                    </div>
                    <span className="cifra font-semibold text-acento">+{actividad.puntos}</span>
                  </li>
                );
              })}
            </ul>
          </Tarjeta>
        </div>

        <Tarjeta className="col-span-5" titulo="Cómo se ganan puntos" icono={<Zap className="size-4" />} retraso={280}>
          <ul className="grid grid-cols-2 gap-3 text-[13px]">
            {[
              ['Completar una tarea de prioridad alta', PUNTOS.tarea.alta],
              ['Completar una tarea normal', PUNTOS.tarea.media],
              ['Cumplir un hábito', PUNTOS.habito],
              ['Cada 7 días de racha en un hábito', PUNTOS.rachaSemanal],
              ['Añadir un evento', PUNTOS.cita],
              ['Guardar una nota', PUNTOS.nota],
            ].map(([texto, puntos]) => (
              <li key={texto} className="flex items-center gap-3 rounded-xl border border-linea bg-fondo/40 px-4 py-3">
                <span className="cifra w-9 shrink-0 font-semibold text-acento">+{puntos}</span>
                <span className="text-tinta-2">{texto}</span>
              </li>
            ))}
          </ul>
        </Tarjeta>

        <Tarjeta className="col-span-7" titulo="Muy pronto" icono={<Gift className="size-4" />} retraso={320}>
          <div className="grid grid-cols-3 gap-3">
            {[
              { icono: Swords, titulo: 'Retos semanales', texto: '«Esta semana: 5 días de ejercicio». Retos que cambian cada lunes, con puntos extra.' },
              { icono: Gift, titulo: 'Recompensas propias', texto: 'Canjea tus puntos por caprichos que tú decides: una cena fuera, un libro…' },
              { icono: Share2, titulo: 'Compartir logros', texto: 'Comparte tus rachas con amigos o familia y motivaos juntos.' },
            ].map((idea) => (
              <div key={idea.titulo} className="rounded-2xl border border-dashed border-borde p-5">
                <idea.icono className="size-5 text-acento" />
                <p className="mt-3 text-[14px] font-semibold">{idea.titulo}</p>
                <p className="mt-1 text-[12.5px] leading-snug text-tinta-3">{idea.texto}</p>
              </div>
            ))}
          </div>
        </Tarjeta>
      </div>
    </>
  );
}

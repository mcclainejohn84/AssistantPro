import { useState } from 'react';
import { ArrowRight, Bell, CalendarDays, Flame, ListChecks, MapPin, Newspaper, Plus, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { describirRecordatorio, fechaLocal, sumarDias, type Cita, type HabitoConEstadisticas, type Noticia, type Tarea } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Anillo, GraficoXp } from '@/componentes/graficos';
import { festivosPorDia, LineaFestivo } from '@/componentes/festivos';
import { ICONO_HABITO, iconoDeLogro, iconoEvento } from '@/componentes/iconos';
import { Barra, Cargando, Casilla, Pildora, Tarjeta, unir, Vacio } from '@/componentes/ui';
import { abrirEnlace } from '@/lib/api';
import { ACENTO, COLOR, colorDeLista, colorEvento, PRIORIDAD } from '@/lib/colores';
import {
  useAjustes,
  useCitas,
  useCompletarTarea,
  useCrearTarea,
  useFestivos,
  useHabitos,
  useMarcarHabito,
  useNoticias,
  useProgreso,
  useTareas,
} from '@/lib/consultas';
import { conMayuscula, enumerar, fechaLarga, haceTiempo, hora, numero, plural, saludo } from '@/lib/formato';
import { irA } from '@/lib/navegacion';

export function Inicio({ onCapturar }: PropsPagina) {
  const hoy = fechaLocal();
  const { data: ajustes } = useAjustes();
  const { data: tareas } = useTareas('hoy');
  const { data: citas } = useCitas(hoy, sumarDias(hoy, 1));
  const { data: habitos } = useHabitos();
  const { data: progreso } = useProgreso();

  const citasHoy = (citas ?? []).filter((cita) => fechaLocal(new Date(cita.inicio)) <= hoy && fechaLocal(new Date(cita.fin)) >= hoy);
  const ahora = new Date();
  const citasPendientes = citasHoy.filter((cita) => !cita.todoElDia && new Date(cita.fin) > ahora);
  const tareasPendientes = (tareas ?? []).filter((tarea) => !tarea.completada);
  const tareasHechas = (tareas ?? []).filter((tarea) => tarea.completada);
  const habitosHoy = (habitos ?? []).filter((habito) => habito.tocaHoy);
  const habitosPendientes = habitosHoy.filter((habito) => !habito.hechoHoy);

  const total = tareasPendientes.length + tareasHechas.length + habitosHoy.length;
  const hecho = tareasHechas.length + (habitosHoy.length - habitosPendientes.length);
  const avance = total === 0 ? 0 : hecho / total;

  const nombre = ajustes?.nombre?.trim();
  const partes = [
    citasPendientes.length > 0 && plural(citasPendientes.length, 'evento'),
    tareasPendientes.length > 0 && plural(tareasPendientes.length, 'tarea'),
    habitosPendientes.length > 0 && plural(habitosPendientes.length, 'hábito'),
  ].filter((parte): parte is string => Boolean(parte));
  const siguiente = citasPendientes.find((cita) => new Date(cita.inicio) > ahora) ?? citasPendientes[0];

  return (
    <>
      <header className="arrastrable flex items-end justify-between px-10 pt-10 pb-8">
        <div>
          <p className="text-[13px] font-medium tracking-[0.14em] text-acento uppercase">{fechaLarga()}</p>
          <h1 className="titulo-display mt-2 text-[52px] leading-none font-medium">
            {saludo()}
            {nombre ? <span className="italic">, {nombre}</span> : null}
            <span className="text-acento">.</span>
          </h1>
        </div>
        <button
          onClick={onCapturar}
          className="no-arrastrable group flex h-12 w-[420px] items-center gap-3 rounded-2xl border border-borde bg-panel/80 px-4 text-left text-[14px] text-tinta-3 backdrop-blur transition hover:border-acento/40 hover:text-tinta-2"
        >
          <Sparkles className="size-[18px] text-acento" />
          <span className="flex-1">¿Qué tienes en mente? Escríbelo y lo organizo</span>
          <kbd className="rounded-md border border-borde bg-elevado px-1.5 py-0.5 text-[11px]">⌘K</kbd>
        </button>
      </header>

      <div className="grid grid-cols-12 gap-5 px-10">
        {/* Resumen del día */}
        <section className="tarjeta relative col-span-8 flex animate-aparecer items-center gap-10 overflow-hidden px-9 py-8">
          <div
            className="pointer-events-none absolute -top-40 -right-20 size-[420px] rounded-full opacity-[0.13] blur-3xl"
            style={{ background: `radial-gradient(circle, ${ACENTO}, transparent 65%)` }}
          />
          <div className="relative min-w-0 flex-1">
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tinta-3 uppercase">Tu día</p>
            <p className="titulo-display mt-3 text-[30px] leading-[1.25] text-tinta">
              {partes.length > 0 ? (
                <>
                  Te quedan <span className="text-acento">{enumerar(partes)}</span> por delante.
                </>
              ) : (
                <>
                  Lo tienes todo hecho. <span className="text-acento italic">Disfruta el resto del día.</span>
                </>
              )}
            </p>
            {siguiente ? (
              <div className="mt-6 flex items-center gap-3 rounded-2xl border border-linea bg-fondo/50 px-4 py-3">
                <IconoCita cita={siguiente} />
                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-medium text-tinta-3">
                    {new Date(siguiente.inicio) <= ahora ? 'Ahora mismo' : `Lo próximo · ${tiempoHasta(siguiente.inicio)}`}
                  </p>
                  <p className="truncate text-[15px] font-medium">
                    {siguiente.titulo}
                    <span className="cifra ml-2 text-tinta-2">{hora(siguiente.inicio)}</span>
                    {siguiente.lugar && <span className="ml-2 text-[13px] font-normal text-tinta-3">· {siguiente.lugar}</span>}
                  </p>
                </div>
                <button onClick={() => irA('calendario')} className="rounded-lg p-2 text-tinta-3 hover:bg-hover hover:text-tinta">
                  <ArrowRight className="size-4" />
                </button>
              </div>
            ) : (
              <p className="mt-6 text-[14px] text-tinta-3">No te quedan eventos hoy.</p>
            )}
          </div>
          <div className="relative flex flex-col items-center">
            <Anillo valor={avance} tamano={158} grosor={12}>
              <div className="text-center">
                <p className="cifra text-[40px] leading-none font-semibold">{Math.round(avance * 100)}%</p>
                <p className="mt-1 text-[11.5px] text-tinta-3">del día</p>
              </div>
            </Anillo>
            <p className="mt-3 text-[12.5px] text-tinta-2">
              {hecho} de {total} hechos
            </p>
          </div>
        </section>

        {/* Nivel y racha */}
        <section className="tarjeta col-span-4 flex animate-aparecer flex-col px-7 py-7" style={{ animationDelay: '60ms' }}>
          {progreso ? (
            <>
              <div className="flex items-center gap-5">
                <Anillo valor={progreso.xpEnNivel / progreso.xpNivelSiguiente} tamano={92} grosor={8}>
                  <div className="text-center">
                    <p className="text-[10px] font-semibold tracking-widest text-tinta-3 uppercase">Nivel</p>
                    <p className="cifra text-[30px] leading-none font-semibold">{progreso.nivel}</p>
                  </div>
                </Anillo>
                <div className="min-w-0 flex-1">
                  <p className="titulo-display text-[24px] leading-tight">{progreso.nombreNivel}</p>
                  <p className="cifra mt-1 text-[12.5px] text-tinta-3">
                    {numero(progreso.xpNivelSiguiente - progreso.xpEnNivel)} XP para el nivel {progreso.nivel + 1}
                  </p>
                  <div className="mt-2.5">
                    <Barra valor={progreso.xpEnNivel / progreso.xpNivelSiguiente} />
                  </div>
                </div>
              </div>
              <div className="mt-auto grid grid-cols-2 gap-3 pt-6">
                <div className="rounded-2xl border border-linea bg-fondo/50 px-4 py-3">
                  <p className="flex items-center gap-1.5 text-[11.5px] text-tinta-3">
                    <Flame className="size-3.5 text-acento-2" fill="currentColor" /> Racha
                  </p>
                  <p className="cifra mt-1 text-[22px] font-semibold">
                    {progreso.rachaDias} <span className="text-[13px] font-normal text-tinta-3">días</span>
                  </p>
                </div>
                <SiguienteLogro logros={progreso.logros} />
              </div>
            </>
          ) : (
            <Cargando filas={3} />
          )}
        </section>

        <Agenda citas={citasHoy} manana={(citas ?? []).filter((cita) => fechaLocal(new Date(cita.inicio)) === sumarDias(hoy, 1))} />
        <TareasDeHoy tareas={tareas} />
        <HabitosDeHoy habitos={habitosHoy} cargando={!habitos} />

        <NoticiasDestacadas />
        <Tarjeta
          className="col-span-4"
          titulo="Tu actividad"
          icono={<TrendingUp className="size-4" />}
          retraso={260}
          accion={
            <button onClick={() => irA('progreso')} className="text-[12.5px] text-tinta-3 hover:text-tinta">
              Ver progreso
            </button>
          }
        >
          {progreso ? (
            <>
              <div className="mb-5 flex items-baseline gap-2">
                <span className="cifra text-[34px] font-semibold">
                  {numero(progreso.historial.slice(-7).reduce((suma, dia) => suma + dia.xp, 0))}
                </span>
                <span className="text-[13px] text-tinta-3">XP en los últimos 7 días</span>
              </div>
              <GraficoXp datos={progreso.historial} alto={150} />
              <ul className="mt-5 flex flex-col gap-2.5 border-t border-linea pt-4">
                {progreso.actividad.slice(0, 3).map((actividad) => (
                  <li key={actividad.id} className="flex items-center gap-3 text-[13px]">
                    <span className="cifra w-10 shrink-0 text-right font-semibold text-acento">+{actividad.puntos}</span>
                    <span className="min-w-0 flex-1 truncate text-tinta-2">{actividad.descripcion}</span>
                    <span className="shrink-0 text-[11.5px] text-tinta-3">{haceTiempo(actividad.creadoEn)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Cargando filas={4} />
          )}
        </Tarjeta>
      </div>
    </>
  );
}

function tiempoHasta(iso: string): string {
  const minutos = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (minutos < 60) return `en ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return `en ${horas} h${resto ? ` ${resto} min` : ''}`;
}

function SiguienteLogro({ logros }: { logros: { nombre: string; icono: string; progreso: number; detalle: string; conseguido: boolean }[] }) {
  const siguiente = logros.filter((logro) => !logro.conseguido).sort((a, b) => b.progreso - a.progreso)[0];
  if (!siguiente) return null;
  const Icono = iconoDeLogro(siguiente.icono);
  return (
    <button
      onClick={() => irA('progreso')}
      className="rounded-2xl border border-linea bg-fondo/50 px-4 py-3 text-left transition hover:border-borde"
    >
      <p className="flex items-center gap-1.5 text-[11.5px] text-tinta-3">
        <Trophy className="size-3.5 text-acento" /> Próximo logro
      </p>
      <p className="mt-1 flex items-center gap-1.5 truncate text-[14px] font-medium">
        <Icono className="size-4 shrink-0 text-tinta-2" />
        <span className="truncate">{siguiente.nombre}</span>
      </p>
      <div className="mt-2 flex items-center gap-2">
        <Barra valor={siguiente.progreso} alto={4} />
        <span className="cifra shrink-0 text-[10.5px] text-tinta-3">{siguiente.detalle}</span>
      </div>
    </button>
  );
}

function Agenda({ citas, manana }: { citas: Cita[]; manana: Cita[] }) {
  const ahora = new Date();
  const hoy = fechaLocal(ahora);
  const { data: festivos } = useFestivos(hoy, sumarDias(hoy, 1));
  const porDia = festivosPorDia(festivos);
  const festivosHoy = porDia.get(hoy) ?? [];
  const festivosManana = porDia.get(sumarDias(hoy, 1)) ?? [];
  const todoElDia = citas.filter((cita) => cita.todoElDia);
  const conHora = citas.filter((cita) => !cita.todoElDia);
  const indiceAhora = conHora.findIndex((cita) => new Date(cita.inicio) > ahora);

  return (
    <Tarjeta
      className="col-span-4 min-h-[440px]"
      titulo="Agenda de hoy"
      icono={<CalendarDays className="size-4" />}
      retraso={120}
      accion={
        <button onClick={() => irA('calendario')} className="text-[12.5px] text-tinta-3 hover:text-tinta">
          Calendario
        </button>
      }
    >
      {festivosHoy.map((festivo) => (
        <LineaFestivo key={festivo.id} festivo={festivo} conFondo className="mb-2 rounded-xl px-3 py-2" />
      ))}
      {citas.length === 0 ? (
        <Vacio icono={<CalendarDays className="size-6" />} titulo="Día despejado" texto="No tienes eventos hoy." />
      ) : (
        <ol className="flex flex-col">
          {todoElDia.map((cita) => {
            const color = colorEvento(cita);
            const Icono = iconoEvento(cita);
            return (
              <li key={cita.id} className="mb-2 flex items-center gap-2.5 rounded-xl px-3 py-2" style={{ background: `color-mix(in oklab, ${color} 12%, transparent)` }}>
                <Icono className="size-3.5 shrink-0" style={{ color }} />
                <span className="text-[11.5px] font-medium" style={{ color }}>
                  Todo el día
                </span>
                <span className="truncate text-[13.5px] font-medium">{cita.titulo}</span>
              </li>
            );
          })}
          {conHora.map((cita, i) => {
            const pasada = new Date(cita.fin) < ahora;
            return (
              <li key={cita.id}>
                {i === indiceAhora && <MarcaAhora />}
                <div className={unir('flex gap-4 py-2.5', pasada && 'opacity-45')}>
                  <span className="cifra w-11 shrink-0 pt-0.5 text-[13px] text-tinta-2">{hora(cita.inicio)}</span>
                  <IconoCita cita={cita} pequeno />
                  <div className="min-w-0 flex-1">
                    <p className={unir('truncate text-[14px] font-medium', pasada && 'line-through decoration-tinta-3')}>{cita.titulo}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-tinta-3">
                      {hora(cita.inicio)}–{hora(cita.fin)}
                      {cita.lugar && (
                        <>
                          <MapPin className="ml-1.5 size-3" /> {cita.lugar}
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </li>
            );
          })}
          {indiceAhora === -1 && conHora.length > 0 && <MarcaAhora />}
        </ol>
      )}
      {(manana.length > 0 || festivosManana.length > 0) && (
        <div className="mt-4 border-t border-linea pt-4">
          <p className="mb-2 text-[11.5px] font-semibold tracking-[0.14em] text-tinta-3 uppercase">Mañana</p>
          {festivosManana.map((festivo) => (
            <LineaFestivo key={festivo.id} festivo={festivo} className="py-1" />
          ))}
          {manana.slice(0, 2).map((cita) => {
            const Icono = iconoEvento(cita);
            return (
              <p key={cita.id} className="flex items-center gap-2.5 py-1 text-[13px] text-tinta-2">
                <Icono className="size-3.5 shrink-0" style={{ color: colorEvento(cita) }} />
                <span className="cifra text-tinta-3">{cita.todoElDia ? 'Todo el día' : hora(cita.inicio)}</span>
                <span className="truncate">{cita.titulo}</span>
              </p>
            );
          })}
        </div>
      )}
    </Tarjeta>
  );
}

/** El icono del evento sobre su color. */
function IconoCita({ cita, pequeno = false }: { cita: Cita; pequeno?: boolean }) {
  const color = colorEvento(cita);
  const Icono = iconoEvento(cita);
  return (
    <span
      className={unir('grid shrink-0 place-items-center', pequeno ? 'size-7 rounded-lg' : 'size-9 rounded-xl')}
      style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
    >
      <Icono className={pequeno ? 'size-3.5' : 'size-4'} />
    </span>
  );
}

function MarcaAhora() {
  return (
    <div className="my-1 flex items-center gap-2">
      <span className="cifra w-11 text-[11px] font-semibold text-acento">{hora(new Date())}</span>
      <span className="size-2 rounded-full bg-acento shadow-[0_0_0_4px_rgba(255,181,71,0.15)]" />
      <span className="h-px flex-1 bg-gradient-to-r from-acento/70 to-transparent" />
    </div>
  );
}

function TareasDeHoy({ tareas }: { tareas: Tarea[] | undefined }) {
  const completar = useCompletarTarea();
  const crear = useCrearTarea();
  const [nueva, setNueva] = useState('');
  const hoy = fechaLocal();
  const ordenadas = [...(tareas ?? [])].sort((a, b) => Number(a.completada) - Number(b.completada));

  return (
    <Tarjeta
      className="col-span-4 min-h-[440px]"
      titulo="Tareas de hoy"
      icono={<ListChecks className="size-4" />}
      retraso={160}
      accion={
        <button onClick={() => irA('tareas')} className="text-[12.5px] text-tinta-3 hover:text-tinta">
          Ver todas
        </button>
      }
      cuerpoClassName="flex flex-col px-4 pb-4"
    >
      {!tareas ? (
        <div className="px-2">
          <Cargando filas={5} alto={40} />
        </div>
      ) : (
        <ul className="flex flex-1 flex-col">
          {ordenadas.length === 0 && (
            <Vacio icono={<ListChecks className="size-6" />} titulo="Nada pendiente para hoy" texto="Añade una tarea abajo o con ⌘K." />
          )}
          {ordenadas.slice(0, 7).map((tarea) => {
            const atrasada = !tarea.completada && tarea.fechaLimite !== null && tarea.fechaLimite < hoy;
            return (
              <li key={tarea.id} className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-elevado/60">
                <Casilla
                  marcada={tarea.completada}
                  etiqueta={`Completar ${tarea.titulo}`}
                  onCambiar={(completada) => completar.mutate({ id: tarea.id, completada })}
                />
                <div className="min-w-0 flex-1">
                  <p className={unir('truncate text-[14px] transition', tarea.completada ? 'text-tinta-3 line-through' : 'text-tinta')}>
                    {tarea.titulo}
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="flex items-center gap-1 text-[11.5px] text-tinta-3">
                      <span className="size-1.5 rounded-full" style={{ background: colorDeLista(tarea.lista) }} />
                      {tarea.lista}
                    </span>
                    {atrasada && <span className="text-[11.5px] font-medium text-peligro">Atrasada</span>}
                    {!tarea.fechaLimite && tarea.recordatorio && !tarea.completada && (
                      <span className="flex items-center gap-1 text-[11.5px] text-tinta-3" title={describirRecordatorio(tarea.recordatorio)}>
                        <Bell className="size-3 text-acento" />
                        Recordatorio {tarea.recordatorio.hora.replace(/^0(\d)/, '$1')}
                      </span>
                    )}
                  </div>
                </div>
                {tarea.prioridad === 'alta' && !tarea.completada && (
                  <Pildora color={PRIORIDAD.alta.color} className="!h-5 !px-2 !text-[10.5px]">
                    Alta
                  </Pildora>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="mt-2 flex items-center gap-2 rounded-xl border border-dashed border-borde px-3 transition focus-within:border-acento/50"
        onSubmit={(evento) => {
          evento.preventDefault();
          if (!nueva.trim()) return;
          crear.mutate({ titulo: nueva.trim(), fechaLimite: hoy });
          setNueva('');
        }}
      >
        <Plus className="size-4 text-tinta-3" />
        <input
          value={nueva}
          onChange={(evento) => setNueva(evento.target.value)}
          placeholder="Añadir una tarea para hoy"
          className="h-10 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-tinta-3"
        />
      </form>
    </Tarjeta>
  );
}

function HabitosDeHoy({ habitos, cargando }: { habitos: HabitoConEstadisticas[]; cargando: boolean }) {
  const marcar = useMarcarHabito();
  const hechos = habitos.filter((habito) => habito.hechoHoy).length;
  return (
    <Tarjeta
      className="col-span-4 min-h-[440px]"
      titulo="Hábitos de hoy"
      icono={<Flame className="size-4" />}
      retraso={200}
      accion={
        <span className="cifra text-[12.5px] text-tinta-3">
          <span className="font-semibold text-tinta">{hechos}</span> de {habitos.length}
        </span>
      }
      cuerpoClassName="px-4 pb-4"
    >
      {cargando ? (
        <div className="px-2">
          <Cargando filas={5} alto={52} />
        </div>
      ) : habitos.length === 0 ? (
        <Vacio
          icono={<Flame className="size-6" />}
          titulo="Hoy no toca ningún hábito"
          accion={
            <button onClick={() => irA('habitos')} className="text-[13px] text-acento">
              Crear un hábito
            </button>
          }
        />
      ) : (
        <ul className="flex flex-col gap-1">
          {habitos.map((habito) => {
            const Icono = ICONO_HABITO[habito.icono];
            const color = COLOR[habito.color];
            return (
              <li
                key={habito.id}
                className="flex items-center gap-3.5 rounded-2xl px-2.5 py-2.5 transition hover:bg-elevado/60"
                style={habito.hechoHoy ? { background: `color-mix(in oklab, ${color} 7%, transparent)` } : undefined}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in oklab, ${color} 15%, transparent)`, color }}>
                  <Icono className="size-[19px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium">{habito.nombre}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[12px] text-tinta-3">
                    <Flame className={unir('size-3', habito.rachaActual > 0 ? 'text-acento-2' : '')} fill={habito.rachaActual > 0 ? 'currentColor' : 'none'} />
                    <span className="cifra">{habito.rachaActual + (habito.hechoHoy && habito.rachaActual === 0 ? 1 : 0)}</span> días seguidos
                  </p>
                </div>
                <Casilla
                  marcada={habito.hechoHoy}
                  color={color}
                  tamano={30}
                  etiqueta={`Marcar ${habito.nombre}`}
                  onCambiar={(hecho) => marcar.mutate({ id: habito.id, hecho })}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Tarjeta>
  );
}

function NoticiasDestacadas() {
  const { data: feed, isLoading } = useNoticias();
  const [destacada, ...resto] = feed?.noticias ?? [];
  return (
    <Tarjeta
      className="col-span-8"
      titulo="Para ti"
      icono={<Newspaper className="size-4" />}
      retraso={240}
      accion={
        <div className="flex items-center gap-3">
          {feed?.origen === 'ejemplo' && <span className="text-[12px] text-tinta-3">Sin conexión: titulares de ejemplo</span>}
          <button onClick={() => irA('noticias')} className="text-[12.5px] text-tinta-3 hover:text-tinta">
            Todas las noticias
          </button>
        </div>
      }
    >
      {isLoading ? (
        <Cargando filas={4} alto={56} />
      ) : !destacada ? (
        <Vacio icono={<Newspaper className="size-6" />} titulo="Sin noticias" texto="Añade temas que te interesen en Noticias." />
      ) : (
        <div className="grid grid-cols-[1.1fr_1fr] gap-6">
          <button
            onClick={() => abrirEnlace(destacada.enlace)}
            className="group relative flex min-h-[280px] flex-col justify-end overflow-hidden rounded-2xl border border-linea text-left"
          >
            <FotoNoticia noticia={destacada} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
            <div className="relative p-6">
              <div className="flex items-center gap-2">
                <Pildora color={COLOR[destacada.color]} className="bg-black/40 backdrop-blur">
                  {destacada.interes}
                </Pildora>
                <Pildora className="bg-black/40 text-white/80 backdrop-blur">{destacada.idioma.toUpperCase()}</Pildora>
              </div>
              <p className="titulo-display mt-3 text-[24px] leading-[1.2] text-white transition group-hover:text-acento">{destacada.titulo}</p>
              <p className="mt-2 text-[12.5px] text-white/70">
                {destacada.fuente} · {haceTiempo(destacada.publicadaEn)}
              </p>
            </div>
          </button>
          <ul className="flex flex-col divide-y divide-linea">
            {resto.slice(0, 4).map((noticia) => (
              <li key={noticia.id}>
                <button onClick={() => abrirEnlace(noticia.enlace)} className="group flex w-full items-center gap-3.5 py-3 text-left first:pt-0">
                  <span className="relative size-[60px] shrink-0 overflow-hidden rounded-xl border border-linea">
                    <FotoNoticia noticia={noticia} pequena />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-[11.5px] text-tinta-3">
                      <span className="size-1.5 rounded-full" style={{ background: COLOR[noticia.color] }} />
                      <span className="truncate">
                        {noticia.interes} · {noticia.fuente} · {conMayuscula(haceTiempo(noticia.publicadaEn))}
                      </span>
                      <span className="ml-auto rounded border border-borde px-1 text-[10px]">{noticia.idioma.toUpperCase()}</span>
                    </span>
                    <span className="mt-1 line-clamp-2 block text-[14px] leading-snug text-tinta-2 transition group-hover:text-tinta">{noticia.titulo}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Tarjeta>
  );
}

/** Foto de una noticia o, si no tiene, un fondo con el color de su tema. */
function FotoNoticia({ noticia, pequena = false }: { noticia: Noticia; pequena?: boolean }) {
  const [fallo, setFallo] = useState(false);
  const color = COLOR[noticia.color];
  if (noticia.imagen && !fallo) {
    return (
      <img
        src={noticia.imagen}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFallo(true)}
        className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.03]"
      />
    );
  }
  return (
    <span
      className="absolute inset-0 grid place-items-center"
      style={{
        background: `radial-gradient(90% 90% at 10% 0%, color-mix(in oklab, ${color} 32%, transparent), transparent 65%), linear-gradient(160deg, #26221d, #161412)`,
      }}
    >
      {pequena && (
        <span className="titulo-display text-[22px] font-semibold" style={{ color: `color-mix(in oklab, ${color} 70%, transparent)` }}>
          {noticia.interes.charAt(0).toUpperCase()}
        </span>
      )}
    </span>
  );
}

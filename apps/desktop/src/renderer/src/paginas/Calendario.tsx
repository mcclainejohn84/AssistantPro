import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Flag, MapPin, Plus } from 'lucide-react';
import { CATEGORIAS, CATEGORIAS_CITA, desdeFechaLocal, diaSemanaIso, fechaLocal, sumarDias, type Cita } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { EstadoGoogle } from '@/componentes/EstadoGoogle';
import { ChipFestivo, esFestivo, festivosPorDia, TarjetaFestivo } from '@/componentes/festivos';
import { FormularioEvento } from '@/componentes/FormularioEvento';
import { ICONO, iconoEvento } from '@/componentes/iconos';
import { Boton, Pildora, unir, Vacio } from '@/componentes/ui';
import { alfa, CATEGORIA, COLOR_FESTIVO, colorEvento } from '@/lib/colores';
import { useCitas, useFestivos } from '@/lib/consultas';
import { conMayuscula, hora, mesYAnio, plural } from '@/lib/formato';

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function primerDiaDelMes(fecha: string): string {
  return `${fecha.slice(0, 7)}-01`;
}

function sumarMeses(primerDia: string, meses: number): string {
  const instante = desdeFechaLocal(primerDia);
  instante.setMonth(instante.getMonth() + meses);
  return fechaLocal(instante);
}

/** Días (AAAA-MM-DD) que ocupa un evento. */
function diasDe(cita: Cita): string[] {
  const inicio = fechaLocal(new Date(cita.inicio));
  const fin = fechaLocal(new Date(cita.fin));
  const dias: string[] = [];
  for (let dia = inicio; dia <= fin && dias.length < 60; dia = sumarDias(dia, 1)) dias.push(dia);
  return dias;
}

export function Calendario({ onCapturar }: PropsPagina) {
  const hoy = fechaLocal();
  const [mes, setMes] = useState(primerDiaDelMes(hoy));
  const [seleccionado, setSeleccionado] = useState(hoy);
  const [formulario, setFormulario] = useState<{ abierto: boolean; cita: Cita | null; fecha?: string }>({ abierto: false, cita: null });

  const inicioCuadricula = sumarDias(mes, -(diaSemanaIso(mes) - 1));
  const finCuadricula = sumarDias(inicioCuadricula, 41);
  const { data: citas } = useCitas(inicioCuadricula, finCuadricula);
  const { data: festivos } = useFestivos(inicioCuadricula, finCuadricula);
  const festivosDelDia = useMemo(() => festivosPorDia(festivos), [festivos]);

  const porDia = useMemo(() => {
    const mapa = new Map<string, Cita[]>();
    for (const cita of citas ?? []) {
      for (const dia of diasDe(cita)) mapa.set(dia, [...(mapa.get(dia) ?? []), cita]);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => Number(b.todoElDia) - Number(a.todoElDia) || a.inicio.localeCompare(b.inicio));
    }
    return mapa;
  }, [citas]);

  const delMes = (citas ?? []).filter((cita) => fechaLocal(new Date(cita.inicio)).startsWith(mes.slice(0, 7))).length;
  const festivosDelMes = (festivos ?? []).filter((festivo) => festivo.tipo === 'festivo' && festivo.fecha.startsWith(mes.slice(0, 7))).length;
  const delDia = porDia.get(seleccionado) ?? [];
  const festivosSeleccionado = festivosDelDia.get(seleccionado) ?? [];

  return (
    <>
      <Cabecera
        titulo="Calendario"
        subtitulo={`${mesYAnio(desdeFechaLocal(mes))} · ${plural(delMes, 'evento')}${festivosDelMes ? ` · ${plural(festivosDelMes, 'festivo')}` : ''}`}
        onCapturar={onCapturar}
        acciones={
          <div className="flex items-center gap-2">
            <EstadoGoogle />
            <div className="flex items-center rounded-xl border border-borde bg-panel">
              <button onClick={() => setMes(sumarMeses(mes, -1))} className="grid size-10 place-items-center text-tinta-2 hover:text-tinta" aria-label="Mes anterior">
                <ChevronLeft className="size-4" />
              </button>
              <button
                onClick={() => {
                  setMes(primerDiaDelMes(hoy));
                  setSeleccionado(hoy);
                }}
                className="h-10 px-2 text-[13px] font-medium text-tinta-2 hover:text-tinta"
              >
                Hoy
              </button>
              <button onClick={() => setMes(sumarMeses(mes, 1))} className="grid size-10 place-items-center text-tinta-2 hover:text-tinta" aria-label="Mes siguiente">
                <ChevronRight className="size-4" />
              </button>
            </div>
            <Boton variante="primario" onClick={() => setFormulario({ abierto: true, cita: null, fecha: seleccionado })}>
              <Plus className="size-4" /> Nuevo evento
            </Boton>
          </div>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)_380px] items-start gap-5 px-10">
        <section className="tarjeta animate-aparecer overflow-hidden">
          <div className="grid grid-cols-7 border-b border-linea">
            {DIAS.map((dia) => (
              <p key={dia} className="px-4 py-3 text-[11.5px] font-semibold tracking-[0.12em] text-tinta-3 uppercase">
                {dia}
              </p>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: 42 }, (_, i) => {
              const dia = sumarDias(inicioCuadricula, i);
              const deEsteMes = dia.startsWith(mes.slice(0, 7));
              const eventos = porDia.get(dia) ?? [];
              const festivosDia = festivosDelDia.get(dia) ?? [];
              const festivo = esFestivo(festivosDia);
              const esHoy = dia === hoy;
              const elegido = dia === seleccionado;
              const visibles = festivosDia.length + eventos.length;
              const huecoEventos = Math.max(0, 3 - festivosDia.length);
              return (
                <button
                  key={dia}
                  onClick={() => setSeleccionado(dia)}
                  onDoubleClick={() => setFormulario({ abierto: true, cita: null, fecha: dia })}
                  className={unir(
                    'group relative flex h-[128px] flex-col gap-1 border-r border-b border-linea p-2 text-left transition [&:nth-child(7n)]:border-r-0',
                    elegido ? 'bg-elevado/70' : 'hover:bg-elevado/35',
                    !deEsteMes && 'opacity-40',
                  )}
                  style={festivo && !elegido ? { background: alfa(COLOR_FESTIVO, 0.045) } : undefined}
                >
                  <span
                    className={unir(
                      'cifra mb-0.5 grid size-7 place-items-center rounded-full text-[13px]',
                      esHoy ? 'bg-acento font-semibold text-fondo' : festivo ? 'font-semibold' : elegido ? 'text-tinta' : 'text-tinta-2',
                    )}
                    style={festivo && !esHoy ? { color: COLOR_FESTIVO } : undefined}
                  >
                    {Number(dia.slice(8))}
                  </span>
                  {festivosDia.slice(0, 3).map((festivoDia) => (
                    <ChipFestivo key={festivoDia.id} festivo={festivoDia} />
                  ))}
                  {eventos.slice(0, huecoEventos).map((cita) => {
                    const color = colorEvento(cita);
                    const Icono = iconoEvento(cita);
                    return cita.todoElDia ? (
                      <span
                        key={cita.id}
                        className="flex items-center gap-1.5 truncate rounded-md px-1.5 py-[3px] text-[11.5px] font-medium"
                        style={{ background: `color-mix(in oklab, ${color} 22%, transparent)`, color }}
                      >
                        <Icono className="size-3 shrink-0" />
                        <span className="truncate">{cita.titulo}</span>
                      </span>
                    ) : (
                      <span key={cita.id} className="flex items-center gap-1.5 truncate rounded-md px-1.5 py-[2px] text-[11.5px] text-tinta-2">
                        <Icono className="size-3 shrink-0" style={{ color }} />
                        <span className="cifra shrink-0 text-tinta-3">{hora(cita.inicio)}</span>
                        <span className="truncate">{cita.titulo}</span>
                      </span>
                    );
                  })}
                  {visibles > 3 && <span className="px-1.5 text-[11px] text-tinta-3">+{visibles - 3} más</span>}
                </button>
              );
            })}
          </div>
        </section>

        <aside className="flex flex-col gap-5">
          <section className="tarjeta animate-aparecer p-6" style={{ animationDelay: '60ms' }}>
            <p className="text-[12px] font-semibold tracking-[0.14em] text-acento uppercase">
              {seleccionado === hoy ? 'Hoy' : seleccionado === sumarDias(hoy, 1) ? 'Mañana' : conMayuscula(format(desdeFechaLocal(seleccionado), 'EEEE', { locale: es }))}
            </p>
            <h2 className="titulo-display mt-1 text-[30px]">{format(desdeFechaLocal(seleccionado), "d 'de' MMMM", { locale: es })}</h2>
            <div className="mt-5 flex flex-col gap-2.5">
              {festivosSeleccionado.map((festivo) => (
                <TarjetaFestivo key={festivo.id} festivo={festivo} />
              ))}
              {delDia.length === 0 && festivosSeleccionado.length === 0 ? (
                <Vacio icono={<CalendarDays className="size-6" />} titulo="Sin eventos" texto="Haz doble clic en un día o usa ⌘K para añadir uno." />
              ) : (
                delDia.map((cita) => {
                  const color = colorEvento(cita);
                  const Icono = iconoEvento(cita);
                  return (
                    <button
                      key={cita.id}
                      onClick={() => setFormulario({ abierto: true, cita })}
                      className="flex gap-3.5 rounded-2xl border border-linea bg-fondo/50 p-4 text-left transition hover:border-borde"
                    >
                      <span
                        className="grid size-10 shrink-0 place-items-center rounded-xl"
                        style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
                      >
                        <Icono className="size-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-medium">{cita.titulo}</p>
                        <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-tinta-2">
                          <Clock className="size-3.5 text-tinta-3" />
                          {cita.todoElDia ? 'Todo el día' : `${hora(cita.inicio)} – ${hora(cita.fin)}`}
                        </p>
                        {cita.lugar && (
                          <p className="mt-1 flex items-center gap-1.5 text-[12.5px] text-tinta-2">
                            <MapPin className="size-3.5 text-tinta-3" /> {cita.lugar}
                          </p>
                        )}
                        <Pildora color={CATEGORIA[cita.categoria].color} className="mt-2.5">
                          {CATEGORIA[cita.categoria].nombre}
                        </Pildora>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
            <Boton className="mt-4 w-full" onClick={() => setFormulario({ abierto: true, cita: null, fecha: seleccionado })}>
              <Plus className="size-4" /> Añadir evento este día
            </Boton>
          </section>

          <section className="tarjeta animate-aparecer p-6" style={{ animationDelay: '120ms' }}>
            <p className="mb-3 text-[12px] font-semibold tracking-[0.14em] text-tinta-3 uppercase">Categorías</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIAS_CITA.map((categoria) => {
                const Icono = ICONO[CATEGORIAS[categoria].icono];
                return (
                  <Pildora key={categoria} color={CATEGORIA[categoria].color}>
                    <Icono className="size-3" />
                    {CATEGORIA[categoria].nombre}
                  </Pildora>
                );
              })}
              <Pildora color={COLOR_FESTIVO}>
                <Flag className="size-3" />
                Festivo
              </Pildora>
            </div>
            <p className="mt-4 text-[12.5px] leading-relaxed text-tinta-3">
              Cada evento puede tener su propio color e icono. Con Google Calendar conectado, lo que cambies aquí o en Google (también el
              color) aparece en los dos sitios en unos minutos, y los festivos de tus calendarios de festivos de Google se ven aquí.
            </p>
          </section>
        </aside>
      </div>

      <FormularioEvento
        abierto={formulario.abierto}
        cita={formulario.cita}
        fechaInicial={formulario.fecha}
        onCerrar={() => setFormulario({ abierto: false, cita: null })}
      />
    </>
  );
}

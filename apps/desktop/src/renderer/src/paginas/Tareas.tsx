import { useEffect, useMemo, useState } from 'react';
import { Bell, CalendarClock, CalendarDays, CheckCheck, Flag, Inbox, ListChecks, Plus, Sun, Trash2, X } from 'lucide-react';
import {
  DIAS_SEMANA,
  describirRecordatorio,
  diaSemanaIso,
  fechaLocal,
  LISTAS_SUGERIDAS,
  PRIORIDADES,
  recordatorioTocaEl,
  sumarDias,
  type Prioridad,
  type RecordatorioTarea,
  type Tarea,
  type VistaTareas,
} from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Boton, Cargando, Casilla, Campo, Segmentado, unir, Vacio } from '@/componentes/ui';
import { colorDeLista, PRIORIDAD } from '@/lib/colores';
import {
  useBorrarTarea,
  useCompletarTarea,
  useCrearTarea,
  useEditarTarea,
  useListas,
  useResumenTareas,
  useTareas,
} from '@/lib/consultas';
import { diaRelativo, enumerar, haceTiempo, plural } from '@/lib/formato';

const VISTAS: { valor: VistaTareas; nombre: string; icono: typeof Sun }[] = [
  { valor: 'hoy', nombre: 'Hoy', icono: Sun },
  { valor: 'proximas', nombre: 'Próximas', icono: CalendarClock },
  { valor: 'pendientes', nombre: 'Todas las pendientes', icono: Inbox },
  { valor: 'completadas', nombre: 'Completadas', icono: CheckCheck },
];

const recordatorioDeHoy = (tarea: Tarea, hoy: string) => tarea.recordatorio !== null && recordatorioTocaEl(tarea.recordatorio, hoy);

/** «Cada día 9:00», «Lunes 9:00»: para la columna de la derecha de la lista. */
function recordatorioCorto(recordatorio: RecordatorioTarea): string {
  const hora = recordatorio.hora.replace(/^0(\d)/, '$1');
  if (recordatorio.frecuencia === 'diario') return `Cada día ${hora}`;
  const dia = DIAS_SEMANA[(recordatorio.dia ?? 1) - 1] ?? '';
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${hora}`;
}

/** Agrupa las tareas por cuándo vencen (o cuándo se completaron). */
function agrupar(tareas: Tarea[], vista: VistaTareas): { titulo: string; tareas: Tarea[]; aviso?: boolean }[] {
  const hoy = fechaLocal();
  if (vista === 'completadas') {
    const grupos = new Map<string, Tarea[]>();
    for (const tarea of tareas) {
      const dia = tarea.completadaEn ? diaRelativo(fechaLocal(new Date(tarea.completadaEn))) : 'Sin fecha';
      grupos.set(dia, [...(grupos.get(dia) ?? []), tarea]);
    }
    return [...grupos].map(([titulo, lista]) => ({ titulo, tareas: lista }));
  }
  const pendientes = tareas.filter((tarea) => !tarea.completada);
  const enSemana = sumarDias(hoy, 7);
  const grupos = [
    { titulo: 'Atrasadas', tareas: pendientes.filter((t) => t.fechaLimite !== null && t.fechaLimite < hoy), aviso: true },
    { titulo: 'Hoy', tareas: pendientes.filter((t) => t.fechaLimite === hoy) },
    { titulo: 'Mañana', tareas: pendientes.filter((t) => t.fechaLimite === sumarDias(hoy, 1)) },
    {
      titulo: 'Esta semana',
      tareas: pendientes.filter((t) => t.fechaLimite !== null && t.fechaLimite > sumarDias(hoy, 1) && t.fechaLimite <= enSemana),
    },
    { titulo: 'Más adelante', tareas: pendientes.filter((t) => t.fechaLimite !== null && t.fechaLimite > enSemana) },
    { titulo: 'Recordatorios de hoy', tareas: pendientes.filter((t) => t.fechaLimite === null && recordatorioDeHoy(t, hoy)) },
    { titulo: 'Sin fecha', tareas: pendientes.filter((t) => t.fechaLimite === null && !recordatorioDeHoy(t, hoy)) },
    { titulo: 'Completadas hoy', tareas: tareas.filter((t) => t.completada) },
  ];
  return grupos.filter((grupo) => grupo.tareas.length > 0);
}

export function Tareas({ onCapturar }: PropsPagina) {
  const [vista, setVista] = useState<VistaTareas>('hoy');
  const [lista, setLista] = useState<string | null>(null);
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const { data: tareas, isLoading } = useTareas(lista ? 'todas' : vista, lista ?? undefined);

  // #/tareas?tarea=… (por ejemplo, al pulsar el aviso de un recordatorio): abre esa tarea.
  useEffect(() => {
    const abrirDesdeDireccion = () => {
      const id = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tarea');
      if (!id) return;
      setLista(null);
      setVista('pendientes');
      setSeleccionada(id);
      window.history.replaceState(null, '', '#/tareas');
    };
    abrirDesdeDireccion();
    window.addEventListener('hashchange', abrirDesdeDireccion);
    return () => window.removeEventListener('hashchange', abrirDesdeDireccion);
  }, []);
  const { data: listas } = useListas();
  const { data: resumen } = useResumenTareas();
  const completar = useCompletarTarea();

  const visibles = useMemo(() => {
    if (!tareas) return [];
    if (!lista) return tareas;
    return vista === 'completadas' ? tareas.filter((t) => t.completada) : tareas.filter((t) => !t.completada || fechaLocal(new Date(t.completadaEn ?? 0)) === fechaLocal());
  }, [tareas, lista, vista]);
  const grupos = agrupar(visibles, lista ? (vista === 'completadas' ? 'completadas' : 'pendientes') : vista);
  const tareaSeleccionada = tareas?.find((tarea) => tarea.id === seleccionada) ?? null;

  const subtitulo = resumen
    ? enumerar(
        [
          `${plural(resumen.paraHoy, 'tarea')} para hoy`,
          resumen.atrasadas > 0 ? `${plural(resumen.atrasadas, 'atrasada')}` : '',
          `${plural(resumen.completadasHoy, 'completada')} hoy`,
          `${resumen.pendientes} pendientes en total`,
        ].filter(Boolean),
      )
    : undefined;

  return (
    <>
      <Cabecera titulo="Tareas" subtitulo={subtitulo} onCapturar={onCapturar} />
      <div className="grid grid-cols-[250px_minmax(0,1fr)_auto] items-start gap-5 px-10">
        <nav className="tarjeta sticky top-6 animate-aparecer p-3">
          <p className="px-3 pt-2 pb-2 text-[10.5px] font-semibold tracking-[0.16em] text-tinta-3 uppercase">Vistas</p>
          {VISTAS.map((opcion) => {
            const activa = !lista && vista === opcion.valor;
            const cuenta =
              opcion.valor === 'hoy'
                ? (resumen?.paraHoy ?? 0) + (resumen?.atrasadas ?? 0)
                : opcion.valor === 'pendientes'
                  ? resumen?.pendientes
                  : undefined;
            return (
              <button
                key={opcion.valor}
                onClick={() => {
                  setVista(opcion.valor);
                  setLista(null);
                }}
                className={unir(
                  'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13.5px] transition',
                  activa ? 'bg-elevado text-tinta' : 'text-tinta-2 hover:bg-hover/60 hover:text-tinta',
                )}
              >
                <opcion.icono className={unir('size-4', activa ? 'text-acento' : 'text-tinta-3')} />
                <span className="flex-1 text-left font-medium">{opcion.nombre}</span>
                {cuenta ? <span className="cifra text-[12px] text-tinta-3">{cuenta}</span> : null}
              </button>
            );
          })}
          <p className="px-3 pt-5 pb-2 text-[10.5px] font-semibold tracking-[0.16em] text-tinta-3 uppercase">Listas</p>
          {(listas ?? []).map(({ lista: nombre, pendientes }) => (
            <button
              key={nombre}
              onClick={() => setLista(nombre)}
              className={unir(
                'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13.5px] transition',
                lista === nombre ? 'bg-elevado text-tinta' : 'text-tinta-2 hover:bg-hover/60 hover:text-tinta',
              )}
            >
              <span className="size-2.5 rounded-full" style={{ background: colorDeLista(nombre) }} />
              <span className="flex-1 text-left font-medium">{nombre}</span>
              <span className="cifra text-[12px] text-tinta-3">{pendientes}</span>
            </button>
          ))}
        </nav>

        <section className="tarjeta min-h-[640px] animate-aparecer" style={{ animationDelay: '60ms' }}>
          <NuevaTarea vista={vista} lista={lista} />
          <div className="px-4 pb-6">
            {isLoading ? (
              <div className="px-4 pt-2">
                <Cargando filas={6} />
              </div>
            ) : grupos.length === 0 ? (
              <Vacio
                icono={<ListChecks className="size-6" />}
                titulo={vista === 'completadas' ? 'Aún no has completado nada' : 'Todo al día'}
                texto={vista === 'hoy' ? 'No tienes nada pendiente para hoy. Buen momento para planificar mañana.' : undefined}
              />
            ) : (
              grupos.map((grupo) => (
                <div key={grupo.titulo} className="mt-4">
                  <p
                    className={unir(
                      'flex items-center gap-2 px-4 pb-1.5 text-[11.5px] font-semibold tracking-[0.12em] uppercase',
                      grupo.aviso ? 'text-peligro' : 'text-tinta-3',
                    )}
                  >
                    {grupo.titulo}
                    <span className="cifra font-normal">{grupo.tareas.length}</span>
                  </p>
                  <ul>
                    {grupo.tareas.map((tarea) => (
                      <FilaTarea
                        key={tarea.id}
                        tarea={tarea}
                        seleccionada={tarea.id === seleccionada}
                        onSeleccionar={() => setSeleccionada(tarea.id === seleccionada ? null : tarea.id)}
                        onCompletar={(completada) => completar.mutate({ id: tarea.id, completada })}
                      />
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        </section>

        {tareaSeleccionada && (
          <DetalleTarea key={tareaSeleccionada.id} tarea={tareaSeleccionada} onCerrar={() => setSeleccionada(null)} />
        )}
      </div>
    </>
  );
}

function FilaTarea({
  tarea,
  seleccionada,
  onSeleccionar,
  onCompletar,
}: {
  tarea: Tarea;
  seleccionada: boolean;
  onSeleccionar: () => void;
  onCompletar: (completada: boolean) => void;
}) {
  const hoy = fechaLocal();
  const atrasada = !tarea.completada && tarea.fechaLimite !== null && tarea.fechaLimite < hoy;
  return (
    <li
      onClick={onSeleccionar}
      className={unir(
        'group flex cursor-pointer items-center gap-4 rounded-xl px-4 py-3 transition',
        seleccionada ? 'bg-elevado' : 'hover:bg-elevado/50',
      )}
    >
      <Casilla marcada={tarea.completada} etiqueta={`Completar ${tarea.titulo}`} onCambiar={onCompletar} />
      <div className="min-w-0 flex-1">
        <p className={unir('truncate text-[14.5px]', tarea.completada ? 'text-tinta-3 line-through' : 'text-tinta')}>{tarea.titulo}</p>
        {tarea.descripcion && <p className="mt-0.5 truncate text-[12.5px] text-tinta-3">{tarea.descripcion}</p>}
      </div>
      {tarea.prioridad !== 'media' && !tarea.completada && (
        <Flag className="size-3.5 shrink-0" style={{ color: PRIORIDAD[tarea.prioridad].color }} fill={tarea.prioridad === 'alta' ? 'currentColor' : 'none'} />
      )}
      <span className="flex w-[110px] shrink-0 items-center gap-1.5 text-[12px] text-tinta-3">
        <span className="size-2 rounded-full" style={{ background: colorDeLista(tarea.lista) }} />
        {tarea.lista}
      </span>
      <span
        className={unir(
          'flex w-[118px] shrink-0 items-center justify-end gap-1.5 text-right text-[12px]',
          atrasada ? 'font-medium text-peligro' : 'text-tinta-3',
        )}
        title={tarea.recordatorio ? describirRecordatorio(tarea.recordatorio) : undefined}
      >
        {tarea.fechaLimite ? (
          <>
            <CalendarDays className="size-3.5" />
            {diaRelativo(tarea.fechaLimite)}
          </>
        ) : (
          tarea.recordatorio &&
          !tarea.completada && (
            <>
              <Bell className="size-3.5 text-acento" />
              {recordatorioCorto(tarea.recordatorio)}
            </>
          )
        )}
      </span>
    </li>
  );
}

function NuevaTarea({ vista, lista }: { vista: VistaTareas; lista: string | null }) {
  const crear = useCrearTarea();
  const hoy = fechaLocal();
  const [titulo, setTitulo] = useState('');
  const [prioridad, setPrioridad] = useState<Prioridad>('media');
  const [fecha, setFecha] = useState<string>(vista === 'hoy' ? hoy : '');
  const [nombreLista, setNombreLista] = useState(lista ?? 'Personal');

  useEffect(() => setNombreLista(lista ?? 'Personal'), [lista]);
  useEffect(() => setFecha(vista === 'hoy' ? hoy : vista === 'proximas' ? sumarDias(hoy, 1) : ''), [vista, hoy]);

  const enviar = () => {
    if (!titulo.trim()) return;
    crear.mutate({ titulo: titulo.trim(), prioridad, fechaLimite: fecha || null, lista: nombreLista.trim() || 'Personal' });
    setTitulo('');
    setPrioridad('media');
  };

  return (
    <div className="border-b border-linea p-5">
      <div className="flex items-center gap-3 rounded-2xl border border-borde bg-fondo px-4 transition focus-within:border-acento/50">
        <Plus className="size-5 text-acento" />
        <input
          value={titulo}
          onChange={(evento) => setTitulo(evento.target.value)}
          onKeyDown={(evento) => evento.key === 'Enter' && enviar()}
          placeholder="Añade una tarea y pulsa Intro"
          className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-tinta-3"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5 text-[12.5px]">
        <div className="flex items-center gap-1 rounded-xl border border-borde bg-fondo p-1">
          {PRIORIDADES.map((valor) => (
            <button
              key={valor}
              onClick={() => setPrioridad(valor)}
              className={unir('flex h-7 items-center gap-1.5 rounded-lg px-2.5 transition', prioridad === valor ? 'bg-elevado text-tinta' : 'text-tinta-3 hover:text-tinta')}
            >
              <Flag className="size-3" style={{ color: PRIORIDAD[valor].color }} fill={valor === 'alta' ? 'currentColor' : 'none'} />
              {PRIORIDAD[valor].nombre}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-borde bg-fondo p-1">
          {[
            { texto: 'Hoy', valor: hoy },
            { texto: 'Mañana', valor: sumarDias(hoy, 1) },
            { texto: 'Sin fecha', valor: '' },
          ].map((opcion) => (
            <button
              key={opcion.texto}
              onClick={() => setFecha(opcion.valor)}
              className={unir('h-7 rounded-lg px-2.5 transition', fecha === opcion.valor ? 'bg-elevado text-tinta' : 'text-tinta-3 hover:text-tinta')}
            >
              {opcion.texto}
            </button>
          ))}
          <input
            type="date"
            value={fecha}
            onChange={(evento) => setFecha(evento.target.value)}
            className="h-7 rounded-lg bg-transparent px-2 text-tinta-2 outline-none"
          />
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-borde bg-fondo px-3">
          <span className="size-2 rounded-full" style={{ background: colorDeLista(nombreLista || 'Personal') }} />
          <input
            list="listas-sugeridas"
            value={nombreLista}
            onChange={(evento) => setNombreLista(evento.target.value)}
            className="h-9 w-28 bg-transparent outline-none"
            aria-label="Lista"
          />
          <datalist id="listas-sugeridas">
            {LISTAS_SUGERIDAS.map((nombre) => (
              <option key={nombre} value={nombre} />
            ))}
          </datalist>
        </div>
        <Boton variante="primario" tamano="pequeno" className="ml-auto" onClick={enviar} disabled={!titulo.trim()}>
          Añadir
        </Boton>
      </div>
    </div>
  );
}

type FrecuenciaElegida = 'no' | RecordatorioTarea['frecuencia'];

/** Como Campo, pero sin <label>: para grupos de botones (un clic en el título no pulsa el primero). */
function Grupo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={etiqueta}>
      <p className="mb-1.5 text-[12.5px] font-medium text-tinta-2">{etiqueta}</p>
      {children}
      {ayuda && <p className="mt-1.5 text-xs leading-relaxed text-tinta-3">{ayuda}</p>}
    </div>
  );
}

function DetalleTarea({ tarea, onCerrar }: { tarea: Tarea; onCerrar: () => void }) {
  const editar = useEditarTarea();
  const borrar = useBorrarTarea();
  const completar = useCompletarTarea();
  const [titulo, setTitulo] = useState(tarea.titulo);
  const [descripcion, setDescripcion] = useState(tarea.descripcion ?? '');
  const [lista, setLista] = useState(tarea.lista);
  const [prioridad, setPrioridad] = useState<Prioridad>(tarea.prioridad);
  const [fecha, setFecha] = useState(tarea.fechaLimite ?? '');
  const [frecuencia, setFrecuencia] = useState<FrecuenciaElegida>(tarea.recordatorio?.frecuencia ?? 'no');
  const [hora, setHora] = useState(tarea.recordatorio?.hora ?? '09:00');
  const [dia, setDia] = useState(tarea.recordatorio?.dia ?? diaSemanaIso(fechaLocal()));

  // El recordatorio solo existe sin fecha.
  const recordatorio =
    fecha || frecuencia === 'no' ? null : { frecuencia, hora: hora || '09:00', dia: frecuencia === 'semanal' ? dia : null };
  const recordatorioCambiado =
    (recordatorio === null) !== (tarea.recordatorio === null) ||
    (recordatorio !== null &&
      tarea.recordatorio !== null &&
      (recordatorio.frecuencia !== tarea.recordatorio.frecuencia ||
        recordatorio.hora !== tarea.recordatorio.hora ||
        recordatorio.dia !== tarea.recordatorio.dia));

  const cambiado =
    titulo !== tarea.titulo ||
    descripcion !== (tarea.descripcion ?? '') ||
    lista !== tarea.lista ||
    prioridad !== tarea.prioridad ||
    fecha !== (tarea.fechaLimite ?? '') ||
    recordatorioCambiado;
  const hoy = fechaLocal();

  return (
    <aside className="tarjeta sticky top-6 w-[380px] animate-aparecer p-6">
      <div className="flex items-start gap-3">
        <Casilla
          marcada={tarea.completada}
          tamano={26}
          etiqueta="Completar"
          onCambiar={(completada) => completar.mutate({ id: tarea.id, completada })}
        />
        <textarea
          value={titulo}
          onChange={(evento) => setTitulo(evento.target.value)}
          rows={2}
          className="titulo-display min-h-[56px] flex-1 resize-none bg-transparent text-[22px] leading-snug outline-none"
        />
        <button onClick={onCerrar} className="rounded-lg p-1.5 text-tinta-3 hover:bg-hover hover:text-tinta" aria-label="Cerrar">
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-5 flex flex-col gap-4">
        <Campo etiqueta="Notas">
          <textarea
            value={descripcion}
            onChange={(evento) => setDescripcion(evento.target.value)}
            rows={4}
            placeholder="Añade detalles…"
            className="entrada w-full resize-none"
          />
        </Campo>
        <Campo etiqueta="Prioridad">
          <Segmentado
            valor={prioridad}
            onCambiar={setPrioridad}
            opciones={PRIORIDADES.map((valor) => ({ valor, texto: PRIORIDAD[valor].nombre }))}
          />
        </Campo>
        <Grupo etiqueta="Fecha límite">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-borde bg-fondo p-1 text-[12.5px]">
            {[
              { texto: 'Hoy', valor: hoy },
              { texto: 'Mañana', valor: sumarDias(hoy, 1) },
              { texto: 'Sin fecha', valor: '' },
            ].map((opcion) => (
              <button
                key={opcion.texto}
                onClick={() => setFecha(opcion.valor)}
                className={unir('h-7 rounded-lg px-2.5 transition', fecha === opcion.valor ? 'bg-elevado text-tinta' : 'text-tinta-3 hover:text-tinta')}
              >
                {opcion.texto}
              </button>
            ))}
            <input
              type="date"
              value={fecha}
              onChange={(evento) => setFecha(evento.target.value)}
              aria-label="Otra fecha"
              className="h-7 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-tinta-2 outline-none"
            />
          </div>
        </Grupo>
        {fecha === '' && (
          <Grupo etiqueta="Recordatorio" ayuda={recordatorio ? `${describirRecordatorio(recordatorio)}, con un aviso en este equipo mientras la app esté abierta.` : 'Sin fecha, puede avisarte cada día o cada semana.'}>
            <Segmentado
              valor={frecuencia}
              onCambiar={setFrecuencia}
              opciones={[
                { valor: 'no', texto: 'No' },
                { valor: 'diario', texto: 'Cada día' },
                { valor: 'semanal', texto: 'Cada semana' },
              ]}
            />
            {frecuencia !== 'no' && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                {frecuencia === 'semanal' && (
                  <div className="flex gap-1" role="radiogroup" aria-label="Día de la semana">
                    {DIAS_SEMANA.map((nombre, i) => (
                      <button
                        key={nombre}
                        role="radio"
                        aria-checked={dia === i + 1}
                        aria-label={nombre}
                        title={nombre}
                        onClick={() => setDia(i + 1)}
                        className={unir(
                          'grid size-8 place-items-center rounded-lg border text-[12px] font-medium uppercase transition',
                          dia === i + 1 ? 'border-acento/60 bg-acento/15 text-tinta' : 'border-borde text-tinta-3 hover:text-tinta',
                        )}
                      >
                        {nombre === 'miércoles' ? 'X' : nombre.charAt(0)}
                      </button>
                    ))}
                  </div>
                )}
                <input
                  type="time"
                  value={hora}
                  onChange={(evento) => setHora(evento.target.value)}
                  aria-label="Hora del aviso"
                  className="entrada h-8 w-[136px] py-0"
                />
              </div>
            )}
          </Grupo>
        )}
        <Campo etiqueta="Lista">
          <input list="listas-sugeridas" value={lista} onChange={(evento) => setLista(evento.target.value)} className="entrada w-full" />
        </Campo>
      </div>
      <p className="mt-5 text-[12px] text-tinta-3">
        Creada {haceTiempo(tarea.creadoEn)}
        {tarea.completadaEn ? ` · completada ${haceTiempo(tarea.completadaEn)}` : ''}
      </p>
      <div className="mt-5 flex items-center gap-2 border-t border-linea pt-5">
        <Boton
          variante="peligro"
          tamano="pequeno"
          onClick={() => {
            borrar.mutate(tarea.id);
            onCerrar();
          }}
        >
          <Trash2 className="size-3.5" /> Borrar
        </Boton>
        <Boton
          variante="primario"
          tamano="pequeno"
          className="ml-auto"
          disabled={!cambiado || !titulo.trim() || editar.isPending}
          onClick={() =>
            editar.mutate({
              id: tarea.id,
              titulo: titulo.trim(),
              descripcion: descripcion.trim() || null,
              lista: lista.trim() || 'Personal',
              prioridad,
              fechaLimite: fecha || null,
              recordatorio,
            })
          }
        >
          Guardar cambios
        </Boton>
      </div>
    </aside>
  );
}

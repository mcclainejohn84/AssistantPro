import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CATEGORIAS_CITA, fechaLocal, instanteLocal, sumarDias, type CategoriaCita, type Cita } from '@asistente/shared';
import { CATEGORIA } from '@/lib/colores';
import { useBorrarCita, useCrearCita, useEditarCita } from '@/lib/consultas';
import { hora } from '@/lib/formato';
import { Boton, Campo, Modal, unir } from './ui';

/** Crear o editar un evento del calendario. */
export function FormularioEvento({
  abierto,
  onCerrar,
  cita,
  fechaInicial,
}: {
  abierto: boolean;
  onCerrar: () => void;
  cita?: Cita | null;
  fechaInicial?: string;
}) {
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={cita ? 'Editar evento' : 'Nuevo evento'} ancho={560}>
      {abierto && <Contenido key={cita?.id ?? fechaInicial} cita={cita ?? null} fechaInicial={fechaInicial} onCerrar={onCerrar} />}
    </Modal>
  );
}

function Contenido({ cita, fechaInicial, onCerrar }: { cita: Cita | null; fechaInicial?: string; onCerrar: () => void }) {
  const crear = useCrearCita();
  const editar = useEditarCita();
  const borrar = useBorrarCita();

  const [titulo, setTitulo] = useState(cita?.titulo ?? '');
  const [fecha, setFecha] = useState(cita ? fechaLocal(new Date(cita.inicio)) : (fechaInicial ?? fechaLocal()));
  const [fechaFin, setFechaFin] = useState(cita ? fechaLocal(new Date(cita.fin)) : (fechaInicial ?? fechaLocal()));
  const [todoElDia, setTodoElDia] = useState(cita?.todoElDia ?? false);
  const [desde, setDesde] = useState(cita && !cita.todoElDia ? hora(cita.inicio) : '10:00');
  const [hasta, setHasta] = useState(cita && !cita.todoElDia ? hora(cita.fin) : '11:00');
  const [categoria, setCategoria] = useState<CategoriaCita>(cita?.categoria ?? 'personal');
  const [lugar, setLugar] = useState(cita?.lugar ?? '');
  const [descripcion, setDescripcion] = useState(cita?.descripcion ?? '');
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    if (!titulo.trim()) return setError('Ponle un título al evento');
    const inicio = todoElDia ? instanteLocal(fecha, '00:00') : instanteLocal(fecha, desde);
    const fin = todoElDia
      ? new Date(instanteLocal(sumarDias(fechaFin < fecha ? fecha : fechaFin, 1), '00:00').getTime() - 60_000)
      : instanteLocal(fecha, hasta);
    if (fin < inicio) return setError('La hora de fin es anterior a la de inicio');
    const datos = {
      titulo: titulo.trim(),
      categoria,
      todoElDia,
      lugar: lugar.trim() || null,
      descripcion: descripcion.trim() || null,
      inicio: inicio.toISOString(),
      fin: fin.toISOString(),
    };
    if (cita) await editar.mutateAsync({ id: cita.id, ...datos });
    else await crear.mutateAsync(datos);
    onCerrar();
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        void guardar().catch(() => undefined);
      }}
    >
      <input
        autoFocus
        value={titulo}
        onChange={(evento) => setTitulo(evento.target.value)}
        placeholder="Título del evento"
        className="entrada titulo-display h-14 text-[20px]"
      />
      <div className="flex flex-wrap gap-2">
        {CATEGORIAS_CITA.map((valor) => (
          <button
            type="button"
            key={valor}
            onClick={() => setCategoria(valor)}
            className={unir('flex h-8 items-center gap-2 rounded-full border px-3 text-[12.5px] transition', categoria === valor ? 'text-tinta' : 'border-borde text-tinta-3 hover:text-tinta')}
            style={categoria === valor ? { borderColor: CATEGORIA[valor].color, background: `color-mix(in oklab, ${CATEGORIA[valor].color} 14%, transparent)` } : undefined}
          >
            <span className="size-2 rounded-full" style={{ background: CATEGORIA[valor].color }} />
            {CATEGORIA[valor].nombre}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_auto] items-end gap-3">
        <Campo etiqueta="Día">
          <input type="date" value={fecha} onChange={(evento) => setFecha(evento.target.value)} className="entrada w-full" />
        </Campo>
        <label className="flex h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border border-borde bg-fondo px-3 text-[13px] text-tinta-2">
          <input type="checkbox" checked={todoElDia} onChange={(evento) => setTodoElDia(evento.target.checked)} className="accent-[#ffb547]" />
          Todo el día
        </label>
      </div>
      {todoElDia ? (
        <Campo etiqueta="Hasta (incluido)">
          <input type="date" value={fechaFin} min={fecha} onChange={(evento) => setFechaFin(evento.target.value)} className="entrada w-full" />
        </Campo>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Campo etiqueta="Empieza">
            <input type="time" value={desde} onChange={(evento) => setDesde(evento.target.value)} className="entrada w-full" />
          </Campo>
          <Campo etiqueta="Termina">
            <input type="time" value={hasta} onChange={(evento) => setHasta(evento.target.value)} className="entrada w-full" />
          </Campo>
        </div>
      )}
      <Campo etiqueta="Lugar">
        <input value={lugar} onChange={(evento) => setLugar(evento.target.value)} placeholder="Opcional" className="entrada w-full" />
      </Campo>
      <Campo etiqueta="Notas">
        <textarea value={descripcion} onChange={(evento) => setDescripcion(evento.target.value)} rows={3} placeholder="Opcional" className="entrada w-full resize-none" />
      </Campo>
      {error && <p className="text-[13px] text-peligro">{error}</p>}
      <div className="mt-1 flex items-center gap-2">
        {cita && (
          <Boton
            type="button"
            variante="peligro"
            onClick={() => {
              borrar.mutate(cita.id);
              onCerrar();
            }}
          >
            <Trash2 className="size-4" /> Borrar
          </Boton>
        )}
        <Boton type="button" variante="fantasma" className="ml-auto" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="primario" disabled={crear.isPending || editar.isPending}>
          {cita ? 'Guardar' : 'Crear evento'}
        </Boton>
      </div>
    </form>
  );
}

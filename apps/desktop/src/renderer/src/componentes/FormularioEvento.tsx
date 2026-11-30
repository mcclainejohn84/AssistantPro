import { useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import {
  CATEGORIAS,
  CATEGORIAS_CITA,
  fechaLocal,
  instanteLocal,
  NOMBRE_COLOR,
  sumarDias,
  type CategoriaCita,
  type Cita,
  type Color,
  type Icono,
} from '@asistente/shared';
import { CATEGORIA, colorEvento } from '@/lib/colores';
import { useBorrarCita, useCrearCita, useEditarCita } from '@/lib/consultas';
import { hora } from '@/lib/formato';
import { ICONO, iconoEvento } from './iconos';
import { MuestraAspecto, SelectorColor, SelectorIcono } from './selectores';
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
  const [color, setColor] = useState<Color | null>(cita?.color ?? null);
  const [icono, setIcono] = useState<Icono | null>(cita?.icono ?? null);
  const [verAspecto, setVerAspecto] = useState(Boolean(cita?.color || cita?.icono));
  const aspecto = { color, icono, categoria };
  const colorFinal = colorEvento(aspecto);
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
      color,
      icono,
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
      <div className="flex items-center gap-3">
        <MuestraAspecto icono={iconoEvento(aspecto)} color={colorFinal} />
        <input
          autoFocus
          value={titulo}
          onChange={(evento) => setTitulo(evento.target.value)}
          placeholder="Título del evento"
          className="entrada titulo-display h-14 min-w-0 flex-1 text-[20px]"
        />
      </div>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Categoría">
        {CATEGORIAS_CITA.map((valor) => {
          const Dibujo = ICONO[CATEGORIAS[valor].icono];
          const tono = CATEGORIA[valor].color;
          const activa = categoria === valor;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={activa}
              key={valor}
              onClick={() => setCategoria(valor)}
              className={unir('flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition', activa ? 'text-tinta' : 'border-borde text-tinta-3 hover:text-tinta')}
              style={activa ? { borderColor: tono, background: `color-mix(in oklab, ${tono} 14%, transparent)` } : undefined}
            >
              <Dibujo className="size-3.5" style={{ color: tono }} />
              {CATEGORIA[valor].nombre}
            </button>
          );
        })}
      </div>
      <div className="rounded-xl border border-borde">
        <button
          type="button"
          aria-expanded={verAspecto}
          onClick={() => setVerAspecto(!verAspecto)}
          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[13px] text-tinta-2 transition hover:text-tinta"
        >
          <span className="size-3 rounded-full" style={{ background: colorFinal }} />
          <span className="font-medium">Color e icono</span>
          <span className="text-tinta-3">
            · {color || icono ? [color && NOMBRE_COLOR[color], icono && 'icono propio'].filter(Boolean).join(', ') : 'según la categoría'}
          </span>
          <ChevronDown className={unir('ml-auto size-4 transition-transform', verAspecto && 'rotate-180')} />
        </button>
        {verAspecto && (
          <div className="flex flex-col gap-4 border-t border-linea px-3.5 pt-3.5 pb-4">
            <SelectorColor valor={color} onCambiar={setColor} automatico={{ color: CATEGORIAS[categoria].color, nombre: CATEGORIA[categoria].nombre }} />
            <SelectorIcono
              valor={icono}
              onCambiar={setIcono}
              color={colorFinal}
              automatico={{ icono: CATEGORIAS[categoria].icono, nombre: CATEGORIA[categoria].nombre }}
            />
            <p className="text-xs text-tinta-3">Con Google Calendar conectado, el color también se ve allí (con el más parecido de los 11 de Google). El icono solo se ve en AssistantPro.</p>
          </div>
        )}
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

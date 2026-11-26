import { useState } from 'react';
import { Archive, Flame, Pencil, Plus, Target, Trash2, Trophy } from 'lucide-react';
import {
  COLORES,
  DIAS_SEMANA,
  diaSemanaIso,
  fechaLocal,
  ICONOS_HABITO,
  PUNTOS,
  sumarDias,
  TODOS_LOS_DIAS,
  type Color,
  type HabitoConEstadisticas,
  type IconoHabito,
} from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Anillo, MapaCalor } from '@/componentes/graficos';
import { ICONO_HABITO } from '@/componentes/iconos';
import { Boton, Campo, Cargando, Casilla, Modal, unir, Vacio } from '@/componentes/ui';
import { COLOR } from '@/lib/colores';
import { useBorrarHabito, useCrearHabito, useEditarHabito, useHabitos, useMarcarHabito } from '@/lib/consultas';

const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

function describirDias(dias: number[]): string {
  if (dias.length === 7) return 'Todos los días';
  if (dias.join() === '1,2,3,4,5') return 'De lunes a viernes';
  if (dias.join() === '6,7') return 'Fines de semana';
  return dias.map((dia) => DIAS_SEMANA[dia - 1]?.slice(0, 3)).join(' · ');
}

export function Habitos({ onCapturar }: PropsPagina) {
  const { data: habitos, isLoading } = useHabitos();
  const [formulario, setFormulario] = useState<{ abierto: boolean; habito: HabitoConEstadisticas | null }>({ abierto: false, habito: null });

  const hoy = fechaLocal();
  const deHoy = (habitos ?? []).filter((habito) => habito.tocaHoy);
  const hechos = deHoy.filter((habito) => habito.hechoHoy).length;
  const mejor = Math.max(0, ...(habitos ?? []).map((habito) => habito.rachaActual));

  // Cumplimiento de los últimos 7 días: hábitos hechos / hábitos que tocaban.
  const semana = Array.from({ length: 7 }, (_, i) => {
    const fecha = sumarDias(hoy, i - 6);
    const tocaban = (habitos ?? []).filter((habito) => habito.dias.includes(diaSemanaIso(fecha)));
    const cumplidos = tocaban.filter((habito) => habito.historial.includes(fecha)).length;
    return { fecha, valor: tocaban.length === 0 ? 0 : cumplidos / tocaban.length, cumplidos, total: tocaban.length };
  });

  return (
    <>
      <Cabecera
        titulo="Hábitos"
        subtitulo="Tus tareas diarias permanentes. Cada día cumplido suma a la racha."
        onCapturar={onCapturar}
        acciones={
          <Boton variante="primario" onClick={() => setFormulario({ abierto: true, habito: null })}>
            <Plus className="size-4" /> Nuevo hábito
          </Boton>
        }
      />

      <div className="px-10">
        <section className="tarjeta mb-5 grid animate-aparecer grid-cols-[auto_1fr_auto] items-center gap-10 px-9 py-7">
          <div className="flex items-center gap-5">
            <Anillo valor={deHoy.length === 0 ? 0 : hechos / deHoy.length} tamano={104} grosor={9}>
              <p className="cifra text-[26px] font-semibold">
                {hechos}
                <span className="text-[16px] text-tinta-3">/{deHoy.length}</span>
              </p>
            </Anillo>
            <div>
              <p className="text-[12px] font-semibold tracking-[0.14em] text-tinta-3 uppercase">Hoy</p>
              <p className="titulo-display mt-1 text-[26px] leading-tight">
                {deHoy.length === 0 ? 'Hoy toca descansar' : hechos === deHoy.length ? '¡Día perfecto!' : `Te faltan ${deHoy.length - hechos}`}
              </p>
              <p className="mt-1 text-[13px] text-tinta-3">+{PUNTOS.habito} XP por hábito · +{PUNTOS.rachaSemanal} XP cada 7 días de racha</p>
            </div>
          </div>
          <div className="flex items-end justify-center gap-4">
            {semana.map((dia) => (
              <div key={dia.fecha} className="flex flex-col items-center gap-2">
                <div className="relative h-20 w-9 overflow-hidden rounded-xl bg-elevado">
                  <div
                    className="absolute right-0 bottom-0 left-0 rounded-xl transition-[height] duration-700"
                    style={{
                      height: `${dia.valor * 100}%`,
                      background: dia.valor === 1 ? 'linear-gradient(180deg, #ffb547, #ff8a3d)' : '#5a4f40',
                    }}
                  />
                </div>
                <span className={unir('text-[12px]', dia.fecha === hoy ? 'font-semibold text-acento' : 'text-tinta-3')}>
                  {LETRAS[diaSemanaIso(dia.fecha) - 1]}
                </span>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            <div className="rounded-2xl border border-linea bg-fondo/50 px-5 py-4">
              <p className="flex items-center gap-1.5 text-[12px] text-tinta-3">
                <Flame className="size-3.5 text-acento-2" fill="currentColor" /> Mejor racha activa
              </p>
              <p className="cifra mt-1 text-[28px] font-semibold">
                {mejor} <span className="text-[14px] font-normal text-tinta-3">días</span>
              </p>
            </div>
            <div className="rounded-2xl border border-linea bg-fondo/50 px-5 py-4">
              <p className="flex items-center gap-1.5 text-[12px] text-tinta-3">
                <Target className="size-3.5 text-verde" /> Cumplimiento 30 días
              </p>
              <p className="cifra mt-1 text-[28px] font-semibold">
                {habitos && habitos.length > 0 ? Math.round(habitos.reduce((suma, habito) => suma + habito.cumplimiento30, 0) / habitos.length) : 0}
                <span className="text-[14px] font-normal text-tinta-3">%</span>
              </p>
            </div>
          </div>
        </section>

        {isLoading ? (
          <Cargando filas={3} alto={220} />
        ) : !habitos || habitos.length === 0 ? (
          <div className="tarjeta">
            <Vacio
              icono={<Flame className="size-6" />}
              titulo="Aún no tienes hábitos"
              texto="Empieza por algo pequeño, como «15 minutos de ejercicio todos los días»."
              accion={
                <Boton variante="primario" onClick={() => setFormulario({ abierto: true, habito: null })}>
                  Crear el primero
                </Boton>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(480px,1fr))] gap-5">
            {habitos.map((habito, i) => (
              <TarjetaHabito key={habito.id} habito={habito} retraso={60 + i * 50} onEditar={() => setFormulario({ abierto: true, habito })} />
            ))}
            <button
              onClick={() => setFormulario({ abierto: true, habito: null })}
              className="group flex min-h-[232px] animate-aparecer flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-borde text-tinta-3 transition hover:border-acento/50 hover:text-tinta"
              style={{ animationDelay: `${60 + habitos.length * 50}ms` }}
            >
              <span className="grid size-12 place-items-center rounded-2xl bg-elevado transition group-hover:bg-acento/15 group-hover:text-acento">
                <Plus className="size-6" />
              </span>
              <span className="text-[15px] font-medium">Nuevo hábito</span>
              <span className="max-w-[280px] text-center text-[12.5px]">Ideas: dormir 8 horas, caminar 8.000 pasos, aprender inglés 15 minutos…</span>
            </button>
          </div>
        )}
      </div>

      <FormularioHabito
        abierto={formulario.abierto}
        habito={formulario.habito}
        onCerrar={() => setFormulario({ abierto: false, habito: null })}
      />
    </>
  );
}

function TarjetaHabito({ habito, retraso, onEditar }: { habito: HabitoConEstadisticas; retraso: number; onEditar: () => void }) {
  const marcar = useMarcarHabito();
  const editar = useEditarHabito();
  const color = COLOR[habito.color];
  const Icono = ICONO_HABITO[habito.icono];

  return (
    <section
      className="tarjeta group relative animate-aparecer overflow-hidden p-6"
      style={{
        animationDelay: `${retraso}ms`,
        background: habito.hechoHoy ? `linear-gradient(160deg, color-mix(in oklab, ${color} 9%, #1a1816), #1a1816 55%)` : undefined,
      }}
    >
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl" style={{ background: `color-mix(in oklab, ${color} 15%, transparent)`, color }}>
          <Icono className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="titulo-display truncate text-[22px] leading-tight">{habito.nombre}</h3>
          <p className="mt-1 text-[12.5px] text-tinta-3">
            {describirDias(habito.dias)}
            {habito.objetivo ? ` · ${habito.objetivo}` : ''}
            {!habito.tocaHoy && ' · hoy no toca'}
          </p>
        </div>
        <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
          <button onClick={onEditar} className="rounded-lg p-2 text-tinta-3 hover:bg-hover hover:text-tinta" title="Editar">
            <Pencil className="size-4" />
          </button>
          <button
            onClick={() => editar.mutate({ id: habito.id, archivado: true })}
            className="rounded-lg p-2 text-tinta-3 hover:bg-hover hover:text-tinta"
            title="Archivar"
          >
            <Archive className="size-4" />
          </button>
        </div>
        <Casilla
          marcada={habito.hechoHoy}
          color={color}
          tamano={44}
          etiqueta={`Marcar ${habito.nombre}`}
          onCambiar={(hecho) => marcar.mutate({ id: habito.id, hecho })}
        />
      </div>

      <div className="mt-6 grid grid-cols-[auto_1fr] items-end gap-7">
        <div className="flex flex-col gap-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11.5px] text-tinta-3">
              <Flame className="size-3.5" style={{ color: habito.rachaActual > 0 ? '#ff8a3d' : undefined }} fill={habito.rachaActual > 0 ? '#ff8a3d' : 'none'} /> Racha
            </p>
            <p className="cifra text-[30px] leading-tight font-semibold">{habito.rachaActual}</p>
          </div>
          <div className="flex gap-5 text-[12px]">
            <div>
              <p className="flex items-center gap-1 text-tinta-3">
                <Trophy className="size-3" /> Mejor
              </p>
              <p className="cifra mt-0.5 text-[15px] font-semibold">{habito.mejorRacha}</p>
            </div>
            <div>
              <p className="text-tinta-3">30 días</p>
              <p className="cifra mt-0.5 text-[15px] font-semibold">{habito.cumplimiento30}%</p>
            </div>
          </div>
        </div>
        <div className="flex justify-end">
          <MapaCalor hechos={habito.historial} dias={habito.dias} color={color} semanas={8} celda={15} />
        </div>
      </div>
    </section>
  );
}

function FormularioHabito({ abierto, habito, onCerrar }: { abierto: boolean; habito: HabitoConEstadisticas | null; onCerrar: () => void }) {
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={habito ? 'Editar hábito' : 'Nuevo hábito'} ancho={560}>
      {abierto && <ContenidoHabito key={habito?.id ?? 'nuevo'} habito={habito} onCerrar={onCerrar} />}
    </Modal>
  );
}

function ContenidoHabito({ habito, onCerrar }: { habito: HabitoConEstadisticas | null; onCerrar: () => void }) {
  const crear = useCrearHabito();
  const editar = useEditarHabito();
  const borrar = useBorrarHabito();
  const [nombre, setNombre] = useState(habito?.nombre ?? '');
  const [objetivo, setObjetivo] = useState(habito?.objetivo ?? '');
  const [icono, setIcono] = useState<IconoHabito>(habito?.icono ?? 'dumbbell');
  const [color, setColor] = useState<Color>(habito?.color ?? 'verde');
  const [dias, setDias] = useState<number[]>(habito?.dias ?? TODOS_LOS_DIAS);

  const guardar = async () => {
    if (!nombre.trim() || dias.length === 0) return;
    const datos = { nombre: nombre.trim(), objetivo: objetivo.trim() || null, icono, color, dias };
    if (habito) await editar.mutateAsync({ id: habito.id, ...datos });
    else await crear.mutateAsync(datos);
    onCerrar();
  };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(evento) => {
        evento.preventDefault();
        void guardar().catch(() => undefined);
      }}
    >
      <input
        autoFocus
        value={nombre}
        onChange={(evento) => setNombre(evento.target.value)}
        placeholder="Por ejemplo: 15 minutos de ejercicio"
        className="entrada titulo-display h-14 text-[20px]"
      />
      <Campo etiqueta="Objetivo (opcional)">
        <input value={objetivo} onChange={(evento) => setObjetivo(evento.target.value)} placeholder="15 min, 20 páginas, 2 litros…" className="entrada w-full" />
      </Campo>
      <Campo etiqueta="Qué días">
        <div className="flex gap-2">
          {LETRAS.map((letra, i) => {
            const dia = i + 1;
            const activo = dias.includes(dia);
            return (
              <button
                type="button"
                key={letra}
                onClick={() => setDias(activo ? dias.filter((d) => d !== dia) : [...dias, dia].sort())}
                className={unir('grid size-10 place-items-center rounded-xl border text-[13px] font-semibold transition', activo ? 'border-acento bg-acento/15 text-acento' : 'border-borde text-tinta-3 hover:text-tinta')}
              >
                {letra}
              </button>
            );
          })}
        </div>
      </Campo>
      <Campo etiqueta="Icono">
        <div className="flex flex-wrap gap-2">
          {ICONOS_HABITO.map((valor) => {
            const Icono = ICONO_HABITO[valor];
            return (
              <button
                type="button"
                key={valor}
                onClick={() => setIcono(valor)}
                className={unir('grid size-10 place-items-center rounded-xl border transition', icono === valor ? 'text-tinta' : 'border-borde text-tinta-3 hover:text-tinta')}
                style={icono === valor ? { borderColor: COLOR[color], background: `color-mix(in oklab, ${COLOR[color]} 15%, transparent)`, color: COLOR[color] } : undefined}
              >
                <Icono className="size-[18px]" />
              </button>
            );
          })}
        </div>
      </Campo>
      <Campo etiqueta="Color">
        <div className="flex gap-2.5">
          {COLORES.map((valor) => (
            <button
              type="button"
              key={valor}
              onClick={() => setColor(valor)}
              className="size-8 rounded-full transition"
              style={{ background: COLOR[valor], boxShadow: color === valor ? `0 0 0 3px #1a1816, 0 0 0 5px ${COLOR[valor]}` : undefined }}
              aria-label={valor}
            />
          ))}
        </div>
      </Campo>
      <div className="flex items-center gap-2 pt-1">
        {habito && (
          <Boton
            type="button"
            variante="peligro"
            onClick={() => {
              borrar.mutate(habito.id);
              onCerrar();
            }}
          >
            <Trash2 className="size-4" /> Borrar
          </Boton>
        )}
        <Boton type="button" variante="fantasma" className="ml-auto" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton type="submit" variante="primario" disabled={!nombre.trim() || dias.length === 0}>
          {habito ? 'Guardar' : 'Crear hábito'}
        </Boton>
      </div>
    </form>
  );
}

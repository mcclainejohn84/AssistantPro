import { useState } from 'react';
import { ArrowUpRight, Newspaper, Plus, RefreshCw, SlidersHorizontal, Trash2, WifiOff } from 'lucide-react';
import { COLORES, type Color, type Interes, type Noticia } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Boton, Campo, Cargando, Modal, Pildora, Segmentado, unir, Vacio } from '@/componentes/ui';
import { abrirEnlace } from '@/lib/api';
import { COLOR } from '@/lib/colores';
import { useBorrarInteres, useCrearInteres, useEditarInteres, useIntereses, useNoticias } from '@/lib/consultas';
import { conMayuscula, haceTiempo, hora } from '@/lib/formato';

type Idioma = 'todos' | 'es' | 'en';

export function Noticias({ onCapturar }: PropsPagina) {
  const [idioma, setIdioma] = useState<Idioma>('todos');
  const [interes, setInteres] = useState<string | null>(null);
  const [gestionar, setGestionar] = useState(false);
  const { data: feed, isLoading, refetch, isFetching } = useNoticias(idioma, interes ?? undefined);
  const { data: intereses } = useIntereses();
  const activos = (intereses ?? []).filter((tema) => tema.activo);

  const [destacada, ...resto] = feed?.noticias ?? [];

  return (
    <>
      <Cabecera
        titulo="Noticias"
        subtitulo="Lo que pasa en los temas que te importan, en español y en inglés."
        onCapturar={onCapturar}
        acciones={
          <Boton onClick={() => setGestionar(true)}>
            <SlidersHorizontal className="size-4" /> Mis temas
          </Boton>
        }
      />

      <div className="px-10">
        <div className="mb-6 flex animate-aparecer flex-wrap items-center gap-3">
          <div className="flex flex-wrap gap-2">
            <BotonTema activo={interes === null} onClick={() => setInteres(null)} color="#f4efe6">
              Todos
            </BotonTema>
            {activos.map((tema) => (
              <BotonTema key={tema.id} activo={interes === tema.id} onClick={() => setInteres(tema.id)} color={COLOR[tema.color]}>
                <span className="size-2 rounded-full" style={{ background: COLOR[tema.color] }} />
                {tema.nombre}
              </BotonTema>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3">
            {feed && (
              <span className="text-[12.5px] text-tinta-3">Actualizado a las {hora(feed.actualizadoEn)}</span>
            )}
            <button
              onClick={() => void refetch()}
              className="grid size-10 place-items-center rounded-xl border border-borde bg-panel text-tinta-2 hover:text-tinta"
              title="Actualizar"
            >
              <RefreshCw className={unir('size-4', isFetching && 'animate-spin')} />
            </button>
            <Segmentado<Idioma>
              valor={idioma}
              onCambiar={setIdioma}
              opciones={[
                { valor: 'todos', texto: 'Todos' },
                { valor: 'es', texto: 'Español' },
                { valor: 'en', texto: 'English' },
              ]}
            />
          </div>
        </div>

        {feed?.origen === 'ejemplo' && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-acento/25 bg-acento/8 px-5 py-3.5 text-[13.5px] text-tinta-2">
            <WifiOff className="size-4 text-acento" />
            No hay conexión con el servicio de noticias, así que ves titulares de ejemplo. Con internet aparecerán las noticias reales.
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-3 gap-5">
            <Cargando filas={2} alto={200} />
            <Cargando filas={2} alto={200} />
            <Cargando filas={2} alto={200} />
          </div>
        ) : !destacada ? (
          <div className="tarjeta">
            <Vacio
              icono={<Newspaper className="size-6" />}
              titulo="No hay noticias"
              texto="Activa algún tema o añade uno nuevo para ver noticias."
              accion={<Boton onClick={() => setGestionar(true)}>Elegir temas</Boton>}
            />
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-5">
            <TarjetaNoticia noticia={destacada} destacada />
            {resto.map((noticia, i) => (
              <TarjetaNoticia key={noticia.id} noticia={noticia} retraso={Math.min(i, 12) * 30} />
            ))}
          </div>
        )}
      </div>

      <Modal abierto={gestionar} onCerrar={() => setGestionar(false)} titulo="Mis temas" ancho={640}>
        <GestorTemas intereses={intereses ?? []} />
      </Modal>
    </>
  );
}

function BotonTema({ activo, onClick, color, children }: { activo: boolean; onClick: () => void; color: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={unir('flex h-9 items-center gap-2 rounded-full border px-4 text-[13px] font-medium transition', activo ? 'text-tinta' : 'border-borde bg-panel text-tinta-2 hover:text-tinta')}
      style={activo ? { borderColor: color, background: `color-mix(in oklab, ${color} 14%, transparent)` } : undefined}
    >
      {children}
    </button>
  );
}

function TarjetaNoticia({ noticia, destacada = false, retraso = 0 }: { noticia: Noticia; destacada?: boolean; retraso?: number }) {
  const color = COLOR[noticia.color];
  return (
    <button
      onClick={() => abrirEnlace(noticia.enlace)}
      className={unir(
        'tarjeta group relative flex animate-aparecer flex-col overflow-hidden p-6 text-left transition hover:-translate-y-0.5 hover:border-borde',
        destacada ? 'col-span-2 row-span-2 min-h-[380px] justify-end p-9' : 'min-h-[190px]',
      )}
      style={{
        animationDelay: `${retraso}ms`,
        ...(destacada
          ? { background: `radial-gradient(90% 80% at 0% 0%, color-mix(in oklab, ${color} 24%, transparent), transparent 60%), linear-gradient(160deg, #23201c, #171513)` }
          : {}),
      }}
    >
      <div className={unir('flex items-center gap-2', destacada && 'mb-auto')}>
        <Pildora color={color}>{noticia.interes}</Pildora>
        <span className="rounded-md border border-borde px-1.5 py-0.5 text-[10.5px] font-semibold text-tinta-3">{noticia.idioma.toUpperCase()}</span>
        <ArrowUpRight className="ml-auto size-4 text-tinta-3 opacity-0 transition group-hover:opacity-100" />
      </div>
      <p
        className={unir(
          'titulo-display transition group-hover:text-acento',
          destacada ? 'mt-10 text-[36px] leading-[1.15]' : 'mt-4 line-clamp-3 text-[18px] leading-snug',
        )}
      >
        {noticia.titulo}
      </p>
      <p className={unir('text-[12.5px] text-tinta-3', destacada ? 'mt-5' : 'mt-auto pt-4')}>
        <span className="font-medium text-tinta-2">{noticia.fuente}</span> · {conMayuscula(haceTiempo(noticia.publicadaEn))}
      </p>
    </button>
  );
}

function GestorTemas({ intereses }: { intereses: Interes[] }) {
  const crear = useCrearInteres();
  const editar = useEditarInteres();
  const borrar = useBorrarInteres();
  const [nombre, setNombre] = useState('');
  const [consultaEs, setConsultaEs] = useState('');
  const [consultaEn, setConsultaEn] = useState('');
  const [color, setColor] = useState<Color>('azul');

  const anadir = () => {
    if (!nombre.trim() || (!consultaEs.trim() && !consultaEn.trim())) return;
    crear.mutate({ nombre: nombre.trim(), consultaEs: consultaEs.trim() || null, consultaEn: consultaEn.trim() || null, color, activo: true });
    setNombre('');
    setConsultaEs('');
    setConsultaEn('');
  };

  return (
    <div>
      <p className="text-[13.5px] text-tinta-2">
        Elige qué te interesa y qué no. Cada tema busca noticias en español, en inglés o en los dos.
      </p>
      <ul className="mt-5 flex flex-col gap-2">
        {intereses.map((tema) => (
          <li key={tema.id} className="flex items-center gap-3 rounded-2xl border border-linea bg-fondo/50 px-4 py-3">
            <span className="size-2.5 rounded-full" style={{ background: COLOR[tema.color] }} />
            <div className="min-w-0 flex-1">
              <p className={unir('text-[14px] font-medium', !tema.activo && 'text-tinta-3 line-through')}>{tema.nombre}</p>
              <p className="truncate text-[12px] text-tinta-3">
                {[tema.consultaEs && `ES: ${tema.consultaEs}`, tema.consultaEn && `EN: ${tema.consultaEn}`].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button
              onClick={() => editar.mutate({ id: tema.id, activo: !tema.activo })}
              className={unir('relative h-6 w-11 rounded-full transition', tema.activo ? 'bg-acento' : 'bg-hover')}
              aria-label={tema.activo ? 'Desactivar' : 'Activar'}
            >
              <span className={unir('absolute top-1 size-4 rounded-full bg-tinta transition-all', tema.activo ? 'left-6' : 'left-1')} />
            </button>
            <button onClick={() => borrar.mutate(tema.id)} className="rounded-lg p-2 text-tinta-3 hover:bg-hover hover:text-peligro" title="Borrar tema">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-6 rounded-2xl border border-dashed border-borde p-5">
        <p className="mb-4 text-[13px] font-semibold">Añadir un tema</p>
        <div className="grid grid-cols-3 gap-3">
          <Campo etiqueta="Nombre">
            <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} placeholder="Energía" className="entrada w-full" />
          </Campo>
          <Campo etiqueta="Buscar en español">
            <input value={consultaEs} onChange={(evento) => setConsultaEs(evento.target.value)} placeholder="energías renovables" className="entrada w-full" />
          </Campo>
          <Campo etiqueta="Buscar en inglés">
            <input value={consultaEn} onChange={(evento) => setConsultaEn(evento.target.value)} placeholder="renewable energy" className="entrada w-full" />
          </Campo>
        </div>
        <div className="mt-4 flex items-center gap-2.5">
          {COLORES.map((valor) => (
            <button
              key={valor}
              onClick={() => setColor(valor)}
              className="size-6 rounded-full"
              style={{ background: COLOR[valor], boxShadow: color === valor ? `0 0 0 2px #1a1816, 0 0 0 4px ${COLOR[valor]}` : undefined }}
              aria-label={valor}
            />
          ))}
          <Boton variante="primario" tamano="pequeno" className="ml-auto" onClick={anadir} disabled={!nombre.trim() || (!consultaEs.trim() && !consultaEn.trim())}>
            <Plus className="size-4" /> Añadir tema
          </Boton>
        </div>
      </div>
    </div>
  );
}

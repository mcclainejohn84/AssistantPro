import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, EyeOff, Languages, Loader2, Newspaper, Pencil, Plus, RefreshCw, SearchX, SlidersHorizontal, Trash2, WifiOff, X } from 'lucide-react';
import { COLORES, IDIOMAS, MAX_IDIOMAS, NOMBRE_COLOR, NOMBRE_IDIOMA, type Idioma, type Interes, type Noticia } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Boton, Cargando, Modal, Pildora, unir, Vacio } from '@/componentes/ui';
import { abrirEnlace } from '@/lib/api';
import { COLOR } from '@/lib/colores';
import {
  useAjustes,
  useBorrarInteres,
  useCrearInteres,
  useDescartarNoticia,
  useEditarInteres,
  useFuentesOcultas,
  useGuardarIdiomas,
  useIntereses,
  useNoticias,
} from '@/lib/consultas';
import { conMayuscula, haceTiempo, hora } from '@/lib/formato';

/** Lo que se puede hacer con una noticia que no interesa. */
interface Acciones {
  onQuitar: (noticia: Noticia) => void;
  onOcultarFuente: (noticia: Noticia) => void;
}

/** Noticias que se ven al principio y cuántas más con "Ver más". */
const AL_PRINCIPIO = 15;
const POR_TANDA = 12;

export function Noticias({ onCapturar }: PropsPagina) {
  const [interes, setInteres] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [cuantas, setCuantas] = useState(AL_PRINCIPIO);
  const { data: feed, isLoading, refetch, isFetching } = useNoticias(interes ?? undefined);
  const { data: intereses } = useIntereses();
  const { data: ajustes } = useAjustes();
  const activos = (intereses ?? []).filter((tema) => tema.activo);
  const idiomas = feed?.idiomas ?? ajustes?.idiomasNoticias ?? [];

  const descartar = useDescartarNoticia();
  const fuentes = useFuentesOcultas();
  const acciones: Acciones = {
    onQuitar: (noticia) => descartar.mutate(noticia.id),
    onOcultarFuente: (noticia) => fuentes.ocultar(noticia.fuente),
  };
  const visibles = feed?.noticias ?? [];
  const enVista = visibles.slice(0, cuantas);
  const [portada, ...resto] = enVista;
  const laterales = resto.slice(0, 2);
  const rejilla = resto.slice(2);
  const quedanMas = visibles.length > cuantas;
  // Temas que no han encontrado nada (solo se sabe con el feed de todos los temas, en vivo).
  const sinNoticias =
    interes === null && feed?.origen === 'en_vivo'
      ? new Set(activos.filter((tema) => !visibles.some((noticia) => noticia.interesId === tema.id)).map((tema) => tema.id))
      : new Set<string>();

  return (
    <>
      <Cabecera
        titulo="Noticias"
        subtitulo="Lo que pasa en tus temas, en tus idiomas. Si algo no te interesa, quítalo y sale otra."
        onCapturar={onCapturar}
        acciones={
          <Boton onClick={() => setPanel(true)}>
            <SlidersHorizontal className="size-4" /> Temas e idiomas
          </Boton>
        }
      />

      <div className="px-10 pb-12">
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
            <button
              onClick={() => setPanel(true)}
              className="flex h-10 items-center gap-2 rounded-xl border border-borde bg-panel px-3 text-[12.5px] text-tinta-2 transition hover:text-tinta"
              title="Tus idiomas"
            >
              <Languages className="size-4 text-tinta-3" />
              {idiomas.map((idioma) => idioma.toUpperCase()).join(' · ') || '…'}
            </button>
            {feed && <span className="text-[12.5px] text-tinta-3">Actualizado a las {hora(feed.actualizadoEn)}</span>}
            <button
              onClick={() => void refetch()}
              className="grid size-10 place-items-center rounded-xl border border-borde bg-panel text-tinta-2 hover:text-tinta"
              title="Actualizar"
            >
              <RefreshCw className={unir('size-4', isFetching && 'animate-spin')} />
            </button>
          </div>
        </div>

        {feed?.origen === 'ejemplo' && (
          <div className="mb-5 flex items-center gap-3 rounded-2xl border border-acento/25 bg-acento/8 px-5 py-3.5 text-[13.5px] text-tinta-2">
            <WifiOff className="size-4 text-acento" />
            No hay conexión con el servicio de noticias, así que ves titulares de ejemplo. Con internet aparecerán las noticias reales, con su foto.
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-3 gap-5">
            <div className="col-span-2">
              <Cargando filas={1} alto={440} />
            </div>
            <Cargando filas={2} alto={210} />
            <Cargando filas={1} alto={330} />
            <Cargando filas={1} alto={330} />
            <Cargando filas={1} alto={330} />
          </div>
        ) : !portada ? (
          <div className="tarjeta">
            <Vacio
              icono={<Newspaper className="size-6" />}
              titulo={activos.length === 0 ? 'Aún no tienes temas' : 'No hay más noticias por ahora'}
              texto={
                activos.length === 0
                  ? 'Escribe lo que te interesa (por ejemplo, Fórmula 1 o energía solar) y verás sus noticias en tus idiomas.'
                  : 'Has visto todo lo nuevo de tus temas. Vuelve en un rato o añade otro tema.'
              }
              accion={<Boton onClick={() => setPanel(true)}>{activos.length === 0 ? 'Añadir temas' : 'Temas e idiomas'}</Boton>}
            />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-5">
              <div key={portada.id} className="col-span-2 row-span-2 min-w-0">
                <Portada noticia={portada} acciones={acciones} />
              </div>
              {laterales.map((noticia) => (
                <div key={noticia.id} className="min-w-0">
                  <Lateral noticia={noticia} acciones={acciones} />
                </div>
              ))}
              {rejilla.map((noticia, i) => (
                <div key={noticia.id} className="min-w-0">
                  <Tarjeta noticia={noticia} acciones={acciones} retraso={Math.min(i, 9) * 35} />
                </div>
              ))}
            </div>
            <div className="mt-8 flex justify-center">
              {quedanMas ? (
                <Boton onClick={() => setCuantas((n) => n + POR_TANDA)}>Ver más noticias</Boton>
              ) : (
                <p className="text-[13px] text-tinta-3">
                  Eso es todo por ahora.{' '}
                  <button onClick={() => void refetch()} className="text-tinta-2 underline-offset-2 hover:text-tinta hover:underline">
                    Buscar más
                  </button>
                </p>
              )}
            </div>
          </>
        )}
      </div>

      <Modal abierto={panel} onCerrar={() => setPanel(false)} titulo="Temas e idiomas" ancho={720}>
        <PanelTemas
          intereses={intereses ?? []}
          idiomas={ajustes?.idiomasNoticias ?? idiomas}
          sinNoticias={sinNoticias}
          fuentesOcultas={ajustes?.fuentesOcultas ?? []}
        />
      </Modal>
    </>
  );
}

/** Arriba a la derecha, al pasar el ratón: ocultar todo el medio, o solo esta noticia. */
function BotonesNoInteresa({ noticia, acciones }: { noticia: Noticia; acciones: Acciones }) {
  const boton = (titulo: string, alPulsar: () => void, icono: React.ReactNode) => (
    <button
      onClick={(evento) => {
        evento.stopPropagation();
        alPulsar();
      }}
      title={titulo}
      aria-label={titulo}
      className="grid size-8 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70"
    >
      {icono}
    </button>
  );
  return (
    <div className="absolute top-3 right-3 z-10 flex gap-1.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
      {boton(`Ocultar todo de ${noticia.fuente}`, () => acciones.onOcultarFuente(noticia), <EyeOff className="size-4" />)}
      {boton('No me interesa', () => acciones.onQuitar(noticia), <X className="size-4" />)}
    </div>
  );
}

/** La foto de la noticia o, si no tiene (o no carga), una portada con el color de su tema. */
function Foto({ noticia, className, grande = false }: { noticia: Noticia; className?: string; grande?: boolean }) {
  const [fallo, setFallo] = useState(false);
  const color = COLOR[noticia.color];
  if (noticia.imagen && !fallo) {
    return (
      <img
        src={noticia.imagen}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFallo(true)}
        className={unir('size-full object-cover transition duration-500 group-hover:scale-[1.03]', className)}
      />
    );
  }
  return (
    <div
      className={unir('relative size-full overflow-hidden', className)}
      style={{
        background: `radial-gradient(80% 90% at 15% 10%, color-mix(in oklab, ${color} 38%, transparent), transparent 65%), radial-gradient(70% 80% at 95% 100%, color-mix(in oklab, ${color} 22%, transparent), transparent 60%), linear-gradient(160deg, #26221d, #161412)`,
      }}
    >
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 1px, transparent 1px 9px)' }}
      />
      <span
        className={unir('titulo-display absolute -right-3 -bottom-8 leading-none font-semibold select-none', grande ? 'text-[220px]' : 'text-[130px]')}
        style={{ color: `color-mix(in oklab, ${color} 30%, transparent)` }}
      >
        {noticia.interes.charAt(0).toUpperCase()}
      </span>
    </div>
  );
}

function Meta({ noticia, claro = false }: { noticia: Noticia; claro?: boolean }) {
  return (
    <p className={unir('text-[12.5px]', claro ? 'text-white/70' : 'text-tinta-3')}>
      <span className={unir('font-medium', claro ? 'text-white/90' : 'text-tinta-2')}>{noticia.fuente}</span> ·{' '}
      {conMayuscula(haceTiempo(noticia.publicadaEn))}
    </p>
  );
}

function Etiquetas({ noticia, claro = false }: { noticia: Noticia; claro?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Pildora color={COLOR[noticia.color]} className={claro ? 'bg-black/40 backdrop-blur' : undefined}>
        {noticia.interes}
      </Pildora>
      <span
        className={unir(
          'rounded-md border px-1.5 py-0.5 text-[10.5px] font-semibold',
          claro ? 'border-white/25 bg-black/30 text-white/80 backdrop-blur' : 'border-borde text-tinta-3',
        )}
        title={NOMBRE_IDIOMA[noticia.idioma]}
      >
        {noticia.idioma.toUpperCase()}
      </span>
    </div>
  );
}

/** La primera del feed: grande, con la foto de fondo. */
function Portada({ noticia, acciones }: { noticia: Noticia; acciones: Acciones }) {
  return (
    <article className="group relative h-full min-h-[440px] animate-aparecer overflow-hidden rounded-[22px] border border-linea">
      <button onClick={() => abrirEnlace(noticia.enlace)} className="absolute inset-0 text-left" aria-label={noticia.titulo}>
        <Foto noticia={noticia} grande className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/5" />
        <div className="absolute inset-x-0 bottom-0 p-9">
          <Etiquetas noticia={noticia} claro />
          <h2 className="titulo-display mt-4 max-w-[900px] text-[36px] leading-[1.12] text-white drop-shadow transition group-hover:text-acento">
            {noticia.titulo}
          </h2>
          {noticia.resumen && <p className="mt-3 line-clamp-2 max-w-[820px] text-[15px] leading-relaxed text-white/75">{noticia.resumen}</p>}
          <div className="mt-4 flex items-center gap-2">
            <Meta noticia={noticia} claro />
            <ArrowUpRight className="size-4 text-white/60 opacity-0 transition group-hover:opacity-100" />
          </div>
        </div>
      </button>
      <BotonesNoInteresa noticia={noticia} acciones={acciones} />
    </article>
  );
}

/** Las dos que acompañan a la portada: foto de fondo, más pequeñas. */
function Lateral({ noticia, acciones }: { noticia: Noticia; acciones: Acciones }) {
  return (
    <article className="group relative h-full min-h-[210px] animate-aparecer overflow-hidden rounded-[22px] border border-linea">
      <button onClick={() => abrirEnlace(noticia.enlace)} className="absolute inset-0 text-left" aria-label={noticia.titulo}>
        <Foto noticia={noticia} className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-6">
          <Etiquetas noticia={noticia} claro />
          <h3 className="titulo-display mt-3 line-clamp-3 text-[19px] leading-snug text-white transition group-hover:text-acento">{noticia.titulo}</h3>
          <div className="mt-2">
            <Meta noticia={noticia} claro />
          </div>
        </div>
      </button>
      <BotonesNoInteresa noticia={noticia} acciones={acciones} />
    </article>
  );
}

/** Las del resto del feed: foto arriba, titular y resumen. */
function Tarjeta({ noticia, acciones, retraso }: { noticia: Noticia; acciones: Acciones; retraso: number }) {
  return (
    <article
      className="tarjeta group relative flex h-full animate-aparecer flex-col overflow-hidden transition hover:-translate-y-0.5"
      style={{ animationDelay: `${retraso}ms` }}
    >
      <button onClick={() => abrirEnlace(noticia.enlace)} className="flex h-full flex-col text-left">
        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-linea">
          <Foto noticia={noticia} />
        </div>
        <div className="flex flex-1 flex-col p-5">
          <Etiquetas noticia={noticia} />
          <h3 className="titulo-display mt-3 line-clamp-3 text-[18px] leading-snug transition group-hover:text-acento">{noticia.titulo}</h3>
          {noticia.resumen && <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-tinta-3">{noticia.resumen}</p>}
          <div className="mt-auto pt-4">
            <Meta noticia={noticia} />
          </div>
        </div>
      </button>
      <BotonesNoInteresa noticia={noticia} acciones={acciones} />
    </article>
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

/** Tus idiomas y tus temas, en un solo sitio. */
function PanelTemas({
  intereses,
  idiomas,
  sinNoticias,
  fuentesOcultas,
}: {
  intereses: Interes[];
  idiomas: Idioma[];
  sinNoticias: ReadonlySet<string>;
  fuentesOcultas: string[];
}) {
  return (
    <div className="flex flex-col gap-7">
      <TusIdiomas idiomas={idiomas} />
      <TusTemas intereses={intereses} idiomas={idiomas} sinNoticias={sinNoticias} />
      <FuentesOcultas fuentes={fuentesOcultas} />
    </div>
  );
}

/** Los medios ocultos, para volver a verlos. */
function FuentesOcultas({ fuentes }: { fuentes: string[] }) {
  const { mostrar } = useFuentesOcultas();
  if (fuentes.length === 0) return null;
  return (
    <section>
      <h3 className="text-[14px] font-semibold">Fuentes ocultas</h3>
      <p className="mt-1 text-[13px] text-tinta-2">No ves noticias de estos medios. Pulsa uno para volver a verlas.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {fuentes.map((fuente) => (
          <button
            key={fuente}
            onClick={() => mostrar(fuente)}
            title={`Volver a ver las noticias de ${fuente}`}
            className="flex h-8 items-center gap-1.5 rounded-full border border-borde px-3 text-[12.5px] text-tinta-2 transition hover:border-tinta-3 hover:text-tinta"
          >
            <EyeOff className="size-3.5 text-tinta-3" />
            {fuente}
            <X className="size-3.5 text-tinta-3" />
          </button>
        ))}
      </div>
    </section>
  );
}

function TusIdiomas({ idiomas }: { idiomas: Idioma[] }) {
  const guardar = useGuardarIdiomas();
  const [elegidos, setElegidos] = useState<Idioma[]>(idiomas);
  useEffect(() => setElegidos(idiomas), [idiomas]);

  const cambiar = (idioma: Idioma) => {
    const siguientes = elegidos.includes(idioma) ? elegidos.filter((otro) => otro !== idioma) : [...elegidos, idioma];
    if (siguientes.length === 0 || siguientes.length > MAX_IDIOMAS) return;
    setElegidos(siguientes);
    guardar.mutate(siguientes);
  };

  return (
    <section>
      <h3 className="text-[14px] font-semibold">Tus idiomas</h3>
      <p className="mt-1 text-[13px] text-tinta-2">
        Las noticias de tus temas salen en todos estos idiomas. Como mucho {MAX_IDIOMAS}. Al añadir uno, tus temas se traducen solos.
      </p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {IDIOMAS.map((idioma) => {
          const elegido = elegidos.includes(idioma);
          const bloqueado = (!elegido && elegidos.length >= MAX_IDIOMAS) || (elegido && elegidos.length === 1);
          return (
            <button
              key={idioma}
              onClick={() => cambiar(idioma)}
              disabled={bloqueado}
              className={unir(
                'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition disabled:cursor-not-allowed',
                elegido ? 'border-acento/50 bg-acento/10' : 'border-borde bg-panel hover:border-tinta-3 disabled:opacity-40',
              )}
            >
              <span
                className={unir(
                  'grid size-7 place-items-center rounded-lg text-[11px] font-bold',
                  elegido ? 'bg-acento text-fondo' : 'bg-elevado text-tinta-3',
                )}
              >
                {elegido ? <Check className="size-3.5" /> : idioma.toUpperCase()}
              </span>
              <span className="text-[13.5px] font-medium">{NOMBRE_IDIOMA[idioma]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function TusTemas({ intereses, idiomas, sinNoticias }: { intereses: Interes[]; idiomas: Idioma[]; sinNoticias: ReadonlySet<string> }) {
  const crear = useCrearInteres();
  const [nombre, setNombre] = useState('');

  const anadir = () => {
    const texto = nombre.trim();
    if (!texto || crear.isPending) return;
    crear.mutate({ nombre: texto, activo: true }, { onSuccess: () => setNombre('') });
  };

  return (
    <section>
      <h3 className="text-[14px] font-semibold">Tus temas</h3>
      <p className="mt-1 text-[13px] text-tinta-2">
        Escribe lo que te interesa, como lo dirías tú. Se busca en cada uno de tus idiomas y solo salen las noticias que de verdad lo
        mencionan.
      </p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(evento) => {
          evento.preventDefault();
          anadir();
        }}
      >
        <input
          value={nombre}
          onChange={(evento) => setNombre(evento.target.value)}
          placeholder="Fórmula 1, energía solar, Apple, cine español…"
          maxLength={60}
          className="entrada flex-1"
        />
        <Boton variante="primario" type="submit" disabled={!nombre.trim() || crear.isPending}>
          {crear.isPending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          {crear.isPending ? 'Traduciendo…' : 'Añadir'}
        </Boton>
      </form>

      <ul className="mt-4 flex flex-col gap-2">
        {intereses.map((tema) => (
          <FilaTema key={tema.id} tema={tema} idiomas={idiomas} sinNoticias={sinNoticias.has(tema.id)} />
        ))}
      </ul>
    </section>
  );
}

function FilaTema({ tema, idiomas, sinNoticias }: { tema: Interes; idiomas: Idioma[]; sinNoticias: boolean }) {
  const editar = useEditarInteres();
  const borrar = useBorrarInteres();
  const [editando, setEditando] = useState(false);
  const [eligiendoColor, setEligiendoColor] = useState(false);
  const [borrador, setBorrador] = useState<Partial<Record<Idioma, string>>>({});

  const empezar = () => {
    setBorrador(Object.fromEntries(idiomas.map((idioma) => [idioma, tema.consultas[idioma] ?? tema.nombre])));
    setEditando(true);
  };
  const guardar = () => {
    const consultas = Object.fromEntries(Object.entries(borrador).filter(([, texto]) => texto?.trim()).map(([idioma, texto]) => [idioma, texto!.trim()]));
    editar.mutate({ id: tema.id, consultas: { ...tema.consultas, ...consultas } }, { onSuccess: () => setEditando(false) });
  };

  return (
    <li className="rounded-2xl border border-linea bg-fondo/50 px-4 py-3">
      <div className="flex items-center gap-3">
        <button
          onClick={() => setEligiendoColor(!eligiendoColor)}
          aria-expanded={eligiendoColor}
          className="grid size-7 shrink-0 place-items-center rounded-lg transition hover:bg-hover"
          title="Cambiar el color del tema"
          aria-label={`Color: ${NOMBRE_COLOR[tema.color]}. Cambiar`}
        >
          <span className="size-3 rounded-full" style={{ background: COLOR[tema.color], boxShadow: eligiendoColor ? `0 0 0 2px var(--color-fondo), 0 0 0 3.5px ${COLOR[tema.color]}` : undefined }} />
        </button>
        <div className="min-w-0 flex-1">
          <p className={unir('text-[14px] font-medium', !tema.activo && 'text-tinta-3 line-through')}>{tema.nombre}</p>
          <p className="truncate text-[12px] text-tinta-3">
            {idiomas.map((idioma) => `${idioma.toUpperCase()}: ${tema.consultas[idioma] ?? `${tema.nombre} (traduciendo…)`}`).join(' · ')}
          </p>
        </div>
        <button onClick={empezar} className="rounded-lg p-2 text-tinta-3 hover:bg-hover hover:text-tinta" title="Cambiar qué se busca en cada idioma">
          <Pencil className="size-4" />
        </button>
        <button
          onClick={() => editar.mutate({ id: tema.id, activo: !tema.activo })}
          className={unir('relative h-6 w-11 shrink-0 rounded-full transition', tema.activo ? 'bg-acento' : 'bg-hover')}
          aria-label={tema.activo ? 'Desactivar' : 'Activar'}
          title={tema.activo ? 'Desactivar' : 'Activar'}
        >
          <span className={unir('absolute top-1 size-4 rounded-full bg-tinta transition-all', tema.activo ? 'left-6' : 'left-1')} />
        </button>
        <button onClick={() => borrar.mutate(tema.id)} className="rounded-lg p-2 text-tinta-3 hover:bg-hover hover:text-peligro" title="Borrar tema">
          <Trash2 className="size-4" />
        </button>
      </div>
      {sinNoticias && tema.activo && !editando && (
        <button
          onClick={empezar}
          className="mt-2.5 flex w-full items-center gap-2 rounded-xl bg-acento/8 px-3 py-2 text-left text-[12.5px] text-tinta-2 transition hover:bg-acento/12"
        >
          <SearchX className="size-4 shrink-0 text-acento" />
          No hay noticias recientes que hablen de esto. Pulsa aquí para probar con otras palabras o separar alternativas con comas.
        </button>
      )}
      {eligiendoColor && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-linea pt-3" role="radiogroup" aria-label={`Color de ${tema.nombre}`}>
          {COLORES.map((color) => (
            <button
              key={color}
              role="radio"
              aria-checked={tema.color === color}
              aria-label={NOMBRE_COLOR[color]}
              title={NOMBRE_COLOR[color]}
              onClick={() => {
                editar.mutate({ id: tema.id, color });
                setEligiendoColor(false);
              }}
              className="size-6 rounded-full transition hover:scale-110"
              style={{ background: COLOR[color], boxShadow: tema.color === color ? `0 0 0 2px var(--color-fondo), 0 0 0 3.5px ${COLOR[color]}` : undefined }}
            />
          ))}
        </div>
      )}
      {editando && (
        <div className="mt-3 border-t border-linea pt-3">
          <p className="mb-2 text-[12px] leading-relaxed text-tinta-3">
            Qué se busca en cada idioma. Separa con comas lo que te vale por separado (<span className="text-tinta-2">ciberseguridad, infostealer,
            ransomware</span>) y pon un guion delante de lo que no quieras (<span className="text-tinta-2">-fútbol</span>). Solo salen las noticias que
            lo mencionan.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {idiomas.map((idioma) => (
              <label key={idioma} className="flex items-center gap-2">
                <span className="w-7 text-[11px] font-bold text-tinta-3">{idioma.toUpperCase()}</span>
                <input
                  value={borrador[idioma] ?? ''}
                  onChange={(evento) => setBorrador((actual) => ({ ...actual, [idioma]: evento.target.value }))}
                  maxLength={200}
                  className="entrada h-9 flex-1 text-[13px]"
                />
              </label>
            ))}
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <Boton tamano="pequeno" onClick={() => setEditando(false)}>
              Cancelar
            </Boton>
            <Boton tamano="pequeno" variante="primario" onClick={guardar} disabled={editar.isPending}>
              Guardar
            </Boton>
          </div>
        </div>
      )}
    </li>
  );
}

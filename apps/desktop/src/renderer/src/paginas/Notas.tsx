import { useState } from 'react';
import { NotebookPen, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import type { Nota } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Boton, Cargando, Modal, unir, Vacio } from '@/componentes/ui';
import { colorDeLista } from '@/lib/colores';
import { useBorrarNota, useCrearNota, useEditarNota, useNotas } from '@/lib/consultas';
import { conMayuscula, haceTiempo, plural } from '@/lib/formato';

const separarEtiquetas = (texto: string) =>
  texto
    .split(/[,#]/)
    .map((etiqueta) => etiqueta.trim())
    .filter(Boolean);

export function Notas({ onCapturar }: PropsPagina) {
  const [busqueda, setBusqueda] = useState('');
  const [editando, setEditando] = useState<Nota | null>(null);
  const { data: notas, isLoading } = useNotas(busqueda);

  return (
    <>
      <Cabecera
        titulo="Notas"
        subtitulo={notas ? `${plural(notas.length, 'nota')}${busqueda ? ` con «${busqueda}»` : ''}` : undefined}
        onCapturar={onCapturar}
      />
      <div className="px-10">
        <div className="mb-6 grid grid-cols-[minmax(0,1fr)_360px] gap-5">
          <Compositor />
          <div className="tarjeta flex animate-aparecer items-center gap-3 px-5" style={{ animationDelay: '60ms' }}>
            <Search className="size-4 text-tinta-3" />
            <input
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar en tus notas y etiquetas"
              className="h-14 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-tinta-3"
            />
            {busqueda && (
              <button onClick={() => setBusqueda('')} className="rounded-lg p-1 text-tinta-3 hover:text-tinta" aria-label="Borrar búsqueda">
                <X className="size-4" />
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-3 gap-5">
            <Cargando filas={2} alto={160} />
            <Cargando filas={2} alto={160} />
            <Cargando filas={2} alto={160} />
          </div>
        ) : !notas || notas.length === 0 ? (
          <div className="tarjeta">
            <Vacio
              icono={<NotebookPen className="size-6" />}
              titulo={busqueda ? 'Nada coincide con la búsqueda' : 'Aún no tienes notas'}
              texto="Escribe arriba o usa ⌘K desde cualquier sitio: «Idea: …»."
            />
          </div>
        ) : (
          <div className="columns-3 gap-5 [column-fill:_balance]">
            {notas.map((nota, i) => (
              <button
                key={nota.id}
                onClick={() => setEditando(nota)}
                className="tarjeta group mb-5 block w-full animate-aparecer break-inside-avoid p-6 text-left transition hover:border-borde"
                style={{ animationDelay: `${Math.min(i, 10) * 35}ms` }}
              >
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-tinta">{nota.texto}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {nota.etiquetas.map((etiqueta) => (
                    <span
                      key={etiqueta}
                      className="rounded-full px-2.5 py-0.5 text-[11.5px] font-medium"
                      style={{ color: colorDeLista(etiqueta), background: `color-mix(in oklab, ${colorDeLista(etiqueta)} 13%, transparent)` }}
                    >
                      #{etiqueta}
                    </span>
                  ))}
                  <span className="ml-auto text-[11.5px] text-tinta-3">{conMayuscula(haceTiempo(nota.modificadoEn))}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <Modal abierto={editando !== null} onCerrar={() => setEditando(null)} titulo="Editar nota" ancho={620}>
        {editando && <EditorNota key={editando.id} nota={editando} onCerrar={() => setEditando(null)} />}
      </Modal>
    </>
  );
}

function Compositor() {
  const crear = useCrearNota();
  const [texto, setTexto] = useState('');
  const [etiquetas, setEtiquetas] = useState('');
  const [abierto, setAbierto] = useState(false);

  const guardar = () => {
    if (!texto.trim()) return;
    crear.mutate({ texto: texto.trim(), etiquetas: separarEtiquetas(etiquetas) });
    setTexto('');
    setEtiquetas('');
    setAbierto(false);
  };

  return (
    <div className="tarjeta animate-aparecer px-5 py-3">
      <div className="flex items-start gap-3">
        <Plus className="mt-[13px] size-4 text-acento" />
        <textarea
          value={texto}
          onFocus={() => setAbierto(true)}
          onChange={(evento) => setTexto(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter' && (evento.metaKey || evento.ctrlKey)) guardar();
          }}
          rows={abierto ? 4 : 1}
          placeholder="Escribe una nota…"
          className="min-h-[40px] flex-1 resize-none bg-transparent py-2.5 text-[14.5px] leading-relaxed outline-none placeholder:text-tinta-3"
        />
      </div>
      {abierto && (
        <div className="mt-2 flex items-center gap-3 border-t border-linea pt-3">
          <Tag className="size-4 text-tinta-3" />
          <input
            value={etiquetas}
            onChange={(evento) => setEtiquetas(evento.target.value)}
            placeholder="Etiquetas separadas por comas"
            className="h-9 flex-1 bg-transparent text-[13px] outline-none placeholder:text-tinta-3"
          />
          <span className="text-[11.5px] text-tinta-3">⌘ + Intro</span>
          <Boton variante="fantasma" tamano="pequeno" onClick={() => setAbierto(false)}>
            Cerrar
          </Boton>
          <Boton variante="primario" tamano="pequeno" onClick={guardar} disabled={!texto.trim()}>
            Guardar
          </Boton>
        </div>
      )}
    </div>
  );
}

function EditorNota({ nota, onCerrar }: { nota: Nota; onCerrar: () => void }) {
  const editar = useEditarNota();
  const borrar = useBorrarNota();
  const [texto, setTexto] = useState(nota.texto);
  const [etiquetas, setEtiquetas] = useState(nota.etiquetas.join(', '));
  return (
    <div className="flex flex-col gap-4">
      <textarea value={texto} onChange={(evento) => setTexto(evento.target.value)} rows={7} className="entrada w-full resize-none text-[15px] leading-relaxed" autoFocus />
      <input value={etiquetas} onChange={(evento) => setEtiquetas(evento.target.value)} placeholder="Etiquetas separadas por comas" className="entrada w-full" />
      <p className="text-[12px] text-tinta-3">Creada {haceTiempo(nota.creadoEn)}</p>
      <div className={unir('flex items-center gap-2')}>
        <Boton
          variante="peligro"
          onClick={() => {
            borrar.mutate(nota.id);
            onCerrar();
          }}
        >
          <Trash2 className="size-4" /> Borrar
        </Boton>
        <Boton variante="fantasma" className="ml-auto" onClick={onCerrar}>
          Cancelar
        </Boton>
        <Boton
          variante="primario"
          disabled={!texto.trim()}
          onClick={() => {
            editar.mutate({ id: nota.id, texto: texto.trim(), etiquetas: separarEtiquetas(etiquetas) });
            onCerrar();
          }}
        >
          Guardar
        </Boton>
      </div>
    </div>
  );
}

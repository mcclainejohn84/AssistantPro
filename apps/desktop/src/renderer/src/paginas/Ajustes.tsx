import { useEffect, useState } from 'react';
import { Bot, CalendarDays, Cloud, Keyboard, RotateCcw, Send, Server, User } from 'lucide-react';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Boton, Campo, Modal, Tarjeta } from '@/componentes/ui';
import { useAjustes, useGuardarAjustes, useRestablecerDemo, useSalud } from '@/lib/consultas';
import { irA } from '@/lib/navegacion';

const INTEGRACIONES = [
  { nombre: 'Google Calendar', texto: 'Tus eventos, sincronizados en los dos sentidos.', icono: CalendarDays },
  { nombre: 'Claude (IA)', texto: 'Entiende cualquier frase y responde preguntas sobre tu agenda.', icono: Bot },
  { nombre: 'Tu cuenta en la nube', texto: 'Inicia sesión y ten los mismos datos en el Mac, el PC y el móvil.', icono: Cloud },
  { nombre: 'Telegram (opcional)', texto: 'Apunta por texto o por voz desde un chat de Telegram.', icono: Send },
];

const ATAJOS = [
  ['⌘ K', 'Captura rápida'],
  ['⌘ 1 … ⌘ 7', 'Ir a cada sección'],
  ['⌘ 8', 'Ajustes'],
  ['Intro', 'Guardar una tarea o una captura'],
  ['Esc', 'Cerrar ventanas'],
];

export function Ajustes({ onCapturar }: PropsPagina) {
  const { data: ajustes } = useAjustes();
  const { data: salud, isError } = useSalud();
  const guardar = useGuardarAjustes();
  const restablecer = useRestablecerDemo();
  const [nombre, setNombre] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [info, setInfo] = useState<{ servidor: string; version: string } | null>(null);

  useEffect(() => setNombre(ajustes?.nombre ?? ''), [ajustes?.nombre]);
  useEffect(() => {
    void window.asistente?.info().then(setInfo);
  }, []);

  return (
    <>
      <Cabecera titulo="Ajustes" subtitulo="Tu perfil, tus conexiones y los datos de demostración." onCapturar={onCapturar} />
      <div className="grid grid-cols-2 items-start gap-5 px-10">
        <div className="flex flex-col gap-5">
          <Tarjeta titulo="Perfil" icono={<User className="size-4" />}>
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <Campo etiqueta="¿Cómo te llamas?" ayuda="Se usa para saludarte en el inicio.">
                  <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} placeholder="Tu nombre" className="entrada w-full" />
                </Campo>
              </div>
              <Boton variante="primario" className="mb-6" disabled={nombre === (ajustes?.nombre ?? '')} onClick={() => guardar.mutate({ nombre: nombre.trim() })}>
                Guardar
              </Boton>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-2xl border border-linea bg-fondo/40 px-4 py-3">
              <p className="text-[13px] text-tinta-2">Temas de noticias que te interesan</p>
              <Boton tamano="pequeno" onClick={() => irA('noticias')}>
                Elegir temas
              </Boton>
            </div>
          </Tarjeta>

          <Tarjeta titulo="Conexión" icono={<Server className="size-4" />} retraso={60}>
            <dl className="grid grid-cols-[160px_1fr] gap-y-3 text-[13.5px]">
              <dt className="text-tinta-3">Servidor</dt>
              <dd className="cifra">{info?.servidor ?? 'http://127.0.0.1:3050'}</dd>
              <dt className="text-tinta-3">Estado</dt>
              <dd className="flex items-center gap-2">
                <span className={`size-2 rounded-full ${isError ? 'bg-peligro' : 'bg-verde'}`} />
                {isError ? 'Sin conexión: arranca el servidor con pnpm dev' : 'Conectado'}
              </dd>
              <dt className="text-tinta-3">Versión del servidor</dt>
              <dd className="cifra">{salud?.version ?? '—'}</dd>
              {info && (
                <>
                  <dt className="text-tinta-3">Versión de la app</dt>
                  <dd className="cifra">{info.version}</dd>
                </>
              )}
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Datos de demostración" icono={<RotateCcw className="size-4" />} retraso={120}>
            <p className="text-[13.5px] leading-relaxed text-tinta-2">
              La app viene con datos de ejemplo para enseñar cómo funciona: hábitos con un mes de historial, tareas, eventos y notas. Puedes
              volver a cargarlos cuando quieras; se borrará todo lo demás.
            </p>
            <Boton variante="peligro" className="mt-4" onClick={() => setConfirmar(true)}>
              <RotateCcw className="size-4" /> Restablecer datos de demostración
            </Boton>
          </Tarjeta>
        </div>

        <div className="flex flex-col gap-5">
          <Tarjeta titulo="Integraciones" icono={<Bot className="size-4" />} retraso={40}>
            <ul className="flex flex-col gap-2.5">
              {INTEGRACIONES.map((integracion) => (
                <li key={integracion.nombre} className="flex items-center gap-4 rounded-2xl border border-linea bg-fondo/40 px-4 py-3.5">
                  <span className="grid size-10 place-items-center rounded-xl bg-elevado text-tinta-2">
                    <integracion.icono className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium">{integracion.nombre}</p>
                    <p className="text-[12.5px] text-tinta-3">{integracion.texto}</p>
                  </div>
                  <span className="rounded-md border border-borde px-2 py-1 text-[10.5px] font-semibold tracking-wide text-tinta-3">PRÓXIMAMENTE</span>
                </li>
              ))}
            </ul>
          </Tarjeta>

          <Tarjeta titulo="Atajos de teclado" icono={<Keyboard className="size-4" />} retraso={100}>
            <ul className="flex flex-col divide-y divide-linea">
              {ATAJOS.map(([tecla, accion]) => (
                <li key={tecla} className="flex items-center justify-between py-2.5 text-[13.5px]">
                  <span className="text-tinta-2">{accion}</span>
                  <kbd className="cifra rounded-lg border border-borde bg-elevado px-2 py-1 text-[12px] text-tinta-2">{tecla}</kbd>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-tinta-3">En Windows, usa Ctrl en lugar de ⌘.</p>
          </Tarjeta>
        </div>
      </div>

      <Modal abierto={confirmar} onCerrar={() => setConfirmar(false)} titulo="¿Restablecer los datos?">
        <p className="text-[14px] leading-relaxed text-tinta-2">
          Se borrarán todas tus tareas, eventos, hábitos, notas y puntos, y se cargarán de nuevo los datos de demostración. No se puede deshacer.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            onClick={() => {
              restablecer.mutate();
              setConfirmar(false);
            }}
          >
            Sí, restablecer
          </Boton>
        </div>
      </Modal>
    </>
  );
}

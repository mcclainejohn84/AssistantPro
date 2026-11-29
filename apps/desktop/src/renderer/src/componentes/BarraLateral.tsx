import {
  Bot,
  CalendarDays,
  ChartCandlestick,
  Cloud,
  Flame,
  LogOut,
  House,
  ListChecks,
  Newspaper,
  NotebookPen,
  Settings,
  Smartphone,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import { useAjustes, useHabitos, useProgreso, useResumenTareas, useSalud } from '@/lib/consultas';
import { numero } from '@/lib/formato';
import type { Seccion } from '@/lib/navegacion';
import { useAvisos } from '@/lib/recompensas';
import { useYo } from '@/lib/cuentas';
import { salir } from '@/lib/sesion';
import { Anillo } from './graficos';
import { Avatar, Logo } from './Marca';
import { Barra, unir } from './ui';

interface Elemento {
  seccion: Seccion;
  nombre: string;
  icono: LucideIcon;
  atajo: string;
}

const PRINCIPALES: Elemento[] = [
  { seccion: 'inicio', nombre: 'Inicio', icono: House, atajo: '1' },
  { seccion: 'tareas', nombre: 'Tareas', icono: ListChecks, atajo: '2' },
  { seccion: 'calendario', nombre: 'Calendario', icono: CalendarDays, atajo: '3' },
  { seccion: 'habitos', nombre: 'Hábitos', icono: Flame, atajo: '4' },
  { seccion: 'noticias', nombre: 'Noticias', icono: Newspaper, atajo: '5' },
  { seccion: 'notas', nombre: 'Notas', icono: NotebookPen, atajo: '6' },
  { seccion: 'progreso', nombre: 'Progreso', icono: Trophy, atajo: '7' },
];

const PROXIMAMENTE: { nombre: string; icono: LucideIcon; descripcion: string }[] = [
  { nombre: 'Mercados', icono: ChartCandlestick, descripcion: 'Tu cartera, cotizaciones y eventos que mueven el mercado' },
  { nombre: 'Asistente IA', icono: Bot, descripcion: 'Pregunta lo que quieras con Claude: "¿qué tengo esta semana?"' },
  { nombre: 'En la nube', icono: Cloud, descripcion: 'Los mismos datos en el Mac y en el PC, estés donde estés' },
  { nombre: 'App móvil', icono: Smartphone, descripcion: 'Los mismos datos en tu teléfono' },
];

export function BarraLateral({ seccion, onIr }: { seccion: Seccion; onIr: (seccion: Seccion) => void }) {
  const { data: resumen } = useResumenTareas();
  const { data: habitos } = useHabitos();
  const { data: progreso } = useProgreso();
  const { data: salud, isError: sinServidor } = useSalud();
  const { data: yo } = useYo();
  const { data: ajustes } = useAjustes();
  // En la demo del modo local no hay cuenta de Google: se usa el nombre de las preferencias.
  const esLocal = !!yo?.local;
  const nombre = yo?.usuario.nombre ?? (esLocal ? ajustes?.nombre || 'Modo local' : yo?.usuario.email) ?? 'Tu cuenta';
  const usuarioVisible = yo ? { ...yo.usuario, nombre, email: esLocal ? nombre : yo.usuario.email } : undefined;
  const { avisar } = useAvisos();
  const esMac = window.asistente?.plataforma === 'darwin';

  const pendientesHoy = (resumen?.paraHoy ?? 0) + (resumen?.atrasadas ?? 0);
  const habitosHoy = habitos?.filter((habito) => habito.tocaHoy) ?? [];
  const habitosHechos = habitosHoy.filter((habito) => habito.hechoHoy).length;

  const insignia = (destino: Seccion) => {
    if (destino === 'tareas' && pendientesHoy > 0) return String(pendientesHoy);
    if (destino === 'habitos' && habitosHoy.length > 0) return `${habitosHechos}/${habitosHoy.length}`;
    return null;
  };

  return (
    <aside className="arrastrable flex h-full w-[256px] shrink-0 flex-col border-r border-linea bg-lateral">
      <div className={unir('flex items-center gap-3 px-6 pb-7', esMac ? 'pt-14' : 'pt-7')}>
        <Logo tamano={36} />
        <div>
          <p className="titulo-display text-[19px] leading-none font-semibold">AssistantPro</p>
          <p className="mt-1 text-[11px] text-tinta-3">Tu vida, en orden</p>
        </div>
      </div>

      <nav className="no-arrastrable flex flex-col gap-0.5 px-3">
        {PRINCIPALES.map((elemento) => {
          const activo = elemento.seccion === seccion;
          const valor = insignia(elemento.seccion);
          return (
            <button
              key={elemento.seccion}
              onClick={() => onIr(elemento.seccion)}
              title={`${elemento.nombre} (⌘${elemento.atajo})`}
              className={unir(
                'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] transition',
                activo ? 'bg-elevado text-tinta' : 'text-tinta-2 hover:bg-panel hover:text-tinta',
              )}
            >
              {activo && <span className="absolute top-2.5 bottom-2.5 -left-3 w-[3px] rounded-r-full bg-acento" />}
              <elemento.icono className={unir('size-[18px]', activo ? 'text-acento' : 'text-tinta-3 group-hover:text-tinta-2')} />
              <span className="flex-1 text-left font-medium">{elemento.nombre}</span>
              {valor && (
                <span
                  className={unir(
                    'cifra rounded-md px-1.5 py-0.5 text-[11px]',
                    activo ? 'bg-acento/15 text-acento' : 'bg-elevado text-tinta-3',
                  )}
                >
                  {valor}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="no-arrastrable mt-7 px-3">
        <p className="mb-2 px-3 text-[10.5px] font-semibold tracking-[0.16em] text-tinta-3 uppercase">Próximamente</p>
        {PROXIMAMENTE.map((elemento) => (
          <button
            key={elemento.nombre}
            onClick={() => avisar(`${elemento.nombre}: en la hoja de ruta`, 'info', elemento.descripcion)}
            className="flex h-9 w-full items-center gap-3 rounded-xl px-3 text-[13.5px] text-tinta-3 transition hover:bg-panel hover:text-tinta-2"
          >
            <elemento.icono className="size-[17px]" />
            <span className="flex-1 text-left">{elemento.nombre}</span>
            <span className="rounded-md border border-borde px-1.5 text-[10px] tracking-wide">PRONTO</span>
          </button>
        ))}
      </div>

      <div className="no-arrastrable mt-auto px-3 pb-4">
        {progreso && (
          <button
            onClick={() => onIr('progreso')}
            className="mb-2 flex w-full items-center gap-3 rounded-2xl border border-linea bg-panel p-3 text-left transition hover:border-borde"
          >
            <Anillo valor={progreso.xpEnNivel / progreso.xpNivelSiguiente} tamano={46} grosor={4}>
              <span className="cifra text-[15px] font-semibold">{progreso.nivel}</span>
            </Anillo>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold">{progreso.nombreNivel}</p>
              <p className="cifra mt-0.5 text-[11px] text-tinta-3">
                {numero(progreso.xpEnNivel)} / {numero(progreso.xpNivelSiguiente)} XP
              </p>
              <div className="mt-1.5">
                <Barra valor={progreso.xpEnNivel / progreso.xpNivelSiguiente} alto={4} />
              </div>
            </div>
          </button>
        )}
        <div className="flex items-center gap-1">
          <button
            onClick={() => onIr('ajustes')}
            title="Ajustes"
            className={unir(
              'flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 text-left transition',
              seccion === 'ajustes' ? 'bg-elevado' : 'hover:bg-panel',
            )}
          >
            <Avatar usuario={usuarioVisible} tamano={30} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold text-tinta">{nombre}</span>
              <span
                className="flex items-center gap-1.5 text-[11px] text-tinta-3"
                title={sinServidor ? 'Sin conexión con el servidor' : `Servidor ${salud?.version ?? ''}`}
              >
                <span className={unir('size-1.5 rounded-full', sinServidor ? 'bg-peligro' : salud ? 'bg-verde' : 'bg-tinta-3')} />
                {sinServidor ? 'Sin conexión' : salud ? `${esLocal ? 'Demo · ' : ''}v${salud.version}` : 'Conectando…'}
              </span>
            </span>
            <Settings className={unir('size-[17px] shrink-0', seccion === 'ajustes' ? 'text-acento' : 'text-tinta-3')} />
          </button>
          {window.asistente && (
            <button
              onClick={() => void salir()}
              title="Cerrar sesión (este equipo te recordará para volver sin Google)"
              className="grid size-9 shrink-0 place-items-center rounded-xl text-tinta-3 transition hover:bg-panel hover:text-tinta"
            >
              <LogOut className="size-[17px]" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

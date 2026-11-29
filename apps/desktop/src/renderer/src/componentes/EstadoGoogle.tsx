import { CalendarDays, RefreshCw } from 'lucide-react';
import { useEstadoGoogle, useSincronizarGoogle, useYo } from '@/lib/cuentas';
import { haceTiempo } from '@/lib/formato';
import { useAvisos } from '@/lib/recompensas';
import { entrar, mensajeDeAcceso } from '@/lib/sesion';
import { unir } from './ui';

/**
 * Estado de Google Calendar en la cabecera del calendario: sincronizado hace X, o conectar.
 * Solo con una cuenta de Google (en la demo del modo local no hay Google Calendar).
 */
export function EstadoGoogle() {
  const { data: yo } = useYo();
  const activo = !!yo && !yo.local;
  const { data: estado } = useEstadoGoogle(activo);
  const sincronizar = useSincronizarGoogle();
  const { avisar } = useAvisos();
  if (!activo || !estado) return null;

  if (!estado.conectado) {
    return (
      <button
        onClick={() =>
          void entrar('google', { permisos: true }).then((resultado) => {
            if (!resultado.ok && resultado.error !== 'cancelado') avisar(mensajeDeAcceso(resultado.error), 'error');
          })
        }
        className="flex h-10 items-center gap-2 rounded-xl border border-acento/30 bg-acento/10 px-3 text-[13px] font-medium text-acento transition hover:bg-acento/15"
      >
        <CalendarDays className="size-4" /> Conectar Google Calendar
      </button>
    );
  }

  return (
    <button
      onClick={() => sincronizar.mutate()}
      title={estado.ultimoError ? `${estado.ultimoError} (más en Ajustes)` : 'Sincronizar ahora con Google Calendar'}
      className="flex h-10 items-center gap-2.5 rounded-xl border border-borde bg-panel px-3 text-[13px] text-tinta-2 transition hover:text-tinta"
    >
      <span className="relative flex size-2">
        <span className={unir('absolute inset-0 rounded-full', estado.ultimoError ? 'bg-peligro' : 'bg-verde')} />
        {sincronizar.isPending && <span className="absolute inset-0 animate-ping rounded-full bg-verde" />}
      </span>
      <span>
        Google Calendar
        <span className="text-tinta-3">
          {' · '}
          {sincronizar.isPending
            ? 'sincronizando…'
            : estado.ultimoError
              ? 'no sincroniza: mira Ajustes'
              : estado.ultimaSincronizacion
              ? haceTiempo(estado.ultimaSincronizacion)
              : 'pendiente'}
        </span>
      </span>
      <RefreshCw className={unir('size-3.5 text-tinta-3', sincronizar.isPending && 'animate-spin')} />
    </button>
  );
}

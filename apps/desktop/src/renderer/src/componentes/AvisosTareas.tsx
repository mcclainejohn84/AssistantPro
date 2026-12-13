import { useEffect } from 'react';
import { describirRecordatorio, ultimoAviso } from '@asistente/shared';
import { useTareas } from '@/lib/consultas';

/** Hasta cuánto tarde se avisa de un recordatorio que pasó con la app cerrada. */
const VENTANA_MS = 12 * 3_600_000;
const CLAVE = 'avisos-tareas';

/** Último aviso enseñado de cada tarea en este equipo: { idTarea: instante ISO }. */
function leerAvisados(): Record<string, string> {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? '{}') as unknown;
    return guardado && typeof guardado === 'object' ? (guardado as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function guardarAvisados(avisados: Record<string, string>) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(avisados));
  } catch {
    // Sin almacenamiento: como mucho, se repetirá un aviso.
  }
}

/** Abre una tarea en la sección de Tareas. */
export function abrirTarea(tareaId: string) {
  window.location.hash = `/tareas?tarea=${encodeURIComponent(tareaId)}`;
}

/**
 * Recordatorios de las tareas sin fecha: con la app abierta, avisa con un aviso del sistema a la
 * hora de cada uno (o, si la app estaba cerrada, al abrirla, hasta 12 horas después). Cada equipo
 * avisa una vez por recordatorio. Al pulsar el aviso se abre la tarea.
 */
export function AvisosTareas() {
  const { data: tareas } = useTareas('pendientes');

  useEffect(() => window.asistente?.avisos?.alAbrir(abrirTarea), []);

  useEffect(() => {
    const avisos = window.asistente?.avisos;
    if (!tareas || !avisos) return;
    const revisar = () => {
      const ahora = new Date();
      const avisados = leerAvisados();
      const siguen: Record<string, string> = {};
      for (const tarea of tareas) {
        if (tarea.completada || tarea.fechaLimite || !tarea.recordatorio) continue;
        if (avisados[tarea.id]) siguen[tarea.id] = avisados[tarea.id]!;
        const cuando = ultimoAviso(tarea.recordatorio, ahora);
        if (!cuando || ahora.getTime() - cuando.getTime() > VENTANA_MS) continue;
        const anterior = siguen[tarea.id];
        if (anterior && Date.parse(anterior) >= cuando.getTime()) continue;
        siguen[tarea.id] = cuando.toISOString();
        void avisos.mostrar({ tareaId: tarea.id, titulo: tarea.titulo, cuerpo: `Recordatorio · ${describirRecordatorio(tarea.recordatorio)}` });
      }
      guardarAvisados(siguen);
    };
    revisar();
    const temporizador = window.setInterval(revisar, 30_000);
    return () => window.clearInterval(temporizador);
  }, [tareas]);

  return null;
}

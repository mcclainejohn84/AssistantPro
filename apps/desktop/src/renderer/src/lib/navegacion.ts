import { useCallback, useEffect, useState } from 'react';

export const SECCIONES = ['inicio', 'tareas', 'calendario', 'habitos', 'noticias', 'notas', 'progreso', 'ajustes'] as const;
export type Seccion = (typeof SECCIONES)[number];

function desdeHash(): Seccion {
  const valor = window.location.hash.replace(/^#\/?/, '').split('?')[0] as Seccion;
  return SECCIONES.includes(valor) ? valor : 'inicio';
}

/** Sección activa, guardada en la dirección (#/tareas) para poder enlazarla y volver atrás. */
export function useSeccion(): [Seccion, (seccion: Seccion) => void] {
  const [seccion, setSeccion] = useState<Seccion>(desdeHash);

  useEffect(() => {
    const alCambiar = () => setSeccion(desdeHash());
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  const ir = useCallback((destino: Seccion) => {
    window.location.hash = `/${destino}`;
  }, []);

  return [seccion, ir];
}

export function irA(destino: Seccion): void {
  window.location.hash = `/${destino}`;
}

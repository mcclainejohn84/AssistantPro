import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { EstadoSesionApp, FormaDeEntrar, ResultadoEntrar } from '@/global';
import { llamar } from './api';

/**
 * Estado de la sesión de este equipo. Dentro de Electron lo sabe el proceso principal (que guarda el
 * token); en un navegador de desarrollo, el proxy pone el token y se da la sesión por abierta.
 */
export function useEstadoSesion() {
  const cliente = useQueryClient();

  useEffect(() => {
    if (!window.asistente) return;
    return window.asistente.sesion.alCambiar(() => {
      // Otra persona puede entrar en este equipo: no puede quedar nada en pantalla de la sesión anterior.
      cliente.removeQueries({ predicate: (consulta) => consulta.queryKey[0] !== 'sesion' });
      void cliente.refetchQueries({ queryKey: ['sesion'] });
    });
  }, [cliente]);

  return useQuery({
    queryKey: ['sesion'],
    queryFn: async (): Promise<EstadoSesionApp> => {
      if (window.asistente) return window.asistente.sesion.estado();
      const configuracion = await llamar<{ modo: 'google' | 'local'; google?: boolean; local?: boolean }>('GET', '/auth/configuracion');
      return {
        conectado: true,
        modo: configuracion.modo,
        google: configuracion.google ?? configuracion.modo === 'google',
        local: configuracion.local ?? configuracion.modo === 'local',
        conSesion: true,
      };
    },
    staleTime: Infinity,
    retry: false,
  });
}

export async function entrar(forma: FormaDeEntrar): Promise<ResultadoEntrar> {
  if (!window.asistente) return { ok: true };
  return window.asistente.sesion.entrar(forma);
}

export async function cancelarEntrada(): Promise<void> {
  await window.asistente?.sesion.cancelar();
}

export async function salir(): Promise<void> {
  await window.asistente?.sesion.salir();
}

/** Mensaje claro para cada motivo por el que no se pudo entrar. */
export function mensajeDeAcceso(codigo: string): string {
  switch (codigo) {
    case 'no_invitado':
      return 'Esta cuenta de Google no tiene invitación. Pide una a quien administra AssistantPro y entra con ese mismo correo.';
    case 'correo_no_verificado':
      return 'Google no ha verificado el correo de esta cuenta. Verifícalo en Google y vuelve a intentarlo.';
    case 'cuenta_desactivada':
      return 'El acceso de esta cuenta está desactivado. Habla con quien administra AssistantPro.';
    case 'cancelado':
      return 'Has cancelado el inicio de sesión.';
    case 'caducado':
    case 'codigo_no_valido':
      return 'El inicio de sesión ha caducado. Vuelve a intentarlo.';
    case 'sin_conexion':
      return 'No se puede conectar con el servidor. Comprueba que está arrancado (pnpm dev).';
    case 'sin_navegador':
      return 'No se ha podido abrir el navegador para entrar con Google. Comprueba que tienes uno predeterminado.';
    case 'no_disponible':
      return 'Esa forma de entrar no está disponible en este servidor.';
    case 'demasiadas_peticiones':
      return 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentarlo.';
    default:
      return 'Google no ha respondido como esperábamos. Vuelve a intentarlo.';
  }
}

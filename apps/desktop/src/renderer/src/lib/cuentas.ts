import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EstadoCalendarioGoogle, Invitacion, Sesion, UsuarioAdmin, Yo } from '@asistente/shared';
import { llamar, mensajeDeError } from './api';
import { useAvisos } from './recompensas';

/** Quién soy, desde qué equipo y cómo está Google Calendar. */
export function useYo() {
  return useQuery({ queryKey: ['yo'], queryFn: () => llamar<Yo>('GET', '/auth/yo'), staleTime: 60_000 });
}

export function useSesiones() {
  return useQuery({
    queryKey: ['sesiones'],
    queryFn: async () => (await llamar<{ sesiones: Sesion[] }>('GET', '/auth/sesiones')).sesiones,
  });
}

export function useCerrarSesionDe() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return useMutation({
    mutationFn: (id: string) => llamar('DELETE', `/auth/sesiones/${id}`),
    onSuccess: () => avisar('Sesión cerrada en ese equipo'),
    onError: (error) => avisar(mensajeDeError(error), 'error'),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['sesiones'] }),
  });
}

// ── Google Calendar ──────────────────────────────────────

export function useEstadoGoogle(activo: boolean) {
  return useQuery({
    queryKey: ['google'],
    queryFn: () => llamar<EstadoCalendarioGoogle>('GET', '/calendario/google'),
    enabled: activo,
    refetchInterval: 60_000,
  });
}

export function useSincronizarGoogle() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return useMutation({
    mutationFn: () => llamar<EstadoCalendarioGoogle>('POST', '/calendario/google/sincronizar'),
    onSuccess: (estado) => {
      cliente.setQueryData(['google'], estado);
      if (estado.ultimoError) avisar(estado.ultimoError, 'error');
      void cliente.invalidateQueries({ queryKey: ['citas'] });
      void cliente.invalidateQueries({ queryKey: ['festivos'] });
    },
    onError: (error) => avisar(mensajeDeError(error), 'error'),
  });
}

export function useDesconectarGoogle() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return useMutation({
    mutationFn: () => llamar('DELETE', '/calendario/google'),
    onSuccess: () => avisar('Google Calendar desconectado. Tus eventos siguen aquí.'),
    onError: (error) => avisar(mensajeDeError(error), 'error'),
    onSettled: () => Promise.all(['google', 'yo', 'festivos'].map((clave) => cliente.invalidateQueries({ queryKey: [clave] }))),
  });
}

// ── Administración ───────────────────────────────────────

export function useInvitaciones(activo: boolean) {
  return useQuery({
    queryKey: ['invitaciones'],
    queryFn: async () => (await llamar<{ invitaciones: Invitacion[] }>('GET', '/invitaciones')).invitaciones,
    enabled: activo,
  });
}

export function useInvitar() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return useMutation({
    mutationFn: (email: string) => llamar<Invitacion>('POST', '/invitaciones', { email }),
    onSuccess: (invitacion) => avisar(`Invitación creada para ${invitacion.email}`),
    onError: (error) => avisar(mensajeDeError(error), 'error'),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['invitaciones'] }),
  });
}

export function useAnularInvitacion() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return useMutation({
    mutationFn: (id: string) => llamar('DELETE', `/invitaciones/${id}`),
    onSuccess: () => avisar('Invitación anulada'),
    onError: (error) => avisar(mensajeDeError(error), 'error'),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['invitaciones'] }),
  });
}

export function useUsuarios(activo: boolean) {
  return useQuery({
    queryKey: ['usuarios'],
    queryFn: async () => (await llamar<{ usuarios: UsuarioAdmin[] }>('GET', '/usuarios')).usuarios,
    enabled: activo,
  });
}

export function useCambiarAcceso() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return useMutation({
    mutationFn: ({ id, activo }: { id: string; activo: boolean }) => llamar<UsuarioAdmin>('PATCH', `/usuarios/${id}`, { activo }),
    onSuccess: (usuario) => avisar(usuario.activo ? `${usuario.email} vuelve a tener acceso` : `${usuario.email} ya no tiene acceso`),
    onError: (error) => avisar(mensajeDeError(error), 'error'),
    onSettled: () => cliente.invalidateQueries({ queryKey: ['usuarios'] }),
  });
}

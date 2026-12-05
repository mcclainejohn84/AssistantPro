import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type {
  Ajustes,
  Cita,
  CitaCrear,
  CitaEditar,
  FeedNoticias,
  Festivo,
  HabitoConEstadisticas,
  HabitoCrear,
  HabitoEditar,
  Idioma,
  Interes,
  InteresCrear,
  InteresEditar,
  Nota,
  Progreso,
  Recompensa,
  ResultadoCaptura,
  Tarea,
  TareaCrear,
  TareaEditar,
  VistaTareas,
} from '@asistente/shared';
import { llamar, mensajeDeError } from './api';
import { useAvisos } from './recompensas';

const invalidar = (cliente: QueryClient, ...claves: string[]) =>
  Promise.all(claves.map((clave) => cliente.invalidateQueries({ queryKey: [clave] })));

/** Al fallar una acción, se avisa y se recargan los datos para deshacer lo que se mostró por adelantado. */
function useAlFallar(...claves: string[]) {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  return (error: unknown) => {
    avisar(mensajeDeError(error), 'error');
    void invalidar(cliente, ...claves);
  };
}

// ── Servidor ─────────────────────────────────────────────

export function useSalud() {
  return useQuery({
    queryKey: ['salud'],
    queryFn: () => llamar<{ estado: string; version: string }>('GET', '/salud'),
    refetchInterval: 15_000,
    retry: false,
  });
}

// ── Tareas ───────────────────────────────────────────────

export function useTareas(vista: VistaTareas, lista?: string) {
  const parametros = new URLSearchParams({ vista, ...(lista ? { lista } : {}) });
  return useQuery({
    queryKey: ['tareas', vista, lista ?? null],
    queryFn: async () => (await llamar<{ tareas: Tarea[] }>('GET', `/tareas?${parametros}`)).tareas,
  });
}

export function useListas() {
  return useQuery({
    queryKey: ['tareas-listas'],
    queryFn: async () => (await llamar<{ listas: { lista: string; pendientes: number }[] }>('GET', '/tareas/listas')).listas,
  });
}

export function useResumenTareas() {
  return useQuery({
    queryKey: ['tareas-resumen'],
    queryFn: () =>
      llamar<{ paraHoy: number; atrasadas: number; completadasHoy: number; pendientes: number; estaSemana: number }>(
        'GET',
        '/tareas/resumen',
      ),
  });
}

const CLAVES_TAREAS = ['tareas', 'tareas-listas', 'tareas-resumen'];

export function useCompletarTarea() {
  const cliente = useQueryClient();
  const { celebrar } = useAvisos();
  const alFallar = useAlFallar(...CLAVES_TAREAS, 'progreso');
  return useMutation({
    mutationFn: ({ id, completada }: { id: string; completada: boolean }) =>
      llamar<{ tarea: Tarea; recompensa: Recompensa }>('POST', `/tareas/${id}/completar`, { completada }),
    // Se marca al instante; el servidor confirma después.
    onMutate: ({ id, completada }) => {
      cliente.setQueriesData<Tarea[]>({ queryKey: ['tareas'] }, (tareas) =>
        tareas?.map((tarea) => (tarea.id === id ? { ...tarea, completada } : tarea)),
      );
    },
    onSuccess: ({ tarea, recompensa }) => {
      celebrar(recompensa, `Tarea completada: ${tarea.titulo}`);
      void invalidar(cliente, ...CLAVES_TAREAS, 'progreso');
    },
    onError: alFallar,
  });
}

export function useCrearTarea() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar(...CLAVES_TAREAS);
  return useMutation({
    mutationFn: (datos: Partial<TareaCrear> & { titulo: string }) => llamar<Tarea>('POST', '/tareas', datos),
    onSuccess: () => invalidar(cliente, ...CLAVES_TAREAS),
    onError: alFallar,
  });
}

export function useEditarTarea() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar(...CLAVES_TAREAS);
  return useMutation({
    mutationFn: ({ id, ...datos }: TareaEditar & { id: string }) => llamar<Tarea>('PATCH', `/tareas/${id}`, datos),
    onSuccess: () => invalidar(cliente, ...CLAVES_TAREAS),
    onError: alFallar,
  });
}

export function useBorrarTarea() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar(...CLAVES_TAREAS);
  return useMutation({
    mutationFn: (id: string) => llamar<null>('DELETE', `/tareas/${id}`),
    onSuccess: () => {
      avisar('Tarea borrada', 'exito');
      void invalidar(cliente, ...CLAVES_TAREAS);
    },
    onError: alFallar,
  });
}

// ── Calendario ───────────────────────────────────────────

export function useCitas(desde: string, hasta: string) {
  return useQuery({
    queryKey: ['citas', desde, hasta],
    queryFn: async () => (await llamar<{ citas: Cita[] }>('GET', `/citas?desde=${desde}&hasta=${hasta}`)).citas,
  });
}

/** Festivos de tus calendarios de festivos de Google (solo lectura). Cambian poco: se guardan un rato. */
export function useFestivos(desde: string, hasta: string) {
  return useQuery({
    queryKey: ['festivos', desde, hasta],
    queryFn: async () => (await llamar<{ festivos: Festivo[] }>('GET', `/festivos?desde=${desde}&hasta=${hasta}`)).festivos,
    staleTime: 10 * 60_000,
  });
}

export function useCrearCita() {
  const cliente = useQueryClient();
  const { celebrar } = useAvisos();
  const alFallar = useAlFallar('citas');
  return useMutation({
    mutationFn: (datos: CitaCrear) => llamar<{ cita: Cita; recompensa: Recompensa }>('POST', '/citas', datos),
    onSuccess: ({ cita, recompensa }) => {
      celebrar(recompensa, `Evento añadido: ${cita.titulo}`);
      void invalidar(cliente, 'citas', 'progreso');
    },
    onError: alFallar,
  });
}

export function useEditarCita() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar('citas');
  return useMutation({
    mutationFn: ({ id, ...datos }: CitaEditar & { id: string }) => llamar<Cita>('PATCH', `/citas/${id}`, datos),
    onSuccess: () => {
      avisar('Evento actualizado', 'exito');
      void invalidar(cliente, 'citas');
    },
    onError: alFallar,
  });
}

export function useBorrarCita() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar('citas');
  return useMutation({
    mutationFn: (id: string) => llamar<null>('DELETE', `/citas/${id}`),
    onSuccess: () => {
      avisar('Evento borrado', 'exito');
      void invalidar(cliente, 'citas', 'progreso');
    },
    onError: alFallar,
  });
}

// ── Hábitos ──────────────────────────────────────────────

export function useHabitos() {
  return useQuery({
    queryKey: ['habitos'],
    queryFn: async () => (await llamar<{ habitos: HabitoConEstadisticas[] }>('GET', '/habitos')).habitos,
  });
}

export function useMarcarHabito() {
  const cliente = useQueryClient();
  const { celebrar } = useAvisos();
  const alFallar = useAlFallar('habitos', 'progreso');
  return useMutation({
    mutationFn: ({ id, hecho }: { id: string; hecho: boolean }) =>
      llamar<{ habito: HabitoConEstadisticas; recompensa: Recompensa }>('POST', `/habitos/${id}/marcar`, { hecho }),
    onMutate: ({ id, hecho }) => {
      cliente.setQueryData<HabitoConEstadisticas[]>(['habitos'], (habitos) =>
        habitos?.map((habito) => (habito.id === id ? { ...habito, hechoHoy: hecho } : habito)),
      );
    },
    onSuccess: ({ habito, recompensa }) => {
      cliente.setQueryData<HabitoConEstadisticas[]>(['habitos'], (habitos) =>
        habitos?.map((actual) => (actual.id === habito.id ? habito : actual)),
      );
      celebrar(recompensa, `Hábito cumplido: ${habito.nombre}`);
      void invalidar(cliente, 'progreso');
    },
    onError: alFallar,
  });
}

export function useCrearHabito() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar('habitos');
  return useMutation({
    mutationFn: (datos: HabitoCrear) => llamar<HabitoConEstadisticas>('POST', '/habitos', datos),
    onSuccess: (habito) => {
      avisar(`Nuevo hábito: ${habito.nombre}`, 'exito');
      void invalidar(cliente, 'habitos');
    },
    onError: alFallar,
  });
}

export function useEditarHabito() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('habitos');
  return useMutation({
    mutationFn: ({ id, ...datos }: HabitoEditar & { id: string }) =>
      llamar<HabitoConEstadisticas>('PATCH', `/habitos/${id}`, datos),
    onSuccess: () => invalidar(cliente, 'habitos'),
    onError: alFallar,
  });
}

export function useBorrarHabito() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar('habitos');
  return useMutation({
    mutationFn: (id: string) => llamar<null>('DELETE', `/habitos/${id}`),
    onSuccess: () => {
      avisar('Hábito borrado', 'exito');
      void invalidar(cliente, 'habitos');
    },
    onError: alFallar,
  });
}

// ── Noticias ─────────────────────────────────────────────

/** El feed de noticias de tus temas, en tus idiomas (o de un solo tema). */
export function useNoticias(interes?: string) {
  const parametros = new URLSearchParams({ limite: '90', ...(interes ? { interes } : {}) });
  return useQuery({
    queryKey: ['noticias', interes ?? null],
    queryFn: () => llamar<FeedNoticias>('GET', `/noticias?${parametros}`),
    staleTime: 5 * 60_000,
  });
}

/** "No me interesa": desaparece al momento de todos los feeds (Noticias e Inicio) y no vuelve a salir. */
export function useDescartarNoticia() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('noticias');
  return useMutation({
    mutationFn: (id: string) => llamar<null>('POST', '/noticias/descartadas', { id }),
    onMutate: (id) => {
      cliente.setQueriesData<FeedNoticias>({ queryKey: ['noticias'] }, (feed) =>
        feed ? { ...feed, noticias: feed.noticias.filter((noticia) => noticia.id !== id) } : feed,
      );
    },
    onError: alFallar,
  });
}

const claveFuente = (fuente: string) => fuente.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Ocultar (o volver a mostrar) todas las noticias de un medio. Al ocultarlo, sus noticias
 * desaparecen del feed al momento y entran otras.
 */
export function useFuentesOcultas() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('ajustes');
  const guardar = useMutation({
    mutationFn: (fuentesOcultas: string[]) => llamar<Ajustes>('PATCH', '/ajustes', { fuentesOcultas }),
    onSuccess: (ajustes) => {
      cliente.setQueryData(['ajustes'], ajustes);
      void invalidar(cliente, 'noticias');
    },
    onError: alFallar,
  });
  const actuales = () => cliente.getQueryData<Ajustes>(['ajustes'])?.fuentesOcultas ?? [];
  return {
    ocultar: (fuente: string) => {
      cliente.setQueriesData<FeedNoticias>({ queryKey: ['noticias'] }, (feed) =>
        feed ? { ...feed, noticias: feed.noticias.filter((noticia) => claveFuente(noticia.fuente) !== claveFuente(fuente)) } : feed,
      );
      guardar.mutate([...actuales(), fuente]);
    },
    mostrar: (fuente: string) => guardar.mutate(actuales().filter((otra) => claveFuente(otra) !== claveFuente(fuente))),
    pendiente: guardar.isPending,
  };
}

/** Tus idiomas de noticias. Los temas se traducen a los nuevos en segundo plano. */
export function useGuardarIdiomas() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('ajustes');
  return useMutation({
    mutationFn: (idiomasNoticias: Idioma[]) => llamar<Ajustes>('PATCH', '/ajustes', { idiomasNoticias }),
    onSuccess: (ajustes) => {
      cliente.setQueryData(['ajustes'], ajustes);
      void invalidar(cliente, 'noticias');
      // Las traducciones tardan un poco: se vuelven a pedir los temas después.
      setTimeout(() => void invalidar(cliente, 'intereses'), 4000);
    },
    onError: alFallar,
  });
}

export function useIntereses() {
  return useQuery({
    queryKey: ['intereses'],
    queryFn: async () => (await llamar<{ intereses: Interes[] }>('GET', '/intereses')).intereses,
  });
}

export function useCrearInteres() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('intereses');
  return useMutation({
    mutationFn: (datos: InteresCrear) => llamar<Interes>('POST', '/intereses', datos),
    onSuccess: () => invalidar(cliente, 'intereses', 'noticias'),
    onError: alFallar,
  });
}

export function useEditarInteres() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('intereses');
  return useMutation({
    mutationFn: ({ id, ...datos }: InteresEditar & { id: string }) => llamar<Interes>('PATCH', `/intereses/${id}`, datos),
    onSuccess: () => invalidar(cliente, 'intereses', 'noticias'),
    onError: alFallar,
  });
}

export function useBorrarInteres() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('intereses');
  return useMutation({
    mutationFn: (id: string) => llamar<null>('DELETE', `/intereses/${id}`),
    onSuccess: () => invalidar(cliente, 'intereses', 'noticias'),
    onError: alFallar,
  });
}

// ── Notas ────────────────────────────────────────────────

export function useNotas(q: string) {
  const parametros = new URLSearchParams({ limite: '200', ...(q.trim() ? { q: q.trim() } : {}) });
  return useQuery({
    queryKey: ['notas', q.trim()],
    queryFn: async () => (await llamar<{ notas: Nota[] }>('GET', `/notas?${parametros}`)).notas,
  });
}

export function useCrearNota() {
  const cliente = useQueryClient();
  const { celebrar } = useAvisos();
  const alFallar = useAlFallar('notas');
  return useMutation({
    mutationFn: (datos: { texto: string; etiquetas: string[] }) => llamar<Nota>('POST', '/notas', datos),
    onSuccess: () => {
      celebrar(null, 'Nota guardada');
      void invalidar(cliente, 'notas', 'progreso');
    },
    onError: alFallar,
  });
}

export function useEditarNota() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar('notas');
  return useMutation({
    mutationFn: ({ id, ...datos }: { id: string; texto?: string; etiquetas?: string[] }) =>
      llamar<Nota>('PATCH', `/notas/${id}`, datos),
    onSuccess: () => invalidar(cliente, 'notas'),
    onError: alFallar,
  });
}

export function useBorrarNota() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar('notas');
  return useMutation({
    mutationFn: (id: string) => llamar<null>('DELETE', `/notas/${id}`),
    onSuccess: () => {
      avisar('Nota borrada', 'exito');
      void invalidar(cliente, 'notas');
    },
    onError: alFallar,
  });
}

// ── Progreso, captura y ajustes ──────────────────────────

export function useProgreso() {
  return useQuery({ queryKey: ['progreso'], queryFn: () => llamar<Progreso>('GET', '/progreso') });
}

export function useCapturar() {
  const cliente = useQueryClient();
  const alFallar = useAlFallar();
  return useMutation({
    mutationFn: (texto: string) => llamar<ResultadoCaptura>('POST', '/captura', { texto }),
    onSuccess: () => cliente.invalidateQueries(),
    onError: alFallar,
  });
}

export function useAjustes() {
  return useQuery({ queryKey: ['ajustes'], queryFn: () => llamar<Ajustes>('GET', '/ajustes') });
}

export function useGuardarAjustes() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar('ajustes');
  return useMutation({
    mutationFn: (datos: Partial<Ajustes>) => llamar<Ajustes>('PATCH', '/ajustes', datos),
    onSuccess: () => {
      avisar('Ajustes guardados', 'exito');
      void invalidar(cliente, 'ajustes');
    },
    onError: alFallar,
  });
}

export function useRestablecerDemo() {
  const cliente = useQueryClient();
  const { avisar } = useAvisos();
  const alFallar = useAlFallar();
  return useMutation({
    mutationFn: () => llamar<{ estado: string }>('POST', '/demo/restablecer', { confirmar: true }),
    onSuccess: () => {
      avisar('Datos de demostración restablecidos', 'exito');
      void cliente.invalidateQueries();
    },
    onError: alFallar,
  });
}

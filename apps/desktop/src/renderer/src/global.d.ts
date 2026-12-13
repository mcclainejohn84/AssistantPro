export {};

interface RespuestaPuente {
  estado: number;
  datos: unknown;
}

export interface EstadoSesionApp {
  /** Se pudo hablar con el servidor. */
  conectado: boolean;
  modo: 'google' | 'local' | null;
  /** Se puede entrar con Google. */
  google: boolean;
  /** Se puede entrar en modo local (la demo, solo en este equipo). */
  local: boolean;
  conSesion: boolean;
  /** Cuentas que este equipo recuerda: se vuelve a entrar sin Google. */
  recordadas: CuentaRecordada[];
}

export interface CuentaRecordada {
  usuarioId: string;
  email: string;
  nombre: string | null;
  fotoUrl: string | null;
}

export type ResultadoEntrar = { ok: true } | { ok: false; error: string };

export type FormaDeEntrar = 'google' | 'local' | 'recordada';

export interface OpcionesEntrar {
  usuarioId?: string;
  permisos?: boolean;
}

declare global {
  interface Window {
    /** Puente con el proceso principal de Electron (no existe si la interfaz se abre en un navegador). */
    asistente?: {
      api: (metodo: string, ruta: string, cuerpo?: unknown) => Promise<RespuestaPuente>;
      abrirEnlace: (enlace: string) => Promise<void>;
      info: () => Promise<{ servidor: string; version: string; plataforma: string }>;
      plataforma: string;
      avisos: {
        mostrar: (aviso: { tareaId: string; titulo: string; cuerpo: string }) => Promise<boolean>;
        alAbrir: (escuchar: (tareaId: string) => void) => () => void;
      };
      sesion: {
        estado: () => Promise<EstadoSesionApp>;
        entrar: (forma: FormaDeEntrar, opciones?: OpcionesEntrar) => Promise<ResultadoEntrar>;
        cancelar: () => Promise<void>;
        salir: (olvidar?: boolean) => Promise<void>;
        olvidar: (usuarioId: string) => Promise<void>;
        alCambiar: (escuchar: () => void) => () => void;
      };
    };
  }
}

export {};

interface RespuestaPuente {
  estado: number;
  datos: unknown;
}

export interface EstadoSesionApp {
  /** Se pudo hablar con el servidor. */
  conectado: boolean;
  modo: 'google' | 'local' | null;
  conSesion: boolean;
}

export type ResultadoEntrar = { ok: true } | { ok: false; error: string };

declare global {
  interface Window {
    /** Puente con el proceso principal de Electron (no existe si la interfaz se abre en un navegador). */
    asistente?: {
      api: (metodo: string, ruta: string, cuerpo?: unknown) => Promise<RespuestaPuente>;
      abrirEnlace: (enlace: string) => Promise<void>;
      info: () => Promise<{ servidor: string; version: string; plataforma: string }>;
      plataforma: string;
      sesion: {
        estado: () => Promise<EstadoSesionApp>;
        entrar: () => Promise<ResultadoEntrar>;
        cancelar: () => Promise<void>;
        salir: () => Promise<void>;
        alCambiar: (escuchar: () => void) => () => void;
      };
    };
  }
}

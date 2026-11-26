export {};

interface RespuestaPuente {
  estado: number;
  datos: unknown;
}

declare global {
  interface Window {
    /** Puente con el proceso principal de Electron (no existe si la interfaz se abre en un navegador). */
    asistente?: {
      api: (metodo: string, ruta: string, cuerpo?: unknown) => Promise<RespuestaPuente>;
      abrirEnlace: (enlace: string) => Promise<void>;
      info: () => Promise<{ servidor: string; version: string; plataforma: string }>;
      plataforma: string;
    };
  }
}

import type { Consultas, Idioma } from '@asistente/shared';

/** Traduce un texto corto (el nombre de un tema) de un idioma a otro. null si no se pudo. */
export type Traducir = (texto: string, de: Idioma, a: Idioma) => Promise<string | null>;

/** Descarga una URL y devuelve el JSON. Se puede sustituir en las pruebas. */
export type DescargarJson = (url: string) => Promise<unknown>;

const descargarJson: DescargarJson = async (url) => {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: 'manual' });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  return respuesta.json();
};

/**
 * Traductor con MyMemory (https://mymemory.translated.net), gratuito y sin clave: basta para los
 * nombres de los temas. Guarda lo ya traducido. Cuando llegue Claude (hito 5), traducirá él.
 * Solo se le envía el nombre del tema.
 */
export function crearTraductor({ descargar = descargarJson }: { descargar?: DescargarJson } = {}): Traducir {
  const memoria = new Map<string, string>();
  return async (texto, de, a) => {
    if (de === a) return texto;
    const clave = `${de}|${a}|${texto.toLowerCase()}`;
    const guardada = memoria.get(clave);
    if (guardada) return guardada;
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(texto)}&langpair=${de}|${a}`;
      const datos = (await descargar(url)) as { responseStatus?: number | string; responseData?: { translatedText?: unknown } };
      const traducida = datos.responseData?.translatedText;
      if (Number(datos.responseStatus) !== 200 || typeof traducida !== 'string') return null;
      const limpia = decodificar(traducida).trim();
      // Avisos del servicio (p. ej. "MYMEMORY WARNING: ...") o respuestas raras: mejor no usarlas.
      if (!limpia || limpia.length > 200 || /MYMEMORY|QUERY LENGTH|INVALID/i.test(limpia)) return null;
      memoria.set(clave, limpia);
      return limpia;
    } catch {
      return null;
    }
  };
}

function decodificar(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, codigo: string) => String.fromCodePoint(Number(codigo)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * Completa las búsquedas de un tema en los idiomas que falten traduciendo su nombre, escrito en
 * el primero de tus idiomas. Si no se puede traducir, se busca el nombre tal cual (sirve para
 * nombres propios: "Tesla", "Fórmula 1"...).
 */
export async function completarConsultas(
  traducir: Traducir,
  nombre: string,
  consultas: Consultas,
  idiomas: Idioma[],
): Promise<{ consultas: Consultas; completas: boolean }> {
  const origen = idiomas[0] ?? 'es';
  const resultado: Consultas = { ...consultas };
  let completas = true;
  await Promise.all(
    idiomas
      .filter((idioma) => !resultado[idioma])
      .map(async (idioma) => {
        const traducida = idioma === origen ? nombre : await traducir(nombre, origen, idioma);
        if (traducida) resultado[idioma] = traducida;
        else completas = false;
      }),
  );
  return { consultas: resultado, completas };
}

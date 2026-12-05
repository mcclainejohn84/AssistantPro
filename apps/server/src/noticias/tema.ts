import type { Interes } from '@asistente/shared';
import { normalizar, PALABRAS_VACIAS } from './idioma';

/**
 * Qué cuenta como "habla del tema".
 *
 * Lo que el usuario escribe en un tema (en cualquiera de sus idiomas) se lee así:
 * - Las comas (o «;», «|», « OR ») separan alternativas: basta con que encaje una.
 *   «Bolsa Wall Street, nasdaq» = «Bolsa Wall Street» o «nasdaq».
 * - Dentro de una alternativa tienen que salir casi todas sus palabras importantes (el 60 %,
 *   redondeando hacia arriba): «inteligencia artificial» necesita las dos.
 * - Una palabra con guion delante se excluye: «Fórmula 1 -videojuego».
 * Las palabras se comparan sin tildes ni mayúsculas, y una palabra larga acepta variaciones de
 * su final («mercados» encaja con «mercado», «infostealers» con «infostealer»).
 */
export interface FiltroTema {
  alternativas: string[][];
  excluidas: string[];
}

const SEPARADORES = /\s*(?:[,;|]|\s+OR\s+)\s*/;

/** Palabras sueltas de un texto ya normalizado. */
const palabrasDe = (texto: string) => normalizar(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

interface Leido {
  /** Cada alternativa tal y como se escribió, sin las exclusiones (para buscarla). */
  textos: string[];
  /** Palabras de cada alternativa, normalizadas. */
  alternativas: string[][];
  /** Palabras excluidas, normalizadas, y tal y como se escribieron. */
  excluidas: string[];
  excluidasOriginal: string[];
}

function leer(texto: string): Leido {
  const resultado: Leido = { textos: [], alternativas: [], excluidas: [], excluidasOriginal: [] };
  for (const parte of texto.split(SEPARADORES)) {
    const conservadas: string[] = [];
    for (const trozo of parte.trim().split(/\s+/)) {
      if (/^-[\p{L}\p{N}]/u.test(trozo)) {
        const palabra = trozo.slice(1).replace(/["«»]/g, '');
        resultado.excluidas.push(...palabrasDe(palabra));
        resultado.excluidasOriginal.push(palabra);
      } else if (trozo) {
        conservadas.push(trozo);
      }
    }
    const textoAlternativa = conservadas.join(' ').replace(/["«»]/g, '').trim();
    const palabras = palabrasDe(textoAlternativa);
    if (palabras.length === 0) continue;
    resultado.textos.push(textoAlternativa);
    resultado.alternativas.push(palabras);
  }
  return resultado;
}

/** Lo que hay que buscar en Bing o Google para un texto: una búsqueda por alternativa (como mucho 3). */
export function busquedasDe(texto: string): string[] {
  const { textos, excluidasOriginal } = leer(texto);
  const menos = excluidasOriginal.map((palabra) => ` -${palabra.includes(' ') ? `"${palabra}"` : palabra}`).join('');
  return textos.slice(0, 3).map((alternativa) => `${alternativa}${menos}`);
}

/** El filtro de un tema: sus alternativas en todos sus idiomas, más su nombre. */
export function filtroDeTema(interes: Pick<Interes, 'nombre' | 'consultas'>): FiltroTema {
  const alternativas = new Map<string, string[]>();
  const excluidas = new Set<string>();
  for (const texto of [interes.nombre, ...Object.values(interes.consultas)]) {
    if (!texto) continue;
    const leido = leer(texto);
    for (const palabras of leido.alternativas) alternativas.set(palabras.join(' '), palabras);
    for (const palabra of leido.excluidas) excluidas.add(palabra);
  }
  return { alternativas: [...alternativas.values()], excluidas: [...excluidas] };
}

/** Siglas que cambian de un idioma a otro. */
const SINONIMOS: Record<string, string[]> = {
  ai: ['ia', 'ki'],
  ia: ['ai', 'ki'],
  ki: ['ai', 'ia'],
};

/** ¿La palabra del tema aparece entre las de la noticia (admitiendo plurales y finales distintos)? */
function aparece(palabra: string, palabras: readonly string[]): boolean {
  if (palabra.length <= 3) {
    const validas = [palabra, ...(SINONIMOS[palabra] ?? [])];
    return palabras.some((otra) => validas.some((valida) => otra === valida || otra === `${valida}s`));
  }
  const raiz = palabra.slice(0, palabra.length >= 7 ? palabra.length - 2 : palabra.length - 1);
  return palabras.some(
    (otra) =>
      (otra.startsWith(raiz) && otra.length <= palabra.length + 3) ||
      // Palabras compuestas: «ciberseguridad» contiene «seguridad»; «Aktienbörse», «Börse».
      (raiz.length >= 6 && otra.includes(raiz) && otra.length <= palabra.length + 8),
  );
}

/** Para excluir se es más generoso: «-cripto» quita también «criptomonedas». */
function empiezaPor(palabra: string, palabras: readonly string[]): boolean {
  return aparece(palabra, palabras) || (palabra.length >= 4 && palabras.some((otra) => otra.startsWith(palabra)));
}

export function hablaDelTema(texto: string, filtro: FiltroTema): boolean {
  const palabras = palabrasDe(texto);
  if (filtro.excluidas.some((excluida) => empiezaPor(excluida, palabras))) return false;
  return filtro.alternativas.some((alternativa) => {
    const importantes = alternativa.filter((palabra) => !PALABRAS_VACIAS.has(palabra));
    const exigidas = importantes.length > 0 ? importantes : alternativa;
    const encontradas = exigidas.filter((palabra) => aparece(palabra, palabras)).length;
    return encontradas >= Math.ceil(exigidas.length * 0.6);
  });
}

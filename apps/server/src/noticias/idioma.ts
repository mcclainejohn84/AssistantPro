import type { Idioma } from '@asistente/shared';

/**
 * Detector de idioma pequeño, sin dependencias, pensado para titulares y entradillas.
 * - Otra escritura (china, japonesa, coreana, cirílica, árabe…) → 'otro'.
 * - Alfabeto latino: cuenta palabras muy frecuentes de cada idioma y algunas letras propias.
 * - Si no está claro (titular corto sin palabras frecuentes), devuelve null: mejor dejarla pasar
 *   que quitar una noticia buena.
 */
export type IdiomaDetectado = Idioma | 'otro' | null;

/** Idiomas que reconoce además de los de la app, para poder descartarlos. */
type Otro = 'nl' | 'sv' | 'ca' | 'pl' | 'tr' | 'id' | 'ro' | 'da';

const PALABRAS: Record<Idioma | Otro, string> = {
  es: 'el la los las del de que y en por para con una un se su sus al es lo mas como pero sobre tras ante entre sin este esta ya segun hasta desde cuando porque tambien muy',
  en: 'the of and to in for on with is are was were from by at as its it after how why what will over into about this that has have be been more than their which who you not',
  fr: 'le la les des du de et en un une pour dans sur est au aux avec par qui que plus ce cette son sa ses pas ne apres selon il elle ont sont mais leur entre',
  de: 'der die das und ist mit den dem von zu im auf fur ein eine nicht sich des auch bei nach wie aus wird sind uber noch werden vor einen hat zum zur',
  it: 'il lo la gli le di del della dei degli e che per con un una in sono ha nel nella alla dal dalla piu come anche sul sulla dopo tra questo questa',
  pt: 'o a os as do da dos das de e que em no na nos nas para com um uma por mais ao aos sao nao como seu sua apos segundo pelo pela ate tambem',
  nl: 'de het een van en is op niet met voor dat die zijn wordt ook als bij naar uit nog worden heeft maar over',
  sv: 'och att det som en pa ar av for med inte till den har om var mot efter kan nar fran',
  ca: 'el la els les del de i que amb per un una es al als va ha mes aquest aquesta pel dels seva seu',
  pl: 'i w z na sie nie do ze jest to o od po dla jak przez',
  tr: 've bir bu icin ile da de olarak daha cok gibi sonra',
  id: 'yang dan di ini itu dengan untuk dari tidak akan pada dalam',
  ro: 'si in de la cu pe un o este care pentru din mai sunt',
  da: 'og at det som en pa er af for med ikke til den har om var mod efter kan',
};

const LISTAS = Object.fromEntries(Object.entries(PALABRAS).map(([idioma, lista]) => [idioma, new Set(lista.split(' '))])) as Record<
  Idioma | Otro,
  Set<string>
>;

/** Letras que delatan un idioma: [expresión, idioma, puntos]. */
const LETRAS: [RegExp, Idioma | Otro, number][] = [
  [/[ñ¿¡]/, 'es', 2],
  [/[ãõ]/, 'pt', 2],
  [/ç/, 'pt', 1],
  [/ç/, 'fr', 1],
  [/ß/, 'de', 3],
  [/[äöü]/, 'de', 1],
  [/[äö]/, 'sv', 1],
  [/å/, 'sv', 2],
  [/[æø]/, 'da', 3],
  [/[ąęłśżźćń]/, 'pl', 3],
  [/[ğşı]/, 'tr', 3],
  [/[ăâîșț]/, 'ro', 1],
  [/[êâîôûëï]/, 'fr', 1],
  [/[òì]/, 'it', 1],
  [/l·l/, 'ca', 3],
];

/** Escrituras que no son latinas (la app solo tiene idiomas con alfabeto latino). */
const OTRA_ESCRITURA =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Greek}\p{Script=Thai}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Armenian}\p{Script=Georgian}]/gu;

/** Minúsculas y sin tildes, para comparar palabras. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function detectarIdioma(texto: string): IdiomaDetectado {
  const letras = texto.match(/\p{L}/gu)?.length ?? 0;
  if (letras === 0) return null;
  const otras = texto.match(OTRA_ESCRITURA)?.length ?? 0;
  if (otras / letras > 0.2) return 'otro';

  const puntos = new Map<Idioma | Otro, number>();
  const sumar = (idioma: Idioma | Otro, cuantos: number) => puntos.set(idioma, (puntos.get(idioma) ?? 0) + cuantos);
  const minusculas = texto.toLowerCase();
  for (const [expresion, idioma, valor] of LETRAS) if (expresion.test(minusculas)) sumar(idioma, valor);
  for (const palabra of normalizar(texto).split(/[^\p{L}\p{N}]+/u)) {
    if (!palabra) continue;
    for (const [idioma, lista] of Object.entries(LISTAS) as [Idioma | Otro, Set<string>][]) if (lista.has(palabra)) sumar(idioma, 1);
  }

  const orden = [...puntos.entries()].sort((a, b) => b[1] - a[1]);
  const [primero, segundo] = orden;
  if (!primero || primero[1] < 2) return null;
  // Tiene que ganar con claridad: muchas palabras cortas son de varios idiomas a la vez.
  if (segundo && primero[1] - segundo[1] < Math.max(1, primero[1] * 0.25)) return null;
  return (IDIOMAS_APP as readonly string[]).includes(primero[0]) ? (primero[0] as Idioma) : 'otro';
}

const IDIOMAS_APP = ['es', 'en', 'fr', 'de', 'it', 'pt'] as const;

/** Palabras que no cuentan al comparar un tema con una noticia (las frecuentes de los idiomas de la app). */
export const PALABRAS_VACIAS: ReadonlySet<string> = new Set(
  (['es', 'en', 'fr', 'de', 'it', 'pt'] as const).flatMap((idioma) => [...LISTAS[idioma]]),
);

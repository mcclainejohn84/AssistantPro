import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import type { Idioma } from '@asistente/shared';

/** Una noticia leída del RSS, antes de asignarle su tema. */
export interface Titular {
  id: string;
  titulo: string;
  resumen: string | null;
  fuente: string;
  enlace: string;
  imagen: string | null;
  publicadaEn: string;
  idioma: Idioma;
}

const lector = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', textNodeName: 'texto' });

const comoTexto = (valor: unknown): string => {
  if (typeof valor === 'string' || typeof valor === 'number') return String(valor);
  if (valor && typeof valor === 'object' && 'texto' in valor) return String((valor as { texto: unknown }).texto);
  return '';
};

/** Mercado de Bing y edición de Google Noticias de cada idioma. */
const MERCADO_BING: Record<Idioma, string> = {
  es: 'es-ES',
  en: 'en-US',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-PT',
};
const EDICION_GOOGLE: Record<Idioma, string> = {
  es: 'hl=es&gl=ES&ceid=ES:es',
  en: 'hl=en-US&gl=US&ceid=US:en',
  fr: 'hl=fr&gl=FR&ceid=FR:fr',
  de: 'hl=de&gl=DE&ceid=DE:de',
  it: 'hl=it&gl=IT&ceid=IT:it',
  pt: 'hl=pt-PT&gl=PT&ceid=PT:pt-150',
};

/**
 * Búsqueda de Bing Noticias en RSS (trae foto). Por defecto, por relevancia: así respeta el idioma y
 * el país. Con `recientes`, de lo más nuevo a lo más antiguo, pero entonces Bing mezcla noticias de
 * todo el mundo en cualquier idioma (se filtran después).
 */
export function urlBingNoticias(base: string, consulta: string, idioma: Idioma, recientes = false): string {
  const mercado = MERCADO_BING[idioma];
  const orden = recientes ? `&qft=${encodeURIComponent('sortbydate="1"')}` : '';
  return `${base}/news/search?q=${encodeURIComponent(consulta)}&format=rss&mkt=${mercado}&setlang=${idioma}${orden}`;
}

/** Búsqueda de Google Noticias en RSS (sin foto), de los últimos 3 días. Es el respaldo. */
export function urlGoogleNoticias(base: string, consulta: string, idioma: Idioma): string {
  return `${base}/rss/search?q=${encodeURIComponent(`${consulta} when:3d`)}&${EDICION_GOOGLE[idioma]}`;
}

/** Solo enlaces web normales: nada de javascript:, file:, etc. */
function enlaceSeguro(texto: string): string | null {
  try {
    const url = new URL(texto);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Bing envuelve el enlace en el suyo (apiclick.aspx?…&url=…): se saca el de la noticia. */
function enlaceReal(enlace: string): string | null {
  const seguro = enlaceSeguro(enlace);
  if (!seguro) return null;
  const url = new URL(seguro);
  if (/(^|\.)bing\.com$/.test(url.hostname) && url.searchParams.has('url')) {
    return enlaceSeguro(url.searchParams.get('url')!) ?? seguro;
  }
  return seguro;
}

/**
 * La foto solo se acepta si es una miniatura de Bing, y siempre se pide por https (Bing la anuncia
 * con http://, pero la sirve igual por https). Así la app solo carga imágenes de un sitio conocido
 * y por una conexión segura. Se pide a un tamaño que quede bien en las tarjetas (c=14 es el
 * recorte que propone el propio Bing).
 */
export function imagenSegura(texto: string): string | null {
  const segura = enlaceSeguro(texto.trim());
  if (!segura) return null;
  const url = new URL(segura);
  if (!/(^|\.)bing\.com$/.test(url.hostname)) return null;
  url.protocol = 'https:';
  url.port = '';
  url.searchParams.set('w', '800');
  url.searchParams.set('h', '450');
  url.searchParams.set('c', '14');
  return url.href;
}

/** Lee un RSS de Bing Noticias, de Google Noticias u otro estándar, y devuelve sus titulares. */
export function leerRss(xml: string, idioma: Idioma): Titular[] {
  const documento = lector.parse(xml) as { rss?: { channel?: { item?: unknown } } };
  const items = documento.rss?.channel?.item;
  const lista = Array.isArray(items) ? items : items ? [items] : [];

  return lista.flatMap((item): Titular[] => {
    const datos = item as Record<string, unknown>;
    const enlace = enlaceReal(comoTexto(datos.link).trim());
    let titulo = decodificarEntidades(comoTexto(datos.title).trim());
    if (!titulo || !enlace) return [];
    const fuente =
      decodificarEntidades(comoTexto(datos['News:Source'] ?? datos.source).trim()) || new URL(enlace).hostname.replace(/^www\./, '');

    // Google Noticias añade " - Fuente" al final del titular.
    if (fuente && titulo.endsWith(` - ${fuente}`)) titulo = titulo.slice(0, -(fuente.length + 3)).trim();

    const fecha = Date.parse(comoTexto(datos.pubDate));
    return [
      {
        id: createHash('sha1').update(enlace).digest('hex').slice(0, 16),
        titulo: titulo.slice(0, 300),
        resumen: resumenDe(comoTexto(datos.description)),
        fuente: fuente.slice(0, 80),
        enlace,
        imagen: imagenSegura(comoTexto(datos['News:Image'])),
        publicadaEn: new Date(Number.isNaN(fecha) ? Date.now() : fecha).toISOString(),
        idioma,
      },
    ];
  });
}

/** El resumen en texto plano. El de Google Noticias solo repite el titular y la fuente: se descarta. */
function resumenDe(descripcion: string): string | null {
  if (!descripcion || /<a\s/i.test(descripcion)) return null;
  const texto = decodificarEntidades(descripcion.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
  if (texto.length < 20) return null;
  return texto.length > 280 ? `${texto.slice(0, 277).trimEnd()}…` : texto;
}

function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, codigo: string) => String.fromCodePoint(Number(codigo)))
    .replace(/&#x([0-9a-f]+);/gi, (_, codigo: string) => String.fromCodePoint(Number.parseInt(codigo, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import type { Idioma } from '@asistente/shared';

/** Una noticia leída del RSS, antes de asignarle su tema. */
export interface Titular {
  id: string;
  titulo: string;
  fuente: string;
  enlace: string;
  publicadaEn: string;
  idioma: Idioma;
}

const lector = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', textNodeName: 'texto' });

const comoTexto = (valor: unknown): string => {
  if (typeof valor === 'string' || typeof valor === 'number') return String(valor);
  if (valor && typeof valor === 'object' && 'texto' in valor) return String((valor as { texto: unknown }).texto);
  return '';
};

/** Lee un RSS (el formato de Google Noticias u otro estándar) y devuelve sus titulares. */
export function leerRss(xml: string, idioma: Idioma): Titular[] {
  const documento = lector.parse(xml) as { rss?: { channel?: { item?: unknown } } };
  const items = documento.rss?.channel?.item;
  const lista = Array.isArray(items) ? items : items ? [items] : [];

  return lista.flatMap((item): Titular[] => {
    const datos = item as Record<string, unknown>;
    const enlace = comoTexto(datos.link).trim();
    let titulo = comoTexto(datos.title).trim();
    const fuente = comoTexto(datos.source).trim() || new URL(enlace || 'https://desconocida').hostname;
    if (!titulo || !enlace) return [];

    // Google Noticias añade " - Fuente" al final del titular.
    if (fuente && titulo.endsWith(` - ${fuente}`)) titulo = titulo.slice(0, -(fuente.length + 3)).trim();

    const fecha = Date.parse(comoTexto(datos.pubDate));
    return [
      {
        id: createHash('sha1').update(enlace).digest('hex').slice(0, 16),
        titulo: decodificarEntidades(titulo),
        fuente: decodificarEntidades(fuente),
        enlace,
        publicadaEn: new Date(Number.isNaN(fecha) ? Date.now() : fecha).toISOString(),
        idioma,
      },
    ];
  });
}

function decodificarEntidades(texto: string): string {
  return texto
    .replace(/&#(\d+);/g, (_, codigo: string) => String.fromCodePoint(Number(codigo)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** URL de búsqueda de Google Noticias para un tema y un idioma (noticias de los últimos 3 días). */
export function urlGoogleNoticias(base: string, consulta: string, idioma: Idioma): string {
  const region = idioma === 'es' ? 'hl=es&gl=ES&ceid=ES:es' : 'hl=en-US&gl=US&ceid=US:en';
  return `${base}/rss/search?q=${encodeURIComponent(`${consulta} when:3d`)}&${region}`;
}

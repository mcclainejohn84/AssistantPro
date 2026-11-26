import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FeedNoticias } from '@asistente/shared';
import { leerRss } from '../src/noticias/rss';
import { crearEntorno, type Entorno } from './entorno';

/** RSS con el formato de Google Noticias. */
const rss = (idioma: 'es' | 'en') => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel>
<title>Google News</title>
<item>
  <title>${idioma === 'es' ? 'Un avance en baterías &amp; energía - El Diario' : 'Chipmakers rally on AI demand - The Daily'}</title>
  <link>https://news.google.com/rss/articles/${idioma}-1?oc=5</link>
  <guid isPermaLink="false">${idioma}-1</guid>
  <pubDate>Thu, 26 Nov 2026 08:00:00 GMT</pubDate>
  <description>&lt;a href="https://example.com"&gt;texto&lt;/a&gt;</description>
  <source url="https://example.com">${idioma === 'es' ? 'El Diario' : 'The Daily'}</source>
</item>
<item>
  <title>${idioma === 'es' ? 'Segunda noticia - Otro Medio' : 'Second story - Other Outlet'}</title>
  <link>https://news.google.com/rss/articles/${idioma}-2?oc=5</link>
  <pubDate>Wed, 25 Nov 2026 18:30:00 GMT</pubDate>
  <source url="https://example.org">${idioma === 'es' ? 'Otro Medio' : 'Other Outlet'}</source>
</item>
</channel></rss>`;

describe('leerRss', () => {
  it('separa el titular de la fuente y decodifica entidades', () => {
    const [primera, segunda] = leerRss(rss('es'), 'es');
    expect(primera).toMatchObject({
      titulo: 'Un avance en baterías & energía',
      fuente: 'El Diario',
      enlace: 'https://news.google.com/rss/articles/es-1?oc=5',
      publicadaEn: '2026-11-26T08:00:00.000Z',
      idioma: 'es',
    });
    expect(segunda?.titulo).toBe('Segunda noticia');
  });

  it('acepta un RSS vacío', () => {
    expect(leerRss('<rss><channel></channel></rss>', 'en')).toEqual([]);
  });
});

describe('API de noticias', () => {
  let conConexion: Entorno;
  let sinConexion: Entorno;
  const urls: string[] = [];

  beforeAll(async () => {
    conConexion = await crearEntorno({
      descargar: async (url) => {
        urls.push(url);
        return rss(url.includes('hl=es') ? 'es' : 'en');
      },
    });
    sinConexion = await crearEntorno();
    for (const entorno of [conConexion, sinConexion]) {
      await entorno.peticion({
        method: 'POST',
        url: '/intereses',
        payload: { nombre: 'Inteligencia artificial', consultaEs: 'inteligencia artificial', consultaEn: 'artificial intelligence', color: 'violeta' },
      });
    }
  });
  afterAll(async () => {
    await conConexion.cerrar();
    await sinConexion.cerrar();
  });

  it('mezcla español e inglés, de la más reciente a la más antigua', async () => {
    const feed: FeedNoticias = (await conConexion.peticion({ method: 'GET', url: '/noticias' })).json();
    expect(feed.origen).toBe('en_vivo');
    expect(feed.noticias).toHaveLength(4);
    expect(feed.noticias[0]).toMatchObject({ interes: 'Inteligencia artificial', color: 'violeta' });
    expect(new Set(feed.noticias.map((noticia) => noticia.idioma))).toEqual(new Set(['es', 'en']));
    expect(urls.some((url) => url.includes('q=inteligencia%20artificial%20when%3A3d') && url.includes('hl=es'))).toBe(true);
  });

  it('filtra por idioma y guarda las búsquedas un rato', async () => {
    const descargasAntes = urls.length;
    const feed: FeedNoticias = (await conConexion.peticion({ method: 'GET', url: '/noticias?idioma=en' })).json();
    expect(feed.noticias.every((noticia) => noticia.idioma === 'en')).toBe(true);
    expect(urls.length).toBe(descargasAntes);
  });

  it('sin conexión devuelve titulares de ejemplo marcados como tales', async () => {
    const feed: FeedNoticias = (await sinConexion.peticion({ method: 'GET', url: '/noticias' })).json();
    expect(feed.origen).toBe('ejemplo');
    expect(feed.noticias.length).toBeGreaterThan(0);
    expect(feed.noticias.every((noticia) => noticia.fuente === 'Ejemplo')).toBe(true);
  });

  it('gestiona los temas', async () => {
    const sinConsulta = await conConexion.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'Vacío' } });
    expect(sinConsulta.statusCode).toBe(400);

    const tema = (await conConexion.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'Ciencia', consultaEn: 'science' } })).json();
    await conConexion.peticion({ method: 'PATCH', url: `/intereses/${tema.id}`, payload: { activo: false } });
    const lista = (await conConexion.peticion({ method: 'GET', url: '/intereses' })).json().intereses;
    expect(lista.find((interes: { id: string }) => interes.id === tema.id).activo).toBe(false);
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FeedNoticias, Idioma, Interes } from '@asistente/shared';
import { imagenSegura, leerRss } from '../src/noticias/rss';
import { completarConsultas, crearTraductor } from '../src/noticias/traductor';
import { crearEntorno, type Entorno } from './entorno';

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toUTCString();

/** Textos de ejemplo en cada idioma, para que el detector de idioma los reconozca. */
const TEXTOS: Record<string, { titulo: string; resumen: string; segunda: string; resumen2: string }> = {
  es: {
    titulo: 'una noticia con foto & resumen',
    resumen: 'Las primeras líneas de la noticia sobre {c}, con bastante texto para ser un resumen.',
    segunda: 'segunda noticia, sin foto',
    resumen2: 'Otra noticia sobre {c} con su resumen y algo más de texto.',
  },
  en: {
    titulo: 'the latest story with a photo & summary',
    resumen: 'The first lines of the story about {c}, with enough text to be a summary of the news.',
    segunda: 'a second story, without a photo',
    resumen2: 'Another story about {c} that has its own summary and some more text.',
  },
  fr: {
    titulo: 'une actualité avec photo et résumé',
    resumen: "Les premières lignes de l'article sur {c}, avec assez de texte pour être un résumé.",
    segunda: 'une deuxième actualité, sans photo',
    resumen2: 'Un autre article sur {c} avec son résumé et un peu plus de texte.',
  },
};

/** RSS con el formato de Bing Noticias: foto en News:Image, fuente en News:Source y enlace envuelto. */
const rssBing = (idioma: string, consulta: string) => {
  const texto = TEXTOS[idioma] ?? TEXTOS.es!;
  const con = (plantilla: string) => plantilla.replace('{c}', consulta);
  return `<?xml version="1.0" encoding="utf-8"?>
<rss xmlns:News="https://www.bing.com/news/search?q=${consulta}&amp;format=rss" version="2.0"><channel>
<title>${consulta} - BingNews</title>
<item>
  <title>${consulta} (${idioma}): ${texto.titulo.replace('&', '&amp;')}</title>
  <link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=1&amp;url=https%3a%2f%2fwww.diario-${idioma}.com%2f${encodeURIComponent(consulta)}%2f1&amp;c=1&amp;mkt=es-es</link>
  <description>${con(texto.resumen)}</description>
  <pubDate>${hace(2)}</pubDate>
  <News:Source>Diario ${idioma.toUpperCase()}</News:Source>
  <News:Image>http://www.bing.com/th?id=ONUT.${idioma}1&amp;pid=News</News:Image>
  <News:ImageSize>w={0}&amp;h={1}&amp;c=14</News:ImageSize>
</item>
<item>
  <title>${consulta} (${idioma}): ${texto.segunda}</title>
  <link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fotro-${idioma}.org%2f${encodeURIComponent(consulta)}%2f2</link>
  <description>${con(texto.resumen2)}</description>
  <pubDate>${hace(5)}</pubDate>
  <News:Source>Otro Medio</News:Source>
</item>
<item>
  <title>Una noticia vieja de ${consulta}</title>
  <link>https://www.vieja.com/1</link>
  <pubDate>${hace(24 * 20)}</pubDate>
  <News:Source>Hemeroteca</News:Source>
</item>
</channel></rss>`;
};

const rssVacio = '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Nada</title></channel></rss>';

/** RSS con el formato de Google Noticias (sin foto). */
const rssGoogle = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Google News</title>
<item>
  <title>Un avance en baterías &amp; energía - El Diario</title>
  <link>https://news.google.com/rss/articles/es-1?oc=5</link>
  <pubDate>${hace(1)}</pubDate>
  <description>&lt;a href="https://example.com"&gt;Un avance en baterías&lt;/a&gt;</description>
  <source url="https://example.com">El Diario</source>
</item>
</channel></rss>`;

describe('leerRss', () => {
  it('Bing: saca el enlace real, la fuente, el resumen y la foto', () => {
    const [primera, segunda] = leerRss(rssBing('es', 'ciencia'), 'es');
    expect(primera).toMatchObject({
      titulo: 'ciencia (es): una noticia con foto & resumen',
      fuente: 'Diario ES',
      enlace: 'https://www.diario-es.com/ciencia/1',
      resumen: 'Las primeras líneas de la noticia sobre ciencia, con bastante texto para ser un resumen.',
      idioma: 'es',
    });
    // Bing la anuncia con http://: se pide por https.
    expect(primera?.imagen).toBe('https://www.bing.com/th?id=ONUT.es1&pid=News&w=800&h=450&c=14');
    expect(primera?.id).toMatch(/^[0-9a-f]{16}$/);
    expect(segunda?.imagen).toBeNull();
  });

  it('Google: separa el titular de la fuente y no inventa resumen ni foto', () => {
    const [noticia] = leerRss(rssGoogle, 'es');
    expect(noticia).toMatchObject({ titulo: 'Un avance en baterías & energía', fuente: 'El Diario', resumen: null, imagen: null });
  });

  it('solo acepta fotos de Bing (siempre por https), y enlaces web normales', () => {
    expect(imagenSegura('https://th.bing.com/th?id=X')).toMatch(/^https:\/\/th\.bing\.com\//);
    expect(imagenSegura('http://www.bing.com:80/th?id=X')).toMatch(/^https:\/\/www\.bing\.com\/th\?id=X&/);
    expect(imagenSegura('http://evil.com/foto.jpg')).toBeNull();
    expect(imagenSegura('https://evil.com/foto.jpg')).toBeNull();
    expect(imagenSegura('https://bing.com.evil.com/x')).toBeNull();
    expect(imagenSegura('javascript:alert(1)')).toBeNull();
    const peligroso = `<rss><channel><item><title>Hola</title><link>javascript:alert(1)</link></item>
      <item><title>Envuelto</title><link>https://www.bing.com/news/apiclick.aspx?url=javascript%3aalert(1)</link></item></channel></rss>`;
    const leidas = leerRss(peligroso, 'es');
    expect(leidas).toHaveLength(1);
    expect(leidas[0]!.enlace.startsWith('https://www.bing.com/')).toBe(true);
  });

  it('acepta un RSS vacío', () => {
    expect(leerRss('<rss><channel></channel></rss>', 'en')).toEqual([]);
  });
});

describe('traducción de los temas', () => {
  it('traduce el nombre a cada idioma que falte, desde el primero de tus idiomas', async () => {
    const pedidas: string[] = [];
    const traducir = async (texto: string, de: Idioma, a: Idioma) => {
      pedidas.push(`${de}>${a}`);
      return a === 'de' ? null : `${texto} [${a}]`;
    };
    const { consultas, completas } = await completarConsultas(traducir, 'Fórmula 1', { fr: 'Formule 1' }, ['es', 'en', 'fr', 'de']);
    expect(consultas).toEqual({ es: 'Fórmula 1', en: 'Fórmula 1 [en]', fr: 'Formule 1' });
    expect(completas).toBe(false);
    expect(pedidas.sort()).toEqual(['es>de', 'es>en']);
  });

  it('MyMemory: usa la traducción, ignora los avisos y recuerda lo traducido', async () => {
    const urls: string[] = [];
    let respuesta: unknown = { responseStatus: 200, responseData: { translatedText: 'renewable energy' } };
    const traducir = crearTraductor({
      descargar: async (url) => {
        urls.push(url);
        return respuesta;
      },
    });
    expect(await traducir('energía renovable', 'es', 'en')).toBe('renewable energy');
    expect(await traducir('energía renovable', 'es', 'en')).toBe('renewable energy');
    expect(urls).toHaveLength(1);
    expect(urls[0]).toBe('https://api.mymemory.translated.net/get?q=energ%C3%ADa%20renovable&langpair=es|en');
    respuesta = { responseStatus: 200, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' } };
    expect(await traducir('otra cosa', 'es', 'en')).toBeNull();
    respuesta = { responseStatus: 429, responseData: { translatedText: 'x' } };
    expect(await traducir('y otra', 'es', 'fr')).toBeNull();
    expect(await traducir('lo que sea', 'es', 'es')).toBe('lo que sea');
  });
});

describe('API de noticias', () => {
  let conBing: Entorno;
  let soloGoogle: Entorno;
  let sinConexion: Entorno;
  const urls: string[] = [];
  let tema: Interes;

  beforeAll(async () => {
    conBing = await crearEntorno({
      descargar: async (url) => {
        urls.push(url);
        if (url.includes('news.google.com')) return rssVacio;
        const consulta = decodeURIComponent(/[?&]q=([^&]*)/.exec(url)![1]!);
        const idioma = /setlang=(\w+)/.exec(url)?.[1] ?? 'es';
        return rssBing(idioma, consulta);
      },
      traducir: async (texto, _de, a) => `${texto} (${a})`,
    });
    soloGoogle = await crearEntorno({
      descargar: async (url) => {
        if (url.includes('bing.com')) throw new Error('Bing no responde');
        return rssGoogle;
      },
    });
    sinConexion = await crearEntorno();
    for (const entorno of [conBing, soloGoogle, sinConexion]) {
      // Los temas de serie no se usan en estas pruebas.
      for (const interes of (await entorno.peticion({ method: 'GET', url: '/intereses' })).json().intereses) {
        await entorno.peticion({ method: 'DELETE', url: `/intereses/${interes.id}` });
      }
    }
    tema = (await conBing.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'energía solar' } })).json();
    await conBing.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'Fórmula 1', consultas: { es: 'F1', en: 'Formula 1' } } });
    await soloGoogle.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'baterías' } });
    await sinConexion.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'baterías' } });
  });
  afterAll(async () => {
    for (const entorno of [conBing, soloGoogle, sinConexion]) await entorno.cerrar();
  });

  it('al crear un tema se traduce a tus idiomas y se le da un color libre', async () => {
    expect(tema.consultas).toEqual({ es: 'energía solar', en: 'energía solar (en)' });
    const temas = (await conBing.peticion({ method: 'GET', url: '/intereses' })).json().intereses as Interes[];
    expect(new Set(temas.map((interes) => interes.color)).size).toBe(temas.length);
  });

  it('busca cada tema en cada idioma en Bing y trae fotos, resúmenes y enlaces reales', async () => {
    const feed: FeedNoticias = (await conBing.peticion({ method: 'GET', url: '/noticias' })).json();
    expect(feed.origen).toBe('en_vivo');
    expect(feed.idiomas).toEqual(['es', 'en']);
    // 2 temas × 2 idiomas × 2 noticias recientes (la vieja de 20 días no sale).
    expect(feed.noticias).toHaveLength(8);
    expect(feed.noticias.some((noticia) => noticia.titulo.startsWith('Una noticia vieja'))).toBe(false);
    expect(feed.noticias.filter((noticia) => noticia.imagen)).toHaveLength(4);
    expect(feed.noticias.every((noticia) => noticia.enlace.startsWith('https://') && !noticia.enlace.includes('bing.com'))).toBe(true);
    expect(urls.some((url) => url.includes('q=energ%C3%ADa%20solar%20(en)') && url.includes('mkt=en-US'))).toBe(true);
    expect(urls.some((url) => url.includes('q=F1') && url.includes('mkt=es-ES'))).toBe(true);
    // Como un feed: los temas se turnan.
    const temas = feed.noticias.slice(0, 4).map((noticia) => noticia.interes);
    expect(temas[0]).not.toBe(temas[1]);
  });

  it('guarda las búsquedas un rato', async () => {
    const antes = urls.length;
    await conBing.peticion({ method: 'GET', url: '/noticias' });
    expect(urls.length).toBe(antes);
  });

  it('«No me interesa» la quita del feed y sale otra; se puede deshacer', async () => {
    const antes: FeedNoticias = (await conBing.peticion({ method: 'GET', url: '/noticias?limite=4' })).json();
    const quitada = antes.noticias[0]!;
    expect((await conBing.peticion({ method: 'POST', url: '/noticias/descartadas', payload: { id: quitada.id } })).statusCode).toBe(204);
    // Dos veces no pasa nada.
    expect((await conBing.peticion({ method: 'POST', url: '/noticias/descartadas', payload: { id: quitada.id } })).statusCode).toBe(204);

    const despues: FeedNoticias = (await conBing.peticion({ method: 'GET', url: '/noticias?limite=4' })).json();
    expect(despues.noticias.map((noticia) => noticia.id)).not.toContain(quitada.id);
    expect(despues.noticias).toHaveLength(4);

    await conBing.peticion({ method: 'DELETE', url: `/noticias/descartadas/${quitada.id}` });
    const deshecho: FeedNoticias = (await conBing.peticion({ method: 'GET', url: '/noticias?limite=4' })).json();
    expect(deshecho.noticias.map((noticia) => noticia.id)).toContain(quitada.id);
  });

  it('rechaza ids de noticia que no lo son', async () => {
    for (const id of ['../../x', 'ABCDEF0123456789', '123']) {
      const respuesta = await conBing.peticion({ method: 'POST', url: '/noticias/descartadas', payload: { id } });
      expect(respuesta.statusCode, id).toBe(400);
    }
  });

  it('tus idiomas: se pueden cambiar (máximo 4) y los temas se traducen a los nuevos', async () => {
    const mal = await conBing.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es', 'en', 'fr', 'de', 'it'] } });
    expect(mal.statusCode).toBe(400);
    expect((await conBing.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: [] } })).statusCode).toBe(400);
    expect((await conBing.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['xx'] } })).statusCode).toBe(400);

    const bien = await conBing.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es', 'fr'] } });
    expect(bien.json().idiomasNoticias).toEqual(['es', 'fr']);
    const feed: FeedNoticias = (await conBing.peticion({ method: 'GET', url: '/noticias' })).json();
    expect(feed.idiomas).toEqual(['es', 'fr']);
    expect(new Set(feed.noticias.map((noticia) => noticia.idioma))).toEqual(new Set(['es', 'fr']));

    // La traducción al francés va en segundo plano.
    await expect
      .poll(async () => ((await conBing.peticion({ method: 'GET', url: `/intereses` })).json().intereses as Interes[]).find((t) => t.id === tema.id)?.consultas.fr)
      .toBe('energía solar (fr)');
    await conBing.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es', 'en'] } });
  });

  it('al renombrar un tema se vuelve a traducir', async () => {
    const renombrado = (await conBing.peticion({ method: 'PATCH', url: `/intereses/${tema.id}`, payload: { nombre: 'paneles solares' } })).json();
    expect(renombrado.consultas).toEqual({ es: 'paneles solares', en: 'paneles solares (en)' });
    const conBusquedas = (
      await conBing.peticion({ method: 'PATCH', url: `/intereses/${tema.id}`, payload: { consultas: { es: 'placas solares', en: 'solar panels' } } })
    ).json();
    expect(conBusquedas.consultas).toEqual({ es: 'placas solares', en: 'solar panels' });
  });

  it('si Bing falla, usa Google Noticias (sin foto)', async () => {
    const feed: FeedNoticias = (await soloGoogle.peticion({ method: 'GET', url: '/noticias' })).json();
    expect(feed.origen).toBe('en_vivo');
    expect(feed.noticias.length).toBeGreaterThan(0);
    expect(feed.noticias.every((noticia) => noticia.imagen === null)).toBe(true);
    expect(feed.noticias[0]).toMatchObject({ titulo: 'Un avance en baterías & energía', fuente: 'El Diario' });
  });

  it('sin conexión devuelve titulares de ejemplo marcados como tales', async () => {
    const feed: FeedNoticias = (await sinConexion.peticion({ method: 'GET', url: '/noticias' })).json();
    expect(feed.origen).toBe('ejemplo');
    expect(feed.noticias.length).toBeGreaterThan(0);
    expect(feed.noticias.every((noticia) => noticia.fuente === 'Ejemplo' && /^[0-9a-f]{16}$/.test(noticia.id))).toBe(true);
    // Sin traductor, en inglés se busca el nombre tal cual.
    const temas = (await sinConexion.peticion({ method: 'GET', url: '/intereses' })).json().intereses as Interes[];
    expect(temas[0]!.consultas).toEqual({ es: 'baterías' });
  });

  it('gestiona los temas', async () => {
    expect((await conBing.peticion({ method: 'POST', url: '/intereses', payload: { nombre: '' } })).statusCode).toBe(400);
    const nuevo = (await conBing.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'Ciencia' } })).json();
    await conBing.peticion({ method: 'PATCH', url: `/intereses/${nuevo.id}`, payload: { activo: false } });
    const lista = (await conBing.peticion({ method: 'GET', url: '/intereses' })).json().intereses;
    expect(lista.find((interes: { id: string }) => interes.id === nuevo.id).activo).toBe(false);
  });
});

import { afterEach, describe, expect, it } from 'vitest';
import type { FeedNoticias } from '@asistente/shared';
import { crearEntorno, type Entorno } from './entorno';

/** RSS en español con dos noticias de la búsqueda. */
const rss = (consulta: string) => `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0"><channel><title>${consulta}</title>
<item><title>${consulta}: la noticia del día en España</title><link>https://www.diario.es/${encodeURIComponent(consulta)}/1</link>
<description>Las primeras líneas de la noticia sobre ${consulta}, con bastante texto para ser un resumen de lo que ha pasado.</description>
<pubDate>${new Date(Date.now() - 3_600_000).toUTCString()}</pubDate></item>
<item><title>${consulta}: otra noticia que también es de hoy</title><link>https://www.otro.es/${encodeURIComponent(consulta)}/2</link>
<description>Otra noticia sobre ${consulta} que tiene su propio resumen y algo más de texto en español.</description>
<pubDate>${new Date(Date.now() - 7_200_000).toUTCString()}</pubDate></item>
</channel></rss>`;

let entorno: Entorno | null = null;
afterEach(async () => {
  await entorno?.cerrar();
  entorno = null;
});

describe('noticias en la nube (con presupuesto por petición)', () => {
  it('cada petición hace como mucho su presupuesto; lo demás lo hace el cron y se guarda en la base de datos', async () => {
    const descargas: string[] = [];
    entorno = await crearEntorno({
      presupuestoNoticias: 1,
      descargar: async (url) => {
        descargas.push(url);
        return rss(decodeURIComponent(/[?&]q=([^&]*)/.exec(url)![1]!).replace(/\+/g, ' '));
      },
    });
    const { peticion } = entorno;
    for (const interes of (await peticion({ method: 'GET', url: '/intereses' })).json().intereses) {
      await peticion({ method: 'DELETE', url: `/intereses/${interes.id}` });
    }
    await peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es'] } });
    for (const nombre of ['energía solar', 'astronomía', 'ajedrez']) {
      await peticion({ method: 'POST', url: '/intereses', payload: { nombre, consultas: { es: nombre } } });
    }

    const primero: FeedNoticias = (await peticion({ method: 'GET', url: '/noticias' })).json();
    expect(primero.origen).toBe('en_vivo');
    expect(new Set(primero.noticias.map((noticia) => noticia.interes)).size).toBe(1);
    const tras1 = descargas.length;

    // El cron renueva las que faltan.
    expect(await entorno.construida.renovarNoticias(5)).toBe(2);
    descargas.length = 0;
    const segundo: FeedNoticias = (await peticion({ method: 'GET', url: '/noticias' })).json();
    expect(new Set(segundo.noticias.map((noticia) => noticia.interes))).toEqual(new Set(['energía solar', 'astronomía', 'ajedrez']));
    expect(descargas).toHaveLength(0); // Todo sale de lo guardado.
    expect(tras1).toBeGreaterThan(0);

    // Otro usuario no ve nada de lo guardado del primero.
    const otro = await entorno.nuevoUsuario('otro@ejemplo.com');
    for (const interes of (await otro.peticion({ method: 'GET', url: '/intereses' })).json().intereses) {
      await otro.peticion({ method: 'DELETE', url: `/intereses/${interes.id}` });
    }
    expect((await otro.peticion({ method: 'GET', url: '/noticias' })).json().noticias).toEqual([]);

    // Al borrar un tema, sus búsquedas guardadas se olvidan.
    const temas = (await peticion({ method: 'GET', url: '/intereses' })).json().intereses;
    await peticion({ method: 'DELETE', url: `/intereses/${temas.find((tema: { nombre: string }) => tema.nombre === 'ajedrez').id}` });
    const tercero: FeedNoticias = (await peticion({ method: 'GET', url: '/noticias' })).json();
    expect(tercero.noticias.some((noticia) => noticia.interes === 'ajedrez')).toBe(false);
    expect(await entorno.construida.renovarNoticias(5)).toBe(0);
  });
});

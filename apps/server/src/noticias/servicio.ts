import type { FeedNoticias, Idioma, Interes, Noticia, NoticiasConsulta } from '@asistente/shared';
import { leerRss, urlGoogleNoticias, type Titular } from './rss';

/** Descarga el texto de una URL. Se puede sustituir en las pruebas. */
export type Descargar = (url: string) => Promise<string>;

export const descargarConFetch: Descargar = async (url) => {
  const respuesta = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { 'user-agent': 'Mozilla/5.0 (AssistantPro)' },
  });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  return respuesta.text();
};

const MINUTOS_CACHE = 15;
const POR_TEMA = 12;

interface Opciones {
  descargar?: Descargar;
  /** Dirección base de Google Noticias (configurable para pruebas o un proxy). */
  base?: string;
}

/**
 * Noticias de los temas que interesan al usuario, en español y en inglés.
 * Guarda cada búsqueda 15 minutos. Si no hay conexión, devuelve la última copia
 * y, si no hay ninguna, titulares de ejemplo para que la sección no quede vacía.
 */
export function crearServicioNoticias({ descargar = descargarConFetch, base = 'https://news.google.com' }: Opciones = {}) {
  const cache = new Map<string, { expira: number; titulares: Titular[] }>();

  async function buscar(consulta: string, idioma: Idioma): Promise<Titular[]> {
    const url = urlGoogleNoticias(base, consulta, idioma);
    const guardado = cache.get(url);
    if (guardado && guardado.expira > Date.now()) return guardado.titulares;
    try {
      const titulares = leerRss(await descargar(url), idioma).slice(0, POR_TEMA);
      cache.set(url, { expira: Date.now() + MINUTOS_CACHE * 60_000, titulares });
      return titulares;
    } catch (error) {
      if (guardado) return guardado.titulares; // Mejor una copia antigua que nada.
      throw error;
    }
  }

  return {
    async feed(intereses: Interes[], consulta: NoticiasConsulta): Promise<FeedNoticias> {
      const temas = intereses.filter((interes) => interes.activo && (!consulta.interes || interes.id === consulta.interes));
      const busquedas = temas.flatMap((interes) =>
        (['es', 'en'] as const)
          .filter((idioma) => consulta.idioma === 'todos' || consulta.idioma === idioma)
          .flatMap((idioma) => {
            const texto = idioma === 'es' ? interes.consultaEs : interes.consultaEn;
            return texto ? [{ interes, idioma, texto }] : [];
          }),
      );

      const resultados = await Promise.allSettled(
        busquedas.map(async ({ interes, idioma, texto }) =>
          (await buscar(texto, idioma)).map(
            (titular): Noticia => ({ ...titular, interesId: interes.id, interes: interes.nombre, color: interes.color }),
          ),
        ),
      );

      const conseguidas = resultados.flatMap((resultado) => (resultado.status === 'fulfilled' ? resultado.value : []));
      const algunaRespuesta = resultados.some((resultado) => resultado.status === 'fulfilled');
      if (busquedas.length > 0 && !algunaRespuesta) {
        return { noticias: titularesDeEjemplo(busquedas).slice(0, consulta.limite), actualizadoEn: new Date().toISOString(), origen: 'ejemplo' };
      }

      // Sin repetidos (el mismo titular puede salir en dos temas) y de la más reciente a la más antigua.
      const vistos = new Set<string>();
      const noticias = conseguidas
        .sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn))
        .filter((noticia) => {
          const clave = noticia.titulo.toLowerCase();
          if (vistos.has(clave)) return false;
          vistos.add(clave);
          return true;
        })
        .slice(0, consulta.limite);
      return { noticias, actualizadoEn: new Date().toISOString(), origen: 'en_vivo' };
    },
  };
}

export type ServicioNoticias = ReturnType<typeof crearServicioNoticias>;

/** Titulares de ejemplo, claramente marcados, para cuando no hay conexión. */
function titularesDeEjemplo(busquedas: { interes: Interes; idioma: Idioma; texto: string }[]): Noticia[] {
  const plantillas: Record<Idioma, string[]> = {
    es: [
      'Aquí aparecerán las últimas noticias sobre {tema}',
      'Titular de ejemplo: lo más leído hoy sobre {tema}',
    ],
    en: ['Latest headlines about {tema} will appear here', 'Sample headline: top stories on {tema} today'],
  };
  const ahora = Date.now();
  return busquedas.flatMap(({ interes, idioma, texto }, posicion) =>
    plantillas[idioma].map((plantilla, i) => ({
      id: `ejemplo-${interes.id}-${idioma}-${i}`,
      titulo: plantilla.replace('{tema}', idioma === 'es' ? interes.nombre.toLowerCase() : texto),
      fuente: 'Ejemplo',
      enlace: urlGoogleNoticias('https://news.google.com', texto, idioma).replace('/rss/search', '/search'),
      publicadaEn: new Date(ahora - (posicion * 2 + i) * 47 * 60_000).toISOString(),
      idioma,
      interesId: interes.id,
      interes: interes.nombre,
      color: interes.color,
    })),
  );
}

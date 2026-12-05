import { createHash } from 'node:crypto';
import type { FeedNoticias, Idioma, Interes, Noticia, NoticiasConsulta } from '@asistente/shared';
import { detectarIdioma, normalizar } from './idioma';
import { leerRss, urlBingNoticias, urlGoogleNoticias, type Titular } from './rss';
import { busquedasDe, filtroDeTema, hablaDelTema } from './tema';

/** Descarga el texto de una URL. Se puede sustituir en las pruebas. */
export type Descargar = (url: string) => Promise<string>;

const MAX_BYTES = 3_000_000;

export const descargarConFetch: Descargar = async (url) => {
  const respuesta = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { 'user-agent': 'Mozilla/5.0 (AssistantPro)' },
  });
  if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
  // Un RSS de noticias ocupa unas decenas de KB: algo enorme no se lee.
  if (Number(respuesta.headers.get('content-length') ?? 0) > MAX_BYTES) throw new Error('Respuesta demasiado grande');
  const texto = await respuesta.text();
  if (texto.length > MAX_BYTES) throw new Error('Respuesta demasiado grande');
  return texto;
};

const MINUTOS_CACHE = 15;
const POR_BUSQUEDA = 30;
/** Con tantas noticias buenas de una búsqueda ya no se prueba en otro sitio. */
const SUFICIENTES = 6;
/** Búsquedas a la vez, para no saturar a nadie. */
const EN_PARALELO = 4;
/** Lo más antiguo que sale en el feed. */
const DIAS_MAXIMOS = 7;

interface Opciones {
  descargar?: Descargar;
  /** Direcciones base de Bing y de Google Noticias (configurables para pruebas o un proxy). */
  bing?: string;
  google?: string;
}

/**
 * Noticias de los temas del usuario en sus idiomas, con foto.
 * - Cada tema se busca en cada idioma (una búsqueda por alternativa, si el tema tiene comas):
 *   primero en Bing por relevancia; si salen pocas buenas, en Bing por fecha y, después, en
 *   Google Noticias (sin foto).
 * - Solo se quedan las noticias que hablan del tema (ver tema.ts), en uno de los idiomas del
 *   usuario (ver idioma.ts) y que no son de una fuente que haya ocultado.
 * - Guarda cada búsqueda 15 minutos. Sin conexión, devuelve la última copia y, si no hay ninguna,
 *   titulares de ejemplo marcados como tales.
 * - Quita las noticias que el usuario ha descartado y mezcla los temas, como un feed.
 */
export function crearServicioNoticias({
  descargar = descargarConFetch,
  bing = 'https://www.bing.com',
  google = 'https://news.google.com',
}: Opciones = {}) {
  const cache = new Map<string, { expira: number; titulares: Titular[] }>();

  async function descargarYLeer(url: string, idioma: Idioma): Promise<Titular[]> {
    const guardado = cache.get(url);
    if (guardado && guardado.expira > Date.now()) return guardado.titulares;
    try {
      const titulares = leerRss(await descargar(url), idioma).slice(0, POR_BUSQUEDA);
      cache.set(url, { expira: Date.now() + MINUTOS_CACHE * 60_000, titulares });
      return titulares;
    } catch (error) {
      if (guardado) return guardado.titulares; // Mejor una copia antigua que nada.
      throw error;
    }
  }

  /**
   * Busca hasta tener suficientes noticias que pasen `vale`. Falla solo si no ha podido
   * preguntar a nadie (para saber cuándo enseñar los titulares de ejemplo).
   */
  async function buscar(consulta: string, idioma: Idioma, vale: (titular: Titular) => Titular | null): Promise<Titular[]> {
    const fuentes = [
      urlBingNoticias(bing, consulta, idioma),
      urlBingNoticias(bing, consulta, idioma, true),
      urlGoogleNoticias(google, consulta, idioma),
    ];
    const elegidas: Titular[] = [];
    let respondio = false;
    let ultimoError: unknown;
    for (const url of fuentes) {
      try {
        const titulares = await descargarYLeer(url, idioma);
        respondio = true;
        for (const titular of titulares) {
          const valido = vale(titular);
          if (valido && !elegidas.some((elegida) => elegida.id === valido.id)) elegidas.push(valido);
        }
      } catch (error) {
        ultimoError = error;
      }
      if (elegidas.length >= SUFICIENTES) break;
    }
    if (!respondio) throw ultimoError;
    return elegidas;
  }

  return {
    async feed(
      intereses: Interes[],
      idiomas: Idioma[],
      descartadas: ReadonlySet<string>,
      consulta: NoticiasConsulta,
      fuentesOcultas: readonly string[] = [],
    ): Promise<FeedNoticias> {
      const temas = intereses.filter((interes) => interes.activo && (!consulta.interes || interes.id === consulta.interes));
      const busquedas = temas.flatMap((interes) =>
        idiomas.flatMap((idioma) =>
          busquedasDe(interes.consultas[idioma] ?? interes.nombre).map((texto) => ({ interes, idioma, texto })),
        ),
      );
      const filtros = new Map(temas.map((interes) => [interes.id, filtroDeTema(interes)]));
      const ocultas = new Set(fuentesOcultas.map(normalizar));

      /** La noticia, con su idioma de verdad, si es del tema, en un idioma del usuario y de una fuente no oculta. */
      const valeParaTema = (interes: Interes) => (titular: Titular): Titular | null => {
        if (ocultas.has(normalizar(titular.fuente))) return null;
        const texto = `${titular.titulo} ${titular.resumen ?? ''}`;
        const idioma = detectarIdioma(texto);
        if (idioma === 'otro' || (idioma && !idiomas.includes(idioma))) return null;
        if (!hablaDelTema(texto, filtros.get(interes.id)!)) return null;
        return idioma ? { ...titular, idioma } : titular;
      };

      const resultados = await enParalelo(busquedas, EN_PARALELO, async ({ interes, idioma, texto }) =>
        (await buscar(texto, idioma, valeParaTema(interes))).map(
          (titular): Noticia => ({ ...titular, interesId: interes.id, interes: interes.nombre, color: interes.color }),
        ),
      );

      const algunaRespuesta = resultados.some((resultado) => resultado.status === 'fulfilled');
      if (busquedas.length > 0 && !algunaRespuesta) {
        const ejemplo = titularesDeEjemplo(busquedas).filter((noticia) => !descartadas.has(noticia.id));
        return { noticias: ejemplo.slice(0, consulta.limite), idiomas, actualizadoEn: new Date().toISOString(), origen: 'ejemplo' };
      }

      const conseguidas = resultados.flatMap((resultado) => (resultado.status === 'fulfilled' ? resultado.value : []));
      const desde = Date.now() - DIAS_MAXIMOS * 86_400_000;
      const vistos = new Set<string>();
      const nuevas = conseguidas
        .sort((a, b) => b.publicadaEn.localeCompare(a.publicadaEn))
        .filter((noticia) => {
          // Sin repetidas: la misma noticia puede salir en dos temas, o con el mismo titular en dos medios.
          const titular = `t:${noticia.titulo.toLowerCase().replace(/\W+/g, ' ').trim()}`;
          if (descartadas.has(noticia.id) || vistos.has(noticia.id) || vistos.has(titular)) return false;
          if (Date.parse(noticia.publicadaEn) < desde) return false;
          vistos.add(noticia.id);
          vistos.add(titular);
          return true;
        });
      return { noticias: mezclar(nuevas).slice(0, consulta.limite), idiomas, actualizadoEn: new Date().toISOString(), origen: 'en_vivo' };
    },
  };
}

export type ServicioNoticias = ReturnType<typeof crearServicioNoticias>;

/** Ejecuta las tareas de n en n y devuelve el resultado de cada una, como Promise.allSettled. */
async function enParalelo<T, R>(elementos: T[], cuantos: number, tarea: (elemento: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const resultados: PromiseSettledResult<R>[] = new Array(elementos.length);
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < elementos.length) {
      const indice = siguiente++;
      try {
        resultados[indice] = { status: 'fulfilled', value: await tarea(elementos[indice]!) };
      } catch (error) {
        resultados[indice] = { status: 'rejected', reason: error };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(cuantos, elementos.length) }, trabajador));
  return resultados;
}

/**
 * Orden del feed: lo más reciente primero, pero turnando los temas para que no salgan diez
 * seguidas del mismo. Las noticias con foto pasan delante dentro de cada tema.
 */
function mezclar(noticias: Noticia[]): Noticia[] {
  const porTema = new Map<string, Noticia[]>();
  for (const noticia of noticias) {
    const grupo = porTema.get(noticia.interesId) ?? [];
    grupo.push(noticia);
    porTema.set(noticia.interesId, grupo);
  }
  for (const grupo of porTema.values()) {
    // Dentro de cada tema, de las últimas 24 horas antes las que tienen foto; luego por fecha.
    const reciente = Date.now() - 86_400_000;
    grupo.sort((a, b) => {
      const fotoA = a.imagen && Date.parse(a.publicadaEn) > reciente ? 1 : 0;
      const fotoB = b.imagen && Date.parse(b.publicadaEn) > reciente ? 1 : 0;
      return fotoB - fotoA || b.publicadaEn.localeCompare(a.publicadaEn);
    });
  }
  const grupos = [...porTema.values()].sort((a, b) => b[0]!.publicadaEn.localeCompare(a[0]!.publicadaEn));
  const resultado: Noticia[] = [];
  for (let ronda = 0; grupos.some((grupo) => grupo.length > ronda); ronda++) {
    for (const grupo of grupos) if (grupo[ronda]) resultado.push(grupo[ronda]!);
  }
  return resultado;
}

/** Titulares de ejemplo, claramente marcados, para cuando no hay conexión. */
function titularesDeEjemplo(busquedas: { interes: Interes; idioma: Idioma; texto: string }[]): Noticia[] {
  const plantillas = [
    'Aquí aparecerán las últimas noticias sobre {tema}',
    'Titular de ejemplo: lo más leído hoy sobre {tema}',
  ];
  const ahora = Date.now();
  return busquedas.flatMap(({ interes, idioma, texto }, posicion) =>
    plantillas.map((plantilla, i) => ({
      id: createHash('sha1').update(`ejemplo-${interes.id}-${idioma}-${i}`).digest('hex').slice(0, 16),
      titulo: plantilla.replace('{tema}', interes.nombre.toLowerCase()),
      resumen: 'Sin conexión con el servicio de noticias. Con internet, aquí verás las noticias reales con su foto.',
      fuente: 'Ejemplo',
      enlace: urlGoogleNoticias('https://news.google.com', texto, idioma).replace('/rss/search', '/search'),
      imagen: null,
      publicadaEn: new Date(ahora - (posicion * 2 + i) * 47 * 60_000).toISOString(),
      idioma,
      interesId: interes.id,
      interes: interes.nombre,
      color: interes.color,
    })),
  );
}

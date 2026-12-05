import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FeedNoticias, Interes } from '@asistente/shared';
import { detectarIdioma } from '../src/noticias/idioma';
import { busquedasDe, filtroDeTema, hablaDelTema } from '../src/noticias/tema';
import { crearEntorno, type Entorno } from './entorno';

describe('detectarIdioma', () => {
  const casos: [string, string | null][] = [
    ['El Gobierno aprueba la nueva ley de inteligencia artificial. La norma obliga a las empresas que usan IA a explicar sus decisiones.', 'es'],
    ['Chipmakers rally as investors bet on the next wave of AI spending. Shares of the largest companies rose after the reports.', 'en'],
    ['La Bourse de Paris termine la semaine en hausse. Le CAC 40 a gagné plus de 2 % sur la semaine, porté par les résultats des entreprises.', 'fr'],
    ['Die Börse in Frankfurt schließt mit einem Plus, der DAX erreicht ein neues Rekordhoch und die Anleger sind zufrieden.', 'de'],
    ["La Borsa di Milano chiude in rialzo con le banche e il settore dell'energia, che sono i titoli più forti della seduta.", 'it'],
    ['A bolsa de Lisboa fecha em alta com as ações do setor da energia, que são as mais procuradas pelos investidores.', 'pt'],
    ['Tusentals demonstrerar mot AI i Stockholm. Arrangörerna säger att utvecklingen går för fort och att politikerna måste agera.', 'otro'],
    ['Techmiljardair waarschuwt dat de mensheid gevaar loopt als AI niet wordt beteugeld. Volgens hem hebben regeringen nog geen idee.', 'otro'],
    ["El Govern aprova el pressupost amb el suport dels grups de l'oposició. La votació s'ha fet aquest dijous al Parlament.", 'otro'],
    ['韓国半導体大手が日本に人工知能の研究拠点を新設へ', 'otro'],
    ['人工智能芯片需求大增，科技股全线上涨', 'otro'],
    ['Биржевые индексы выросли на фоне новостей об искусственном интеллекте', 'otro'],
    // Un titular corto sin palabras frecuentes: no se sabe, y se deja pasar.
    ['Nvidia Q3 earnings', null],
  ];
  for (const [texto, esperado] of casos) {
    it(`${esperado ?? 'no se sabe'}: ${texto.slice(0, 40)}…`, () => {
      expect(detectarIdioma(texto)).toBe(esperado);
    });
  }
});

describe('el tema de una noticia', () => {
  const tema = (nombre: string, consultas: Interes['consultas'] = {}) => filtroDeTema({ nombre, consultas });

  it('todas las palabras importantes de una alternativa, sin tildes ni mayúsculas y con plurales', () => {
    const ia = tema('Inteligencia artificial', { en: 'artificial intelligence' });
    expect(hablaDelTema('Las empresas apuestan por la inteligencia artificial generativa', ia)).toBe(true);
    expect(hablaDelTema('Nuevas inteligencias artificiales en el móvil', ia)).toBe(true);
    expect(hablaDelTema('How Artificial Intelligence is changing banks', ia)).toBe(true);
    expect(hablaDelTema('La inteligencia de los cuervos sorprende a los científicos', ia)).toBe(false);
  });

  it('las comas separan alternativas y el guion excluye', () => {
    const bolsa = tema('Bolsa Wall Street, nasdaq -cripto', { en: 'Wall Street Stock Exchange, NASDAQ' });
    expect(hablaDelTema('Wall Street cierra en rojo por los tipos de interés', bolsa)).toBe(true);
    expect(hablaDelTema('El Nasdaq marca un nuevo récord', bolsa)).toBe(true);
    expect(hablaDelTema('El Nasdaq y las criptomonedas se disparan', bolsa)).toBe(false);
    expect(hablaDelTema('La bolsa de Madrid cierra plana', bolsa)).toBe(false);
  });

  it('«Seguridad & Hacking» necesita las dos palabras; las compuestas cuentan', () => {
    const seguridad = tema('Seguridad & Hacking', { en: 'hacking and security' });
    expect(hablaDelTema('Hacking ético: cómo mejorar la ciberseguridad de tu empresa', seguridad)).toBe(true);
    expect(hablaDelTema('La DGT refuerza la seguridad vial en Navidad', seguridad)).toBe(false);
  });

  it('las siglas de IA valen en cualquier idioma', () => {
    const ai = tema('AI', { es: 'AI', en: 'AI' });
    expect(hablaDelTema('La IA de Google ya resume el correo', ai)).toBe(true);
    expect(hablaDelTema('OpenAI presenta su nuevo modelo de AI', ai)).toBe(true);
    expect(hablaDelTema('El Barça gana en el último minuto', ai)).toBe(false);
  });

  it('una búsqueda por alternativa (como mucho 3), con las exclusiones en todas', () => {
    expect(busquedasDe('Bolsa Wall Street, nasdaq -cripto')).toEqual(['Bolsa Wall Street -cripto', 'nasdaq -cripto']);
    expect(busquedasDe('a, b, c, d')).toEqual(['a', 'b', 'c']);
    expect(busquedasDe('Games Workshop')).toEqual(['Games Workshop']);
  });
});

/** RSS de Bing con estos titulares: [título, resumen, fuente]. */
const rss = (titulares: [string, string, string][]) => `<?xml version="1.0" encoding="utf-8"?>
<rss xmlns:News="https://www.bing.com/news" version="2.0"><channel><title>Bing</title>
${titulares
  .map(
    ([titulo, resumen, fuente], i) => `<item>
  <title>${titulo}</title>
  <link>https://medio-${i}.example/${encodeURIComponent(titulo.slice(0, 20))}</link>
  <description>${resumen}</description>
  <pubDate>${new Date(Date.now() - (i + 1) * 3_600_000).toUTCString()}</pubDate>
  <News:Source>${fuente}</News:Source>
</item>`,
  )
  .join('\n')}
</channel></rss>`;

describe('API de noticias: idioma, tema y fuentes ocultas', () => {
  let entorno: Entorno;
  const pedidas: string[] = [];

  beforeAll(async () => {
    entorno = await crearEntorno({
      descargar: async (url) => {
        pedidas.push(url);
        if (url.includes('news.google.com')) {
          return rss([['Wall Street sube con fuerza tras los datos de empleo', '', 'Google Diario']]);
        }
        if (url.includes('sortbydate')) {
          // Por fecha, Bing mezcla el mundo entero: solo vale la española sobre Wall Street.
          return rss([
            ['Wall Street cierra con récord y el Nasdaq sube', 'El índice tecnológico subió más de un uno por ciento en la sesión de este viernes.', 'El Economista'],
            ['Wall Street stängde på rekordnivå', 'Börsen i New York steg efter att det kom nya siffror om sysselsättningen och det var bra.', 'Dagens Industri'],
            ['华尔街股市创新高', '纳斯达克指数上涨', '新华社'],
          ]);
        }
        // Por relevancia: una buena, una de otro tema y una en inglés (el usuario solo lee español).
        return rss([
          ['Wall Street abre en verde por las tecnológicas', 'Los inversores de la bolsa de Nueva York confían en que la Reserva Federal baje los tipos.', 'Expansión'],
          ['El Real Madrid gana la liga', 'El equipo blanco se impone en el partido de este sábado y suma tres puntos más.', 'Marca'],
          ['Wall Street rises as tech stocks rally', 'Investors on the New York stock exchange bet that the Federal Reserve will cut rates this month.', 'Reuters'],
        ]);
      },
    });
    for (const interes of (await entorno.peticion({ method: 'GET', url: '/intereses' })).json().intereses) {
      await entorno.peticion({ method: 'DELETE', url: `/intereses/${interes.id}` });
    }
    await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es'] } });
    await entorno.peticion({ method: 'POST', url: '/intereses', payload: { nombre: 'Wall Street', consultas: { es: 'Wall Street' } } });
  });
  afterAll(async () => {
    await entorno.cerrar();
  });

  const feed = async (): Promise<FeedNoticias> => (await entorno.peticion({ method: 'GET', url: '/noticias' })).json();

  it('solo del tema y en tus idiomas; si faltan, busca por fecha y en Google Noticias', async () => {
    const { noticias } = await feed();
    expect(noticias.map((noticia) => noticia.titulo).sort()).toEqual([
      'Wall Street abre en verde por las tecnológicas',
      'Wall Street cierra con récord y el Nasdaq sube',
      'Wall Street sube con fuerza tras los datos de empleo',
    ]);
    expect(noticias.every((noticia) => noticia.idioma === 'es')).toBe(true);
    // Primero por relevancia, luego por fecha y luego Google.
    expect(pedidas.filter((url) => url.includes('bing.com') && !url.includes('sortbydate'))).toHaveLength(1);
    expect(pedidas.filter((url) => url.includes('sortbydate'))).toHaveLength(1);
    expect(pedidas.filter((url) => url.includes('news.google.com'))).toHaveLength(1);
  });

  it('con el inglés entre tus idiomas, también salen las de inglés', async () => {
    await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es', 'en'] } });
    const { noticias } = await feed();
    expect(noticias.find((noticia) => noticia.fuente === 'Reuters')).toMatchObject({ idioma: 'en' });
    expect(noticias.some((noticia) => noticia.fuente === 'Dagens Industri' || noticia.fuente === '新华社')).toBe(false);
    await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['es'] } });
  });

  it('las fuentes ocultas no salen (da igual mayúsculas y tildes)', async () => {
    const ajustes = (await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { fuentesOcultas: ['expansion', 'Expansión'] } })).json();
    expect(ajustes.fuentesOcultas).toEqual(['Expansión']);
    expect((await feed()).noticias.some((noticia) => noticia.fuente === 'Expansión')).toBe(false);

    await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { fuentesOcultas: [] } });
    expect((await feed()).noticias.some((noticia) => noticia.fuente === 'Expansión')).toBe(true);
  });

  it('valida las fuentes ocultas', async () => {
    const demasiadas = Array.from({ length: 101 }, (_, i) => `Medio ${i}`);
    for (const fuentesOcultas of [demasiadas, ['x'.repeat(81)], [''], 'Expansión']) {
      expect((await entorno.peticion({ method: 'PATCH', url: '/ajustes', payload: { fuentesOcultas } })).statusCode).toBe(400);
    }
  });
});

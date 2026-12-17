import { and, asc, eq } from 'drizzle-orm';
import { COLORES, type Color, type Interes, type InteresEditar, type Consultas } from '@asistente/shared';
import { leerIdiomasNoticias } from '../ajustes/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { intereses } from '../db/schema';
import { ErrorApi } from '../errores';
import { completarConsultas, type Traducir } from '../noticias/traductor';
import { camposComunes, deUsuario, tablaSincronizada, type Contexto } from '../sincronizado';
import { transaccion } from '../db/conexion';
import { enSegundoPlano } from '../segundo-plano';

const tabla = tablaSincronizada(intereses, 'intereses', 'El tema');

/** Cada tema es una búsqueda por idioma: se limita para no abusar de los servicios de noticias. */
export const MAX_INTERESES = 30;

export function aInteres(fila: typeof intereses.$inferSelect): Interes {
  return {
    ...camposComunes(fila),
    nombre: fila.nombre,
    consultas: fila.consultas ?? {},
    color: fila.color,
    activo: fila.activo,
    orden: fila.orden,
  };
}

export async function listarIntereses(db: BaseDeDatos, contexto: Contexto, soloActivos = false): Promise<Interes[]> {
  const filas = await db
    .select()
    .from(intereses)
    .where(and(deUsuario(intereses, contexto), eq(intereses.borrado, false), soloActivos ? eq(intereses.activo, true) : undefined))
    .orderBy(asc(intereses.orden), asc(intereses.creadoEn));
  return filas.map(aInteres);
}

/** Orden en que se reparten los colores a los temas nuevos: primero los que más se distinguen entre sí. */
const PRIMEROS_COLORES: readonly Color[] = ['verde', 'azul', 'violeta', 'ambar', 'rosa', 'turquesa', 'naranja', 'cielo', 'fucsia', 'lima'];
const ORDEN_COLORES_TEMAS: readonly Color[] = [...PRIMEROS_COLORES, ...COLORES.filter((color) => !PRIMEROS_COLORES.includes(color))];

/** Un color que no tenga ya otro tema (o, si están todos, el siguiente en la rueda). */
function colorLibre(usados: Color[]): Color {
  return (
    ORDEN_COLORES_TEMAS.find((color) => !usados.includes(color)) ??
    ORDEN_COLORES_TEMAS[usados.length % ORDEN_COLORES_TEMAS.length]!
  );
}

interface DatosTema {
  id?: string;
  nombre: string;
  consultas?: Consultas;
  color?: Color;
  activo: boolean;
}

/** Crea un tema. Si no trae las búsquedas, traduce su nombre a tus idiomas. */
export async function crearInteres(db: BaseDeDatos, datos: DatosTema, contexto: Contexto, traducir: Traducir) {
  // La traducción va fuera de la transacción: puede tardar unos segundos.
  const idiomas = await leerIdiomasNoticias(db, contexto);
  const { consultas } = await completarConsultas(traducir, datos.nombre, datos.consultas ?? {}, idiomas);
  return transaccion(db, async (tx) => {
    const existentes = await tx
      .select({ orden: intereses.orden, color: intereses.color })
      .from(intereses)
      .where(and(deUsuario(intereses, contexto), eq(intereses.borrado, false)));
    if (existentes.length >= MAX_INTERESES) {
      throw new ErrorApi(400, 'limite_alcanzado', `Puedes tener como mucho ${MAX_INTERESES} temas`);
    }
    const fila = await tabla.crear(
      tx,
      {
        id: datos.id,
        nombre: datos.nombre,
        consultas,
        color: datos.color ?? colorLibre(existentes.map((tema) => tema.color)),
        activo: datos.activo,
        orden: Math.max(-1, ...existentes.map((tema) => tema.orden)) + 1,
      },
      contexto,
    );
    return aInteres(fila);
  });
}

/** Edita un tema. Si cambia el nombre y no se dan las búsquedas, se vuelven a traducir. */
export async function editarInteres(db: BaseDeDatos, id: string, datos: InteresEditar, contexto: Contexto, traducir: Traducir) {
  const { version, ...cambios } = datos;
  if (cambios.nombre && !cambios.consultas) {
    await tabla.obtener(db, id, contexto); // 404 antes de traducir nada.
    const idiomas = await leerIdiomasNoticias(db, contexto);
    cambios.consultas = (await completarConsultas(traducir, cambios.nombre, {}, idiomas)).consultas;
  }
  return transaccion(db, async (tx) => aInteres(await tabla.actualizar(tx, id, version, cambios, contexto)));
}

export async function borrarInteres(db: BaseDeDatos, id: string, version: number | undefined, contexto: Contexto) {
  await transaccion(db, (tx) => tabla.borrar(tx, id, version, contexto));
}

/**
 * Traduce los temas a los idiomas que les falten (al añadir un idioma, o si la traducción falló al
 * crearlos). Mientras tanto, en esos idiomas se busca el nombre tal cual. Nunca falla: si no se
 * puede traducir, se reintentará la próxima vez.
 */
export async function completarTraducciones(db: BaseDeDatos, contexto: Contexto, traducir: Traducir): Promise<number> {
  const idiomas = await leerIdiomasNoticias(db, contexto);
  const temas = await listarIntereses(db, contexto);
  let completados = 0;
  for (const tema of temas) {
    if (idiomas.every((idioma) => tema.consultas[idioma])) continue;
    const { consultas } = await completarConsultas(traducir, tema.nombre, tema.consultas, idiomas);
    const nuevas = Object.keys(consultas).length > Object.keys(tema.consultas).length;
    if (!nuevas) continue;
    try {
      await transaccion(db, async (tx) => {
        const actual = await tabla.obtener(tx, tema.id, contexto);
        // Lo que haya ahora (quizá editado mientras se traducía) manda sobre la traducción.
        await tabla.actualizar(tx, tema.id, undefined, { consultas: { ...consultas, ...actual.consultas } }, contexto);
      });
      completados++;
    } catch {
      // Borrado mientras se traducía, por ejemplo.
    }
  }
  return completados;
}

const enCurso = new Set<string>();

/** Lanza completarTraducciones en segundo plano, una sola vez a la vez por usuario. */
export function programarTraducciones(db: BaseDeDatos, contexto: Contexto, traducir: Traducir): void {
  if (enCurso.has(contexto.usuarioId)) return;
  enCurso.add(contexto.usuarioId);
  enSegundoPlano(
    completarTraducciones(db, { usuarioId: contexto.usuarioId, dispositivoId: null }, traducir).finally(() =>
      enCurso.delete(contexto.usuarioId),
    ),
  );
}

/** ¿A algún tema le falta la búsqueda en alguno de estos idiomas? */
export function faltanTraducciones(temas: Interes[], idiomas: string[]): boolean {
  return temas.some((tema) => idiomas.some((idioma) => !tema.consultas[idioma as keyof Consultas]));
}


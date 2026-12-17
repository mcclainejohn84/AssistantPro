import { and, asc, eq, gt, inArray, lt, notInArray } from 'drizzle-orm';
import type { BaseDeDatos } from '../db/conexion';
import { busquedasNoticias, intereses, usuarios } from '../db/schema';
import type { AlmacenBusquedas } from './servicio';

/** Lo que nadie ha mirado en una semana deja de renovarse. */
const DIAS_SIN_MIRAR = 7;

/** Las búsquedas de noticias, en la base de datos. Cada consulta filtra por el usuario. */
export function crearAlmacenBusquedas(db: BaseDeDatos): AlmacenBusquedas {
  return {
    async leer(usuarioId, claves) {
      if (claves.length === 0) return new Map();
      const filas = await db
        .select({ clave: busquedasNoticias.clave, noticias: busquedasNoticias.noticias, actualizadoEn: busquedasNoticias.actualizadoEn })
        .from(busquedasNoticias)
        .where(and(eq(busquedasNoticias.usuarioId, usuarioId), inArray(busquedasNoticias.clave, claves)));
      return new Map(filas.map((fila) => [fila.clave, { noticias: fila.noticias, actualizadoEn: fila.actualizadoEn }]));
    },

    async apuntar(usuarioId, busquedas, ahora) {
      const claves = busquedas.map((busqueda) => busqueda.clave);
      await db
        .delete(busquedasNoticias)
        .where(
          claves.length > 0
            ? and(eq(busquedasNoticias.usuarioId, usuarioId), notInArray(busquedasNoticias.clave, claves))
            : eq(busquedasNoticias.usuarioId, usuarioId),
        );
      if (busquedas.length === 0) return;
      // De 20 en 20 para no pasar del límite de variables de SQLite/D1.
      for (let i = 0; i < busquedas.length; i += 20) {
        await db
          .insert(busquedasNoticias)
          .values(
            busquedas.slice(i, i + 20).map((busqueda) => ({
              usuarioId,
              clave: busqueda.clave,
              interesId: busqueda.interes.id,
              idioma: busqueda.idioma,
              texto: busqueda.texto,
              noticias: [],
              actualizadoEn: new Date(0),
              pedidaEn: ahora,
            })),
          )
          .onConflictDoUpdate({ target: [busquedasNoticias.usuarioId, busquedasNoticias.clave], set: { pedidaEn: ahora } });
      }
    },

    async guardar(usuarioId, busqueda, noticias, ahora) {
      await db
        .insert(busquedasNoticias)
        .values({
          usuarioId,
          clave: busqueda.clave,
          interesId: busqueda.interes.id,
          idioma: busqueda.idioma,
          texto: busqueda.texto,
          noticias,
          actualizadoEn: ahora,
          pedidaEn: ahora,
        })
        .onConflictDoUpdate({
          target: [busquedasNoticias.usuarioId, busquedasNoticias.clave],
          set: { noticias, actualizadoEn: ahora },
        });
    },

    async caducadas(antesDe, limite) {
      const filas = await db
        .select({
          usuarioId: busquedasNoticias.usuarioId,
          clave: busquedasNoticias.clave,
          idioma: busquedasNoticias.idioma,
          texto: busquedasNoticias.texto,
          interes: { id: intereses.id, nombre: intereses.nombre, consultas: intereses.consultas, color: intereses.color },
        })
        .from(busquedasNoticias)
        // El tema tiene que seguir siendo del mismo usuario, existir y estar activo; y el usuario, activo.
        .innerJoin(
          intereses,
          and(eq(intereses.id, busquedasNoticias.interesId), eq(intereses.usuarioId, busquedasNoticias.usuarioId)),
        )
        .innerJoin(usuarios, eq(usuarios.id, busquedasNoticias.usuarioId))
        .where(
          and(
            lt(busquedasNoticias.actualizadoEn, antesDe),
            gt(busquedasNoticias.pedidaEn, new Date(Date.now() - DIAS_SIN_MIRAR * 86_400_000)),
            eq(intereses.borrado, false),
            eq(intereses.activo, true),
            eq(usuarios.activo, true),
          ),
        )
        .orderBy(asc(busquedasNoticias.actualizadoEn))
        .limit(limite);
      return filas.map(({ usuarioId, clave, idioma, texto, interes }) => ({
        usuarioId,
        busqueda: { clave, idioma, texto, interes },
      }));
    },
  };
}

import { and, eq, gt, lt, sql } from 'drizzle-orm';
import type { Plugin } from '../http/enrutador';
import { z } from 'zod';
import { DescartarNoticiaSchema, NoticiaIdSchema, NoticiasConsultaSchema } from '@asistente/shared';
import { leerFuentesOcultas, leerIdiomasNoticias } from '../ajustes/servicio';
import { contextoDe } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import { noticiasDescartadas } from '../db/schema';
import { faltanTraducciones, listarIntereses, programarTraducciones } from '../intereses/servicio';
import type { Limite } from '../limites';
import { validar } from '../validar';
import type { ServicioNoticias } from './servicio';
import type { Traducir } from './traductor';

/** Lo descartado se olvida a los 30 días: para entonces la noticia ya no sale en el feed. */
const DIAS_DESCARTE = 30;

const ParametrosNoticia = z.object({ id: NoticiaIdSchema });

export const rutasNoticias =
  (db: BaseDeDatos, servicio: ServicioNoticias, traducir: Traducir, limite: Limite): Plugin =>
  async (app) => {
    const hace30Dias = () => new Date(Date.now() - DIAS_DESCARTE * 86_400_000);

    app.get('/noticias', limite(60), async (peticion) => {
      const consulta = validar(NoticiasConsultaSchema, peticion.query);
      const contexto = contextoDe(peticion);
      const [temas, idiomas, fuentesOcultas, descartadas] = await Promise.all([
        listarIntereses(db, contexto, true),
        leerIdiomasNoticias(db, contexto),
        leerFuentesOcultas(db, contexto),
        db
          .select({ id: noticiasDescartadas.noticiaId })
          .from(noticiasDescartadas)
          .where(and(eq(noticiasDescartadas.usuarioId, contexto.usuarioId), gt(noticiasDescartadas.descartadaEn, hace30Dias()))),
      ]);
      // Si a algún tema le falta su búsqueda en uno de tus idiomas, se traduce para la próxima vez.
      if (faltanTraducciones(temas, idiomas)) programarTraducciones(db, contexto, traducir);
      return servicio.feed({
        usuarioId: contexto.usuarioId,
        intereses: temas,
        idiomas,
        descartadas: new Set(descartadas.map((fila) => fila.id)),
        consulta,
        fuentesOcultas,
      });
    });

    // "No me interesa": la noticia no vuelve a salir.
    app.post('/noticias/descartadas', limite(240), async (peticion, respuesta) => {
      const { id } = validar(DescartarNoticiaSchema, peticion.body);
      const { usuarioId } = contextoDe(peticion);
      await db.insert(noticiasDescartadas).values({ usuarioId, noticiaId: id }).onConflictDoNothing();
      await db
        .delete(noticiasDescartadas)
        .where(and(eq(noticiasDescartadas.usuarioId, usuarioId), lt(noticiasDescartadas.descartadaEn, hace30Dias())));
      return respuesta.code(204).send();
    });

    // Deshacer.
    app.delete('/noticias/descartadas/:id', limite(240), async (peticion, respuesta) => {
      const { id } = validar(ParametrosNoticia, peticion.params);
      const { usuarioId } = contextoDe(peticion);
      await db
        .delete(noticiasDescartadas)
        .where(and(eq(noticiasDescartadas.usuarioId, usuarioId), eq(noticiasDescartadas.noticiaId, id)));
      return respuesta.code(204).send();
    });
  };

import type { Color, Consultas } from '@asistente/shared';
import { registrarCambio } from '../cambios/registro';
import type { Transaccion } from '../db/conexion';
import { intereses } from '../db/schema';

/**
 * Temas de noticias con los que empieza cada usuario (luego los cambia en "Tus temas"). Traen ya
 * su búsqueda en cada idioma, para que funcionen sin conexión con el traductor.
 */
export const INTERESES_INICIALES: { nombre: string; consultas: Consultas; color: Color }[] = [
  {
    nombre: 'Inteligencia artificial',
    consultas: {
      es: 'inteligencia artificial',
      en: 'artificial intelligence',
      fr: 'intelligence artificielle',
      de: 'künstliche Intelligenz',
      it: 'intelligenza artificiale',
      pt: 'inteligência artificial',
    },
    color: 'violeta',
  },
  {
    nombre: 'Mercados',
    consultas: { es: 'Ibex 35 bolsa', en: 'stock market', fr: 'bourse CAC 40', de: 'DAX Börse', it: 'Borsa FTSE MIB', pt: 'bolsa PSI' },
    color: 'verde',
  },
  {
    nombre: 'Tecnología',
    consultas: { es: 'tecnología', en: 'technology', fr: 'technologie', de: 'Technologie', it: 'tecnologia', pt: 'tecnologia' },
    color: 'azul',
  },
  {
    nombre: 'Economía',
    consultas: { es: 'economía España', en: 'global economy', fr: 'économie', de: 'Wirtschaft', it: 'economia', pt: 'economia' },
    color: 'ambar',
  },
  {
    nombre: 'Ciencia',
    consultas: { es: 'ciencia', en: 'science', fr: 'science', de: 'Wissenschaft', it: 'scienza', pt: 'ciência' },
    color: 'turquesa',
  },
];

export async function crearInteresesIniciales(tx: Transaccion, usuarioId: string): Promise<void> {
  for (const [orden, interes] of INTERESES_INICIALES.entries()) {
    const [fila] = await tx.insert(intereses).values({ ...interes, orden, usuarioId }).returning({ id: intereses.id });
    await registrarCambio(tx, { usuarioId, dispositivoId: null }, { tabla: 'intereses', registroId: fila!.id, version: 1, operacion: 'crear' });
  }
}

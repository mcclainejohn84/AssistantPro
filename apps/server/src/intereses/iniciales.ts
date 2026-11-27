import type { Color } from '@asistente/shared';
import { registrarCambio } from '../cambios/registro';
import type { Transaccion } from '../db/conexion';
import { intereses } from '../db/schema';

/** Temas de noticias con los que empieza cada usuario (luego los cambia en "Mis temas"). */
export const INTERESES_INICIALES: { nombre: string; consultaEs: string; consultaEn: string; color: Color }[] = [
  { nombre: 'Inteligencia artificial', consultaEs: 'inteligencia artificial', consultaEn: 'artificial intelligence', color: 'violeta' },
  { nombre: 'Mercados', consultaEs: 'Ibex 35 bolsa', consultaEn: 'stock market', color: 'verde' },
  { nombre: 'Tecnología', consultaEs: 'tecnología', consultaEn: 'technology', color: 'azul' },
  { nombre: 'Economía', consultaEs: 'economía España', consultaEn: 'global economy', color: 'ambar' },
  { nombre: 'Ciencia', consultaEs: 'ciencia', consultaEn: 'science', color: 'turquesa' },
];

export async function crearInteresesIniciales(tx: Transaccion, usuarioId: string): Promise<void> {
  for (const [orden, interes] of INTERESES_INICIALES.entries()) {
    const [fila] = await tx.insert(intereses).values({ ...interes, orden, usuarioId }).returning({ id: intereses.id });
    await registrarCambio(tx, { usuarioId, dispositivoId: null }, { tabla: 'intereses', registroId: fila!.id, version: 1, operacion: 'crear' });
  }
}

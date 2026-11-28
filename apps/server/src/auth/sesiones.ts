import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, gt, inArray, isNull, ne, or } from 'drizzle-orm';
import type { Plataforma, Rol, Sesion } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { dispositivos, ID_PROPIETARIO, usuarios } from '../db/schema';

/** Una sesión sin usar caduca a los 90 días; cada uso la alarga. */
export const DIAS_SESION = 90;
/** Para no escribir en cada petición: el último acceso se actualiza como mucho una vez por hora. */
const MINUTOS_ENTRE_ACTUALIZACIONES = 60;

const PREFIJO = 'ap_';

/** Lo que el servidor sabe de quién hace cada petición. Sale del token, nunca de la petición. */
export interface SesionActiva {
  usuarioId: string;
  dispositivoId: string;
  email: string;
  rol: Rol;
}

/** 256 bits aleatorios de un generador criptográfico. */
export function generarToken(): string {
  return PREFIJO + randomBytes(32).toString('base64url');
}

/** En la base de datos solo se guarda la huella del token: si alguien la lee, no puede usarla. */
export function huellaToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const caducidad = (desde: Date) => new Date(desde.getTime() + DIAS_SESION * 86_400_000);

export async function crearSesion(
  db: BaseDeDatos,
  datos: { usuarioId: string; nombre: string; plataforma: Plataforma },
  ahora = new Date(),
): Promise<{ token: string; dispositivoId: string }> {
  const token = generarToken();
  const [fila] = await db
    .insert(dispositivos)
    .values({
      usuarioId: datos.usuarioId,
      nombre: datos.nombre,
      plataforma: datos.plataforma,
      tokenHash: huellaToken(token),
      creadoEn: ahora,
      ultimoAcceso: ahora,
      caducaEn: caducidad(ahora),
    })
    .returning({ id: dispositivos.id });
  await db.update(usuarios).set({ ultimoAcceso: ahora }).where(eq(usuarios.id, datos.usuarioId));
  return { token, dispositivoId: fila!.id };
}

/** Comprueba el token: sesión no revocada, sin caducar y de un usuario activo. */
export async function validarSesion(db: BaseDeDatos, token: string, ahora = new Date()): Promise<SesionActiva | null> {
  if (!token.startsWith(PREFIJO) || token.length > 100) return null;
  const [fila] = await db
    .select({
      dispositivoId: dispositivos.id,
      usuarioId: dispositivos.usuarioId,
      ultimoAcceso: dispositivos.ultimoAcceso,
      email: usuarios.email,
      rol: usuarios.rol,
    })
    .from(dispositivos)
    .innerJoin(usuarios, eq(usuarios.id, dispositivos.usuarioId))
    .where(
      and(
        eq(dispositivos.tokenHash, huellaToken(token)),
        eq(dispositivos.revocado, false),
        gt(dispositivos.caducaEn, ahora),
        eq(usuarios.activo, true),
      ),
    );
  if (!fila) return null;

  const ultimo = fila.ultimoAcceso?.getTime() ?? 0;
  if (ahora.getTime() - ultimo > MINUTOS_ENTRE_ACTUALIZACIONES * 60_000) {
    await db
      .update(dispositivos)
      .set({ ultimoAcceso: ahora, caducaEn: caducidad(ahora) })
      .where(eq(dispositivos.id, fila.dispositivoId));
    await db.update(usuarios).set({ ultimoAcceso: ahora }).where(eq(usuarios.id, fila.usuarioId));
  }
  return { usuarioId: fila.usuarioId, dispositivoId: fila.dispositivoId, email: fila.email, rol: fila.rol };
}

/** Cierra una sesión del usuario. Solo puede cerrar las suyas. Devuelve si existía. */
export async function revocarSesion(db: BaseDeDatos, usuarioId: string, dispositivoId: string): Promise<boolean> {
  const filas = await db
    .update(dispositivos)
    .set({ revocado: true })
    .where(and(eq(dispositivos.id, dispositivoId), eq(dispositivos.usuarioId, usuarioId), eq(dispositivos.revocado, false)))
    .returning({ id: dispositivos.id });
  return filas.length > 0;
}

/**
 * Al arrancar, cierra las sesiones de las entradas que este servidor ya no ofrece:
 * - Sin entrada local (en la nube, o con ENTRADA_LOCAL=no): las de usuarios sin cuenta de Google,
 *   es decir, las de la demo del modo local.
 * - Sin Google: las de cualquier usuario que no sea la demo del modo local.
 * Devuelve cuántas ha cerrado.
 */
export async function cerrarSesionesSinEntrada(
  db: BaseDeDatos,
  entradas: { google: boolean; local: boolean },
): Promise<number> {
  const condiciones = [];
  if (!entradas.local) {
    condiciones.push(inArray(dispositivos.usuarioId, db.select({ id: usuarios.id }).from(usuarios).where(isNull(usuarios.googleSub))));
  }
  if (!entradas.google) condiciones.push(ne(dispositivos.usuarioId, ID_PROPIETARIO));
  if (condiciones.length === 0) return 0;
  const filas = await db
    .update(dispositivos)
    .set({ revocado: true })
    .where(and(eq(dispositivos.revocado, false), or(...condiciones)))
    .returning({ id: dispositivos.id });
  return filas.length;
}

/** Cierra todas las sesiones de un usuario (al quitarle el acceso). */
export async function revocarTodas(db: BaseDeDatos, usuarioId: string): Promise<void> {
  await db.update(dispositivos).set({ revocado: true }).where(eq(dispositivos.usuarioId, usuarioId));
}

export async function listarSesiones(db: BaseDeDatos, usuarioId: string, actualId: string, ahora = new Date()): Promise<Sesion[]> {
  const filas = await db
    .select()
    .from(dispositivos)
    .where(and(eq(dispositivos.usuarioId, usuarioId), eq(dispositivos.revocado, false), gt(dispositivos.caducaEn, ahora)))
    .orderBy(desc(dispositivos.ultimoAcceso))
    .limit(50);
  return filas.map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    plataforma: fila.plataforma,
    creadoEn: fila.creadoEn.toISOString(),
    ultimoAcceso: fila.ultimoAcceso?.toISOString() ?? null,
    actual: fila.id === actualId,
  }));
}

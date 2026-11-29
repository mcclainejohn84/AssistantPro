import { createHash, randomBytes } from 'node:crypto';
import { and, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { Plataforma, Rol, Sesion } from '@asistente/shared';
import type { BaseDeDatos } from '../db/conexion';
import { dispositivos, ID_PROPIETARIO, usuarios } from '../db/schema';

/** Una sesión sin usar caduca a los 90 días; cada uso la alarga. */
export const DIAS_SESION = 90;
/** Para no escribir en cada petición: el último acceso se actualiza como mucho una vez por hora. */
const MINUTOS_ENTRE_ACTUALIZACIONES = 60;

const PREFIJO = 'ap_';
const PREFIJO_RECORDATORIO = 'apr_';

/** Lo que el servidor sabe de quién hace cada petición. Sale del token, nunca de la petición. */
export interface SesionActiva {
  usuarioId: string;
  dispositivoId: string;
  email: string;
  rol: Rol;
}

/** 256 bits aleatorios de un generador criptográfico. */
export function generarToken(prefijo = PREFIJO): string {
  return prefijo + randomBytes(32).toString('base64url');
}

/** En la base de datos solo se guarda la huella del token: si alguien la lee, no puede usarla. */
export function huellaToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

const caducidad = (desde: Date) => new Date(desde.getTime() + DIAS_SESION * 86_400_000);

/**
 * Abre una sesión en un equipo. Con recordar, el equipo recibe además una clave (recordatorio)
 * para volver a entrar sin Google después de cerrar sesión.
 */
export async function crearSesion(
  db: BaseDeDatos,
  datos: { usuarioId: string; nombre: string; plataforma: Plataforma; recordar?: boolean },
  ahora = new Date(),
): Promise<{ token: string; dispositivoId: string; recordatorio: string | null }> {
  const token = generarToken();
  const recordatorio = datos.recordar ? generarToken(PREFIJO_RECORDATORIO) : null;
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
      recordatorioHash: recordatorio ? huellaToken(recordatorio) : null,
      recordatorioCaduca: recordatorio ? caducidad(ahora) : null,
    })
    .returning({ id: dispositivos.id });
  await db.update(usuarios).set({ ultimoAcceso: ahora }).where(eq(usuarios.id, datos.usuarioId));
  return { token, dispositivoId: fila!.id, recordatorio };
}

/**
 * Vuelve a entrar en un equipo recordado, sin Google. La clave se cambia en cada uso (si alguien
 * la copiara y la usara, la del equipo dejaría de valer y habría que pasar por Google).
 * null si la clave no vale: olvidada, caducada, equipo cerrado desde otro, o usuario sin acceso.
 */
export async function entrarConRecordatorio(
  db: BaseDeDatos,
  recordatorio: string,
  datos: { nombre: string; plataforma: Plataforma },
  ahora = new Date(),
): Promise<{ token: string; recordatorio: string; usuarioId: string; dispositivoId: string } | null> {
  if (!recordatorio.startsWith(PREFIJO_RECORDATORIO)) return null;
  const token = generarToken();
  const nuevo = generarToken(PREFIJO_RECORDATORIO);
  const [fila] = await db
    .update(dispositivos)
    .set({
      tokenHash: huellaToken(token),
      sesionActiva: true,
      ultimoAcceso: ahora,
      caducaEn: caducidad(ahora),
      recordatorioHash: huellaToken(nuevo),
      recordatorioCaduca: caducidad(ahora),
      nombre: datos.nombre,
      plataforma: datos.plataforma,
    })
    .where(
      and(
        eq(dispositivos.recordatorioHash, huellaToken(recordatorio)),
        eq(dispositivos.revocado, false),
        gt(dispositivos.recordatorioCaduca, ahora),
        inArray(dispositivos.usuarioId, db.select({ id: usuarios.id }).from(usuarios).where(and(eq(usuarios.activo, true), isNotNull(usuarios.googleSub)))),
      ),
    )
    .returning({ id: dispositivos.id, usuarioId: dispositivos.usuarioId });
  if (!fila) return null;
  await db.update(usuarios).set({ ultimoAcceso: ahora }).where(eq(usuarios.id, fila.usuarioId));
  return { token, recordatorio: nuevo, usuarioId: fila.usuarioId, dispositivoId: fila.id };
}

/** Deja de recordar el equipo de esa clave (quien la tiene es el equipo). */
export async function olvidarRecordatorio(db: BaseDeDatos, recordatorio: string): Promise<void> {
  await db.update(dispositivos).set({ revocado: true }).where(eq(dispositivos.recordatorioHash, huellaToken(recordatorio)));
}

/**
 * Cierra la sesión del propio equipo. Si se recordaba y no se pide olvidarlo, queda recordado
 * para volver a entrar sin Google; si no, se cierra del todo.
 */
export async function cerrarSesionPropia(db: BaseDeDatos, usuarioId: string, dispositivoId: string, olvidar: boolean): Promise<void> {
  const donde = and(eq(dispositivos.id, dispositivoId), eq(dispositivos.usuarioId, usuarioId));
  await db
    .update(dispositivos)
    .set(olvidar ? { revocado: true } : { sesionActiva: false, revocado: sql`${dispositivos.recordatorioHash} is null` })
    .where(donde);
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
        eq(dispositivos.sesionActiva, true),
        gt(dispositivos.caducaEn, ahora),
        eq(usuarios.activo, true),
      ),
    );
  if (!fila) return null;

  const ultimo = fila.ultimoAcceso?.getTime() ?? 0;
  if (ahora.getTime() - ultimo > MINUTOS_ENTRE_ACTUALIZACIONES * 60_000) {
    // Mientras se usa el equipo, también se alarga el tiempo que se recuerda.
    await db
      .update(dispositivos)
      .set({
        ultimoAcceso: ahora,
        caducaEn: caducidad(ahora),
        recordatorioCaduca: sql`case when ${dispositivos.recordatorioHash} is null then null else ${caducidad(ahora).toISOString()}::timestamptz end`,
      })
      .where(eq(dispositivos.id, fila.dispositivoId));
    await db.update(usuarios).set({ ultimoAcceso: ahora }).where(eq(usuarios.id, fila.usuarioId));
  }
  return { usuarioId: fila.usuarioId, dispositivoId: fila.dispositivoId, email: fila.email, rol: fila.rol };
}

/** Cierra una sesión del usuario, y deja de recordar ese equipo. Solo puede cerrar las suyas. Devuelve si existía. */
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

/** Tus equipos: los que tienen la sesión abierta y los que la cerraron pero se recuerdan. */
export async function listarSesiones(db: BaseDeDatos, usuarioId: string, actualId: string, ahora = new Date()): Promise<Sesion[]> {
  const filas = await db
    .select()
    .from(dispositivos)
    .where(
      and(
        eq(dispositivos.usuarioId, usuarioId),
        eq(dispositivos.revocado, false),
        or(
          and(eq(dispositivos.sesionActiva, true), gt(dispositivos.caducaEn, ahora)),
          and(isNotNull(dispositivos.recordatorioHash), gt(dispositivos.recordatorioCaduca, ahora)),
        ),
      ),
    )
    .orderBy(desc(dispositivos.ultimoAcceso))
    .limit(50);
  return filas.map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    plataforma: fila.plataforma,
    creadoEn: fila.creadoEn.toISOString(),
    ultimoAcceso: fila.ultimoAcceso?.toISOString() ?? null,
    actual: fila.id === actualId,
    activa: fila.sesionActiva && fila.caducaEn > ahora,
  }));
}

import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import {
  DIAS_INVITACION,
  type ErrorAcceso,
  type EstadoInvitacion,
  type Invitacion,
  type Usuario,
  type UsuarioAdmin,
} from '@asistente/shared';
import { revocarTodas } from '../auth/sesiones';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import { dispositivos, EMAIL_PROPIETARIO, ID_PROPIETARIO, invitaciones, usuarios } from '../db/schema';
import { ErrorApi } from '../errores';
import type { IdentidadGoogle } from '../google/proveedor';
import { crearInteresesIniciales } from '../intereses/iniciales';

type FilaUsuario = typeof usuarios.$inferSelect;

export function aUsuario(fila: FilaUsuario): Usuario {
  return {
    id: fila.id,
    email: fila.email,
    nombre: fila.nombre,
    fotoUrl: fila.fotoUrl,
    rol: fila.rol,
    creadoEn: fila.creadoEn.toISOString(),
  };
}

export async function obtenerUsuario(db: BaseDeDatos | Transaccion, id: string): Promise<FilaUsuario> {
  const [fila] = await db.select().from(usuarios).where(eq(usuarios.id, id));
  if (!fila) throw new ErrorApi(404, 'no_encontrado', 'El usuario no existe');
  return fila;
}

/** Resultado de comprobar quién entra con Google. */
export type ResultadoAcceso = { usuario: FilaUsuario } | { error: ErrorAcceso };

/**
 * Decide si una cuenta de Google puede entrar y con qué usuario:
 * 1. Si ya entró antes (mismo "sub" de Google), es ese usuario.
 * 2. Si es el administrador (ADMIN_EMAIL), entra sin invitación; la primera vez reclama los datos
 *    que ya había en este equipo (el usuario propietario de la 0.2.x).
 * 3. Si tiene una invitación válida para su correo, se crea su usuario y la invitación se gasta.
 * 4. Si no, no entra.
 * El correo tiene que estar verificado por Google.
 */
export async function resolverAcceso(
  db: BaseDeDatos,
  identidad: IdentidadGoogle,
  adminEmail: string | null,
  ahora = new Date(),
): Promise<ResultadoAcceso> {
  if (!identidad.emailVerificado) return { error: 'correo_no_verificado' };
  const email = identidad.email;
  const perfil = { nombre: identidad.nombre, fotoUrl: identidad.foto };

  return db.transaction(async (tx) => {
    const [existente] = await tx.select().from(usuarios).where(eq(usuarios.googleSub, identidad.sub));
    if (existente) {
      if (!existente.activo) return { error: 'cuenta_desactivada' as const };
      // Si cambió de correo en Google, se actualiza, salvo que ese correo ya sea de otro usuario.
      const [otroConCorreo] = await tx
        .select({ id: usuarios.id })
        .from(usuarios)
        .where(and(eq(usuarios.email, email), ne(usuarios.id, existente.id)));
      const [actualizado] = await tx
        .update(usuarios)
        .set({ ...perfil, ...(!otroConCorreo && { email }) })
        .where(eq(usuarios.id, existente.id))
        .returning();
      return { usuario: actualizado! };
    }

    if (adminEmail && email === adminEmail) {
      const [conCorreo] = await tx.select().from(usuarios).where(eq(usuarios.email, email));
      if (conCorreo) {
        if (conCorreo.googleSub) return { error: 'no_invitado' as const }; // El correo ya es de otra cuenta de Google.
        const [enlazado] = await tx
          .update(usuarios)
          .set({ ...perfil, googleSub: identidad.sub, rol: 'admin', activo: true })
          .where(eq(usuarios.id, conCorreo.id))
          .returning();
        return { usuario: enlazado! };
      }
      // Reclamar los datos del propietario de la 0.2.x, si nadie los ha reclamado aún.
      const [propietario] = await tx
        .update(usuarios)
        .set({ ...perfil, email, googleSub: identidad.sub, rol: 'admin', activo: true })
        .where(and(eq(usuarios.id, ID_PROPIETARIO), eq(usuarios.email, EMAIL_PROPIETARIO), isNull(usuarios.googleSub)))
        .returning();
      if (propietario) {
        // Las sesiones del modo local no pasaron por Google: dejan de valer al pasar a cuentas.
        await tx.update(dispositivos).set({ revocado: true }).where(eq(dispositivos.usuarioId, ID_PROPIETARIO));
        return { usuario: propietario };
      }
      const [nuevo] = await tx.insert(usuarios).values({ ...perfil, email, googleSub: identidad.sub, rol: 'admin' }).returning();
      await crearInteresesIniciales(tx, nuevo!.id);
      return { usuario: nuevo! };
    }

    const [invitacion] = await tx
      .select()
      .from(invitaciones)
      .where(
        and(
          eq(invitaciones.email, email),
          eq(invitaciones.revocada, false),
          isNull(invitaciones.aceptadaEn),
          gt(invitaciones.caducaEn, ahora),
        ),
      )
      .orderBy(desc(invitaciones.creadaEn))
      .limit(1);
    if (!invitacion) return { error: 'no_invitado' as const };

    const [ocupado] = await tx.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email));
    if (ocupado) return { error: 'no_invitado' as const };

    const [nuevo] = await tx.insert(usuarios).values({ ...perfil, email, googleSub: identidad.sub, rol: 'usuario' }).returning();
    await tx
      .update(invitaciones)
      .set({ aceptadaEn: ahora, aceptadaPor: nuevo!.id })
      .where(eq(invitaciones.id, invitacion.id));
    await crearInteresesIniciales(tx, nuevo!.id);
    return { usuario: nuevo! };
  });
}

// --- Invitaciones ---

function estadoDe(fila: typeof invitaciones.$inferSelect, ahora: Date): EstadoInvitacion {
  if (fila.aceptadaEn) return 'aceptada';
  if (fila.revocada) return 'revocada';
  if (fila.caducaEn <= ahora) return 'caducada';
  return 'pendiente';
}

function aInvitacion(fila: typeof invitaciones.$inferSelect, ahora: Date): Invitacion {
  return {
    id: fila.id,
    email: fila.email,
    estado: estadoDe(fila, ahora),
    creadaEn: fila.creadaEn.toISOString(),
    caducaEn: fila.caducaEn.toISOString(),
    aceptadaEn: fila.aceptadaEn?.toISOString() ?? null,
  };
}

export async function listarInvitaciones(db: BaseDeDatos, ahora = new Date()): Promise<Invitacion[]> {
  const filas = await db.select().from(invitaciones).orderBy(desc(invitaciones.creadaEn)).limit(200);
  return filas.map((fila) => aInvitacion(fila, ahora));
}

/** Invita a un correo. Si ya tenía una invitación pendiente, se renueva. */
export async function invitar(db: BaseDeDatos, email: string, invitadoPor: string, ahora = new Date()): Promise<Invitacion> {
  return db.transaction(async (tx) => {
    const [usuario] = await tx.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email));
    if (usuario) throw new ErrorApi(409, 'ya_es_usuario', 'Esa persona ya tiene acceso');

    const caducaEn = new Date(ahora.getTime() + DIAS_INVITACION * 86_400_000);
    // Las pendientes anteriores se anulan: solo vale la última.
    await tx
      .update(invitaciones)
      .set({ revocada: true })
      .where(and(eq(invitaciones.email, email), isNull(invitaciones.aceptadaEn), eq(invitaciones.revocada, false)));
    const [fila] = await tx.insert(invitaciones).values({ email, invitadoPor, caducaEn, creadaEn: ahora }).returning();
    return aInvitacion(fila!, ahora);
  });
}

export async function revocarInvitacion(db: BaseDeDatos, id: string): Promise<void> {
  const filas = await db
    .update(invitaciones)
    .set({ revocada: true })
    .where(and(eq(invitaciones.id, id), isNull(invitaciones.aceptadaEn)))
    .returning({ id: invitaciones.id });
  if (filas.length === 0) throw new ErrorApi(404, 'no_encontrado', 'La invitación no existe o ya se usó');
}

// --- Usuarios (administración) ---

export async function listarUsuarios(db: BaseDeDatos): Promise<UsuarioAdmin[]> {
  const filas = await db.select().from(usuarios).orderBy(usuarios.creadoEn).limit(500);
  return filas
    .filter((fila) => fila.email !== EMAIL_PROPIETARIO)
    .map((fila) => ({ ...aUsuario(fila), activo: fila.activo, ultimoAcceso: fila.ultimoAcceso?.toISOString() ?? null }));
}

/** Quitar o devolver el acceso. Quitarlo cierra todas sus sesiones al momento. */
export async function cambiarAcceso(db: BaseDeDatos, id: string, activo: boolean, quien: string): Promise<UsuarioAdmin> {
  if (id === quien) throw new ErrorApi(400, 'datos_no_validos', 'No puedes quitarte el acceso a ti mismo');
  const [fila] = await db.update(usuarios).set({ activo }).where(eq(usuarios.id, id)).returning();
  if (!fila) throw new ErrorApi(404, 'no_encontrado', 'El usuario no existe');
  if (!activo) await revocarTodas(db, id);
  return { ...aUsuario(fila), activo: fila.activo, ultimoAcceso: fila.ultimoAcceso?.toISOString() ?? null };
}

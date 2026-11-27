import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { InvitarSchema, UsuarioAdminEditarSchema } from '@asistente/shared';
import { exigirAdmin } from '../auth/peticion';
import type { BaseDeDatos } from '../db/conexion';
import type { AlmacenGoogle } from '../google/calendario';
import type { Limite } from '../limites';
import { validar } from '../validar';
import { cambiarAcceso, invitar, listarInvitaciones, listarUsuarios, revocarInvitacion } from './servicio';

const ParametrosId = z.object({ id: z.uuid('El id debe ser un UUID') });

/** Invitaciones y acceso de los usuarios. Solo administradores. */
export const rutasAdministracion =
  (db: BaseDeDatos, limite: Limite, almacen: AlmacenGoogle | null): FastifyPluginAsync =>
  async (app) => {
    app.addHook('preHandler', exigirAdmin);

    app.get('/invitaciones', async () => ({ invitaciones: await listarInvitaciones(db) }));

    app.post('/invitaciones', limite(30, '1 hour'), async (peticion, respuesta) => {
      const { email } = validar(InvitarSchema, peticion.body);
      peticion.log.info({ por: peticion.sesion!.usuarioId }, 'Invitación creada');
      return respuesta.code(201).send(await invitar(db, email, peticion.sesion!.usuarioId));
    });

    app.delete('/invitaciones/:id', async (peticion, respuesta) => {
      const { id } = validar(ParametrosId, peticion.params);
      await revocarInvitacion(db, id);
      peticion.log.info({ por: peticion.sesion!.usuarioId, invitacion: id }, 'Invitación anulada');
      return respuesta.code(204).send();
    });

    app.get('/usuarios', async () => ({ usuarios: await listarUsuarios(db) }));

    app.patch('/usuarios/:id', async (peticion) => {
      const { id } = validar(ParametrosId, peticion.params);
      const { activo } = validar(UsuarioAdminEditarSchema, peticion.body);
      peticion.log.info({ por: peticion.sesion!.usuarioId, usuario: id, activo }, 'Acceso de usuario cambiado');
      const usuario = await cambiarAcceso(db, id, activo, peticion.sesion!.usuarioId);
      // Sin acceso, el servidor deja de usar su Google Calendar: se retira el permiso en Google.
      if (!activo) await almacen?.desconectar(id);
      return usuario;
    });
  };

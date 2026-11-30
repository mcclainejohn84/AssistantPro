import { useEffect, useState } from 'react';
import {
  Bot,
  CalendarDays,
  Copy,
  ExternalLink,
  Flag,
  Globe,
  Keyboard,
  Laptop,
  LogOut,
  Mail,
  Monitor,
  RefreshCw,
  RotateCcw,
  Send,
  Server,
  ShieldCheck,
  Smartphone,
  Unplug,
  User,
  UserRoundPlus,
  Users,
} from 'lucide-react';
import type { EstadoFestivos, EstadoInvitacion, Invitacion, Sesion } from '@asistente/shared';
import type { PropsPagina } from '@/App';
import { Cabecera } from '@/componentes/Cabecera';
import { Avatar } from '@/componentes/Marca';
import { Boton, Campo, Modal, Tarjeta, unir } from '@/componentes/ui';
import { abrirEnlace } from '@/lib/api';
import { alfa, COLOR_FESTIVO } from '@/lib/colores';
import { useAjustes, useGuardarAjustes, useRestablecerDemo, useSalud } from '@/lib/consultas';
import {
  useAnularInvitacion,
  useCambiarAcceso,
  useCerrarSesionDe,
  useDesconectarGoogle,
  useEstadoGoogle,
  useInvitaciones,
  useInvitar,
  useSesiones,
  useSincronizarGoogle,
  useUsuarios,
  useYo,
} from '@/lib/cuentas';
import { enumerar, haceTiempo } from '@/lib/formato';
import { irA } from '@/lib/navegacion';
import { useAvisos } from '@/lib/recompensas';
import { entrar, mensajeDeAcceso, salir, useEstadoSesion } from '@/lib/sesion';

const INTEGRACIONES = [
  { nombre: 'Claude (IA)', texto: 'Entiende cualquier frase y responde preguntas sobre tu agenda.', icono: Bot },
  { nombre: 'App para el móvil', texto: 'Apunta y consulta tu día desde el teléfono.', icono: Smartphone },
  { nombre: 'Telegram (opcional)', texto: 'Apunta por texto o por voz desde un chat de Telegram.', icono: Send },
];

const ATAJOS = [
  ['⌘ K', 'Captura rápida'],
  ['⌘ 1 … ⌘ 7', 'Ir a cada sección'],
  ['⌘ 8', 'Ajustes'],
  ['Intro', 'Guardar una tarea o una captura'],
  ['Esc', 'Cerrar ventanas'],
];

export function Ajustes({ onCapturar }: PropsPagina) {
  const { data: estadoSesion } = useEstadoSesion();
  const { data: yo } = useYo();
  // Esta sesión es de una cuenta de Google (no la demo del modo local).
  const cuentaGoogle = !!yo && !yo.local;
  const esAdmin = yo?.usuario.rol === 'admin';

  return (
    <>
      <Cabecera titulo="Ajustes" subtitulo="Tu cuenta, tus equipos, quién tiene acceso y tus preferencias." onCapturar={onCapturar} />
      <div className="grid grid-cols-2 items-start gap-5 px-10">
        <div className="flex flex-col gap-5">
          <TuCuenta cuentaGoogle={cuentaGoogle} googleDisponible={!!estadoSesion?.google} />
          <Perfil />
          <TusEquipos />
          {yo?.local && <DatosDemo />}
        </div>
        <div className="flex flex-col gap-5">
          {cuentaGoogle && esAdmin && <Invitaciones />}
          {cuentaGoogle && esAdmin && <PersonasConAcceso yoId={yo!.usuario.id} />}
          <Conexion />
          <Tarjeta titulo="Próximamente" icono={<Bot className="size-4" />} retraso={140}>
            <ul className="flex flex-col gap-2.5">
              {INTEGRACIONES.map((integracion) => (
                <li key={integracion.nombre} className="flex items-center gap-4 rounded-2xl border border-linea bg-fondo/40 px-4 py-3.5">
                  <span className="grid size-10 place-items-center rounded-xl bg-elevado text-tinta-2">
                    <integracion.icono className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium">{integracion.nombre}</p>
                    <p className="text-[12.5px] text-tinta-3">{integracion.texto}</p>
                  </div>
                  <span className="rounded-md border border-borde px-2 py-1 text-[10.5px] font-semibold tracking-wide text-tinta-3">PRONTO</span>
                </li>
              ))}
            </ul>
          </Tarjeta>
          <Tarjeta titulo="Atajos de teclado" icono={<Keyboard className="size-4" />} retraso={180}>
            <ul className="flex flex-col divide-y divide-linea">
              {ATAJOS.map(([tecla, accion]) => (
                <li key={tecla} className="flex items-center justify-between py-2.5 text-[13.5px]">
                  <span className="text-tinta-2">{accion}</span>
                  <kbd className="cifra rounded-lg border border-borde bg-elevado px-2 py-1 text-[12px] text-tinta-2">{tecla}</kbd>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-tinta-3">En Windows, usa Ctrl en lugar de ⌘.</p>
          </Tarjeta>
        </div>
      </div>
    </>
  );
}

// ── Tu cuenta y Google Calendar ──────────────────────────

function TuCuenta({ cuentaGoogle, googleDisponible }: { cuentaGoogle: boolean; googleDisponible: boolean }) {
  const { data: yo } = useYo();
  const { data: google } = useEstadoGoogle(cuentaGoogle);
  const modoGoogle = cuentaGoogle;
  const sincronizar = useSincronizarGoogle();
  const desconectar = useDesconectarGoogle();
  const { avisar } = useAvisos();
  const calendario = google ?? yo?.calendario;

  const reconectar = async () => {
    // Volver a dar el permiso del calendario: Google enseña otra vez su pantalla de permisos.
    const resultado = await entrar('google', { permisos: true });
    if (!resultado.ok && resultado.error !== 'cancelado') avisar(mensajeDeAcceso(resultado.error), 'error');
  };

  return (
    <Tarjeta titulo="Tu cuenta" icono={<User className="size-4" />}>
      <div className="flex items-center gap-4">
        <Avatar usuario={yo?.local ? { nombre: 'Modo local', email: 'Modo local', fotoUrl: null } : yo?.usuario} tamano={56} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-semibold">{yo?.usuario.nombre ?? (modoGoogle ? '' : 'Modo local')}</p>
          <p className="truncate text-[13.5px] text-tinta-2">
            {modoGoogle ? yo?.usuario.email : 'La demo, con datos de ejemplo. Solo en este equipo.'}
          </p>
        </div>
        {yo && (
          <span
            className={unir(
              'rounded-lg px-2.5 py-1 text-[11.5px] font-semibold',
              yo.usuario.rol === 'admin' ? 'bg-acento/15 text-acento' : 'bg-elevado text-tinta-2',
            )}
          >
            {yo.local ? 'Demo' : yo.usuario.rol === 'admin' ? 'Administrador' : 'Usuario'}
          </span>
        )}
      </div>

      <div className="mt-5 rounded-2xl border border-linea bg-fondo/40 p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-elevado text-tinta-2">
            <CalendarDays className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-medium">Google Calendar</p>
            <p className="flex items-center gap-2 text-[12.5px] text-tinta-3">
              <span
                className={unir(
                  'size-1.5 rounded-full',
                  !modoGoogle ? 'bg-tinta-3' : calendario?.ultimoError ? 'bg-peligro' : calendario?.conectado ? 'bg-verde' : 'bg-acento',
                )}
              />
              {!modoGoogle
                ? googleDisponible
                  ? 'No está en la demo: cierra sesión y entra con Google'
                  : 'Disponible al configurar el acceso con Google (ver README)'
                : calendario?.conectado
                  ? calendario.ultimoError
                    ? calendario.ultimaSincronizacion
                      ? `No sincroniza · la última vez fue ${haceTiempo(calendario.ultimaSincronizacion)}`
                      : 'Aún no ha podido sincronizar'
                    : calendario.ultimaSincronizacion
                      ? `Sincronizado ${haceTiempo(calendario.ultimaSincronizacion)}`
                      : 'Conectado, sincronizando…'
                  : 'Sin permiso para tu calendario'}
            </p>
          </div>
          {modoGoogle && calendario?.conectado && (
            <div className="flex gap-1.5">
              <Boton tamano="pequeno" onClick={() => sincronizar.mutate()} disabled={sincronizar.isPending}>
                <RefreshCw className={unir('size-3.5', sincronizar.isPending && 'animate-spin')} /> Sincronizar
              </Boton>
              <Boton tamano="pequeno" variante="fantasma" title="Desconectar Google Calendar" onClick={() => desconectar.mutate()}>
                <Unplug className="size-3.5" />
              </Boton>
            </div>
          )}
          {modoGoogle && calendario && !calendario.conectado && (
            <Boton tamano="pequeno" variante="primario" onClick={() => void reconectar()}>
              Conectar
            </Boton>
          )}
        </div>
        {modoGoogle && calendario?.ultimoError && (
          <div className="mt-3 rounded-xl border border-peligro/25 bg-peligro/8 px-3.5 py-3">
            <p className="text-[12.5px] leading-snug text-tinta">{calendario.ultimoError}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
              {calendario.ayuda && (
                <Boton tamano="pequeno" variante="primario" onClick={() => abrirEnlace(calendario.ayuda!.url)}>
                  <ExternalLink className="size-3.5" /> {calendario.ayuda.texto}
                </Boton>
              )}
              {calendario.ultimoIntento && (
                <span className="text-[11.5px] text-tinta-3">Último intento {haceTiempo(calendario.ultimoIntento)}</span>
              )}
            </div>
          </div>
        )}
        {modoGoogle && calendario?.conectado && calendario.festivos && (
          <EstadoDeFestivos estado={calendario.festivos} onDarPermiso={() => void reconectar()} />
        )}
      </div>

      {window.asistente && (
        <Boton variante="secundario" className="mt-4" onClick={() => void salir()}>
          <LogOut className="size-4" /> Cerrar sesión en este equipo
        </Boton>
      )}
    </Tarjeta>
  );
}

/** De dónde vienen los festivos, o qué falta para traerlos. */
function EstadoDeFestivos({ estado, onDarPermiso }: { estado: EstadoFestivos; onDarPermiso: () => void }) {
  return (
    <div className="mt-3 flex items-center gap-3 border-t border-linea pt-3">
      <span className="grid size-10 place-items-center rounded-xl" style={{ background: alfa(COLOR_FESTIVO, 0.14), color: COLOR_FESTIVO }}>
        <Flag className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium">Festivos</p>
        <p className="text-[12.5px] leading-snug text-tinta-3">
          {!estado.permiso
            ? 'Para traer los festivos que ves en Google Calendar, AssistantPro necesita ver la lista de tus calendarios.'
            : estado.calendarios.length > 0
              ? `De ${enumerar(estado.calendarios)}${estado.actualizadoEn ? ` · traídos ${haceTiempo(estado.actualizadoEn)}` : ''}`
              : estado.actualizadoEn
                ? 'No tienes calendarios de festivos en Google Calendar.'
                : 'Se traerán en la próxima sincronización.'}
        </p>
      </div>
      {!estado.permiso && (
        <Boton tamano="pequeno" variante="primario" onClick={onDarPermiso}>
          Dar permiso
        </Boton>
      )}
    </div>
  );
}

function Perfil() {
  const { data: ajustes } = useAjustes();
  const guardar = useGuardarAjustes();
  const [nombre, setNombre] = useState('');
  useEffect(() => setNombre(ajustes?.nombre ?? ''), [ajustes?.nombre]);

  return (
    <Tarjeta titulo="Preferencias" icono={<User className="size-4" />} retraso={40}>
      <div className="flex items-end gap-3">
        <div className="flex-1">
          <Campo etiqueta="¿Cómo quieres que te salude?" ayuda="Se usa en el inicio.">
            <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} placeholder="Tu nombre" className="entrada w-full" />
          </Campo>
        </div>
        <Boton
          variante="primario"
          className="mb-6"
          disabled={nombre === (ajustes?.nombre ?? '')}
          onClick={() => guardar.mutate({ nombre: nombre.trim() })}
        >
          Guardar
        </Boton>
      </div>
      <div className="mt-2 flex items-center justify-between rounded-2xl border border-linea bg-fondo/40 px-4 py-3">
        <p className="text-[13px] text-tinta-2">Temas de noticias que te interesan</p>
        <Boton tamano="pequeno" onClick={() => irA('noticias')}>
          Elegir temas
        </Boton>
      </div>
    </Tarjeta>
  );
}

// ── Equipos con sesión ───────────────────────────────────

const ICONO_PLATAFORMA: Record<string, typeof Laptop> = { mac: Laptop, windows: Monitor, linux: Monitor, movil: Smartphone, web: Globe };

function TusEquipos() {
  const { data: sesiones } = useSesiones();
  const { data: yo } = useYo();
  const cerrar = useCerrarSesionDe();

  return (
    <Tarjeta
      titulo="Tus equipos"
      icono={<ShieldCheck className="size-4" />}
      retraso={80}
      accion={
        yo && !yo.local ? (
          <button onClick={() => void salir(true)} className="text-[12.5px] text-tinta-3 hover:text-peligro" title="Al volver, tendrás que entrar con Google">
            Salir y olvidar este equipo
          </button>
        ) : undefined
      }
    >
      <p className="mb-3 text-[13px] text-tinta-3">
        Equipos con tu sesión abierta, y los que la cerraron pero te recuerdan para volver sin Google. Si pierdes uno, ciérralo desde aquí.
      </p>
      <ul className="flex flex-col gap-2">
        {(sesiones ?? []).map((sesion: Sesion) => {
          const Icono = ICONO_PLATAFORMA[sesion.plataforma ?? ''] ?? Monitor;
          return (
            <li key={sesion.id} className="flex items-center gap-3 rounded-2xl border border-linea bg-fondo/40 px-4 py-3">
              <Icono className="size-[18px] text-tinta-3" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate text-[14px] font-medium">
                  {sesion.nombre}
                  {sesion.actual && <span className="rounded-md bg-verde/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-verde">ESTE EQUIPO</span>}
                </p>
                <p className="text-[12px] text-tinta-3">
                  {!sesion.activa && 'Sesión cerrada, te recuerda · '}
                  {sesion.ultimoAcceso ? `Último uso ${haceTiempo(sesion.ultimoAcceso)}` : `Desde ${haceTiempo(sesion.creadoEn)}`}
                </p>
              </div>
              {!sesion.actual && (
                <Boton tamano="pequeno" variante="fantasma" onClick={() => cerrar.mutate(sesion.id)}>
                  {sesion.activa ? 'Cerrar sesión' : 'Olvidar'}
                </Boton>
              )}
            </li>
          );
        })}
      </ul>
    </Tarjeta>
  );
}

// ── Invitaciones y personas con acceso (administradores) ─

const ETIQUETA_INVITACION: Record<EstadoInvitacion, { texto: string; clase: string }> = {
  pendiente: { texto: 'Pendiente', clase: 'bg-acento/15 text-acento' },
  aceptada: { texto: 'Aceptada', clase: 'bg-verde/15 text-verde' },
  revocada: { texto: 'Anulada', clase: 'bg-elevado text-tinta-3' },
  caducada: { texto: 'Caducada', clase: 'bg-elevado text-tinta-3' },
};

function mensajeDeInvitacion(invitacion: Invitacion): string {
  return `Te he invitado a AssistantPro, mi asistente personal. Abre la app y pulsa «Entrar con Google» con tu cuenta ${invitacion.email}. La invitación vale hasta el ${new Date(invitacion.caducaEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.`;
}

function Invitaciones() {
  const { data: invitaciones } = useInvitaciones(true);
  const invitar = useInvitar();
  const anular = useAnularInvitacion();
  const { avisar } = useAvisos();
  const [email, setEmail] = useState('');

  const copiar = async (invitacion: Invitacion) => {
    try {
      await navigator.clipboard.writeText(mensajeDeInvitacion(invitacion));
      avisar('Mensaje copiado: pégalo en un correo o en WhatsApp');
    } catch {
      avisar('No se ha podido copiar el mensaje', 'error');
    }
  };

  const enviar = () => {
    if (!email.trim()) return;
    invitar.mutate(email.trim(), {
      onSuccess: (invitacion) => {
        setEmail('');
        void copiar(invitacion);
      },
    });
  };

  return (
    <Tarjeta titulo="Invitar a alguien" icono={<UserRoundPlus className="size-4" />} retraso={20}>
      <p className="mb-4 text-[13px] leading-relaxed text-tinta-3">
        Solo entra quien tiene invitación. Escribe su correo de Google: podrá entrar con esa cuenta durante 30 días. Al invitar, se copia un
        mensaje listo para enviarle.
      </p>
      <form
        className="flex gap-2"
        onSubmit={(evento) => {
          evento.preventDefault();
          enviar();
        }}
      >
        <div className="relative flex-1">
          <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-tinta-3" />
          <input
            type="email"
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
            placeholder="nombre@gmail.com"
            className="entrada w-full pl-10"
          />
        </div>
        <Boton variante="primario" type="submit" disabled={!email.trim() || invitar.isPending}>
          Invitar
        </Boton>
      </form>

      {invitaciones && invitaciones.length > 0 && (
        <ul className="mt-4 flex flex-col divide-y divide-linea">
          {invitaciones.slice(0, 8).map((invitacion) => (
            <li key={invitacion.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] font-medium">{invitacion.email}</p>
                <p className="text-[12px] text-tinta-3">Invitado {haceTiempo(invitacion.creadaEn)}</p>
              </div>
              <span className={unir('rounded-md px-2 py-0.5 text-[11px] font-semibold', ETIQUETA_INVITACION[invitacion.estado].clase)}>
                {ETIQUETA_INVITACION[invitacion.estado].texto}
              </span>
              {invitacion.estado === 'pendiente' && (
                <>
                  <Boton tamano="pequeno" variante="fantasma" title="Copiar el mensaje de invitación" onClick={() => void copiar(invitacion)}>
                    <Copy className="size-3.5" />
                  </Boton>
                  <Boton tamano="pequeno" variante="fantasma" onClick={() => anular.mutate(invitacion.id)}>
                    Anular
                  </Boton>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}

function PersonasConAcceso({ yoId }: { yoId: string }) {
  const { data: usuarios } = useUsuarios(true);
  const cambiar = useCambiarAcceso();
  return (
    <Tarjeta titulo="Personas con acceso" icono={<Users className="size-4" />} retraso={60}>
      <ul className="flex flex-col divide-y divide-linea">
        {(usuarios ?? []).map((usuario) => (
          <li key={usuario.id} className={unir('flex items-center gap-3 py-2.5', !usuario.activo && 'opacity-55')}>
            <Avatar usuario={usuario} tamano={30} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium">
                {usuario.nombre ?? usuario.email}
                {usuario.rol === 'admin' && <span className="ml-2 text-[11px] font-semibold text-acento">Admin</span>}
              </p>
              <p className="truncate text-[12px] text-tinta-3">
                {usuario.email} · {usuario.ultimoAcceso ? `activo ${haceTiempo(usuario.ultimoAcceso)}` : 'sin entrar aún'}
              </p>
            </div>
            {usuario.id !== yoId && (
              <Boton
                tamano="pequeno"
                variante={usuario.activo ? 'fantasma' : 'secundario'}
                onClick={() => cambiar.mutate({ id: usuario.id, activo: !usuario.activo })}
              >
                {usuario.activo ? 'Quitar acceso' : 'Devolver acceso'}
              </Boton>
            )}
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

// ── Servidor y datos de ejemplo ──────────────────────────

function Conexion() {
  const { data: salud, isError } = useSalud();
  const { data: estado } = useEstadoSesion();
  const [info, setInfo] = useState<{ servidor: string; version: string } | null>(null);
  useEffect(() => {
    void window.asistente?.info().then(setInfo);
  }, []);

  return (
    <Tarjeta titulo="Conexión" icono={<Server className="size-4" />} retraso={100}>
      <dl className="grid grid-cols-[160px_1fr] gap-y-3 text-[13.5px]">
        <dt className="text-tinta-3">Servidor</dt>
        <dd className="cifra">{info?.servidor ?? 'http://127.0.0.1:3050'}</dd>
        <dt className="text-tinta-3">Estado</dt>
        <dd className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${isError ? 'bg-peligro' : 'bg-verde'}`} />
          {isError ? 'Sin conexión: arranca el servidor con pnpm dev' : 'Conectado'}
        </dd>
        <dt className="text-tinta-3">Acceso</dt>
        <dd>
          {estado?.google
            ? estado.local
              ? 'Con Google (solo con invitación) y modo local en este equipo'
              : 'Con Google, solo con invitación'
            : 'Modo local (sin Google)'}
        </dd>
        <dt className="text-tinta-3">Versión del servidor</dt>
        <dd className="cifra">{salud?.version ?? '—'}</dd>
        {info && (
          <>
            <dt className="text-tinta-3">Versión de la app</dt>
            <dd className="cifra">{info.version}</dd>
          </>
        )}
      </dl>
    </Tarjeta>
  );
}

function DatosDemo() {
  const restablecer = useRestablecerDemo();
  const [confirmar, setConfirmar] = useState(false);
  return (
    <Tarjeta titulo="Datos de ejemplo" icono={<RotateCcw className="size-4" />} retraso={120}>
      <p className="text-[13.5px] leading-relaxed text-tinta-2">
        Vuelve a cargar los datos de ejemplo de la demo: hábitos con seis semanas de historial, tareas, eventos y notas. Solo existe en el
        modo local: tu cuenta de Google no se toca.
      </p>
      <Boton variante="peligro" className="mt-4" onClick={() => setConfirmar(true)}>
        <RotateCcw className="size-4" /> Cargar datos de ejemplo
      </Boton>

      <Modal abierto={confirmar} onCerrar={() => setConfirmar(false)} titulo="¿Cambiar tus datos por los de ejemplo?">
        <p className="text-[14px] leading-relaxed text-tinta-2">
          Se borrará lo que hayas cambiado en la demo (tareas, eventos, hábitos, notas y puntos) y se cargarán de nuevo los de ejemplo. Tu
          cuenta de Google no se toca. No se puede deshacer.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
            Cancelar
          </Boton>
          <Boton
            variante="peligro"
            onClick={() => {
              restablecer.mutate();
              setConfirmar(false);
            }}
          >
            Sí, cargar los de ejemplo
          </Boton>
        </div>
      </Modal>
    </Tarjeta>
  );
}

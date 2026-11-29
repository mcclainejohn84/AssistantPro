import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  FlaskConical,
  Flame,
  ListChecks,
  Loader2,
  LockKeyhole,
  Newspaper,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
  UserRoundCheck,
  X,
} from 'lucide-react';
import { Avatar, Logo } from '@/componentes/Marca';
import { unir } from '@/componentes/ui';
import type { CuentaRecordada, EstadoSesionApp, FormaDeEntrar } from '@/global';
import { cancelarEntrada, entrar, mensajeDeAcceso, olvidarCuenta } from '@/lib/sesion';

const FUNCIONES = [
  { icono: ListChecks, titulo: 'Tareas', texto: 'Lo de hoy, lo atrasado y lo que viene, sin perder nada.' },
  { icono: CalendarDays, titulo: 'Google Calendar', texto: 'Tus eventos, sincronizados en los dos sentidos.' },
  { icono: Flame, titulo: 'Hábitos', texto: 'Rachas diarias que dan ganas de no romper.' },
  { icono: Newspaper, titulo: 'Noticias', texto: 'Tus temas, en tus idiomas y con foto.' },
];

type Paso = 'inicio' | 'esperando';

/**
 * Pantalla de entrada.
 * - Con Google: se abre el navegador del sistema, la persona entra en su cuenta y la app vuelve
 *   sola. Solo con invitación. Es tu cuenta de verdad.
 * - En modo local (solo en este equipo): la demo con datos de ejemplo, sin Google.
 * Con Google configurado, en el equipo del servidor se ofrecen las dos.
 */
export function Entrar({ estado, onReintentar }: { estado: EstadoSesionApp | undefined; onReintentar: () => void }) {
  const [paso, setPaso] = useState<Paso>('inicio');
  const [entrandoLocal, setEntrandoLocal] = useState(false);
  const [entrandoCuenta, setEntrandoCuenta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Sin respuesta del servidor todavía, se enseña la entrada con Google.
  const conGoogle = estado?.conectado ? estado.google : true;
  const conLocal = !!estado?.conectado && estado.local;
  const sinServidor = estado && !estado.conectado;
  // Cuentas que este equipo recuerda: se entra con un clic, sin pasar por Google.
  const recordadas = conGoogle && estado?.conectado ? estado.recordadas : [];

  const empezar = async (forma: FormaDeEntrar, usuarioId?: string) => {
    setError(null);
    if (forma === 'google') setPaso('esperando');
    else if (forma === 'recordada') setEntrandoCuenta(usuarioId ?? null);
    else setEntrandoLocal(true);
    const resultado = await entrar(forma, usuarioId ? { usuarioId } : undefined);
    setPaso('inicio');
    setEntrandoLocal(false);
    setEntrandoCuenta(null);
    if (!resultado.ok && resultado.error !== 'cancelado') {
      setError(resultado.error);
      if (resultado.error === 'recordatorio_no_valido') onReintentar(); // Ya no sale en la lista.
    }
  };

  return (
    <div className="relative flex h-full overflow-hidden bg-fondo">
      {/* Luz cálida y rejilla sutil de fondo */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 55% 60% at 22% 18%, rgba(255,170,70,0.13), transparent 65%), radial-gradient(ellipse 40% 50% at 70% 95%, rgba(255,120,60,0.07), transparent 70%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 70% 70% at 30% 40%, black, transparent 75%)',
        }}
      />

      {/* Izquierda: qué es AssistantPro */}
      <section className="arrastrable relative flex flex-[1.25] flex-col justify-between px-[clamp(48px,6vw,120px)] pt-16 pb-12">
        <div className="flex animate-aparecer items-center gap-3">
          <Logo tamano={40} />
          <span className="titulo-display text-[22px] font-semibold">AssistantPro</span>
        </div>

        <div className="max-w-[720px]">
          <p className="animate-aparecer text-[12px] font-semibold tracking-[0.22em] text-acento uppercase" style={{ animationDelay: '60ms' }}>
            Tu asistente personal
          </p>
          <h1
            className="titulo-display mt-5 animate-aparecer text-[clamp(56px,6.2vw,104px)] leading-[0.95] font-semibold tracking-[-0.02em]"
            style={{ animationDelay: '120ms' }}
          >
            Tu día,
            <br />
            <span className="text-acento italic">en orden.</span>
          </h1>
          <p className="mt-7 max-w-[540px] animate-aparecer text-[18px] leading-relaxed text-tinta-2" style={{ animationDelay: '180ms' }}>
            Tareas, calendario, hábitos y noticias en un solo sitio, con los mismos datos en todos tus equipos.
          </p>

          <ul className="mt-12 grid max-w-[640px] grid-cols-2 gap-x-10 gap-y-7">
            {FUNCIONES.map((funcion, i) => (
              <li key={funcion.titulo} className="flex animate-aparecer gap-4" style={{ animationDelay: `${260 + i * 70}ms` }}>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-borde bg-panel text-acento">
                  <funcion.icono className="size-[19px]" />
                </span>
                <div>
                  <p className="text-[15px] font-semibold">{funcion.titulo}</p>
                  <p className="mt-0.5 text-[13.5px] leading-snug text-tinta-3">{funcion.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="animate-aparecer text-[12px] text-tinta-3" style={{ animationDelay: '600ms' }}>
          Hecho para Mac y Windows · Pronto en el móvil
        </p>
      </section>

      {/* Derecha: entrar */}
      <section className="relative flex flex-1 items-center justify-center border-l border-linea bg-lateral/70 px-12 backdrop-blur-sm">
        <div className="no-arrastrable w-full max-w-[420px] animate-aparecer" style={{ animationDelay: '200ms' }}>
          {paso === 'esperando' ? (
            <Esperando onCancelar={() => void cancelarEntrada()} />
          ) : (
            <>
              <h2 className="titulo-display text-[34px] leading-tight font-semibold">
                {recordadas.length > 0 ? 'Hola de nuevo' : conGoogle ? 'Entra en tu cuenta' : 'Bienvenido'}
              </h2>
              <p className="mt-2 text-[15px] text-tinta-2">
                {recordadas.length > 0
                  ? 'Este equipo te recuerda: entra con un clic, sin pasar por Google.'
                  : conGoogle
                    ? 'Usa tu cuenta de Google. Así también se conecta tu calendario.'
                    : 'Este servidor funciona en modo local: la demo con datos de ejemplo, solo en este equipo.'}
              </p>

              {sinServidor && (
                <Aviso tono="peligro" icono={<TriangleAlert className="size-4" />}>
                  No se puede conectar con el servidor. Comprueba que está arrancado (pnpm dev).
                  <button onClick={onReintentar} className="mt-2 flex items-center gap-1.5 font-semibold text-tinta hover:underline">
                    <RefreshCw className="size-3.5" /> Reintentar
                  </button>
                </Aviso>
              )}
              {error && (
                <Aviso tono={error === 'no_invitado' ? 'acento' : 'peligro'} icono={<TriangleAlert className="size-4" />}>
                  {mensajeDeAcceso(error)}
                </Aviso>
              )}

              {recordadas.length > 0 && (
                <ul className="mt-8 flex flex-col gap-2.5">
                  {recordadas.map((cuenta) => (
                    <FilaCuenta
                      key={cuenta.usuarioId}
                      cuenta={cuenta}
                      entrando={entrandoCuenta === cuenta.usuarioId}
                      bloqueada={!!entrandoCuenta || entrandoLocal}
                      onEntrar={() => void empezar('recordada', cuenta.usuarioId)}
                      onOlvidar={() => void olvidarCuenta(cuenta.usuarioId).then(onReintentar)}
                    />
                  ))}
                </ul>
              )}

              {recordadas.length > 0 ? (
                <button
                  onClick={() => void empezar('google')}
                  disabled={sinServidor || !!entrandoCuenta}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-borde text-[14px] font-medium text-tinta-2 transition hover:border-tinta-3 hover:text-tinta disabled:opacity-40"
                >
                  Usar otra cuenta de Google
                </button>
              ) : (
                <button
                  onClick={() => void empezar(conGoogle ? 'google' : 'local')}
                  disabled={sinServidor || entrandoLocal}
                  className="group mt-8 flex h-[54px] w-full items-center justify-center gap-3 rounded-2xl bg-tinta text-[15.5px] font-semibold text-fondo shadow-[0_14px_40px_-16px_rgba(255,200,140,0.55)] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {conGoogle ? 'Entrar con Google' : 'Entrar en este equipo'}
                  {!conGoogle && entrandoLocal ? (
                    <Loader2 className="size-[18px] animate-spin" />
                  ) : (
                    <ArrowRight className="size-[18px] transition group-hover:translate-x-0.5" />
                  )}
                </button>
              )}

              {conGoogle && conLocal && (
                <>
                  <div className="my-5 flex items-center gap-3 text-[12px] tracking-[0.18em] text-tinta-3 uppercase">
                    <span className="h-px flex-1 bg-linea" />o<span className="h-px flex-1 bg-linea" />
                  </div>
                  <button
                    onClick={() => void empezar('local')}
                    disabled={entrandoLocal}
                    className="group flex w-full items-center gap-4 rounded-2xl border border-borde bg-panel px-5 py-4 text-left transition hover:border-acento/40 hover:bg-elevado disabled:cursor-wait disabled:opacity-60"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-acento/10 text-acento">
                      {entrandoLocal ? <Loader2 className="size-[19px] animate-spin" /> : <FlaskConical className="size-[19px]" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold">Entrar en modo local</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-tinta-3">
                        La demo, con datos de ejemplo. Sin Google y solo en este equipo.
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-tinta-3 transition group-hover:translate-x-0.5 group-hover:text-tinta" />
                  </button>
                </>
              )}

              {conGoogle && (
                <ul className="mt-9 space-y-4 border-t border-linea pt-7 text-[13.5px] text-tinta-2">
                  <Garantia icono={<UserRoundCheck className="size-[17px]" />}>
                    <strong className="font-semibold text-tinta">Solo con invitación.</strong> Si no tienes una, pídela a quien administra AssistantPro.
                  </Garantia>
                  <Garantia icono={<LockKeyhole className="size-[17px]" />}>
                    Tu contraseña de Google nunca pasa por AssistantPro: entras en la página de Google.
                  </Garantia>
                  <Garantia icono={<ShieldCheck className="size-[17px]" />}>
                    Este equipo recuerda tu cuenta, cifrada, para entrar sin Google. Puedes olvidarla aquí o cerrarla desde cualquier otro equipo.
                  </Garantia>
                </ul>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Esperando({ onCancelar }: { onCancelar: () => void }) {
  const pasos = ['Elige tu cuenta de Google', 'Acepta el acceso a tu calendario', 'Vuelve aquí: la app se abre sola'];
  return (
    <div>
      <div className="relative mb-8 grid size-16 place-items-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-acento/20" />
        <span className="relative grid size-16 place-items-center rounded-full border border-acento/30 bg-acento/10 text-acento">
          <Loader2 className="size-7 animate-spin" />
        </span>
      </div>
      <h2 className="titulo-display text-[30px] leading-tight font-semibold">Sigue en tu navegador</h2>
      <p className="mt-2 text-[15px] text-tinta-2">Hemos abierto la página de Google en tu navegador.</p>
      <ol className="mt-8 space-y-3">
        {pasos.map((texto, i) => (
          <li key={texto} className="flex items-center gap-3 rounded-xl border border-linea bg-panel px-4 py-3 text-[14px]">
            <span className="cifra grid size-6 place-items-center rounded-full bg-elevado text-[12px] text-tinta-2">{i + 1}</span>
            {texto}
            {i === 2 && <Check className="ml-auto size-4 text-tinta-3" />}
          </li>
        ))}
      </ol>
      <button onClick={onCancelar} className="mt-8 text-[14px] font-medium text-tinta-3 transition hover:text-tinta">
        Cancelar
      </button>
    </div>
  );
}

function Aviso({ tono, icono, children }: { tono: 'peligro' | 'acento'; icono: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      className={unir(
        'mt-6 flex gap-3 rounded-xl border px-4 py-3 text-[13.5px] leading-snug',
        tono === 'peligro' ? 'border-peligro/30 bg-peligro/10 text-tinta' : 'border-acento/30 bg-acento/10 text-tinta',
      )}
    >
      <span className={unir('mt-0.5 shrink-0', tono === 'peligro' ? 'text-peligro' : 'text-acento')}>{icono}</span>
      <div>{children}</div>
    </div>
  );
}

/** Una cuenta que este equipo recuerda: un clic para entrar, y la ✕ para olvidarla. */
function FilaCuenta({
  cuenta,
  entrando,
  bloqueada,
  onEntrar,
  onOlvidar,
}: {
  cuenta: CuentaRecordada;
  entrando: boolean;
  bloqueada: boolean;
  onEntrar: () => void;
  onOlvidar: () => void;
}) {
  return (
    <li className="group relative">
      <button
        onClick={onEntrar}
        disabled={bloqueada}
        className="flex w-full items-center gap-4 rounded-2xl border border-borde bg-panel py-3.5 pr-12 pl-4 text-left transition hover:border-acento/50 hover:bg-elevado disabled:cursor-wait disabled:opacity-60"
      >
        <Avatar usuario={{ nombre: cuenta.nombre, email: cuenta.email, fotoUrl: cuenta.fotoUrl }} tamano={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold">{cuenta.nombre ?? cuenta.email}</span>
          <span className="block truncate text-[13px] text-tinta-3">{cuenta.email}</span>
        </span>
        {entrando ? (
          <Loader2 className="size-[18px] shrink-0 animate-spin text-acento" />
        ) : (
          <ArrowRight className="size-[18px] shrink-0 text-tinta-3 transition group-hover:translate-x-0.5 group-hover:text-acento" />
        )}
      </button>
      <button
        onClick={onOlvidar}
        disabled={bloqueada}
        title="Olvidar esta cuenta en este equipo"
        aria-label={`Olvidar ${cuenta.email} en este equipo`}
        className="absolute top-1/2 right-3 grid size-7 -translate-y-1/2 place-items-center rounded-full text-tinta-3 opacity-0 transition group-hover:opacity-100 hover:bg-hover hover:text-tinta focus-visible:opacity-100"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

function Garantia({ icono, children }: { icono: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 shrink-0 text-acento">{icono}</span>
      <span className="leading-snug">{children}</span>
    </li>
  );
}

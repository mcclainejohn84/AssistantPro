import { useState } from 'react';
import type { Usuario } from '@asistente/shared';
import { unir } from './ui';

/** El logo de AssistantPro: una "A" sobre un degradado ámbar. */
export function Logo({ tamano = 36 }: { tamano?: number }) {
  return (
    <div
      className="grid shrink-0 place-items-center shadow-[0_6px_20px_-6px_rgba(255,160,60,0.7)]"
      style={{
        width: tamano,
        height: tamano,
        borderRadius: tamano * 0.31,
        background: 'conic-gradient(from 210deg at 50% 50%, #ffb547, #ff8a3d, #ffd28a, #ffb547)',
      }}
    >
      <svg
        viewBox="0 0 24 24"
        style={{ width: tamano * 0.53, height: tamano * 0.53 }}
        fill="none"
        stroke="#12110f"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 19 12 4l7 15" />
        <path d="M8.2 13h7.6" />
      </svg>
    </div>
  );
}

const iniciales = (usuario: Pick<Usuario, 'nombre' | 'email'>) =>
  (usuario.nombre ?? usuario.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]!.toUpperCase())
    .join('');

/** Foto de la cuenta de Google o, si no hay (o no carga), las iniciales. */
export function Avatar({
  usuario,
  tamano = 32,
  className,
}: {
  usuario: Pick<Usuario, 'nombre' | 'email' | 'fotoUrl'> | undefined;
  tamano?: number;
  className?: string;
}) {
  const [fallo, setFallo] = useState(false);
  const estilo = { width: tamano, height: tamano, fontSize: tamano * 0.38 };
  if (usuario?.fotoUrl && !fallo) {
    return (
      <img
        src={usuario.fotoUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFallo(true)}
        className={unir('shrink-0 rounded-full object-cover ring-1 ring-borde', className)}
        style={estilo}
      />
    );
  }
  return (
    <span
      className={unir('grid shrink-0 place-items-center rounded-full bg-acento/15 font-semibold text-acento ring-1 ring-acento/25', className)}
      style={estilo}
    >
      {usuario ? iniciales(usuario) : ''}
    </span>
  );
}

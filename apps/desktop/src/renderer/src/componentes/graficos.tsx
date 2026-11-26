import { useId } from 'react';
import { diaSemanaIso, fechaLocal, sumarDias } from '@asistente/shared';
import { ACENTO } from '@/lib/colores';
import { numero } from '@/lib/formato';

/** Anillo de progreso con contenido en el centro (nivel, porcentaje…). */
export function Anillo({
  valor,
  tamano = 120,
  grosor = 10,
  color = ACENTO,
  colorFin = '#ff8a3d',
  children,
}: {
  valor: number;
  tamano?: number;
  grosor?: number;
  color?: string;
  colorFin?: string;
  children?: React.ReactNode;
}) {
  const id = useId();
  const radio = (tamano - grosor) / 2;
  const circunferencia = 2 * Math.PI * radio;
  const progreso = Math.max(0, Math.min(1, valor));
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: tamano, height: tamano }}>
      <svg width={tamano} height={tamano} className="-rotate-90">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor={colorFin} />
          </linearGradient>
        </defs>
        <circle cx={tamano / 2} cy={tamano / 2} r={radio} fill="none" stroke="#2a2723" strokeWidth={grosor} />
        <circle
          cx={tamano / 2}
          cy={tamano / 2}
          r={radio}
          fill="none"
          stroke={`url(#${CSS.escape(id)})`}
          strokeWidth={grosor}
          strokeLinecap="round"
          strokeDasharray={circunferencia}
          strokeDashoffset={circunferencia * (1 - progreso)}
          style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.2, 0.8, 0.2, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** Barras de XP por día, con el valor encima de la barra más alta y el día de hoy destacado. */
export function GraficoXp({ datos, alto = 150 }: { datos: { fecha: string; xp: number }[]; alto?: number }) {
  const maximo = Math.max(10, ...datos.map((dato) => dato.xp));
  const hoy = fechaLocal();
  const letras = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  return (
    <div className="flex items-end gap-[6px]" style={{ height: alto }}>
      {datos.map((dato) => {
        const esHoy = dato.fecha === hoy;
        const altura = Math.max(4, (dato.xp / maximo) * (alto - 40));
        return (
          <div key={dato.fecha} className="group flex flex-1 flex-col items-center gap-1.5">
            <span className="cifra text-[10.5px] text-tinta-3 opacity-0 transition group-hover:opacity-100">{dato.xp}</span>
            <div
              className="w-full rounded-[5px] transition-[height] duration-700 ease-out"
              title={`${numero(dato.xp)} XP`}
              style={{
                height: altura,
                background: esHoy ? `linear-gradient(180deg, ${ACENTO}, #ff8a3d)` : dato.xp > 0 ? '#4a4237' : '#2a2723',
              }}
            />
            <span className={`text-[10.5px] ${esHoy ? 'font-semibold text-acento' : 'text-tinta-3'}`}>
              {letras[diaSemanaIso(dato.fecha) - 1]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Mapa de calor de 12 semanas (columnas = semanas, filas = días de lunes a domingo). */
export function MapaCalor({
  hechos,
  dias,
  color,
  semanas = 12,
  celda = 13,
}: {
  hechos: string[];
  dias: number[];
  color: string;
  semanas?: number;
  celda?: number;
}) {
  const hoy = fechaLocal();
  const conjunto = new Set(hechos);
  // Empieza en el lunes de hace `semanas - 1` semanas.
  const lunesActual = sumarDias(hoy, -(diaSemanaIso(hoy) - 1));
  const inicio = sumarDias(lunesActual, -(semanas - 1) * 7);
  return (
    <div className="flex gap-[3px]">
      {Array.from({ length: semanas }, (_, semana) => (
        <div key={semana} className="flex flex-col gap-[3px]">
          {Array.from({ length: 7 }, (_, dia) => {
            const fecha = sumarDias(inicio, semana * 7 + dia);
            const futuro = fecha > hoy;
            const hecho = conjunto.has(fecha);
            const toca = dias.includes(dia + 1);
            return (
              <div
                key={dia}
                title={futuro ? '' : `${fecha}${hecho ? ' · hecho' : toca ? ' · sin hacer' : ' · no tocaba'}`}
                className="rounded-[3px]"
                style={{
                  width: celda,
                  height: celda,
                  background: futuro ? 'transparent' : hecho ? color : toca ? '#2a2723' : '#1f1d1a',
                  outline: fecha === hoy ? `1.5px solid ${color}` : undefined,
                  outlineOffset: 1,
                  opacity: futuro ? 0 : 1,
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

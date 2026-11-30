import { Flag, Sparkle } from 'lucide-react';
import { desdeFechaLocal, sumarDias, type Festivo } from '@asistente/shared';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { alfa, COLOR_CELEBRACION, COLOR_FESTIVO } from '@/lib/colores';
import { unir } from './ui';

/** Festivos de cada día (AAAA-MM-DD). Los de varios días salen en todos ellos. */
export function festivosPorDia(festivos: Festivo[] | undefined): Map<string, Festivo[]> {
  const mapa = new Map<string, Festivo[]>();
  for (const festivo of festivos ?? []) {
    for (let dia = festivo.fecha, n = 0; dia <= festivo.fechaFin && n < 32; dia = sumarDias(dia, 1), n++) {
      mapa.set(dia, [...(mapa.get(dia) ?? []), festivo]);
    }
  }
  // Primero los festivos de verdad, luego las celebraciones.
  for (const lista of mapa.values()) lista.sort((a, b) => Number(a.tipo === 'celebracion') - Number(b.tipo === 'celebracion'));
  return mapa;
}

export const esFestivo = (festivos: Festivo[] | undefined) => (festivos ?? []).some((festivo) => festivo.tipo === 'festivo');

const colorDe = (festivo: Festivo) => (festivo.tipo === 'festivo' ? COLOR_FESTIVO : COLOR_CELEBRACION);
const IconoDe = (festivo: Festivo) => (festivo.tipo === 'festivo' ? Flag : Sparkle);

/** Lo que Google pone por defecto no aporta nada; lo demás (p. ej. «Festivo regional (Madrid)») sí. */
const DETALLE_GENERICO = /^(festivo p[uú]blico|public holiday|celebraci[oó]n|observance)$/i;

/** Una línea: tipo, calendario y, si aporta, el detalle de Google. */
export function describirFestivo(festivo: Festivo): string {
  const partes = [festivo.tipo === 'festivo' ? 'Festivo' : 'Celebración'];
  if (festivo.detalle && !DETALLE_GENERICO.test(festivo.detalle)) partes.push(festivo.detalle);
  if (festivo.fechaFin !== festivo.fecha) {
    const formato = (dia: string) => format(desdeFechaLocal(dia), "d 'de' MMMM", { locale: es });
    partes.push(`del ${formato(festivo.fecha)} al ${formato(festivo.fechaFin)}`);
  }
  return partes.join(' · ');
}

/** En la cuadrícula del mes. */
export function ChipFestivo({ festivo }: { festivo: Festivo }) {
  const color = colorDe(festivo);
  const Icono = IconoDe(festivo);
  return (
    <span
      title={`${festivo.nombre} · ${describirFestivo(festivo)}`}
      className={unir(
        'flex items-center gap-1.5 truncate rounded-md px-1.5 py-[3px] text-[11.5px]',
        festivo.tipo === 'festivo' ? 'font-medium' : 'text-tinta-3',
      )}
      style={festivo.tipo === 'festivo' ? { background: alfa(color, 0.16), color } : undefined}
    >
      <Icono className="size-3 shrink-0" style={{ color }} />
      <span className="truncate">{festivo.nombre}</span>
    </span>
  );
}

/** En el panel del día: solo lectura (viene de Google). */
export function TarjetaFestivo({ festivo }: { festivo: Festivo }) {
  const color = colorDe(festivo);
  const Icono = IconoDe(festivo);
  return (
    <div className="flex gap-3.5 rounded-2xl border border-dashed p-4" style={{ borderColor: alfa(color, 0.35), background: alfa(color, 0.05) }}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ background: alfa(color, 0.16), color }}>
        <Icono className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{festivo.nombre}</p>
        <p className="mt-1 text-[12.5px] text-tinta-2">{describirFestivo(festivo)}</p>
        <p className="mt-1 truncate text-[11.5px] text-tinta-3" title="Viene de Google Calendar: se cambia allí">
          {festivo.calendario}
        </p>
      </div>
    </div>
  );
}

/** Una fila pequeña (agenda de Inicio). */
export function LineaFestivo({ festivo, conFondo = false, className }: { festivo: Festivo; conFondo?: boolean; className?: string }) {
  const color = colorDe(festivo);
  const Icono = IconoDe(festivo);
  return (
    <span
      className={unir('flex items-center gap-2.5', className)}
      style={conFondo ? { background: alfa(color, 0.12) } : undefined}
      title={`${festivo.nombre} · ${describirFestivo(festivo)} · ${festivo.calendario}`}
    >
      <Icono className="size-3.5 shrink-0" style={{ color }} />
      <span className="text-[11.5px] font-medium" style={{ color }}>
        {festivo.tipo === 'festivo' ? 'Festivo' : 'Celebración'}
      </span>
      <span className="truncate text-[13.5px] font-medium">{festivo.nombre}</span>
    </span>
  );
}

import { z } from 'zod';
import type { CategoriaCita } from './citas';
import { DIAS_SEMANA, desdeFechaLocal, diaSemanaIso, fechaLocal, sumarDias, TODOS_LOS_DIAS } from './fechas';
import type { Recompensa } from './progreso';
import type { Prioridad } from './tareas';

export const CapturaSchema = z.object({
  texto: z.string().trim().min(1, 'Escribe algo').max(2000),
});

/** Lo que responde el servidor tras una captura rápida. */
export interface ResultadoCaptura {
  capturaId: string;
  interpretacion: Interpretacion;
  /** Id del registro creado (tarea, evento, hábito o nota). */
  registroId: string;
  recompensa: Recompensa | null;
}

/**
 * Lo que el asistente entiende de una frase. Este intérprete funciona por reglas y sin conexión;
 * en el hito del intérprete se sustituirá por Claude, manteniendo este como respaldo.
 */
export type Interpretacion =
  | { tipo: 'tarea'; titulo: string; fechaLimite: string | null; prioridad: Prioridad; explicacion: string }
  | {
      tipo: 'cita';
      titulo: string;
      fecha: string;
      /** null = todo el día */
      hora: string | null;
      duracionMinutos: number;
      categoria: CategoriaCita;
      explicacion: string;
    }
  | { tipo: 'habito'; nombre: string; dias: number[]; explicacion: string }
  | { tipo: 'nota'; texto: string; explicacion: string };

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const DIAS_SIN_TILDE = DIAS_SEMANA.map((dia) => quitarTildes(dia));
const PATRON_DIAS = DIAS_SIN_TILDE.join('|');

const PALABRAS_EVENTO =
  /\b(cita|reunion|dentista|medico|doctor|fisio|fisioterapeuta|cena|comida|almuerzo|desayuno|quedada|quedar|cumpleanos|evento|clase|partido|vuelo|entrevista|concierto|boda|cine|teatro|revision|consulta|videollamada|llamada con|gimnasio|gym)\b/;
const VERBOS_TAREA =
  /\b(recuerdame|recordar|tengo que|hay que|debo|comprar|llamar|pagar|enviar|mandar|hacer|revisar|pedir|reservar|preparar|terminar|escribir|contestar|responder|renovar|recoger|devolver|limpiar|arreglar|buscar|tarea)\b/;

/** Palabras que delatan la categoría de un evento. Gana la primera regla que encaje. */
const REGLAS_CATEGORIA: [RegExp, CategoriaCita][] = [
  [/\b(dentista|medico|doctor|fisio|fisioterapeuta|revision|consulta|analisis|vacuna|farmacia|psicologo|oculista)\b/, 'salud'],
  [/\b(reunion|cliente|oficina|entrevista|videollamada|llamada con|proyecto|equipo|trabajo)\b/, 'trabajo'],
  [/\b(gimnasio|gym|entreno|entrenamiento|correr|padel|tenis|natacion|piscina|yoga|pilates|maraton|bici)\b/, 'deporte'],
  [/\b(examen|clase|curso|universidad|facultad|estudiar|matricula|master|oposiciones|academia)\b/, 'estudios'],
  [/\b(vuelo|aeropuerto|avion|hotel|viaje|vacaciones|maleta|escapada)\b/, 'viajes'],
  [/\b(cena|comida|almuerzo|desayuno|quedada|quedar|cumpleanos|boda|fiesta)\b/, 'social'],
  [/\b(cine|teatro|concierto|partido|museo|exposicion|festival)\b/, 'ocio'],
  [/\b(familia|mama|papa|madre|padre|hijos?|hijas?|abuel[oa]s?|suegr[oa]s?|guarderia|tutoria)\b/, 'familia'],
  [/\b(banco|gestor|hacienda|cartera|bolsa|inversion|seguro|hipoteca)\b/, 'finanzas'],
  [/\b(fontanero|electricista|caldera|mudanza|limpieza|lavadora|casero|reforma|comunidad de vecinos)\b/, 'hogar'],
];

function quitarTildes(texto: string): string {
  // Carácter a carácter, para que el texto normalizado tenga la misma longitud que el original.
  return [...texto].map((caracter) => caracter.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().charAt(0)).join('');
}

/** Texto normalizado en el que se van "tachando" las partes reconocidas. */
class Analisis {
  readonly original: string;
  normal: string;
  private readonly quitar: [number, number][] = [];

  constructor(texto: string) {
    this.original = [...texto.normalize('NFC')].join('');
    this.normal = quitarTildes(this.original);
  }

  /** Busca un patrón en lo que queda sin reconocer; si aparece, lo tacha. */
  tomar(patron: RegExp, tacharDelTitulo = true): RegExpExecArray | null {
    const resultado = new RegExp(patron.source, patron.flags.replace('g', '')).exec(this.normal);
    if (!resultado) return null;
    const inicio = resultado.index;
    const fin = inicio + resultado[0].length;
    this.normal = this.normal.slice(0, inicio) + ' '.repeat(fin - inicio) + this.normal.slice(fin);
    if (tacharDelTitulo) this.quitar.push([inicio, fin]);
    return resultado;
  }

  probar(patron: RegExp): boolean {
    return patron.test(this.normal);
  }

  /** El texto original sin las partes tachadas, limpio y con mayúscula inicial. */
  titulo(): string {
    const caracteres = [...this.original];
    for (const [inicio, fin] of this.quitar) {
      for (let i = inicio; i < fin; i++) caracteres[i] = ' ';
    }
    let texto = caracteres.join('').replace(/\s+/g, ' ').trim();
    // Signos y palabras sueltas que quedan colgando al quitar fechas y horas.
    for (let cambio = true; cambio; ) {
      const antes = texto;
      texto = texto
        .replace(/^[\s,;:.\-–]+|[\s,;:.\-–]+$/g, '')
        .replace(/\s+(para|el|la|los|las|a|de|en|y|que|del|al|con)$/i, '')
        .replace(/^(que|de|el|para)\s+/i, '')
        .trim();
      cambio = texto !== antes;
    }
    texto = texto.replace(/\s+([,;.])/g, '$1');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
}

function leerHora(analisis: Analisis, tacharDelTitulo: boolean): string | null {
  const formato = (horas: number, minutos: number) =>
    `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;

  const mediodia = analisis.tomar(/\b(a|al) mediodia\b/, tacharDelTitulo);
  if (mediodia) return '12:00';

  const conPalabras = analisis.tomar(
    /\b(?:a las|sobre las|hacia las|a la)\s+(\d{1,2})(?:[:.h](\d{2}))?(?:\s*(?:h|horas)\b)?(?:\s+(?:de la (manana|tarde|noche)|(am|pm)))?\b/,
    tacharDelTitulo,
  );
  const suelta = conPalabras ?? analisis.tomar(/\b(\d{1,2})[:.](\d{2})\s*h?\b|\b(\d{1,2})h\b/, tacharDelTitulo);
  if (!suelta) return null;

  const horasTexto = conPalabras ? conPalabras[1] : (suelta[1] ?? suelta[3]);
  const minutosTexto = conPalabras ? conPalabras[2] : suelta[2];
  let horas = Number(horasTexto);
  const minutos = Number(minutosTexto ?? 0);
  const momento = conPalabras?.[3];
  const meridiano = conPalabras?.[4];
  if (horas > 23 || minutos > 59) return null;

  if ((momento === 'tarde' || momento === 'noche' || meridiano === 'pm') && horas < 12) horas += 12;
  else if (!momento && !meridiano && conPalabras && horas >= 1 && horas <= 7) horas += 12; // "a las 5" → 17:00
  return formato(horas, minutos);
}

function proximoDiaSemana(hoy: string, diaIso: number, incluirHoy: boolean): string {
  let diferencia = (diaIso - diaSemanaIso(hoy) + 7) % 7;
  if (diferencia === 0 && !incluirHoy) diferencia = 7;
  return sumarDias(hoy, diferencia);
}

function fechaValida(anio: number, mes: number, dia: number): string | null {
  const instante = new Date(anio, mes - 1, dia);
  if (instante.getMonth() !== mes - 1 || instante.getDate() !== dia) return null;
  return fechaLocal(instante);
}

/** Fecha concreta de un día y mes: este año o, si ya pasó, el siguiente. */
function proximaFecha(hoy: string, mes: number, dia: number, anio?: number): string | null {
  const anioHoy = desdeFechaLocal(hoy).getFullYear();
  if (anio) return fechaValida(anio < 100 ? 2000 + anio : anio, mes, dia);
  const esteAnio = fechaValida(anioHoy, mes, dia);
  if (esteAnio && esteAnio >= hoy) return esteAnio;
  return fechaValida(anioHoy + 1, mes, dia);
}

function leerFecha(analisis: Analisis, hoy: string): string | null {
  if (analisis.tomar(/\b(?:para )?pasado manana\b/)) return sumarDias(hoy, 2);
  if (analisis.tomar(/\b(?:para )?manana\b/)) return sumarDias(hoy, 1);
  if (analisis.tomar(/\b(?:para )?hoy\b|\besta (?:tarde|noche|manana)\b/)) return hoy;

  const dentroDe = analisis.tomar(/\b(?:dentro de|en) (\d{1,2}) dias\b/);
  if (dentroDe) return sumarDias(hoy, Number(dentroDe[1]));

  if (analisis.tomar(/\b(?:para )?(?:la semana que viene|la proxima semana)\b/)) return sumarDias(hoy, 7);
  if (analisis.tomar(/\b(?:para )?(?:el|este) (?:fin de semana|finde)\b/)) return proximoDiaSemana(hoy, 6, true);

  const conMes = analisis.tomar(
    new RegExp(`\\b(?:para )?(?:el )?(?:dia )?(\\d{1,2}) de (${MESES.join('|')})(?: de (\\d{4}))?\\b`),
  );
  if (conMes) {
    return proximaFecha(hoy, MESES.indexOf(conMes[2] ?? '') + 1, Number(conMes[1]), conMes[3] ? Number(conMes[3]) : undefined);
  }

  const numerica = analisis.tomar(/\b(?:para )?(?:el )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (numerica) {
    return proximaFecha(hoy, Number(numerica[2]), Number(numerica[1]), numerica[3] ? Number(numerica[3]) : undefined);
  }

  const diaSemana = analisis.tomar(
    new RegExp(`\\b(?:para )?(el |este |el proximo |el que viene )?(${PATRON_DIAS})( que viene| proximo)?\\b`),
  );
  if (diaSemana) {
    const diaIso = DIAS_SIN_TILDE.indexOf(diaSemana[2] ?? '') + 1;
    return proximoDiaSemana(hoy, diaIso, diaSemana[1] === 'este ');
  }

  const diaDelMes = analisis.tomar(/\b(?:para )?el (?:dia )?(\d{1,2})\b/);
  if (diaDelMes) {
    const dia = Number(diaDelMes[1]);
    const { mes, anio } = (() => {
      const instante = desdeFechaLocal(hoy);
      return { mes: instante.getMonth() + 1, anio: instante.getFullYear() };
    })();
    const esteMes = fechaValida(anio, mes, dia);
    if (esteMes && esteMes >= hoy) return esteMes;
    return mes === 12 ? fechaValida(anio + 1, 1, dia) : fechaValida(anio, mes + 1, dia);
  }
  return null;
}

function leerDiasHabito(analisis: Analisis): number[] | null {
  if (analisis.tomar(/\b(?:todos los dias|cada dia|a diario|diariamente)\b/)) return TODOS_LOS_DIAS;
  if (analisis.tomar(/\b(?:entre semana|de lunes a viernes|los dias laborables)\b/)) return [1, 2, 3, 4, 5];
  if (analisis.tomar(/\b(?:los fines de semana|cada fin de semana)\b/)) return [6, 7];
  const cada = analisis.tomar(new RegExp(`\\b(?:cada|todos los) (${PATRON_DIAS})s?\\b`));
  if (cada) return [DIAS_SIN_TILDE.indexOf(cada[1] ?? '') + 1];
  return null;
}

/** "martes 1 de diciembre" */
export function describirFecha(fecha: string): string {
  const instante = desdeFechaLocal(fecha);
  return `${DIAS_SEMANA[diaSemanaIso(fecha) - 1]} ${instante.getDate()} de ${MESES[instante.getMonth()]}`;
}

function describirDias(dias: number[]): string {
  if (dias.length === 7) return 'todos los días';
  if (dias.join() === '1,2,3,4,5') return 'de lunes a viernes';
  if (dias.join() === '6,7') return 'los fines de semana';
  return dias.map((dia) => `los ${DIAS_SEMANA[dia - 1]}`).join(', ');
}

/** Interpreta una frase escrita con naturalidad y decide si es una tarea, un evento, un hábito o una nota. */
export function interpretarCaptura(texto: string, ahora: Date = new Date()): Interpretacion {
  const analisis = new Analisis(texto.trim());
  const hoy = fechaLocal(ahora);

  // 1. Hábitos: "… todos los días", "… de lunes a viernes"
  const dias = leerDiasHabito(analisis);
  if (dias) {
    const nombre = analisis.titulo();
    return { tipo: 'habito', nombre, dias, explicacion: `Hábito: ${describirDias(dias)}` };
  }

  // 2. Notas explícitas: "Nota: …", "Idea: …", "Apunta que …"
  if (analisis.probar(/^\s*(nota|idea|apunta|apuntar|anota)\b/)) {
    analisis.tomar(/^\s*(?:nota|apunta(?:r)?(?: que)?|anota(?: que)?)\s*:?\s*/);
    return { tipo: 'nota', texto: analisis.titulo(), explicacion: 'Nota' };
  }

  const prioridad: Prioridad = analisis.tomar(/,?\s*\b(?:urgente|importante|prioritario|prioritaria)\b/) ? 'alta' : 'media';
  const esEvento = analisis.probar(PALABRAS_EVENTO);
  const esTarea = analisis.probar(VERBOS_TAREA) && !esEvento;

  // En las tareas, la hora se queda en el título ("Llamar a mamá a las 18:00").
  const hora = leerHora(analisis, !esTarea);
  const fecha = leerFecha(analisis, hoy);

  // 3. Eventos: palabras de evento con fecha u hora, o una hora sin verbo de tarea.
  if ((esEvento && (fecha || hora)) || (hora && !esTarea)) {
    let dia = fecha ?? hoy;
    if (!fecha && hora && hora < `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`) {
      dia = sumarDias(hoy, 1); // "a las 9" cuando ya han pasado las 9 → mañana
    }
    const categoria = REGLAS_CATEGORIA.find(([patron]) => patron.test(quitarTildes(texto)))?.[1] ?? 'personal';
    const titulo = analisis.titulo() || 'Evento';
    return {
      tipo: 'cita',
      titulo,
      fecha: dia,
      hora,
      duracionMinutos: 60,
      categoria,
      explicacion: `Evento el ${describirFecha(dia)}${hora ? ` a las ${hora}` : ', todo el día'}`,
    };
  }

  // 4. Tareas: verbo de tarea o una fecha.
  if (esTarea || fecha || prioridad === 'alta') {
    analisis.tomar(/^\s*(?:recuerdame(?: que)?|tengo que|hay que|tarea\s*:)\s*/);
    const titulo = analisis.titulo() || 'Tarea';
    return {
      tipo: 'tarea',
      titulo,
      fechaLimite: fecha,
      prioridad,
      explicacion: `Tarea${fecha ? ` para el ${describirFecha(fecha)}` : ''}${prioridad === 'alta' ? ', prioridad alta' : ''}`,
    };
  }

  // 5. Todo lo demás, nota.
  return { tipo: 'nota', texto: analisis.titulo(), explicacion: 'Nota' };
}

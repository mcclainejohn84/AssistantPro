import { eq } from 'drizzle-orm';
import {
  diaSemanaIso,
  fechaLocal,
  instanteLocal,
  PUNTOS,
  sumarDias,
  TODOS_LOS_DIAS,
  type CategoriaCita,
  type Color,
  type Icono,
  type IconoHabito,
  type Prioridad,
  type RecordatorioTarea,
  type TablaSincronizada,
} from '@asistente/shared';
import { leerAjuste, guardarAjuste } from '../ajustes/servicio';
import { registrarCambio } from '../cambios/registro';
import type { BaseDeDatos, Transaccion } from '../db/conexion';
import {
  ajustes,
  cambios,
  capturas,
  citas,
  cuentasGoogle,
  festivos,
  habitoRegistros,
  habitos,
  intereses,
  notas,
  puntos,
  recordatorios,
  tareas,
} from '../db/schema';
import { idDeFestivo } from '../festivos/servicio';
import { INTERESES_INICIALES } from '../intereses/iniciales';
import type { Contexto } from '../sincronizado';
import { transaccion } from '../db/conexion';

/** Generador pseudoaleatorio con semilla: los datos de demostración salen siempre iguales. */
function aleatorio(semilla: number) {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hora = (horas: number, minutos = 0) =>
  `${String(horas).padStart(2, '0')}:${String(Math.min(59, Math.max(0, minutos))).padStart(2, '0')}`;

async function anotar(tx: Transaccion, contexto: Contexto, tabla: TablaSincronizada, registroId: string) {
  await registrarCambio(tx, contexto, { tabla, registroId, version: 1, operacion: 'crear' });
}

interface HabitoDemo {
  nombre: string;
  objetivo: string;
  icono: IconoHabito;
  color: Color;
  dias: number[];
  /** ¿Se hizo hace `n` días? */
  hecho: (n: number, toca: boolean, azar: () => number) => boolean;
  horaDelDia: number;
}

const HABITOS: HabitoDemo[] = [
  {
    nombre: '15 minutos de ejercicio',
    objetivo: '15 min',
    icono: 'dumbbell',
    color: 'verde',
    dias: TODOS_LOS_DIAS,
    // Racha de 13 días hasta ayer: marcarlo hoy da la racha de 14 y el extra de racha.
    hecho: (n, _toca, azar) => (n === 0 ? false : n <= 13 ? true : n === 14 ? false : azar() < 0.8),
    horaDelDia: 7,
  },
  {
    nombre: 'Leer 20 páginas',
    objetivo: '20 páginas',
    icono: 'book',
    color: 'azul',
    dias: TODOS_LOS_DIAS,
    hecho: (n, _toca, azar) => (n <= 3 ? true : n === 4 ? false : azar() < 0.7),
    horaDelDia: 22,
  },
  {
    nombre: 'Meditar 10 minutos',
    objetivo: '10 min',
    icono: 'brain',
    color: 'purpura',
    dias: [1, 2, 3, 4, 5],
    hecho: (n, toca, azar) => (n === 0 ? false : !toca ? false : n <= 12 ? true : azar() < 0.85),
    horaDelDia: 8,
  },
  {
    nombre: 'Beber 2 litros de agua',
    objetivo: '2 litros',
    icono: 'droplet',
    color: 'cielo',
    dias: TODOS_LOS_DIAS,
    hecho: (n, _toca, azar) => (n === 0 ? false : n <= 2 ? true : n === 3 ? false : azar() < 0.6),
    horaDelDia: 20,
  },
  {
    nombre: 'Revisar la cartera',
    objetivo: '10 min',
    icono: 'piggy-bank',
    color: 'ambar',
    dias: [1, 4],
    hecho: (_n, toca, azar) => toca && azar() < 0.9,
    horaDelDia: 19,
  },
];

/** [título, lista, prioridad, días hasta el límite (null = sin fecha)] */
/** [título, lista, prioridad, días hasta la fecha límite (null = sin fecha), recordatorio de las sin fecha] */
const TAREAS_PENDIENTES: [string, string, Prioridad, number | null, RecordatorioDemo?][] = [
  ['Preparar la presentación del pitch', 'Trabajo', 'alta', 0],
  ['Llamar al gestor por la declaración', 'Finanzas', 'media', 0],
  ['Renovar el seguro del coche', 'Finanzas', 'alta', -1],
  ['Enviar la propuesta al cliente', 'Trabajo', 'alta', 1],
  ['Reservar mesa para la cena del sábado', 'Personal', 'baja', 1],
  ['Comprar el regalo de cumpleaños de mamá', 'Personal', 'media', 2],
  ['Revisar el informe trimestral de la cartera', 'Finanzas', 'media', 3],
  ['Pedir cita para la ITV', 'Casa', 'media', 6],
  ['Arreglar la persiana del salón', 'Casa', 'baja', null],
  ['Leer el informe de tendencias de IA', 'Trabajo', 'baja', null],
  ['Revisar los gastos de la tarjeta', 'Finanzas', 'media', null, { frecuencia: 'diario', hora: hora(21), dia: null }],
  ['Llamar a la abuela', 'Personal', 'media', null, { frecuencia: 'semanal', hora: hora(18, 30), dia: 7 }],
  ['Sacar la basura de reciclaje', 'Casa', 'baja', null, { frecuencia: 'semanal', hora: hora(20), dia: 3 }],
];

type RecordatorioDemo = Omit<RecordatorioTarea, 'desde'>;

/** [título, lista, prioridad, hace cuántos días se completó, hora] */
const TAREAS_COMPLETADAS: [string, string, Prioridad, number, number][] = [
  ['Contestar los correos pendientes', 'Trabajo', 'media', 0, 9],
  ['Pagar la cuota del gimnasio', 'Finanzas', 'baja', 1, 18],
  ['Actualizar el CV', 'Personal', 'media', 2, 21],
  ['Organizar las fotos del viaje', 'Personal', 'baja', 3, 20],
  ['Enviar la factura de octubre', 'Trabajo', 'alta', 4, 10],
  ['Llevar el coche al taller', 'Casa', 'media', 5, 9],
  ['Planificar el menú de la semana', 'Casa', 'baja', 6, 12],
  ['Preparar la reunión semanal', 'Trabajo', 'media', 7, 8],
  ['Llamar a la abuela', 'Personal', 'media', 8, 19],
  ['Pagar la comunidad', 'Finanzas', 'media', 9, 11],
  ['Revisar el contrato de alquiler', 'Casa', 'alta', 10, 17],
  ['Hacer la compra', 'Casa', 'baja', 11, 13],
  ['Enviar el informe de gastos', 'Trabajo', 'media', 12, 16],
  ['Pedir presupuesto para la reforma', 'Casa', 'media', 14, 10],
  ['Devolver el paquete', 'Personal', 'baja', 15, 14],
  ['Renovar la suscripción del antivirus', 'Finanzas', 'baja', 17, 22],
  ['Recoger la ropa de la tintorería', 'Personal', 'baja', 18, 18],
  ['Imprimir las entradas del concierto', 'Personal', 'media', 20, 21],
  ['Cambiar las bombillas del pasillo', 'Casa', 'baja', 22, 19],
  ['Actualizar el presupuesto mensual', 'Finanzas', 'alta', 24, 9],
];

/** Color e icono propios de un evento (si no, los de su categoría). */
type Aspecto = { color?: Color; icono?: Icono };

/** [título, categoría, días desde hoy, inicio (null = todo el día), duración en minutos, lugar, aspecto] */
const CITAS: [string, CategoriaCita, number, string | null, number, string | null, Aspecto?][] = [
  ['Reunión de equipo', 'trabajo', -9, hora(10), 60, 'Oficina'],
  ['Cena de empresa', 'social', -8, hora(21), 150, 'Restaurante El Mirador', { icono: 'utensils' }],
  ['Fisioterapeuta', 'salud', -6, hora(18, 30), 45, 'Clínica Movimiento'],
  ['Viene el técnico de la caldera', 'hogar', -4, hora(9), 60, null, { icono: 'wrench' }],
  ['Llamada con el proveedor', 'trabajo', -2, hora(16), 60, null, { icono: 'phone' }],
  ['Daily del equipo', 'trabajo', 0, hora(9, 30), 30, 'Videollamada', { icono: 'laptop' }],
  ['Comida con Carlos', 'social', 0, hora(14), 75, 'La Tasquita', { icono: 'utensils' }],
  ['Gimnasio', 'deporte', 0, hora(18, 30), 60, null],
  ['Reunión con inversores', 'trabajo', 1, hora(10), 90, 'Oficina, sala grande', { color: 'rojo', icono: 'presentation' }],
  ['Tutoría de Lucas', 'familia', 1, hora(17), 30, 'Colegio', { icono: 'graduation-cap' }],
  ['Cena con Laura', 'social', 2, hora(21), 120, null, { color: 'rojo', icono: 'heart' }],
  ['Cumpleaños de mamá', 'familia', 3, null, 0, null, { color: 'rosa', icono: 'cake' }],
  ['Cine: la de ciencia ficción', 'ocio', 4, hora(20), 130, 'Cines Verdi'],
  ['Dentista', 'salud', 5, hora(17, 30), 45, 'Clínica Dental Sonrisa', { icono: 'stethoscope' }],
  ['Revisión de la cartera con el gestor', 'finanzas', 6, hora(12), 60, null, { icono: 'piggy-bank' }],
  ['Clase de inglés', 'estudios', 8, hora(19), 90, null, { icono: 'languages' }],
  ['Entrevista para la vacante de diseño', 'trabajo', 9, hora(11), 60, 'Videollamada', { color: 'turquesa', icono: 'handshake' }],
  ['Vuelo a Londres', 'viajes', 14, hora(8), 150, 'Aeropuerto T4'],
];

/** Eventos que se repiten cada semana: [título, categoría, día ISO, inicio, duración, lugar, aspecto] */
const CITAS_SEMANALES: [string, CategoriaCita, number, string, number, string | null, Aspecto?][] = [
  ['Reunión semanal del equipo', 'trabajo', 1, hora(10), 60, 'Oficina'],
  ['Pádel con Javi', 'deporte', 3, hora(19, 30), 90, 'Club de pádel', { icono: 'trophy' }],
  ['Clase de cocina', 'ocio', 6, hora(11), 120, null, { color: 'naranja', icono: 'utensils' }],
];

/** Festivos nacionales de España de fecha fija: [mes-día, nombre, ¿celebración?] */
const FESTIVOS_FIJOS: [string, string, boolean][] = [
  ['01-01', 'Año Nuevo', false],
  ['01-06', 'Epifanía del Señor', false],
  ['02-14', 'San Valentín', true],
  ['05-01', 'Fiesta del Trabajo', false],
  ['08-15', 'Asunción de la Virgen', false],
  ['10-12', 'Fiesta Nacional de España', false],
  ['11-01', 'Día de Todos los Santos', false],
  ['12-06', 'Día de la Constitución Española', false],
  ['12-08', 'Inmaculada Concepción', false],
  ['12-24', 'Nochebuena', true],
  ['12-25', 'Navidad', false],
  ['12-31', 'Nochevieja', true],
];

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher), para el Viernes Santo. */
function domingoDePascua(anio: number): string {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Festivos de ejemplo (como los de «Festivos en España» de Google) entre dos días. */
function festivosDeEjemplo(desde: string, hasta: string) {
  const filas = [];
  for (let anio = Number(desde.slice(0, 4)); anio <= Number(hasta.slice(0, 4)); anio++) {
    const delAnio: [string, string, boolean][] = [
      ...FESTIVOS_FIJOS.map(([dia, nombre, celebracion]): [string, string, boolean] => [`${anio}-${dia}`, nombre, celebracion]),
      [sumarDias(domingoDePascua(anio), -2), 'Viernes Santo', false],
    ];
    for (const [fecha, nombre, celebracion] of delAnio) {
      if (fecha < desde || fecha > hasta) continue;
      filas.push({
        id: idDeFestivo('ejemplo', `${fecha} ${nombre}`),
        nombre,
        detalle: celebracion ? 'Celebración' : 'Festivo público',
        tipo: celebracion ? ('celebracion' as const) : ('festivo' as const),
        fecha,
        fechaFin: fecha,
        calendario: 'Festivos en España (ejemplo)',
      });
    }
  }
  return filas;
}

const NOTAS: [string, string[], number][] = [
  ['Ideas para el pitch: empezar con el problema, demo en vivo de la captura rápida y cerrar con la hoja de ruta.', ['trabajo', 'pitch'], 0],
  ['Idea: regalar a Laura un curso de cerámica.', ['regalos'], 2],
  ['Libros pendientes: Sapiens, El infinito en un junco y Pensar rápido, pensar despacio.', ['libros'], 4],
  ['Talla de zapatos de Lucas: 32.', ['familia'], 9],
  ['La ITV del coche caduca en enero.', ['coche'], 12],
  ['Restaurante japonés que recomendó Marta, en la calle de al lado de su oficina.', ['restaurantes'], 16],
  ['Para la reforma del baño: pedir tres presupuestos y preguntar plazos antes de marzo.', ['casa'], 6],
  ['Película pendiente: la que recomendó Carlos en la comida, de ciencia ficción.', ['ocio'], 7],
  ['Contraseña del wifi de la oficina: está en la pizarra de la entrada.', ['trabajo'], 20],
  ['Objetivo del trimestre: cerrar la ronda presemilla y tener 100 usuarios en la beta.', ['trabajo', 'objetivos'], 1],
];

/** Carga los datos de demostración del usuario la primera vez (solo los suyos). */
export async function cargarDemoSiHaceFalta(db: BaseDeDatos, contexto: Contexto, ahora = new Date()): Promise<boolean> {
  if (await leerAjuste<boolean>(db, contexto, 'demo_cargada')) return false;
  await cargarDemo(db, contexto, ahora);
  return true;
}

/** Borra todos los datos del usuario (y solo los suyos) y vuelve a cargar los de demostración. */
export async function restablecerDemo(db: BaseDeDatos, contexto: Contexto, ahora = new Date()): Promise<void> {
  await transaccion(db, async (tx) => {
    const delUsuario = contexto.usuarioId;
    // En orden, para respetar las referencias entre tablas.
    await tx.delete(cambios).where(eq(cambios.usuarioId, delUsuario));
    await tx.delete(puntos).where(eq(puntos.usuarioId, delUsuario));
    await tx.delete(habitoRegistros).where(eq(habitoRegistros.usuarioId, delUsuario));
    await tx.delete(habitos).where(eq(habitos.usuarioId, delUsuario));
    await tx.delete(tareas).where(eq(tareas.usuarioId, delUsuario));
    await tx.delete(citas).where(eq(citas.usuarioId, delUsuario));
    await tx.delete(festivos).where(eq(festivos.usuarioId, delUsuario));
    await tx.delete(notas).where(eq(notas.usuarioId, delUsuario));
    await tx.delete(recordatorios).where(eq(recordatorios.usuarioId, delUsuario));
    await tx.delete(capturas).where(eq(capturas.usuarioId, delUsuario));
    await tx.delete(intereses).where(eq(intereses.usuarioId, delUsuario));
    await tx.delete(ajustes).where(eq(ajustes.usuarioId, delUsuario));
    // Los eventos de Google Calendar se vuelven a traer en la próxima sincronización.
    await tx.update(cuentasGoogle).set({ calendarioSyncToken: null }).where(eq(cuentasGoogle.usuarioId, delUsuario));
  });
  await cargarDemo(db, contexto, ahora);
}

export async function cargarDemo(db: BaseDeDatos, contexto: Contexto, ahora = new Date()): Promise<void> {
  const usuarioId = contexto.usuarioId;
  const hoy = fechaLocal(ahora);
  const azar = aleatorio(20261126);
  const minutos = () => Math.floor(azar() * 50);

  await transaccion(db, async (tx) => {
    // Temas de noticias
    for (const [orden, interes] of INTERESES_INICIALES.entries()) {
      const [fila] = await tx.insert(intereses).values({ ...interes, orden, usuarioId }).returning({ id: intereses.id });
      await anotar(tx, contexto, 'intereses', fila!.id);
    }

    // Hábitos con 6 semanas de historial
    const inicioHabitos = instanteLocal(sumarDias(hoy, -44), '09:00');
    for (const [orden, habito] of HABITOS.entries()) {
      const [fila] = await tx
        .insert(habitos)
        .values({
          nombre: habito.nombre,
          objetivo: habito.objetivo,
          icono: habito.icono,
          color: habito.color,
          dias: habito.dias,
          orden,
          usuarioId,
          creadoEn: inicioHabitos,
          modificadoEn: inicioHabitos,
        })
        .returning({ id: habitos.id });
      await anotar(tx, contexto, 'habitos', fila!.id);

      let racha = 0;
      for (let n = 42; n >= 0; n--) {
        const fecha = sumarDias(hoy, -n);
        const toca = habito.dias.includes(diaSemanaIso(fecha));
        if (!habito.hecho(n, toca, azar)) {
          if (toca && n > 0) racha = 0;
          continue;
        }
        const momento = instanteLocal(fecha, hora(habito.horaDelDia, minutos()));
        if (momento > ahora) continue;
        const [registro] = await tx
          .insert(habitoRegistros)
          .values({ habitoId: fila!.id, fecha, usuarioId, creadoEn: momento, modificadoEn: momento })
          .returning({ id: habitoRegistros.id });
        await anotar(tx, contexto, 'habito_registros', registro!.id);
        await tx.insert(puntos).values({
          usuarioId,
          tipo: 'habito',
          puntos: PUNTOS.habito,
          descripcion: `Hábito cumplido: ${habito.nombre}`,
          referenciaId: registro!.id,
          creadoEn: momento,
        });
        racha += 1;
        if (racha % 7 === 0) {
          await tx.insert(puntos).values({
          usuarioId,
            tipo: 'racha',
            puntos: PUNTOS.rachaSemanal,
            descripcion: `Racha de ${racha} días: ${habito.nombre}`,
            referenciaId: registro!.id,
            creadoEn: momento,
          });
        }
      }
    }

    // Tareas pendientes
    for (const [i, [titulo, lista, prioridad, dias, recordatorio]] of TAREAS_PENDIENTES.entries()) {
      const creada = instanteLocal(sumarDias(hoy, -(i % 5) - 1), hora(9 + i, minutos()));
      const [fila] = await tx
        .insert(tareas)
        .values({
          titulo,
          lista,
          prioridad,
          fechaLimite: dias === null ? null : sumarDias(hoy, dias),
          recordatorio: recordatorio ? { ...recordatorio, desde: creada.toISOString() } : null,
          usuarioId,
          creadoEn: creada,
          modificadoEn: creada,
        })
        .returning({ id: tareas.id });
      await anotar(tx, contexto, 'tareas', fila!.id);
    }

    // Tareas completadas, con sus puntos
    for (const [titulo, lista, prioridad, haceDias, horaDelDia] of TAREAS_COMPLETADAS) {
      const fecha = sumarDias(hoy, -haceDias);
      let completada = instanteLocal(fecha, hora(horaDelDia, minutos()));
      if (completada > ahora) completada = new Date(ahora.getTime() - 20 * 60_000);
      const creada = instanteLocal(sumarDias(fecha, -2), hora(10));
      const [fila] = await tx
        .insert(tareas)
        .values({
          titulo,
          lista,
          prioridad,
          fechaLimite: fecha,
          completada: true,
          completadaEn: completada,
          usuarioId,
          creadoEn: creada,
          modificadoEn: completada,
        })
        .returning({ id: tareas.id });
      await anotar(tx, contexto, 'tareas', fila!.id);
      await tx.insert(puntos).values({
          usuarioId,
        tipo: 'tarea',
        puntos: PUNTOS.tarea[prioridad],
        descripcion: `Tarea completada: ${titulo}`,
        referenciaId: fila!.id,
        creadoEn: completada,
      });
    }

    // Eventos del calendario
    for (const [titulo, categoria, dias, horaInicio, duracion, lugar, aspecto] of CITAS) {
      const fecha = sumarDias(hoy, dias);
      const inicio = instanteLocal(fecha, horaInicio ?? '00:00');
      const fin = horaInicio
        ? new Date(inicio.getTime() + duracion * 60_000)
        : new Date(instanteLocal(sumarDias(fecha, 1), '00:00').getTime() - 60_000);
      let creada = instanteLocal(sumarDias(hoy, Math.min(dias, 0) - 3), hora(12, minutos()));
      if (creada > ahora) creada = new Date(ahora.getTime() - 3_600_000);
      const [fila] = await tx
        .insert(citas)
        .values({
          titulo,
          categoria,
          color: aspecto?.color ?? null,
          icono: aspecto?.icono ?? null,
          inicio,
          fin,
          lugar,
          todoElDia: horaInicio === null,
          usuarioId,
          creadoEn: creada,
          modificadoEn: creada,
        })
        .returning({ id: citas.id });
      await anotar(tx, contexto, 'citas', fila!.id);
      await tx.insert(puntos).values({
          usuarioId,
        tipo: 'cita',
        puntos: PUNTOS.cita,
        descripcion: `Evento añadido: ${titulo}`,
        referenciaId: fila!.id,
        creadoEn: creada,
      });
    }

    // Eventos semanales, de hace 4 semanas a dentro de 3
    for (let n = -28; n <= 21; n++) {
      const fecha = sumarDias(hoy, n);
      for (const [titulo, categoria, dia, horaInicio, duracion, lugar, aspecto] of CITAS_SEMANALES) {
        if (diaSemanaIso(fecha) !== dia) continue;
        const inicio = instanteLocal(fecha, horaInicio);
        const creada = instanteLocal(sumarDias(hoy, -35), hora(12));
        const [fila] = await tx
          .insert(citas)
          .values({
            titulo,
            categoria,
            color: aspecto?.color ?? null,
            icono: aspecto?.icono ?? null,
            inicio,
            fin: new Date(inicio.getTime() + duracion * 60_000),
            lugar,
            usuarioId,
            creadoEn: creada,
            modificadoEn: creada,
          })
          .returning({ id: citas.id });
        await anotar(tx, contexto, 'citas', fila!.id);
      }
    }

    // Festivos (en la demo no hay Google: son de ejemplo)
    const deEjemplo = festivosDeEjemplo(sumarDias(hoy, -60), sumarDias(hoy, 400));
    if (deEjemplo.length > 0) await tx.insert(festivos).values(deEjemplo.map((festivo) => ({ ...festivo, usuarioId })));

    // Notas
    for (const [texto, etiquetas, haceDias] of NOTAS) {
      let creada = instanteLocal(sumarDias(hoy, -haceDias), hora(13, minutos()));
      if (creada > ahora) creada = new Date(ahora.getTime() - 30 * 60_000);
      const [fila] = await tx
        .insert(notas)
        .values({ texto, etiquetas, usuarioId, creadoEn: creada, modificadoEn: creada })
        .returning({ id: notas.id });
      await anotar(tx, contexto, 'notas', fila!.id);
      await tx.insert(puntos).values({
          usuarioId,
        tipo: 'nota',
        puntos: PUNTOS.nota,
        descripcion: 'Nota guardada',
        referenciaId: fila!.id,
        creadoEn: creada,
      });
    }

    await guardarAjuste(tx, contexto, 'demo_cargada', true);
  });
}

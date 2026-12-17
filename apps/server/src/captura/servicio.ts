import { randomUUID } from 'node:crypto';
import {
  instanteLocal,
  interpretarCaptura,
  sumarDias,
  type Recompensa,
  type ResultadoCaptura,
} from '@asistente/shared';
import { crearCita } from '../citas/servicio';
import type { BaseDeDatos } from '../db/conexion';
import { capturas } from '../db/schema';
import { crearHabito } from '../habitos/servicio';
import { crearNota } from '../notas/servicio';
import { tablaSincronizada, type Contexto } from '../sincronizado';
import { crearTarea } from '../tareas/servicio';
import { transaccion } from '../db/conexion';

const tablaCapturas = tablaSincronizada(capturas, 'capturas', 'La captura');

/**
 * Captura rápida: guarda primero el texto tal cual (para no perder nada nunca),
 * lo interpreta y crea la tarea, el evento, el hábito o la nota que corresponda.
 */
export async function capturar(
  db: BaseDeDatos,
  texto: string,
  contexto: Contexto,
  ahora = new Date(),
): Promise<ResultadoCaptura> {
  const captura = await transaccion(db, (tx) =>
    tablaCapturas.crear(
      tx,
      { id: randomUUID(), textoOriginal: texto, origen: 'app', dispositivoId: contexto.dispositivoId },
      contexto,
    ),
  );

  try {
    const interpretacion = interpretarCaptura(texto, ahora);
    let registroId: string;
    let recompensa: Recompensa | null = null;

    switch (interpretacion.tipo) {
      case 'tarea': {
        const tarea = await crearTarea(
          db,
          {
            titulo: interpretacion.titulo,
            prioridad: interpretacion.prioridad,
            fechaLimite: interpretacion.fechaLimite,
            lista: 'Personal',
          },
          contexto,
          captura.id,
        );
        registroId = tarea.id;
        break;
      }
      case 'cita': {
        const inicio = interpretacion.hora
          ? instanteLocal(interpretacion.fecha, interpretacion.hora)
          : instanteLocal(interpretacion.fecha, '00:00');
        const fin = interpretacion.hora
          ? new Date(inicio.getTime() + interpretacion.duracionMinutos * 60_000)
          : new Date(instanteLocal(sumarDias(interpretacion.fecha, 1), '00:00').getTime() - 60_000);
        const resultado = await crearCita(
          db,
          {
            titulo: interpretacion.titulo,
            categoria: interpretacion.categoria,
            inicio: inicio.toISOString(),
            fin: fin.toISOString(),
            todoElDia: interpretacion.hora === null,
          },
          contexto,
          captura.id,
        );
        registroId = resultado.cita.id;
        recompensa = resultado.recompensa;
        break;
      }
      case 'habito': {
        const habito = await crearHabito(
          db,
          { nombre: interpretacion.nombre, dias: interpretacion.dias, icono: 'heart', color: 'verde' },
          contexto,
        );
        registroId = habito.id;
        break;
      }
      case 'nota': {
        const nota = await crearNota(db, { texto: interpretacion.texto, etiquetas: [] }, contexto, {
          capturaId: captura.id,
        });
        registroId = nota.id;
        break;
      }
    }

    await transaccion(db, (tx) =>
      tablaCapturas.actualizar(
        tx,
        captura.id,
        undefined,
        { estado: 'interpretada', resultadoTipo: interpretacion.tipo, resultadoId: registroId },
        contexto,
      ),
    );
    return { capturaId: captura.id, interpretacion, registroId, recompensa };
  } catch (error) {
    await transaccion(db, (tx) =>
      tablaCapturas.actualizar(
        tx,
        captura.id,
        undefined,
        // Solo el mensaje, recortado: nunca trazas internas.
        { estado: 'error', error: (error instanceof Error ? error.message : 'Error desconocido').slice(0, 500) },
        contexto,
      ),
    );
    throw error;
  }
}

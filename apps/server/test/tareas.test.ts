import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, PUNTOS, sumarDias, type Recompensa, type Tarea } from '@asistente/shared';
import { crearEntorno, type Entorno } from './entorno';

let entorno: Entorno;
const hoy = fechaLocal();

beforeAll(async () => {
  entorno = await crearEntorno();
});
afterAll(async () => {
  await entorno.cerrar();
});

async function crear(datos: Record<string, unknown>): Promise<Tarea> {
  const respuesta = await entorno.peticion({ method: 'POST', url: '/tareas', payload: datos });
  expect(respuesta.statusCode).toBe(201);
  return respuesta.json();
}

async function vista(nombre: string): Promise<Tarea[]> {
  return (await entorno.peticion({ method: 'GET', url: `/tareas?vista=${nombre}` })).json().tareas;
}

describe('tareas', () => {
  it('crea una tarea con valores por defecto', async () => {
    const tarea = await crear({ titulo: 'Comprar pan' });
    expect(tarea).toMatchObject({ titulo: 'Comprar pan', lista: 'Personal', prioridad: 'media', fechaLimite: null, completada: false });
  });

  it('agrupa las vistas de hoy y próximas', async () => {
    const atrasada = await crear({ titulo: 'Atrasada', fechaLimite: sumarDias(hoy, -2) });
    const deHoy = await crear({ titulo: 'Para hoy', fechaLimite: hoy, prioridad: 'alta' });
    const manana = await crear({ titulo: 'Para mañana', fechaLimite: sumarDias(hoy, 1) });

    const idsHoy = (await vista('hoy')).map((tarea) => tarea.id);
    expect(idsHoy).toEqual([atrasada.id, deHoy.id]);
    expect((await vista('proximas')).map((tarea) => tarea.id)).toContain(manana.id);
    expect((await vista('proximas')).map((tarea) => tarea.id)).not.toContain(deHoy.id);
  });

  it('completar da puntos según la prioridad y desmarcar los retira', async () => {
    const tarea = await crear({ titulo: 'Importante', prioridad: 'alta', fechaLimite: hoy });

    const completar = await entorno.peticion({
      method: 'POST',
      url: `/tareas/${tarea.id}/completar`,
      payload: { completada: true },
    });
    expect(completar.statusCode).toBe(200);
    const { tarea: hecha, recompensa } = completar.json() as { tarea: Tarea; recompensa: Recompensa };
    expect(hecha.completada).toBe(true);
    expect(hecha.completadaEn).not.toBeNull();
    expect(recompensa.puntos).toBe(PUNTOS.tarea.alta);

    // Sigue en la vista de hoy, ya completada
    expect((await vista('hoy')).find((t) => t.id === tarea.id)?.completada).toBe(true);

    // Completarla otra vez no da más puntos
    const repetir = await entorno.peticion({ method: 'POST', url: `/tareas/${tarea.id}/completar`, payload: { completada: true } });
    expect(repetir.json().recompensa.puntos).toBe(0);

    const desmarcar = await entorno.peticion({
      method: 'POST',
      url: `/tareas/${tarea.id}/completar`,
      payload: { completada: false },
    });
    expect(desmarcar.json().recompensa.puntos).toBe(-PUNTOS.tarea.alta);
    expect(desmarcar.json().tarea.completadaEn).toBeNull();
  });

  it('edita, filtra por lista y borra', async () => {
    const tarea = await crear({ titulo: 'Revisar contrato', lista: 'Trabajo' });
    const editada = await entorno.peticion({
      method: 'PATCH',
      url: `/tareas/${tarea.id}`,
      payload: { titulo: 'Revisar el contrato nuevo', prioridad: 'baja', version: 1 },
    });
    expect(editada.json()).toMatchObject({ titulo: 'Revisar el contrato nuevo', prioridad: 'baja', version: 2 });

    const listas = (await entorno.peticion({ method: 'GET', url: '/tareas/listas' })).json().listas;
    expect(listas).toContainEqual({ lista: 'Trabajo', pendientes: 1 });

    const deTrabajo = (await entorno.peticion({ method: 'GET', url: '/tareas?lista=Trabajo' })).json().tareas;
    expect(deTrabajo.map((t: Tarea) => t.id)).toEqual([tarea.id]);

    expect((await entorno.peticion({ method: 'DELETE', url: `/tareas/${tarea.id}` })).statusCode).toBe(204);
    expect((await vista('todas')).map((t) => t.id)).not.toContain(tarea.id);
  });

  it('resume el día', async () => {
    const resumen = (await entorno.peticion({ method: 'GET', url: '/tareas/resumen' })).json();
    // "Para hoy" e "Importante" (que se desmarcó) vencen hoy; "Atrasada" venció hace dos días.
    expect(resumen).toMatchObject({ atrasadas: 1, paraHoy: 2 });
    expect(resumen.pendientes).toBeGreaterThanOrEqual(3);
  });

  it('valida los datos', async () => {
    const respuesta = await entorno.peticion({ method: 'POST', url: '/tareas', payload: { titulo: '', prioridad: 'urgente' } });
    expect(respuesta.statusCode).toBe(400);
  });
});

import { randomUUID } from 'node:crypto';
import { asc } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Nota } from '@asistente/shared';
import paquete from '../package.json' with { type: 'json' };
import { cambios } from '../src/db/schema';
import { crearEntorno, type Entorno } from './entorno';

let entorno: Entorno;

beforeAll(async () => {
  entorno = await crearEntorno();
});
afterAll(async () => {
  await entorno.cerrar();
});

async function crearNota(datos: Record<string, unknown>): Promise<Nota> {
  const respuesta = await entorno.peticion({ method: 'POST', url: '/notas', payload: datos });
  expect(respuesta.statusCode).toBe(201);
  return respuesta.json();
}

async function cambiosDe(registroId: string) {
  const filas = await entorno.db.select().from(cambios).orderBy(asc(cambios.secuencia));
  return filas.filter((fila) => fila.registroId === registroId);
}

describe('acceso', () => {
  it('/salud responde sin token y dice la versión', async () => {
    const respuesta = await entorno.app.inject({ method: 'GET', url: '/salud' });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ estado: 'ok', version: paquete.version });
  });

  it('rechaza peticiones sin token o con un token incorrecto', async () => {
    const sinToken = await entorno.app.inject({ method: 'GET', url: '/notas' });
    expect(sinToken.statusCode).toBe(401);
    expect(sinToken.json().error.codigo).toBe('no_autorizado');

    const tokenMalo = await entorno.peticion({
      method: 'GET',
      url: '/notas',
      headers: { authorization: 'Bearer otro-token' },
    });
    expect(tokenMalo.statusCode).toBe(401);
  });

  it('responde 404 en rutas que no existen', async () => {
    const respuesta = await entorno.peticion({ method: 'GET', url: '/no-existe' });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json().error.codigo).toBe('ruta_no_encontrada');
  });
});

describe('crear notas', () => {
  it('crea una nota con versión 1 y etiquetas normalizadas', async () => {
    const nota = await crearNota({
      texto: 'Idea: regalar a Laura un curso de cerámica',
      etiquetas: ['Regalos', ' laura '],
    });

    expect(nota.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(nota.version).toBe(1);
    expect(nota.borrado).toBe(false);
    expect(nota.etiquetas).toEqual(['regalos', 'laura']);
    expect(nota.capturaId).toBeNull();
  });

  it('respeta el id que trae el dispositivo y rechaza repetirlo', async () => {
    const id = randomUUID();
    const nota = await crearNota({ id, texto: 'Creada en el Mac' });
    expect(nota.id).toBe(id);

    const repetida = await entorno.peticion({
      method: 'POST',
      url: '/notas',
      payload: { id, texto: 'Otra con el mismo id' },
    });
    expect(repetida.statusCode).toBe(409);
    expect(repetida.json().error.codigo).toBe('id_duplicado');
  });

  it('explica qué campo no es válido', async () => {
    const respuesta = await entorno.peticion({
      method: 'POST',
      url: '/notas',
      payload: { texto: '   ' },
    });
    expect(respuesta.statusCode).toBe(400);
    const { error } = respuesta.json();
    expect(error.codigo).toBe('datos_no_validos');
    expect(error.detalles).toContainEqual({ campo: 'texto', mensaje: 'El texto no puede estar vacío' });
  });

  it('rechaza un JSON mal formado', async () => {
    const respuesta = await entorno.peticion({
      method: 'POST',
      url: '/notas',
      headers: { 'content-type': 'application/json' },
      payload: '{"texto": ',
    });
    expect(respuesta.statusCode).toBe(400);
  });

  it('anota la creación en el registro de cambios', async () => {
    const nota = await crearNota({ texto: 'Para el registro' });
    const registro = await cambiosDe(nota.id);
    expect(registro).toHaveLength(1);
    expect(registro[0]).toMatchObject({ tabla: 'notas', operacion: 'crear', version: 1 });
  });
});

describe('leer y buscar notas', () => {
  it('lee una nota por su id', async () => {
    const nota = await crearNota({ texto: 'Dentista el martes' });
    const respuesta = await entorno.peticion({ method: 'GET', url: `/notas/${nota.id}` });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual(nota);
  });

  it('responde 404 si no existe y 400 si el id no es un UUID', async () => {
    const noExiste = await entorno.peticion({ method: 'GET', url: `/notas/${randomUUID()}` });
    expect(noExiste.statusCode).toBe(404);

    const idMalo = await entorno.peticion({ method: 'GET', url: '/notas/123' });
    expect(idMalo.statusCode).toBe(400);
  });

  it('busca sin distinguir mayúsculas, también en las etiquetas', async () => {
    const seguro = await crearNota({ texto: 'Renovar el SEGURO del coche', etiquetas: ['papeleo'] });
    const porEtiqueta = await crearNota({ texto: 'Llamar al gestor', etiquetas: ['seguros'] });
    await crearNota({ texto: 'Comprar pan' });

    const respuesta = await entorno.peticion({ method: 'GET', url: '/notas?q=seguro' });
    const ids = respuesta.json().notas.map((nota: Nota) => nota.id);
    expect(ids).toContain(seguro.id);
    expect(ids).toContain(porEtiqueta.id);
    expect(ids).toHaveLength(2);
  });

  it('trata % y _ como texto normal al buscar', async () => {
    const descuento = await crearNota({ texto: 'Descuento del 20% en la óptica' });
    await crearNota({ texto: 'Descuento del 200 en otra tienda' });

    const respuesta = await entorno.peticion({ method: 'GET', url: '/notas?q=20%25' });
    const ids = respuesta.json().notas.map((nota: Nota) => nota.id);
    expect(ids).toEqual([descuento.id]);
  });

  it('filtra por etiqueta y devuelve primero las más recientes', async () => {
    const primera = await crearNota({ texto: 'Primera', etiquetas: ['viaje-roma'] });
    const segunda = await crearNota({ texto: 'Segunda', etiquetas: ['Viaje-Roma', 'hoteles'] });
    await crearNota({ texto: 'Sin la etiqueta', etiquetas: ['viaje'] });

    const respuesta = await entorno.peticion({ method: 'GET', url: '/notas?etiqueta=viaje-roma' });
    const ids = respuesta.json().notas.map((nota: Nota) => nota.id);
    expect(ids).toEqual([segunda.id, primera.id]);
  });

  it('respeta el límite', async () => {
    const respuesta = await entorno.peticion({ method: 'GET', url: '/notas?limite=2' });
    expect(respuesta.json().notas).toHaveLength(2);
  });
});

describe('editar notas', () => {
  it('cambia el texto, sube la versión y lo anota en el registro', async () => {
    const nota = await crearNota({ texto: 'Dentista el martes', etiquetas: ['salud'] });

    const respuesta = await entorno.peticion({
      method: 'PATCH',
      url: `/notas/${nota.id}`,
      payload: { texto: 'Dentista el miércoles', version: 1 },
    });
    expect(respuesta.statusCode).toBe(200);
    const editada: Nota = respuesta.json();
    expect(editada.texto).toBe('Dentista el miércoles');
    expect(editada.etiquetas).toEqual(['salud']);
    expect(editada.version).toBe(2);
    expect(Date.parse(editada.modificadoEn)).toBeGreaterThanOrEqual(Date.parse(nota.modificadoEn));

    const registro = await cambiosDe(nota.id);
    expect(registro.map((cambio) => [cambio.operacion, cambio.version])).toEqual([
      ['crear', 1],
      ['actualizar', 2],
    ]);
  });

  it('responde 409 con la versión actual si la nota cambió entretanto', async () => {
    const nota = await crearNota({ texto: 'Original' });
    await entorno.peticion({
      method: 'PATCH',
      url: `/notas/${nota.id}`,
      payload: { texto: 'Cambio desde el PC' },
    });

    const tardia = await entorno.peticion({
      method: 'PATCH',
      url: `/notas/${nota.id}`,
      payload: { texto: 'Cambio desde el Mac', version: 1 },
    });
    expect(tardia.statusCode).toBe(409);
    expect(tardia.json().error).toMatchObject({
      codigo: 'conflicto_de_version',
      detalles: { versionActual: 2 },
    });

    const actual = await entorno.peticion({ method: 'GET', url: `/notas/${nota.id}` });
    expect(actual.json().texto).toBe('Cambio desde el PC');
  });

  it('exige cambiar algo y responde 404 si la nota no existe', async () => {
    const nota = await crearNota({ texto: 'Sin cambios' });
    const vacia = await entorno.peticion({ method: 'PATCH', url: `/notas/${nota.id}`, payload: {} });
    expect(vacia.statusCode).toBe(400);

    const noExiste = await entorno.peticion({
      method: 'PATCH',
      url: `/notas/${randomUUID()}`,
      payload: { texto: 'Hola' },
    });
    expect(noExiste.statusCode).toBe(404);
  });
});

describe('borrar notas', () => {
  it('marca la nota como borrada sin eliminarla y lo anota en el registro', async () => {
    const nota = await crearNota({ texto: 'Para borrar', etiquetas: ['temporal'] });

    const borrado = await entorno.peticion({ method: 'DELETE', url: `/notas/${nota.id}` });
    expect(borrado.statusCode).toBe(204);

    const leer = await entorno.peticion({ method: 'GET', url: `/notas/${nota.id}` });
    expect(leer.statusCode).toBe(404);

    const lista = await entorno.peticion({ method: 'GET', url: '/notas?etiqueta=temporal' });
    expect(lista.json().notas).toEqual([]);

    const registro = await cambiosDe(nota.id);
    expect(registro.at(-1)).toMatchObject({ operacion: 'borrar', version: 2 });

    const otraVez = await entorno.peticion({ method: 'DELETE', url: `/notas/${nota.id}` });
    expect(otraVez.statusCode).toBe(404);
  });

  it('respeta la versión al borrar', async () => {
    const nota = await crearNota({ texto: 'Borrado con versión' });
    const tardio = await entorno.peticion({ method: 'DELETE', url: `/notas/${nota.id}?version=7` });
    expect(tardio.statusCode).toBe(409);

    const correcto = await entorno.peticion({ method: 'DELETE', url: `/notas/${nota.id}?version=1` });
    expect(correcto.statusCode).toBe(204);
  });
});

describe('registro de cambios', () => {
  it('devuelve los cambios posteriores a una secuencia, en orden y por páginas', async () => {
    const inicio = await entorno.peticion({ method: 'GET', url: '/cambios?limite=1000' });
    const desde: number = inicio.json().ultimaSecuencia;

    const nota = await crearNota({ texto: 'Sincronízame' });
    await entorno.peticion({ method: 'PATCH', url: `/notas/${nota.id}`, payload: { etiquetas: ['sync'] } });
    await entorno.peticion({ method: 'DELETE', url: `/notas/${nota.id}` });

    const pagina1 = await entorno.peticion({ method: 'GET', url: `/cambios?desde=${desde}&limite=2` });
    expect(pagina1.statusCode).toBe(200);
    const cuerpo1 = pagina1.json();
    expect(cuerpo1.cambios.map((c: { operacion: string }) => c.operacion)).toEqual(['crear', 'actualizar']);
    expect(cuerpo1.hayMas).toBe(true);

    const pagina2 = await entorno.peticion({
      method: 'GET',
      url: `/cambios?desde=${cuerpo1.ultimaSecuencia}&limite=2`,
    });
    const cuerpo2 = pagina2.json();
    expect(cuerpo2.cambios.map((c: { operacion: string }) => c.operacion)).toEqual(['borrar']);
    expect(cuerpo2.hayMas).toBe(false);

    const alDia = await entorno.peticion({
      method: 'GET',
      url: `/cambios?desde=${cuerpo2.ultimaSecuencia}`,
    });
    expect(alDia.json()).toMatchObject({ cambios: [], ultimaSecuencia: cuerpo2.ultimaSecuencia });
  });
});

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fechaLocal, sumarDias } from '@asistente/shared';
import { reemplazarFestivos } from '../src/festivos/servicio';
import { crearEntorno, type Entorno } from './entorno';
import { identidad } from './google-falso';

/**
 * Lo más importante de las cuentas: nadie puede ver ni tocar los datos de otro, ni siquiera
 * conociendo sus ids. Ana crea un poco de todo; Beto lo intenta todo.
 */
let entorno: Entorno;
type Usuario = Awaited<ReturnType<Entorno['nuevoUsuario']>>;
let ana: Usuario;
let beto: Usuario;
const ids: Record<string, string> = {};
const hoy = fechaLocal();

beforeAll(async () => {
  entorno = await crearEntorno({
    descargar: async (url) => {
      // Noticias de mentira que dicen de qué búsqueda salen.
      const consulta = new URL(url).searchParams.get('q') ?? '';
      return `<?xml version="1.0"?><rss><channel><item><title>Titular sobre ${consulta} - Fuente</title><link>https://ejemplo.com/${encodeURIComponent(consulta)}</link><pubDate>${new Date().toUTCString()}</pubDate><source url="https://ejemplo.com">Fuente</source></item></channel></rss>`;
    },
  });
  ana = await entorno.nuevoUsuario('ana@ejemplo.com');
  beto = await entorno.nuevoUsuario('beto@ejemplo.com');

  const crear = async (url: string, payload: Record<string, unknown>) => {
    const respuesta = await ana.peticion({ method: 'POST', url, payload });
    expect(respuesta.statusCode, url).toBe(201);
    return respuesta.json();
  };
  ids.nota = (await crear('/notas', { texto: 'Secreto de Ana #privado' })).id;
  ids.tarea = (await crear('/tareas', { titulo: 'Tarea de Ana', lista: 'Ana', fechaLimite: hoy })).id;
  ids.cita = (
    await crear('/citas', {
      titulo: 'Cita de Ana',
      inicio: new Date(`${hoy}T10:00:00`).toISOString(),
      fin: new Date(`${hoy}T11:00:00`).toISOString(),
    })
  ).cita.id;
  ids.habito = (await crear('/habitos', { nombre: 'Hábito de Ana' })).id;
  ids.interes = (await crear('/intereses', { nombre: 'Tema de Ana', consultas: { es: 'temadeana' } })).id;
  await crear('/captura', { texto: 'Idea: captura de Ana' });
  await ana.peticion({ method: 'POST', url: `/tareas/${ids.tarea}/completar`, payload: { completada: true } });
  await ana.peticion({ method: 'POST', url: `/habitos/${ids.habito}/marcar`, payload: { hecho: true } });
  await ana.peticion({ method: 'PATCH', url: '/ajustes', payload: { nombre: 'Ana' } });
  // Los festivos llegan de Google, no de una ruta: se guardan directamente.
  ids.festivo = 'f1e57e0de0a0a000';
  await reemplazarFestivos(entorno.db, ana.usuarioId, [
    { id: ids.festivo, nombre: 'Festivo de Ana', detalle: null, tipo: 'festivo', fecha: hoy, fechaFin: hoy, calendario: 'Festivos de Ana' },
  ]);
  expect((await ana.peticion({ method: 'GET', url: `/festivos?desde=${hoy}&hasta=${hoy}` })).json().festivos).toHaveLength(1);
});
afterAll(async () => {
  await entorno.cerrar();
});

describe('aislamiento entre usuarios', () => {
  it('Beto no ve nada de Ana en ninguna lista', async () => {
    const listas = [
      '/notas',
      '/notas?q=Secreto',
      '/notas?etiqueta=privado',
      '/tareas?vista=todas',
      '/tareas?vista=hoy',
      '/tareas?vista=completadas',
      `/citas?desde=${sumarDias(hoy, -1)}&hasta=${sumarDias(hoy, 1)}`,
      `/festivos?desde=${sumarDias(hoy, -1)}&hasta=${sumarDias(hoy, 1)}`,
      '/habitos?archivados=si',
      '/intereses',
      '/cambios',
    ];
    for (const url of listas) {
      const cuerpo = JSON.stringify((await beto.peticion({ method: 'GET', url })).json());
      for (const [tipo, id] of Object.entries(ids)) expect(cuerpo, `${url} muestra ${tipo}`).not.toContain(id);
      expect(cuerpo, url).not.toContain('Ana');
    }
  });

  it('los resúmenes y el progreso de Beto no cuentan lo de Ana', async () => {
    expect((await beto.peticion({ method: 'GET', url: '/tareas/listas' })).json().listas).toEqual([]);
    expect((await beto.peticion({ method: 'GET', url: '/tareas/resumen' })).json()).toMatchObject({
      paraHoy: 0,
      completadasHoy: 0,
      pendientes: 0,
    });
    const progreso = (await beto.peticion({ method: 'GET', url: '/progreso' })).json();
    expect(progreso.xpTotal).toBe(0);
    expect(progreso.actividad).toEqual([]);
    expect(progreso.estadisticas).toEqual({ tareasCompletadas: 0, habitosCumplidos: 0, eventosCreados: 0, notasCreadas: 0 });
    expect((await beto.peticion({ method: 'GET', url: '/ajustes' })).json().nombre).not.toBe('Ana');

    const deAna = (await ana.peticion({ method: 'GET', url: '/progreso' })).json();
    expect(deAna.xpTotal).toBeGreaterThan(0);
  });

  it('las noticias de Beto salen de sus temas, no de los de Ana', async () => {
    const noticias = (await beto.peticion({ method: 'GET', url: '/noticias' })).json().noticias;
    expect(JSON.stringify(noticias)).not.toContain('temadeana');
    const deAna = (await ana.peticion({ method: 'GET', url: '/noticias' })).json().noticias;
    expect(JSON.stringify(deAna)).toContain('temadeana');
  });

  it('lo que Beto quita de su feed no se le quita a Ana (ni al revés)', async () => {
    const deAna = (await ana.peticion({ method: 'GET', url: '/noticias' })).json().noticias as { id: string }[];
    const noticia = deAna[0]!.id;
    expect((await beto.peticion({ method: 'POST', url: '/noticias/descartadas', payload: { id: noticia } })).statusCode).toBe(204);
    expect(((await ana.peticion({ method: 'GET', url: '/noticias' })).json().noticias as { id: string }[]).map((n) => n.id)).toContain(noticia);

    await ana.peticion({ method: 'POST', url: '/noticias/descartadas', payload: { id: noticia } });
    // Beto "deshace" el de Ana: solo deshace el suyo.
    await beto.peticion({ method: 'DELETE', url: `/noticias/descartadas/${noticia}` });
    expect(((await ana.peticion({ method: 'GET', url: '/noticias' })).json().noticias as { id: string }[]).map((n) => n.id)).not.toContain(noticia);
    await ana.peticion({ method: 'DELETE', url: `/noticias/descartadas/${noticia}` });
  });

  it('los idiomas y las fuentes ocultas de Beto no cambian los de Ana', async () => {
    await beto.peticion({ method: 'PATCH', url: '/ajustes', payload: { idiomasNoticias: ['fr'], fuentesOcultas: ['Medio de Beto'] } });
    expect((await ana.peticion({ method: 'GET', url: '/ajustes' })).json()).toMatchObject({ idiomasNoticias: ['es', 'en'], fuentesOcultas: [] });
    expect((await ana.peticion({ method: 'GET', url: '/noticias' })).json().idiomas).toEqual(['es', 'en']);
  });

  it('Beto no puede leer, cambiar, completar, marcar ni borrar nada de Ana aunque sepa los ids', async () => {
    const intentos = [
      { method: 'GET', url: `/notas/${ids.nota}` },
      { method: 'PATCH', url: `/notas/${ids.nota}`, payload: { texto: 'Hackeado' } },
      { method: 'DELETE', url: `/notas/${ids.nota}` },
      { method: 'PATCH', url: `/tareas/${ids.tarea}`, payload: { titulo: 'Hackeado' } },
      { method: 'POST', url: `/tareas/${ids.tarea}/completar`, payload: { completada: false } },
      { method: 'DELETE', url: `/tareas/${ids.tarea}` },
      { method: 'PATCH', url: `/citas/${ids.cita}`, payload: { titulo: 'Hackeado' } },
      { method: 'DELETE', url: `/citas/${ids.cita}` },
      { method: 'PATCH', url: `/habitos/${ids.habito}`, payload: { nombre: 'Hackeado' } },
      { method: 'POST', url: `/habitos/${ids.habito}/marcar`, payload: { hecho: false } },
      { method: 'DELETE', url: `/habitos/${ids.habito}` },
      { method: 'PATCH', url: `/intereses/${ids.interes}`, payload: { nombre: 'Hackeado' } },
      { method: 'DELETE', url: `/intereses/${ids.interes}` },
    ] as const;
    for (const intento of intentos) {
      const respuesta = await beto.peticion(intento);
      expect(respuesta.statusCode, `${intento.method} ${intento.url}`).toBe(404);
    }

    // Todo sigue igual para Ana.
    expect((await ana.peticion({ method: 'GET', url: `/notas/${ids.nota}` })).json().texto).toBe('Secreto de Ana #privado');
    const tareas = (await ana.peticion({ method: 'GET', url: '/tareas?vista=todas' })).json().tareas;
    expect(tareas.find((tarea: { id: string }) => tarea.id === ids.tarea)).toMatchObject({ titulo: 'Tarea de Ana', completada: true });
    const habitos = (await ana.peticion({ method: 'GET', url: '/habitos' })).json().habitos;
    expect(habitos[0]).toMatchObject({ nombre: 'Hábito de Ana', hechoHoy: true });
  });

  it('Beto no puede apropiarse de un id de Ana al crear', async () => {
    const respuesta = await beto.peticion({ method: 'POST', url: '/notas', payload: { id: ids.nota, texto: 'Mía' } });
    expect(respuesta.statusCode).toBe(409);
    expect((await ana.peticion({ method: 'GET', url: `/notas/${ids.nota}` })).json().texto).toBe('Secreto de Ana #privado');
  });

  it('una cuenta de Google no puede cargar los datos de ejemplo (borrarían sus datos)', async () => {
    const restablecer = await beto.peticion({ method: 'POST', url: '/demo/restablecer', payload: { confirmar: true } });
    expect(restablecer.statusCode).toBe(404);
    expect((await ana.peticion({ method: 'GET', url: '/notas' })).json().notas).toHaveLength(2);
    expect((await ana.peticion({ method: 'GET', url: `/notas/${ids.nota}` })).statusCode).toBe(200);
  });

  it('cargar los datos de ejemplo en la demo local no toca los datos de nadie más', async () => {
    const restablecer = await entorno.peticion({ method: 'POST', url: '/demo/restablecer', payload: { confirmar: true } });
    expect(restablecer.statusCode).toBe(200);
    expect((await entorno.peticion({ method: 'GET', url: '/notas' })).json().notas).toHaveLength(10);
    expect((await ana.peticion({ method: 'GET', url: '/notas' })).json().notas).toHaveLength(2);
    expect((await beto.peticion({ method: 'GET', url: '/notas' })).json().notas).toHaveLength(0);
  });

  it('Beto no puede cerrar ni olvidar los equipos de Ana, y la clave de Ana solo da la sesión de Ana', async () => {
    const enMac = await entorno.entrarConGoogle(identidad('ana@ejemplo.com', 'sub-ana@ejemplo.com'));
    const macId = (await enMac.peticion!({ method: 'GET', url: '/auth/yo' })).json().dispositivoId;
    await enMac.peticion!({ method: 'POST', url: '/auth/salir' });
    expect((await beto.peticion({ method: 'DELETE', url: `/auth/sesiones/${macId}` })).statusCode).toBe(404);
    const equiposBeto = (await beto.peticion({ method: 'GET', url: '/auth/sesiones' })).json().sesiones;
    expect(equiposBeto.map((equipo: { id: string }) => equipo.id)).not.toContain(macId);

    const vuelta = await entorno.app.inject({
      method: 'POST',
      url: '/auth/equipo',
      payload: { recordatorio: enMac.recordatorio, dispositivo: 'Mac', plataforma: 'mac' },
    });
    expect(vuelta.statusCode).toBe(200);
    expect(vuelta.json().usuario.email).toBe('ana@ejemplo.com');
  });

  it('el registro de cambios de cada uno solo tiene lo suyo', async () => {
    const cambiosAna = (await ana.peticion({ method: 'GET', url: '/cambios' })).json().cambios;
    const cambiosBeto = (await beto.peticion({ method: 'GET', url: '/cambios' })).json().cambios;
    const deAna = new Set(cambiosAna.map((cambio: { registroId: string }) => cambio.registroId));
    expect(cambiosBeto.some((cambio: { registroId: string }) => deAna.has(cambio.registroId))).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { NotaCrearSchema, NotaEditarSchema, NotasConsultaSchema } from '../src';

describe('NotaCrearSchema', () => {
  it('normaliza el texto y las etiquetas', () => {
    const nota = NotaCrearSchema.parse({
      texto: '  Regalar a Laura un curso de cerámica  ',
      etiquetas: [' Regalos ', 'regalos', 'Laura'],
    });
    expect(nota.texto).toBe('Regalar a Laura un curso de cerámica');
    expect(nota.etiquetas).toEqual(['regalos', 'laura']);
  });

  it('pone las etiquetas vacías por defecto', () => {
    expect(NotaCrearSchema.parse({ texto: 'Hola' }).etiquetas).toEqual([]);
  });

  it('rechaza un texto vacío y un id que no es UUID', () => {
    expect(NotaCrearSchema.safeParse({ texto: '   ' }).success).toBe(false);
    expect(NotaCrearSchema.safeParse({ texto: 'Hola', id: '123' }).success).toBe(false);
  });
});

describe('NotaEditarSchema', () => {
  it('exige cambiar al menos el texto o las etiquetas', () => {
    expect(NotaEditarSchema.safeParse({ version: 1 }).success).toBe(false);
    expect(NotaEditarSchema.safeParse({ etiquetas: [] }).success).toBe(true);
  });
});

describe('NotasConsultaSchema', () => {
  it('convierte el límite que llega como texto en la URL', () => {
    expect(NotasConsultaSchema.parse({ limite: '10' }).limite).toBe(10);
    expect(NotasConsultaSchema.parse({}).limite).toBe(50);
  });
});

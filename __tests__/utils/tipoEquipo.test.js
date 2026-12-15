import { describe, it, expect } from 'vitest';
import {
  componentesDe, preventivoDe, cuerpoComponentes, cuerpoPreventivo, problemaComponentes, problemaPreventivo,
  periodicidadDeRepuesto, repuestosConVida, componenteVacio, preventivoVacio,
} from '../../utils/tipoEquipo.js';

const TIPO = {
  id: 3, nombre: 'Bomba estándar',
  componentes: [{ id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1' }, { id: 2, codigo: null, descripcion: 'Empaque', cantidad: null }],
  preventivo: [
    { id: 5, actividad: 'Cambio de rodamientos', periodicidad: 'Cada 5000 horas', materiales: null, repuestoId: 12, repuestoNombre: '6313-C3' },
    { id: 6, actividad: 'Engrase', periodicidad: 'Quincenal', materiales: 'Grasa', repuestoId: null, repuestoNombre: null },
  ],
};

describe('utils/tipoEquipo', () => {
  it('lee los componentes y el preventivo como texto; la fila con repuesto no repite la periodicidad escrita', () => {
    expect(componentesDe(TIPO)[1]).toEqual({ id: 2, codigo: '', descripcion: 'Empaque', cantidad: '' });
    const p = preventivoDe(TIPO);
    expect(p[0]).toMatchObject({ repuestoId: '12', periodicidad: '', periodicidadRepuesto: 'Cada 5000 horas', repuestoNombre: '6313-C3' });
    expect(p[1]).toMatchObject({ repuestoId: '', periodicidad: 'Quincenal', materiales: 'Grasa' });
    expect(componentesDe(null)).toEqual([]);
  });

  it('envía sin filas vacías, con la periodicidad escrita solo si no toma la de un repuesto', () => {
    expect(cuerpoComponentes([...componentesDe(TIPO), componenteVacio()])).toEqual([
      { id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1' },
      { id: 2, codigo: null, descripcion: 'Empaque', cantidad: null },
    ]);
    const filas = preventivoDe(TIPO);
    filas[0].periodicidad = 'escrita por error';
    expect(cuerpoPreventivo([...filas, preventivoVacio()])).toEqual([
      { id: 5, actividad: 'Cambio de rodamientos', periodicidad: null, materiales: null, repuestoId: 12 },
      { id: 6, actividad: 'Engrase', periodicidad: 'Quincenal', materiales: 'Grasa', repuestoId: null },
    ]);
  });

  it('avisa lo que el servidor rechazaría', () => {
    expect(problemaComponentes([{ ...componenteVacio(), codigo: 'X' }])).toBe('Falta la descripción en 1 componente');
    expect(problemaComponentes([componenteVacio()])).toBeNull();
    expect(problemaPreventivo([{ ...preventivoVacio(), materiales: 'Grasa' }, { ...preventivoVacio(), repuestoId: '3' }]))
      .toBe('Falta la actividad en 2 filas');
  });

  it('la periodicidad de un repuesto y los repuestos que pueden darla', () => {
    expect(periodicidadDeRepuesto({ vidaUtilHoras: 5000 })).toBe('Cada 5000 horas');
    expect(periodicidadDeRepuesto({ vidaUtilMeses: 1 })).toBe('Cada mes');
    expect(periodicidadDeRepuesto({ vidaUtilMeses: 6 })).toBe('Cada 6 meses');
    expect(repuestosConVida([
      { nombre: 'Rodamientos', repuestos: [
        { id: 12, nombre: '6313-C3', vidaUtilHoras: 5000 },
        { id: 13, nombre: 'Sin vida', vidaUtilHoras: null, vidaUtilMeses: null },
        { id: 14, nombre: 'Escrito', vidaUtilMeses: 3, provisional: true },
      ] },
      { nombre: 'Empaques', repuestos: [{ id: 20, nombre: 'Kit', vidaUtilMeses: 12 }] },
    ])).toEqual([
      { id: 20, nombre: 'Empaques › Kit', periodicidad: 'Cada 12 meses' },
      { id: 12, nombre: 'Rodamientos › 6313-C3', periodicidad: 'Cada 5000 horas' },
    ]);
  });
});

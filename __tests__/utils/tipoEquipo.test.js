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
      { id: 4, disciplina: 'ELECTROMECANICO', nombre: 'Rodamientos', repuestos: [
        { id: 12, nombre: '6313-C3', vidaUtilHoras: 5000 },
        { id: 13, nombre: 'Sin vida', vidaUtilHoras: null, vidaUtilMeses: null },
        { id: 14, nombre: 'Escrito', vidaUtilMeses: 3, provisional: true },
      ] },
      { id: 5, disciplina: 'ELECTROMECANICO', nombre: 'Empaques', repuestos: [{ id: 20, nombre: 'Kit', vidaUtilMeses: 12 }] },
    ])).toEqual([
      { id: 20, nombre: 'Empaques › Kit', periodicidad: 'Cada 12 meses', listaId: 5, disciplina: 'ELECTROMECANICO' },
      { id: 12, nombre: 'Rodamientos › 6313-C3', periodicidad: 'Cada 5000 horas', listaId: 4, disciplina: 'ELECTROMECANICO' },
    ]);
  });
});

import {
  clave, tieneReferencia, nombreSugerido, elementosConRepuestos, yaEsRepuesto, elementoSugerido, vidaSugerida,
  cuerpoRepuestoDesdeTipo,
} from '../../utils/tipoEquipo.js';

const CONJUNTOS = [
  { id: 5, nombre: 'Bomba', disciplina: 'ELECTROMECANICO', activa: true, elementos: [
    { id: 12, nombre: 'Rodamientos', repuestos: [{ nombre: '6313-C3' }, { nombre: 'Viejo', provisional: true }], listaRepuestosNombre: 'Rodamientos de bombas' },
    { id: 13, nombre: 'Sello mecánico', repuestos: [] },
    { id: 14, nombre: 'Acoplamiento', repuestos: [{ nombre: 'Núcleo de acople' }] },
  ] },
  { id: 6, nombre: 'Motor', disciplina: 'ELECTROMECANICO', activa: true, elementos: [{ id: 12, nombre: 'Rodamientos', repuestos: [] }] },
  { id: 7, nombre: 'Gabinete', disciplina: 'ELECTRICO', activa: true, elementos: [{ id: 30, nombre: 'Fusibles', repuestos: [] }] },
  { id: 8, nombre: 'Viejo', disciplina: 'ELECTROMECANICO', activa: false, elementos: [{ id: 31, nombre: 'Eje', repuestos: [] }] },
];
const ELEMENTOS = elementosConRepuestos(CONJUNTOS, ['ELECTROMECANICO']);

describe('Componente como repuesto', () => {
  it('solo elementos de conjuntos activos con repuestos, sin los provisionales', () => {
    expect(ELEMENTOS.map((e) => e.texto)).toEqual(['Bomba › Rodamientos', 'Bomba › Sello mecánico', 'Bomba › Acoplamiento', 'Motor › Rodamientos']);
    expect(ELEMENTOS[0]).toMatchObject({ valor: '5:12', conjuntoId: 5, elementoId: 12, lista: 'Rodamientos de bombas', repuestos: ['6313-C3'] });
  });

  it('se ofrece si trae referencia o es una pieza que se cambia', () => {
    expect(tieneReferencia('Retenedor')).toBe(true);
    expect(tieneReferencia('Núcleo de acople')).toBe(true);
    expect(tieneReferencia('Pernos M12')).toBe(true);
    expect(tieneReferencia('Carcasa')).toBe(false);
    expect(tieneReferencia('Placa de identificación')).toBe(false);
  });

  it('nombre propuesto: sin «Rodamiento» cuando trae referencia', () => {
    expect(nombreSugerido('Rodamiento 6313-C3')).toBe('6313-C3');
    expect(nombreSugerido('Rodamientos de 6315  C3')).toBe('6315 C3');
    expect(nombreSugerido('Rodamientos')).toBe('Rodamientos');
    expect(nombreSugerido(' Retenedor  85x110 ')).toBe('Retenedor 85x110');
  });

  it('dice dónde ya es repuesto (igual, contenido o con otra escritura)', () => {
    expect(yaEsRepuesto('Rodamiento 6313-C3', ELEMENTOS)).toBe('Bomba › Rodamientos');
    expect(yaEsRepuesto('NUCLEO DE ACOPLE', ELEMENTOS)).toBe('Bomba › Acoplamiento');
    expect(yaEsRepuesto('Retenedor', ELEMENTOS)).toBeNull();
    expect(yaEsRepuesto('', ELEMENTOS)).toBeNull();
    expect(clave('Núcleo  de-acople')).toBe('nucleodeacople');
  });

  it('propone el elemento por la pieza, primero en los conjuntos del tipo', () => {
    expect(elementoSugerido('Retenedor', ELEMENTOS)).toBe('5:13');
    expect(elementoSugerido('Rodamiento 6313', ELEMENTOS)).toBe('5:12');
    expect(elementoSugerido('Rodamiento 6313', ELEMENTOS, [6])).toBe('6:12');
    expect(elementoSugerido('Núcleo de acople', ELEMENTOS)).toBe('5:14');
    expect(elementoSugerido('Carcasa', ELEMENTOS)).toBeNull();
  });

  it('toma la vida útil del preventivo que nombra la pieza', () => {
    const prev = [
      { actividad: 'Engrase', periodicidad: 'Quincenal' },
      { actividad: 'Cambio de rodamientos', periodicidad: '', periodicidadRepuesto: 'Cada 5000 horas' },
      { actividad: 'Cambio de retenedores', periodicidad: 'Cada 6 meses' },
    ];
    expect(vidaSugerida('Rodamiento 6313-C3', prev)).toEqual({ valor: 5000, unidad: 'horas' });
    expect(vidaSugerida('Retenedor', prev)).toEqual({ valor: 6, unidad: 'meses' });
    expect(vidaSugerida('Impulsor', prev)).toBeNull();
  });

  it('el cuerpo lleva una sola vida útil y nada si falta el elemento o el nombre', () => {
    expect(cuerpoRepuestoDesdeTipo({ elemento: '5:13', nombre: ' Retenedor ', unidad: '', vida: '4000', unidadVida: 'horas' }))
      .toEqual({ conjuntoId: 5, elementoId: 13, nombre: 'Retenedor', unidad: null, vidaUtilMeses: null, vidaUtilHoras: 4000 });
    expect(cuerpoRepuestoDesdeTipo({ elemento: '5:13', nombre: 'X', vida: 12, unidadVida: 'meses' }).vidaUtilMeses).toBe(12);
    expect(cuerpoRepuestoDesdeTipo({ elemento: '5:13', nombre: 'X', vida: '', unidadVida: 'meses' }).vidaUtilMeses).toBeNull();
    expect(cuerpoRepuestoDesdeTipo({ elemento: '', nombre: 'X' })).toBeNull();
    expect(cuerpoRepuestoDesdeTipo({ elemento: '5:13', nombre: '  ' })).toBeNull();
  });
});

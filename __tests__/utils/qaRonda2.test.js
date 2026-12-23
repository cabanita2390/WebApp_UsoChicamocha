import { describe, it, expect } from 'vitest';
import { marcasSinEquipo, avisoSinEquipo } from '../../utils/visitaDetalle.js';
import { faltaParaCrearOrden } from '../../utils/ordenes.js';
import { sinConjuntosActivos, filasDisciplinas } from '../../utils/configuracion.js';
import { nivelIntervenciones } from '../../utils/cronograma.js';

describe('visitas sin equipo', () => {
  const conjuntos = [{ id: 1, nombre: 'Motores' }, { id: 2, nombre: 'Gabinete' }];
  it('no avisa si la disciplina no usa equipos o todas las marcas tienen equipo', () => {
    const e = { conjuntos, elementos: [{ conjuntoId: 1, equipoId: null }] };
    expect(avisoSinEquipo(marcasSinEquipo(e, false))).toBeNull();
    expect(avisoSinEquipo(marcasSinEquipo({ conjuntos, elementos: [{ conjuntoId: 1, equipoId: 5 }] }, true))).toBeNull();
    expect(avisoSinEquipo(marcasSinEquipo(null, true))).toBeNull();
  });
  it('si todas las marcas de conjunto carecen de equipo, el aviso general', () => {
    const e = { conjuntos, elementos: [{ conjuntoId: 1, equipoId: null }, { conjuntoId: 2, equipoId: null }] };
    expect(avisoSinEquipo(marcasSinEquipo(e, true))).toBe('Sin equipo: no está en ninguna hoja de vida');
  });
  it('si son algunas, indica los conjuntos; ignora marcas sin conjunto', () => {
    const e = { conjuntos, elementos: [{ conjuntoId: 1, equipoId: 5 }, { conjuntoId: 2, equipoId: null }, { conjuntoId: 2, equipoId: null }, { conjuntoId: null, equipoId: null }] };
    expect(avisoSinEquipo(marcasSinEquipo(e, true))).toBe('Sin equipo: no está en ninguna hoja de vida (Gabinete)');
  });
});

describe('crear orden: qué falta', () => {
  const base = { asignadoAId: '1', actividadId: '2', esOtra: false, actividadTexto: '', fechaLimite: '2026-12-30', hoy: '2026-12-21', maximo: '2027-12-21', instrucciones: 'x' };
  it('completa: nada falta', () => expect(faltaParaCrearOrden(base)).toEqual([]));
  it('lista lo que falta', () => {
    expect(faltaParaCrearOrden({ ...base, instrucciones: '  ' })).toEqual(['instrucciones']);
    expect(faltaParaCrearOrden({ ...base, asignadoAId: '', actividadId: '', instrucciones: '' })).toEqual(['operario', 'actividad', 'instrucciones']);
    expect(faltaParaCrearOrden({ ...base, esOtra: true, actividadId: 'otra', actividadTexto: ' ' })).toEqual(['actividad']);
    expect(faltaParaCrearOrden({ ...base, fechaLimite: '2020-01-01' })).toEqual(['fecha límite válida']);
    expect(faltaParaCrearOrden({ ...base, fechaLimite: '' })).toEqual(['fecha límite']);
  });
});

describe('disciplina sin conjuntos', () => {
  it('solo avisa si pide conjuntos y no tiene activos', () => {
    expect(sinConjuntosActivos({ conjuntos: 'OBLIGATORIO' }, 0)).toBe(true);
    expect(sinConjuntosActivos({ conjuntos: 'OPCIONAL' }, 0)).toBe(true);
    expect(sinConjuntosActivos({ conjuntos: 'OPCIONAL' }, 2)).toBe(false);
    expect(sinConjuntosActivos({ conjuntos: 'NO' }, 0)).toBe(false);
  });
  it('filasDisciplinas la marca', () => {
    const f = filasDisciplinas([{ codigo: 'A', conjuntos: 'OPCIONAL' }, { codigo: 'B', conjuntos: 'NO' }], [{ disciplina: 'A', activa: false }], []);
    expect(f.map((x) => x.sinConjuntos)).toEqual([true, false]);
  });
});

describe('intervenciones del panel', () => {
  it('niveles neutros sin la palabra Alto', () => {
    expect(nivelIntervenciones(null).l).toBe('—');
    expect(nivelIntervenciones(12.4)).toMatchObject({ l: 'Muchas', pct: 12 });
    expect(nivelIntervenciones(6)).toMatchObject({ l: 'Algunas' });
    expect(nivelIntervenciones(2)).toMatchObject({ l: 'Pocas' });
  });
});

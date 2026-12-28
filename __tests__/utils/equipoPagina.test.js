import { describe, it, expect } from 'vitest';
import {
  fichaDe, tipoDe, dondeDe, conjuntosElegidos, cuerpoEquipo, ubicacion, gruposPorLinea, LUGARES, proponerLinea, faltaPorLlenar, lugarTexto, lugaresPara,
} from '../../utils/equipoPagina.js';

const CONJUNTOS = [
  { id: 1, nombre: 'Motores', disciplina: 'ELECTRICO' },
  { id: 2, nombre: 'Gabinetes', disciplina: 'ELECTRICO' },
  { id: 3, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO' },
];
const EQUIPO = {
  id: 7, estacionId: 4, estacionNombre: 'Surba', conjuntoId: 1, conjuntoIds: [1, 3], nombre: 'Motor 1', serie: 'S-1',
  subsistemaId: 9, subsistemaNombre: 'Línea 1', rolPar: 'MOTOR', tipoEquipoId: 12, tieneManual: true,
  ubicacionManual: 'Oficina', anioAdquisicion: 2013, disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], activo: true,
};

describe('utils/equipoPagina', () => {
  it('fichaDe pasa todo a texto y, para uno nuevo, toma lo propuesto', () => {
    const f = fichaDe(EQUIPO);
    expect(f).toMatchObject({ estacionId: '4', conjuntoId: '1', subsistemaId: '9', rolPar: 'MOTOR', tieneManual: 'true',
      anioAdquisicion: 2013, ubicacionManual: 'Oficina', codigo: '' });
    expect(fichaDe(null, { estacionId: '4', conjuntoId: '1', nombre: 'Motor 3', subsistemaId: '9' }))
      .toMatchObject({ estacionId: '4', conjuntoId: '1', nombre: 'Motor 3', subsistemaId: '9', tieneManual: '' });
  });

  it('tipoDe y dondeDe: un conjunto por disciplina, "" donde no aparece', () => {
    expect(tipoDe(EQUIPO)).toBe('12');
    expect(tipoDe({})).toBe('');
    expect(dondeDe(EQUIPO, CONJUNTOS, ['ELECTRICO', 'ELECTROMECANICO'])).toEqual({ ELECTRICO: '1', ELECTROMECANICO: '3' });
    expect(dondeDe({ conjuntoId: 2 }, CONJUNTOS, ['ELECTRICO', 'ELECTROMECANICO'])).toEqual({ ELECTRICO: '2', ELECTROMECANICO: '' });
    expect(conjuntosElegidos({ ELECTRICO: '2', ELECTROMECANICO: '' })).toEqual([2]);
  });

  it('cuerpoEquipo arma el cuerpo completo: origen, otros conjuntos, disciplinas, tipo y lugar', () => {
    const ficha = { ...fichaDe(EQUIPO), codigo: '  ', marca: ' Siemens ' };
    const b = cuerpoEquipo({ ficha, tipo: '12', donde: { ELECTRICO: '1', ELECTROMECANICO: '3' }, conjuntos: CONJUNTOS, origenId: 1 });
    expect(b).toMatchObject({
      estacionId: 4, conjuntoId: 1, otrosConjuntoIds: [3], disciplinas: ['ELECTRICO', 'ELECTROMECANICO'],
      codigo: null, marca: 'Siemens', subsistemaId: 9, rolPar: 'MOTOR', tieneManual: true, tipoEquipoId: 12,
      anioAdquisicion: 2013, ubicacionManual: 'Oficina',
    });
  });

  it('cuerpoEquipo: si se quita el conjunto de origen, el origen pasa al que queda', () => {
    const b = cuerpoEquipo({ ficha: fichaDe(EQUIPO), tipo: '', donde: { ELECTRICO: '', ELECTROMECANICO: '3' }, conjuntos: CONJUNTOS, origenId: 1 });
    expect(b.conjuntoId).toBe(3);
    expect(b.otrosConjuntoIds).toEqual([]);
    expect(b.disciplinas).toEqual(['ELECTROMECANICO']);
    expect(b.tipoEquipoId).toBe(0); // quita el tipo
  });

  it('cuerpoEquipo conserva las disciplinas compartidas que «Dónde aparece» no pregunta', () => {
    const b = cuerpoEquipo({ ficha: fichaDe(EQUIPO), tipo: '', donde: { ELECTRICO: '1' }, conjuntos: CONJUNTOS, origenId: 1,
      disciplinasPrevias: ['ELECTRICO', 'ELECTROMECANICO'] });
    expect(b.disciplinas).toEqual(['ELECTRICO', 'ELECTROMECANICO']);
  });

  it('cuerpoEquipo: sin línea no hay lugar en el par; los vacíos se mandan como "quitar"', () => {
    const ficha = { ...fichaDe(EQUIPO), subsistemaId: '', rolPar: 'MOTOR', tieneManual: '', ubicacionManual: '  ', anioAdquisicion: '' };
    const b = cuerpoEquipo({ ficha, tipo: '', donde: { ELECTRICO: '1' }, conjuntos: CONJUNTOS, origenId: 1 });
    expect(b).toMatchObject({ subsistemaId: null, rolPar: '', tieneManual: null, ubicacionManual: '', anioAdquisicion: null });
  });

  it('ubicacion y lugarTexto', () => {
    expect(ubicacion(EQUIPO)).toBe('Surba · Línea 1 · Motor');
    expect(ubicacion({ estacionNombre: 'Surba' })).toBe('Surba');
    expect(lugarTexto('BOMBA')).toBe('Bomba');
    expect(lugarTexto(null)).toBe('—');
  });

  it('gruposPorLinea: una por línea con su par, las quitadas solo si tienen equipos, y al final «Sin línea»', () => {
    const lineas = [
      { id: 2, nombre: 'Línea 2', orden: 2, activo: true },
      { id: 1, nombre: 'Línea 1', orden: 1, activo: true },
      { id: 3, nombre: 'Línea 3', orden: 3, activo: false },
    ];
    const equipos = [
      { id: 10, nombre: 'Bomba 1', subsistemaId: 1, rolPar: 'BOMBA', activo: true },
      { id: 11, nombre: 'Motor 1', subsistemaId: 1, rolPar: 'MOTOR', activo: true },
      { id: 12, nombre: 'Tablero', subsistemaId: null, activo: true },
    ];
    const g = gruposPorLinea(equipos, lineas);
    expect(g.map((x) => x.titulo)).toEqual(['Línea 1', 'Línea 2', 'Sin línea']);
    expect(g[0].par).toBe('Motor 1 + Bomba 1');
    expect(g[1].equipos).toEqual([]);
    expect(g[2].equipos.map((e) => e.nombre)).toEqual(['Tablero']);
    expect(g[0].parCompleto).toBe(true);
    expect(g[0].valvulas).toEqual([]);
    expect(gruposPorLinea([], [])).toEqual([{ key: 'sin', linea: null, titulo: 'Sin línea', par: '', valvulas: [], parCompleto: false, equipos: [] }]);
  });

  it('proponerLinea toma el primer número libre', () => {
    expect(proponerLinea([])).toBe('Línea 1');
    expect(proponerLinea([{ nombre: 'Línea 1', activo: true }, { nombre: 'Subsistema 3', activo: true }])).toBe('Línea 2');
    expect(proponerLinea([{ nombre: 'Línea 1', activo: false }])).toBe('Línea 1');
  });

  it('faltaPorLlenar cuenta solo los activos', () => {
    expect(faltaPorLlenar([
      { activo: true, tipoEquipoId: null, serie: '' },
      { activo: true, tipoEquipoId: 3, serie: 'X' },
      { activo: false, tipoEquipoId: null, serie: '' },
    ])).toBe('1 equipo sin tipo · 1 sin serie');
    expect(faltaPorLlenar([{ activo: true, tipoEquipoId: 1, serie: 'A' }])).toBe('');
  });

  it('la válvula: una línea con motor, bomba y varias válvulas; no cuenta para el par', () => {
    expect(LUGARES.map((l) => l.value)).toEqual(['', 'MOTOR', 'BOMBA', 'VALVULA']);
    expect(lugarTexto('VALVULA')).toBe('Válvula');
    const lineas = [{ id: 1, nombre: 'Línea 1', orden: 1, activo: true }];
    const [g] = gruposPorLinea([
      { id: 11, nombre: 'Motor 1', subsistemaId: 1, rolPar: 'MOTOR', activo: true },
      { id: 12, nombre: 'Válvula de pie', subsistemaId: 1, rolPar: 'VALVULA', activo: true },
      { id: 13, nombre: 'Válvula de control', subsistemaId: 1, rolPar: 'VALVULA', activo: true },
      { id: 14, nombre: 'Válvula vieja', subsistemaId: 1, rolPar: 'VALVULA', activo: false },
    ], lineas);
    expect(g.valvulas).toEqual(['Válvula de control', 'Válvula de pie']);
    expect(g.par).toBe('Motor 1');
    expect(g.parCompleto).toBe(false);
    // Con solo válvulas no hay par.
    const [h] = gruposPorLinea([{ id: 12, nombre: 'Válvula de pie', subsistemaId: 1, rolPar: 'VALVULA', activo: true }], lineas);
    expect(h.par).toBe('');
    expect(h.parCompleto).toBe(false);
    // El cuerpo la manda como lugar en la línea y sin línea la quita.
    const ficha = { ...fichaDe(null, { estacionId: '4', conjuntoId: '1', nombre: 'V1', subsistemaId: '1' }), rolPar: 'VALVULA' };
    expect(cuerpoEquipo({ ficha, tipo: '', donde: { ELECTRICO: '1' }, conjuntos: [{ id: 1, disciplina: 'ELECTRICO' }], origenId: 1 }).rolPar).toBe('VALVULA');
  });
});

describe('lugaresPara', () => {
  it('en un conjunto por par no ofrece «Válvula» (2026-12-23)', () => {
    expect(lugaresPara(true).map((l) => l.value)).toEqual(['', 'MOTOR', 'BOMBA']);
    expect(lugaresPara(false).map((l) => l.value)).toEqual(['', 'MOTOR', 'BOMBA', 'VALVULA']);
  });
  it('si ya era válvula la deja a la vista para que se vea y se cambie', () => {
    expect(lugaresPara(true, 'VALVULA').map((l) => l.value)).toContain('VALVULA');
  });
});

import { tiposParaLugar, tipoNoCuadra, loQueDejaDePreguntarse } from '../../utils/equipoPagina.js';

describe('tipo según el lugar del equipo (prueba del tipo al límite 2026-12-23)', () => {
  const tipos = [
    { id: 1, nombre: 'Bomba H', rol: 'BOMBA', activo: true },
    { id: 2, nombre: 'Motor W', rol: 'MOTOR', activo: true },
    { id: 3, nombre: 'Genérico', rol: null, activo: true },
    { id: 4, nombre: 'Viejo', rol: null, activo: false },
  ];
  it('a un motor solo le ofrece tipos de motor o sin rol; sin lugar, todos los activos', () => {
    expect(tiposParaLugar(tipos, 'MOTOR', '').map((t) => t.id)).toEqual([2, 3]);
    expect(tiposParaLugar(tipos, '', '').map((t) => t.id)).toEqual([1, 2, 3]);
    expect(tiposParaLugar(tipos, 'MOTOR', '1').map((t) => t.id)).toEqual([1, 2, 3]);
  });
  it('dice cuando el tipo que tiene no cuadra', () => {
    expect(tipoNoCuadra(tipos[0], 'MOTOR')).toContain('«Bomba H» es un tipo de bomba y este equipo es motor');
    expect(tipoNoCuadra(tipos[2], 'MOTOR')).toBeNull();
  });
  it('lo que deja de preguntarse al cambiar de tipo, por disciplina', () => {
    const antes = { componentes: [
      { descripcion: 'Rodamientos', disciplinas: ['ELECTROMECANICO'] },
      { descripcion: 'Ventilador', disciplinas: ['ELECTROMECANICO', 'ELECTRICO'] },
      { descripcion: 'Placa', disciplinas: [] },
    ] };
    const nuevo = { componentes: [{ descripcion: 'rodamientos', disciplinas: ['ELECTROMECANICO'] }] };
    const discs = [{ codigo: 'ELECTRICO', nombre: 'Eléctrico' }, { codigo: 'ELECTROMECANICO', nombre: 'Electromecánico' }];
    expect(loQueDejaDePreguntarse(antes, nuevo, discs)).toEqual([
      { codigo: 'ELECTRICO', nombre: 'Eléctrico', componentes: ['Ventilador'] },
      { codigo: 'ELECTROMECANICO', nombre: 'Electromecánico', componentes: ['Ventilador'] },
    ]);
    expect(loQueDejaDePreguntarse(null, nuevo, discs)).toEqual([]);
  });
  it('ponerle tipo a un equipo que no tenía también quita lo del conjunto que el tipo no trae', () => {
    const discs = [{ codigo: 'ELECTRICO', nombre: 'Eléctrico' }, { codigo: 'ELECTROMECANICO', nombre: 'Electromecánico' }];
    const nuevo = { componentes: [{ descripcion: 'Rodamientos', disciplinas: ['ELECTRICO'] }] };
    const motores = { id: 6, disciplina: 'ELECTRICO', elementos: [
      { nombre: 'rodamientos' }, { nombre: 'Borneras' }, { nombre: 'Alineación láser', pasoPropio: true }] };
    expect(loQueDejaDePreguntarse(null, nuevo, discs, [motores])).toEqual([
      { codigo: 'ELECTRICO', nombre: 'Eléctrico', componentes: ['Borneras'] },
    ]);
    // Al quitarle el tipo vuelve lo del conjunto: no deja de preguntarse nada que el conjunto tenga.
    expect(loQueDejaDePreguntarse(nuevo, null, discs, [motores])).toEqual([]);
    // Un tipo sin nada en esa disciplina no cambia lo que se pregunta en ella.
    expect(loQueDejaDePreguntarse(null, { componentes: [{ descripcion: 'Sello', disciplinas: ['ELECTROMECANICO'] }] }, discs, [motores])).toEqual([]);
  });
  it('en una línea, a un motor no se le cuenta lo de la bomba y lo de los dos se conserva', () => {
    const discs = [{ codigo: 'ELECTROMECANICO', nombre: 'Electromecánico' }];
    const par = { id: 11, disciplina: 'ELECTROMECANICO', esPar: true, elementos: [
      { nombre: 'Motor eléctrico', destino: 'MOTOR' }, { nombre: 'Sello mecánico', destino: 'BOMBA' }, { nombre: 'Empaque', destino: 'AMBOS' }] };
    const nuevo = { componentes: [{ descripcion: 'Eje', disciplinas: ['ELECTROMECANICO'] }] };
    expect(loQueDejaDePreguntarse(null, nuevo, discs, [par], 'MOTOR')).toEqual([
      { codigo: 'ELECTROMECANICO', nombre: 'Electromecánico', componentes: ['Motor eléctrico'] },
    ]);
  });
});

import { aQuienSePregunta, equiposPorFuente, piezasDelEquipo } from '../../utils/equipoPagina.js';

describe('lo del conjunto y lo del tipo, en un solo listado (28/12)', () => {
  const delTipo = [{ nombre: 'Rodamientos del motor', tipoEquipoId: 9 }];

  it('a quién se le pregunta un elemento propio, con la regla del servidor (propioValePara)', () => {
    expect(aQuienSePregunta({ nombre: 'Borneras' }, { delTipo })).toBe('sinTipo');
    expect(aQuienSePregunta({ nombre: 'Alineación', pasoPropio: true }, { delTipo })).toBe('todos');
    expect(aQuienSePregunta({ nombre: 'Acoplamiento', piezaUnica: true, destino: 'AMBOS' }, { esPar: true, delTipo })).toBe('todos');
    expect(aQuienSePregunta({ nombre: 'Guardas', destino: 'AMBOS' }, { esPar: true, delTipo })).toBe('todos');
    expect(aQuienSePregunta({ nombre: 'Rodamientos', destino: 'AMBOS' }, { esPar: true, delTipo })).toBe('algunos');
    expect(aQuienSePregunta({ nombre: 'Sello', destino: 'BOMBA' }, { esPar: true, delTipo })).toBe('sinTipo');
  });

  it('cuenta los equipos activos; un tipo que no trae nada aquí cuenta como sin tipo', () => {
    const e = (tipoEquipoId, activo = true) => ({ tipoEquipoId, activo });
    expect(equiposPorFuente([e(9), e(9), e(8), e(null), e(9, false)], delTipo)).toEqual({ porTipo: { 9: 2 }, conTipo: 2, sinTipo: 2 });
  });

  it('«Rodamientos» de los dos no se repite si el tipo trae «Rodamientos del motor»', () => {
    const tipo = { componentes: [{ id: 1, descripcion: 'Rodamientos del motor', disciplinas: ['ELECTROMECANICO'] }] };
    const conjunto = { id: 3, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', esPar: true,
      elementos: [{ id: 5, nombre: 'Rodamientos', destino: 'AMBOS' }, { id: 6, nombre: 'Guardas', destino: 'AMBOS' }] };
    expect(piezasDelEquipo(tipo, [{ codigo: 'ELECTROMECANICO', nombre: 'Electromecánico' }], [conjunto], 'MOTOR').map((x) => x.nombre))
      .toEqual(['Rodamientos del motor', 'Guardas']);
  });
});

describe('Piezas solo de un equipo (V78)', () => {
  const D = [{ codigo: 'ELECTRICO', nombre: 'Eléctrico' }, { codigo: 'ELECTROMECANICO', nombre: 'Electromecánico' }];
  const tipo = { componentes: [{ id: 1, descripcion: 'Rodamientos', disciplinas: ['ELECTRICO'] }, { id: 2, descripcion: 'Variador', disciplinas: ['ELECTRICO'] }] };
  const conjunto = { id: 6, nombre: 'Motores', disciplina: 'ELECTRICO', elementos: [{ id: 50, nombre: 'Borneras' }] };
  const propia = { id: 9, descripcion: 'variador', disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], saleEnF18: false };

  it('van al final, solo donde lo revisan, y no se repite la del tipo con el mismo nombre', () => {
    const r = piezasDelEquipo(tipo, D, [conjunto], null, [propia]);
    expect(r.map((x) => x.key)).toEqual(['t1', 'p9']);
    expect(r[1]).toMatchObject({ propia, componenteId: null, donde: ['Eléctrico'] });
  });

  it('no cambian de dónde sale lo demás: sin tipo sigue lo del conjunto', () => {
    expect(piezasDelEquipo(null, D, [conjunto], null, [propia]).map((x) => x.nombre)).toEqual(['Borneras', 'variador']);
  });
});

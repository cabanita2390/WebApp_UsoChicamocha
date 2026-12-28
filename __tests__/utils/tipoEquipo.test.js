import { describe, it, expect } from 'vitest';
import {
  componentesDe, preventivoDe, cuerpoComponentes, cuerpoPreventivo, problemaComponentes, problemaPreventivo,
  periodicidadDeRepuesto, repuestosConVida, componenteVacio, preventivoVacio, seCambia, conDisciplina, cuantasMedidas,
  textoUsadoEn, repuestosDeComponentes, esChoqueDeTipo, hayPar, problemaPasarATipo, cuerpoPasarATipo, elementosPorTipo, rolDe, ROLES, fuentesDeRepuestos, conReferenciasDe,
} from '../../utils/tipoEquipo.js';

const CODIGOS = ['ELECTRICO', 'ELECTROMECANICO'];
const TIPO = {
  id: 3, nombre: 'Bomba estándar', rol: 'BOMBA', version: 2,
  componentes: [
    { id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1', disciplinas: ['ELECTROMECANICO'], pideDetalle: true, pasoPropio: false,
      vidaUtilMeses: null, vidaUtilHoras: 20000, seCambia: true,
      repuestos: [{ id: 12, nombre: '6313-C3', unidad: 'unidad', vidaUtilHoras: 5000, vidaUtilMeses: null, provisional: false }],
      medidas: [
        { id: 7, disciplina: 'ELECTROMECANICO', nombre: 'Temperatura', tipo: 'NUMERO', unidad: '°C', minimo: 0, maximo: 90, entero: false, opciones: [], grupo: null },
        { id: 8, disciplina: 'ELECTRICO', nombre: 'Estado', tipo: 'OPCION', unidad: null, minimo: null, maximo: null, entero: false, opciones: ['Bien', 'Mal'], grupo: 'Antes' },
      ] },
    { id: 2, codigo: null, descripcion: 'Empaque', cantidad: null, disciplinas: [], repuestos: [], medidas: [] },
  ],
  preventivo: [
    { id: 5, actividad: 'Cambio de rodamientos', periodicidad: 'Cada 5000 horas', materiales: null, repuestoId: 12, repuestoNombre: '6313-C3' },
    { id: 6, actividad: 'Engrase', periodicidad: 'Quincenal', materiales: 'Grasa', repuestoId: null, repuestoNombre: null },
  ],
};

describe('utils/tipoEquipo', () => {
  it('lee los componentes con sus disciplinas, vida útil, repuestos y medidas por disciplina', () => {
    const [imp, emp] = componentesDe(TIPO, CODIGOS);
    expect(imp).toMatchObject({
      id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1', disciplinas: ['ELECTROMECANICO'], pideDetalle: true, pasoPropio: false, vida: 'h20000',
    });
    expect(imp.repuestos).toEqual([{ id: 12, nombre: '6313-C3', unidad: 'unidad', vida: 'h5000', provisional: false }]);
    expect(imp.medidasPor.ELECTROMECANICO.medidas.map((m) => m.nombre)).toEqual(['Temperatura']);
    expect(imp.medidasPor.ELECTRICO.medidas.map((m) => m.nombre)).toEqual(['Estado']);
    expect(emp).toMatchObject({ id: 2, codigo: '', cantidad: '', disciplinas: [], vida: '', repuestos: [] });
    // Una casilla sin medidas igual trae su lista, para poder editarla.
    expect(emp.medidasPor).toEqual({ ELECTRICO: { medidas: [] }, ELECTROMECANICO: { medidas: [] } });
    expect(componentesDe(null)).toEqual([]);
  });

  it('lee el preventivo como texto; la fila con repuesto no repite la periodicidad escrita', () => {
    const p = preventivoDe(TIPO);
    expect(p[0]).toMatchObject({ repuestoId: '12', periodicidad: '', periodicidadRepuesto: 'Cada 5000 horas', repuestoNombre: '6313-C3' });
    expect(p[1]).toMatchObject({ repuestoId: '', periodicidad: 'Quincenal', materiales: 'Grasa' });
  });

  it('arma el payload: disciplinas, vida útil (meses u horas, nunca las dos), repuestos y medidas de las disciplinas marcadas', () => {
    const filas = componentesDe(TIPO, CODIGOS);
    const [imp] = cuerpoComponentes([...filas, componenteVacio(CODIGOS)]);
    expect(cuerpoComponentes([...filas, componenteVacio(CODIGOS)])).toHaveLength(2);
    expect(imp).toEqual({
      id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1', disciplinas: ['ELECTROMECANICO'], pideDetalle: true, pasoPropio: false, saleEnF18: true,
      vidaUtilMeses: null, vidaUtilHoras: 20000,
      repuestos: [{ id: 12, nombre: '6313-C3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: 5000 }],
      // Solo la medida de la disciplina marcada, con su disciplina y sin id.
      medidas: [{ disciplina: 'ELECTROMECANICO', nombre: 'Temperatura', tipo: 'NUMERO', grupo: null, unidad: '°C', minimo: 0, maximo: 90, entero: false }],
    });
  });

  it('«Sale en el F18»: se lee y se envía; sin ninguna casilla vuelve a salir (si no, no se vería en ningún lado)', () => {
    const [m] = componentesDe({ componentes: [{ id: 9, descripcion: 'Válvulas mariposa', disciplinas: ['ELECTROMECANICO'], saleEnF18: false }] }, CODIGOS);
    expect(m.saleEnF18).toBe(false);
    expect(cuerpoComponentes([m])[0].saleEnF18).toBe(false);
    expect(cuerpoComponentes([{ ...m, disciplinas: [] }])[0].saleEnF18).toBe(true);
    expect(componentesDe(TIPO, CODIGOS)[0].saleEnF18).toBe(true);
  });

  it('marcar una disciplina suma sus medidas; los repuestos sin nombre no se envían y la vida en meses se envía en meses', () => {
    const filas = componentesDe(TIPO, CODIGOS);
    filas[0].disciplinas = conDisciplina(filas[0].disciplinas, 'ELECTRICO', true);
    filas[0].vida = 'm24';
    filas[0].repuestos.push({ id: null, nombre: '  ', unidad: 'unidad', vida: '' });
    const [imp] = cuerpoComponentes(filas);
    expect(imp.disciplinas).toEqual(['ELECTROMECANICO', 'ELECTRICO']);
    expect(imp).toMatchObject({ vidaUtilMeses: 24, vidaUtilHoras: null });
    expect(imp.repuestos).toHaveLength(1);
    expect(imp.medidas.map((m) => `${m.disciplina}:${m.nombre}`)).toEqual(['ELECTROMECANICO:Temperatura', 'ELECTRICO:Estado']);
    expect(imp.medidas[1]).toMatchObject({ tipo: 'OPCION', opciones: ['Bien', 'Mal'], grupo: 'Antes' });
    expect(conDisciplina(['A', 'B'], 'A', false)).toEqual(['B']);
    expect(conDisciplina(['A'], 'A', true)).toEqual(['A']);
  });

  it('«se cambia» es tener repuestos o vida útil; cuenta las medidas de las disciplinas marcadas', () => {
    const [imp, emp] = componentesDe(TIPO, CODIGOS);
    expect(seCambia(imp)).toBe(true);
    expect(seCambia(emp)).toBe(false);
    expect(seCambia({ ...emp, vida: 'm6' })).toBe(true);
    expect(seCambia({ ...emp, repuestos: [{ nombre: '  ' }] })).toBe(false);
    expect(cuantasMedidas(imp)).toBe(1);
  });

  it('el preventivo se envía sin filas vacías y con la periodicidad escrita solo si no toma la de un repuesto', () => {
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
    const conMedidaMala = { ...componenteVacio(CODIGOS), descripcion: 'Motor', disciplinas: ['ELECTRICO'] };
    conMedidaMala.medidasPor.ELECTRICO.medidas = [{ nombre: 'Estado', tipo: 'OPCION', opciones: 'Solo una' }];
    expect(problemaComponentes([conMedidaMala])).toBe('Revisa las medidas de «Motor»');
    // Una medida de una disciplina sin marcar no se envía, así que no estorba.
    expect(problemaComponentes([{ ...conMedidaMala, disciplinas: [] }])).toBeNull();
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
    // Los repuestos de los componentes ya guardados también pueden dar la periodicidad del preventivo.
    expect(repuestosDeComponentes(componentesDe(TIPO, CODIGOS))).toEqual([
      { id: 12, nombre: 'Impulsor › 6313-C3', periodicidad: 'Cada 5000 horas', listaId: null, disciplina: null },
    ]);
  });

  it('rol, dónde se usa y el choque de versión', () => {
    expect(ROLES.map((r) => r.label)).toEqual(['Sin rol', 'Motor', 'Bomba', 'Válvula']);
    expect(rolDe(TIPO)).toBe('BOMBA');
    expect(rolDe({ rol: null })).toBe('');
    expect(textoUsadoEn([
      { conjuntoNombre: 'Motores', disciplina: 'ELECTRICO' }, { conjuntoNombre: 'Motor', disciplina: 'ELECTROMECANICO' },
    ], (d) => ({ ELECTRICO: 'Eléctrico', ELECTROMECANICO: 'Electromecánico' })[d])).toBe('Motores (Eléctrico), Motor (Electromecánico)');
    expect(esChoqueDeTipo({ status: 409, message: 'Otra persona guardó «Bomba» mientras lo editabas.' })).toBe(true);
    expect(esChoqueDeTipo({ status: 409, message: 'Ya existe un tipo con ese nombre' })).toBe(false);
  });

  describe('Pasar a tipo', () => {
    const CONJUNTOS = [{ id: 7, esPar: false }, { id: 21, esPar: true }];
    it('pide conjunto, nombre y, si alguno es por par, motor o bomba', () => {
      expect(hayPar(CONJUNTOS, ['21'])).toBe(true);
      expect(hayPar(CONJUNTOS, ['7'])).toBe(false);
      expect(problemaPasarATipo({ conjuntoIds: [], nombre: 'x', rol: '' }, CONJUNTOS)).toBe('Elige al menos un conjunto');
      expect(problemaPasarATipo({ conjuntoIds: ['7'], nombre: ' ', rol: '' }, CONJUNTOS)).toBe('Falta el nombre del tipo');
      expect(problemaPasarATipo({ conjuntoIds: ['7', '21'], nombre: 'Motor', rol: '' }, CONJUNTOS)).toBe('Di si es del motor o de la bomba');
      expect(problemaPasarATipo({ conjuntoIds: ['7', '21'], nombre: 'Motor', rol: 'MOTOR' }, CONJUNTOS)).toBeNull();
      expect(problemaPasarATipo({ conjuntoIds: ['7'], nombre: 'Motor', rol: '' }, CONJUNTOS)).toBeNull();
    });
    it('el cuerpo deja que el servidor decida los elementos y los equipos', () => {
      expect(cuerpoPasarATipo({ conjuntoIds: ['7', '21'], nombre: ' Motor WEG ', rol: 'MOTOR', porDefecto: true }, true)).toEqual({
        conjuntoIds: [7, 21], nombre: 'Motor WEG', rol: 'MOTOR', elementoIds: null, equipoIds: null, porDefecto: true, simular: true,
      });
    });
  });

  it('agrupa por tipo los elementos que vienen de tipos', () => {
    expect(elementosPorTipo([
      { id: 1, nombre: 'Propio', tipoEquipoId: null }, { id: 2, nombre: 'A', tipoEquipoId: 9 }, { id: 3, nombre: 'B', tipoEquipoId: 9 }, { id: 4, nombre: 'C', tipoEquipoId: 11 },
    ], [{ id: 9, nombre: 'Motor WEG' }]).map((g) => [g.nombre, g.elementos.map((e) => e.nombre)]))
      .toEqual([['Motor WEG', ['A', 'B']], ['Tipo 11', ['C']]]);
  });
});

import { cuerpoComponentes as cuerpoComponentesPaso } from '../../utils/tipoEquipo.js';

describe('componente con paso propio (2026-12-23)', () => {
  it('no guarda «pide detalle»', () => {
    const c = { id: 1, descripcion: 'Alineación', disciplinas: ['ELECTROMECANICO'], pideDetalle: true, pasoPropio: true, repuestos: [], medidasPor: {} };
    expect(cuerpoComponentesPaso([c])[0].pideDetalle).toBe(false);
    expect(cuerpoComponentesPaso([{ ...c, pasoPropio: false }])[0].pideDetalle).toBe(true);
  });
});

import { gruposPeriodicidad, avisoQuitarDisciplina } from '../../utils/tipoEquipo.js';

describe('periodicidad agrupada (prueba del tipo al límite 2026-12-23)', () => {
  const propios = [{ id: 1, nombre: 'Rodamientos › 6316' }];
  const compartidos = [
    { id: 2, nombre: 'Rodamientos › 6313', disciplina: 'ELECTRICO' },
    { id: 3, nombre: 'Rodamientos › 6313', disciplina: 'ELECTROMECANICO' },
  ];
  const nombre = (d) => ({ ELECTRICO: 'Eléctrico', ELECTROMECANICO: 'Electromecánico' }[d]);
  it('primero los del tipo, luego cada disciplina en su grupo', () => {
    expect(gruposPeriodicidad(propios, compartidos, nombre).map((g) => g.titulo))
      .toEqual(['De este tipo', 'Listas compartidas · Eléctrico', 'Listas compartidas · Electromecánico']);
  });
  it('el repuesto que ya tiene la fila y no está en ninguna no se pierde', () => {
    const g = gruposPeriodicidad([], [], nombre, { id: 9, nombre: 'Viejo' });
    expect(g).toEqual([{ titulo: 'El que tiene ahora', opciones: [{ id: 9, nombre: 'Viejo' }] }]);
    expect(gruposPeriodicidad(propios, [], nombre, { id: 1, nombre: 'x' })).toHaveLength(1);
  });
});

describe('quitar una disciplina con medidas', () => {
  it('avisa con sus nombres', () => {
    const c = { descripcion: 'Rodamientos', medidasPor: { ELECTRICO: { medidas: [{ nombre: 'Temperatura' }, { nombre: '' }] } } };
    expect(avisoQuitarDisciplina(c, 'ELECTRICO', 'Eléctrico')).toContain('su medida «Temperatura» en Eléctrico');
    expect(avisoQuitarDisciplina(c, 'ELECTROMECANICO', 'Electromecánico')).toBeNull();
  });
});

describe('copiar referencias de otro componente (reunión del 28/12)', () => {
  const rep = (nombre, extra = {}) => ({ id: 9, nombre, unidad: 'unidad', vida: 'h5000', provisional: false, ...extra });
  const comps = [{ uid: 'a', descripcion: 'Rodamiento libre', repuestos: [] }, { uid: 'b', descripcion: 'Rodamiento carga', repuestos: [rep('6313-C3'), rep('Dudoso', { provisional: true })] }];

  it('ofrece los de este tipo, los de otros tipos y las listas, sin vacíos ni «Por revisar»', () => {
    const f = fuentesDeRepuestos('a', comps, [TIPO], [{ id: 4, nombre: 'Rodamientos', repuestos: [{ id: 1, nombre: '6316', vidaUtilHoras: 5000 }] }]);
    expect(f.map((x) => [x.grupo, x.label])).toEqual([
      ['De este tipo', 'Rodamiento carga (1)'], ['Bomba estándar', 'Impulsor (1)'], ['Listas compartidas', 'Rodamientos (1)']]);
    expect(fuentesDeRepuestos('b', comps)).toEqual([]);
  });

  it('copia como referencias propias (sin id) y no repite las que ya están', () => {
    const r = conReferenciasDe([rep('6313-c3', { id: 1 })], { repuestos: [rep('6313-C3'), rep('6316')] });
    expect(r.map((x) => [x.id, x.nombre, x.vida])).toEqual([[1, '6313-c3', 'h5000'], [null, '6316', 'h5000']]);
  });
});

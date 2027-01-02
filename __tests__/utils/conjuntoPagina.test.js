import { describe, it, expect } from 'vitest';
import {
  enSingular, rutaConjunto, estacionesConVarios, gruposPorEstacion, proponerNombre, sigueElPatron, cuerpoPartes, partesDe, gruposUsados, resumenElemento,
  esChoqueDeVersion, buscarEquipos, seriesRepetidas, conjuntosConElemento, estadoFicha, faltaEnFicha, medidaDe, problemaMedida, hashSinParametro,
} from '../../utils/conjuntoPagina.js';

const eq = (id, nombre, estacionId = 1, extra = {}) => ({
  id, nombre, estacionId, estacionNombre: estacionId === 1 ? 'Ayalas' : 'Cuche', conjuntoId: 40, activo: true, ...extra,
});
const MOTORES = { id: 40, nombre: 'Motores', disciplina: 'ELECTRICO', variosEquipos: true };

describe('página de un conjunto: lógica', () => {
  it('la dirección lleva la sección y el equipo a abrir', () => {
    expect(rutaConjunto(40)).toBe('/subestaciones/configuracion/conjunto/40');
    expect(rutaConjunto(40, { seccion: 'equipos' })).toBe('/subestaciones/configuracion/conjunto/40?seccion=equipos');
    expect(rutaConjunto('nuevo', { disciplina: 'ELECTRICO' })).toBe('/subestaciones/configuracion/conjunto/nuevo?disciplina=ELECTRICO');
  });

  it('cuenta las estaciones con más de un equipo activo (las dadas de baja no cuentan)', () => {
    const lista = [eq(1, 'Motor 1'), eq(2, 'Motor 2'), eq(3, 'Motor 3'), eq(4, 'Motor 1', 2), eq(5, 'Motor 2', 2, { activo: false })];
    expect(estacionesConVarios(lista)).toEqual([{ estacion: 'Ayalas', cantidad: 3 }]);
  });

  it('agrupa por estación; con «todas», también las que aún no tienen', () => {
    const grupos = gruposPorEstacion([eq(2, 'Motor 2'), eq(1, 'Motor 10'), eq(3, 'Motor 1')], [
      { id: 1, nombre: 'Ayalas', activa: true }, { id: 2, nombre: 'Cuche', activa: true }, { id: 3, nombre: 'Vieja', activa: false },
    ], { conTodas: true });
    expect(grupos.map((g) => g.estacionNombre)).toEqual(['Ayalas', 'Cuche']);
    expect(grupos[0].equipos.map((e) => e.nombre)).toEqual(['Motor 1', 'Motor 2', 'Motor 10']);
    expect(grupos[1].equipos).toEqual([]);
  });

  it('propone el siguiente nombre con el patrón de la estación', () => {
    expect(proponerNombre([eq(1, 'Motor eléctrico 1'), eq(2, 'Motor eléctrico 6')], MOTORES)).toBe('Motor eléctrico 7');
    // Estación vacía: toma el patrón de las demás y empieza en 1.
    expect(proponerNombre([], MOTORES, [eq(9, 'Motor eléctrico 4', 2)])).toBe('Motor eléctrico 1');
    expect(proponerNombre([], MOTORES, [])).toBe('Motor 1');
    // Uno por estación: el nombre del conjunto.
    expect(proponerNombre([], { nombre: 'Transformador', variosEquipos: false })).toBe('Transformador');
  });

  it('avisa si el nombre no sigue el patrón de los demás', () => {
    const ayalas = [eq(1, 'Motor eléctrico 1'), eq(2, 'Motor eléctrico 2')];
    expect(sigueElPatron('motor eléctrico 7', ayalas)).toBe(true);
    expect(sigueElPatron('M7', ayalas)).toBe(false);
    expect(sigueElPatron('Motor eléctrico', ayalas)).toBe(false);
    expect(sigueElPatron('Lo que sea', [])).toBe(true);
  });

  it('las partes se envían sin repuestos vacíos; sin hoja de vida no se mandan repuestos', () => {
    const partes = [{ elementoId: 31, nombre: 'Borneras', pideDetalle: false, repuestos: [
      { id: 70, nombre: ' Terminal ', unidad: 'unidad', vida: 'm6' }, { id: null, nombre: '', unidad: 'unidad', vida: '' }] }];
    expect(cuerpoPartes(partes, true)).toEqual([{ elementoId: 31, nombre: 'Borneras', pideDetalle: false, pasoPropio: false,
      vidaUtilMeses: null, vidaUtilHoras: null, listaRepuestosId: 0, repuestos: [
      { id: 70, nombre: 'Terminal', unidad: 'unidad', vidaUtilMeses: 6, vidaUtilHoras: null }], medidas: [] }]);
    expect(cuerpoPartes(partes, false)).toEqual([{ elementoId: 31, nombre: 'Borneras', pideDetalle: false, pasoPropio: false, medidas: [] }]);
  });

  it('la vida útil del elemento («Se cambió completo») se lee del servidor y se envía con los repuestos', () => {
    const conjunto = { elementos: [
      { id: 31, nombre: 'Borneras', vidaUtilMeses: 6, vidaUtilHoras: null, repuestos: [] },
      { id: 32, nombre: 'Cableado', vidaUtilMeses: null, vidaUtilHoras: 2000 },
      { id: 33, nombre: 'Fusibles', vidaUtilMeses: null, vidaUtilHoras: null }] };
    const partes = partesDe(conjunto);
    expect(partes.map((p) => p.vida)).toEqual(['m6', 'h2000', '']);
    expect(cuerpoPartes(partes, true).map((e) => [e.vidaUtilMeses, e.vidaUtilHoras])).toEqual([[6, null], [null, 2000], [null, null]]);
    expect(cuerpoPartes(partes, false)[0]).not.toHaveProperty('vidaUtilMeses');
  });

  it('reconoce el aviso de versión del servidor y no lo confunde con otros 409', () => {
    expect(esChoqueDeVersion({ status: 409, message: 'Otra persona guardó cambios en «Motores»…' })).toBe(true);
    expect(esChoqueDeVersion({ status: 409, message: 'No se puede desmarcar «Hay varios por estación»…' })).toBe(false);
    expect(esChoqueDeVersion({ status: 500, message: 'Otra persona guardó cambios' })).toBe(false);
  });

  it('el buscador encuentra equipos por nombre o serie, sin tildes, y marca series repetidas', () => {
    const lista = [eq(1, 'Motor eléctrico 4', 1, { serie: '711512' }), eq(2, 'Motor eléctrico 5', 1, { serie: '711512' }), eq(3, 'Bomba 1', 1, { conjuntoId: 99 })];
    const hallados = buscarEquipos(lista, [MOTORES], '7115');
    expect(hallados.map((e) => e.nombre)).toEqual(['Motor eléctrico 4', 'Motor eléctrico 5']);
    expect(hallados[0].conjuntoNombre).toBe('Motores');
    expect(buscarEquipos(lista, [MOTORES], 'electrico 5').map((e) => e.id)).toEqual([2]);
    expect(buscarEquipos(lista, [MOTORES], '7')).toEqual([]); // una letra no busca
    expect(seriesRepetidas(hallados)).toEqual(['711512']);
  });

  it('la ficha técnica es completa, parcial o no existe', () => {
    expect(estadoFicha({})).toBe('Sin ficha');
    expect(estadoFicha({ marca: 'Siemens' })).toBe('Parcial');
    expect(estadoFicha({ marca: 'S', modelo: 'M', potencia: 'P', serie: '1', anioAdquisicion: 2013 })).toBe('Completa');
    expect(faltaEnFicha({ marca: 'Siemens', potencia: '200 HP', serie: '' })).toEqual(['modelo', 'serie', 'año']);
    // Muchos datos pero sin modelo ni año: no es «Completa» (no puede decir «Completa · Falta modelo, año»).
    expect(estadoFicha({ marca: 'Siemens', potencia: '200 HP', serie: '711504', tieneManual: true, cargoResponsable: 'Administrador de Unidad' })).toBe('Parcial');
    expect(faltaEnFicha({ marca: 'S', modelo: 'M', potencia: 'P', serie: '1', anioAdquisicion: 2013 })).toEqual([]);
  });
});

describe('Electromecánico (V59): medidas y equipos compartidos', () => {
  const ALINEACION = {
    id: 51, nombre: 'Alineación láser', pideDetalle: false, repuestos: [], medidas: [
      { id: 1, nombre: 'Desalineación horizontal inicial', tipo: 'NUMERO', unidad: 'mm', minimo: -10, maximo: 10, entero: false, opciones: [] },
      { id: 2, nombre: 'Resultado', tipo: 'OPCION', opciones: ['Dentro de tolerancia', 'Fuera de tolerancia'] },
    ],
  };

  it('las medidas van y vuelven: números como texto al editar y solo los campos de su tipo al guardar', () => {
    const partes = partesDe({ elementos: [ALINEACION] });
    expect(partes[0].medidas[1].opciones).toBe('Dentro de tolerancia\nFuera de tolerancia');
    partes[0].medidas[0].minimo = '-12,5';
    partes[0].medidas.push(medidaDe()); // fila recién abierta, sin nombre: no se envía
    expect(cuerpoPartes(partes, false)[0].medidas).toEqual([
      { id: 1, nombre: 'Desalineación horizontal inicial', tipo: 'NUMERO', grupo: null, unidad: 'mm', minimo: -12.5, maximo: 10, entero: false },
      { id: 2, nombre: 'Resultado', tipo: 'OPCION', grupo: null, opciones: ['Dentro de tolerancia', 'Fuera de tolerancia'] },
    ]);
  });

  it('V61: de quién es (solo en un par), su propio paso, la lista compartida y «¿Antes o después?»', () => {
    const partes = partesDe({ elementos: [
      { id: 31, nombre: 'Rodamientos', destino: 'BOMBA', pasoPropio: false, listaRepuestosId: 4, repuestos: [],
        medidas: [{ id: 9, nombre: 'Longitud', tipo: 'NUMERO', unidad: 'cm', grupo: 'Antes de alinear' }] },
      { id: 32, nombre: 'Alineación', pasoPropio: true, repuestos: [{ id: 5, nombre: 'Laina', unidad: 'unidad' }] },
    ] });
    expect(partes[0]).toMatchObject({ destino: 'BOMBA', usaLista: true, listaRepuestosId: '4' });
    expect(partes[0].medidas[0].grupo).toBe('Antes de alinear');
    expect(partes[1]).toMatchObject({ destino: '', pasoPropio: true, usaLista: false, listaRepuestosId: '' });

    const par = cuerpoPartes(partes, true, { esPar: true });
    expect(par[0]).toMatchObject({ destino: 'BOMBA', pasoPropio: false, listaRepuestosId: 4 });
    expect(par[0].medidas[0].grupo).toBe('Antes de alinear');
    expect(par[1]).toMatchObject({ destino: '', pasoPropio: true, listaRepuestosId: 0 });
    // Fuera de un par no se toca el destino.
    expect(cuerpoPartes(partes, true)[0]).not.toHaveProperty('destino');
    // Elegir «Piezas propias» deja de usar la lista aunque recuerde cuál era.
    expect(cuerpoPartes([{ ...partes[0], usaLista: false }], true)[0].listaRepuestosId).toBe(0);
    expect(gruposUsados([...partes, { medidas: [{ grupo: ' Después de alinear ' }, { grupo: 'Antes de alinear' }] }]))
      .toEqual(['Antes de alinear', 'Después de alinear']);
  });

  it('el resumen en una frase dice lo que hará el operario', () => {
    const listas = [{ id: 4, nombre: 'Rodamientos' }];
    const e = { nombre: 'Rodamientos', destino: 'BOMBA', pasoPropio: false, usaLista: true, listaRepuestosId: '4', pideDetalle: false,
      repuestos: [], medidas: [{ nombre: 'Longitud', tipo: 'NUMERO', unidad: 'cm' }, { nombre: 'Anillos', tipo: 'SI_NO', unidad: '' }] };
    expect(resumenElemento(e, { esPar: true, conRepuestos: true, listas }))
      .toBe('Es de la bomba. El operario lo marca, anota Longitud (cm) y Anillos y si cambió piezas elige de Rodamientos.');
    expect(resumenElemento({ nombre: 'Muro', medidas: [], pideDetalle: true }))
      .toBe('El operario lo marca y escribe cómo está.');
    expect(resumenElemento({ nombre: 'Alineación', pasoPropio: true, medidas: [] })).toBe('El operario lo marca en su propio paso.');
  });

  it('avisa lo que el servidor rechazaría', () => {
    expect(problemaMedida({ ...medidaDe(), nombre: 'Resultado', tipo: 'OPCION', opciones: 'Solo una' })).toMatch(/al menos dos/);
    expect(problemaMedida({ ...medidaDe(), nombre: 'Longitud', minimo: '10', maximo: '1' })).toMatch(/mayor que el máximo/);
    expect(problemaMedida({ ...medidaDe(), nombre: 'Longitud', minimo: 'diez' })).toMatch(/números/);
    expect(problemaMedida({ ...medidaDe(), nombre: 'Pata coja', tipo: 'SI_NO' })).toBeNull();
  });

});

import { esHashDeConjunto, rutaDeHash } from '../../utils/conjuntoPagina.js';

describe('esHashDeConjunto / rutaDeHash', () => {
    it('reconoce la página de un conjunto, con o sin query', () => {
        expect(esHashDeConjunto('#/subestaciones/configuracion/conjunto/12')).toBe(true);
        expect(esHashDeConjunto('#/subestaciones/configuracion/conjunto/nuevo?seccion=equipos')).toBe(true);
    });
    it('cualquier otra ruta es salir', () => {
        expect(esHashDeConjunto('#/subestaciones/configuracion')).toBe(false);
        expect(esHashDeConjunto('#/dashboard')).toBe(false);
        expect(esHashDeConjunto('')).toBe(false);
        expect(esHashDeConjunto(undefined)).toBe(false);
    });
    it('quita el # para push', () => {
        expect(rutaDeHash('#/dashboard')).toBe('/dashboard');
        expect(rutaDeHash('/dashboard')).toBe('/dashboard');
    });
});

import { textoVidaUtil, textoVidaUtilDeValor, resumenVidaUtil } from '../../utils/conjuntoPagina.js';

describe('vida útil de «Se cambió completo»', () => {
  it('formatea meses y horas', () => {
    expect(textoVidaUtil({ vidaUtilMeses: 6 })).toBe('cada 6 meses');
    expect(textoVidaUtil({ vidaUtilMeses: 1 })).toBe('cada 1 mes');
    expect(textoVidaUtil({ vidaUtilHoras: 2000 })).toBe('cada 2.000 h');
    expect(textoVidaUtil({ vidaUtilHoras: 500 })).toBe('cada 500 h');
    expect(textoVidaUtil({ vidaUtilHoras: 1250000 })).toBe('cada 1.250.000 h');
  });
  it('sin vida útil devuelve null', () => {
    expect(textoVidaUtil({})).toBeNull();
    expect(textoVidaUtil()).toBeNull();
    expect(textoVidaUtil({ vidaUtilMeses: null, vidaUtilHoras: 0 })).toBeNull();
  });
  it('desde el valor del editor', () => {
    expect(textoVidaUtilDeValor('m6')).toBe('cada 6 meses');
    expect(textoVidaUtilDeValor('h2000')).toBe('cada 2.000 h');
    expect(textoVidaUtilDeValor('')).toBeNull();
  });
  it('resume los elementos de un conjunto', () => {
    const r = resumenVidaUtil([
      { nombre: 'Borneras', vidaUtilMeses: 6 },
      { nombre: 'Rodamientos', vidaUtilHoras: 2000 },
      { nombre: 'Cableado' },
    ]);
    expect(r).toMatchObject({ total: 3, con: 2, texto: '2 de 3 elementos con vida útil' });
    expect(r.detalle).toBe('Borneras: cada 6 meses · Rodamientos: cada 2.000 h');
  });
  it('singular, ninguno y vacío', () => {
    expect(resumenVidaUtil([{ nombre: 'A', vidaUtilMeses: 1 }]).texto).toBe('1 de 1 elemento con vida útil');
    expect(resumenVidaUtil([{ nombre: 'A' }]).texto).toBe('Sin vida útil definida');
    expect(resumenVidaUtil(undefined)).toMatchObject({ total: 0, con: 0, texto: 'Sin vida útil definida', detalle: '' });
  });
});

describe('enSingular', () => {
  it('pasa a singular la primera palabra del conjunto', () => {
    expect(enSingular('Motores')).toBe('Motor');
    expect(enSingular('Gabinetes de potencia')).toBe('Gabinete de potencia');
    expect(enSingular('Bombas')).toBe('Bomba');
    expect(enSingular('Luces')).toBe('Luz');
    expect(enSingular('Interruptores')).toBe('Interruptor');
    expect(enSingular('Válvulas de cheque')).toBe('Válvula de cheque');
    expect(enSingular('Estaciones')).toBe('Estación');
  });
  it('deja igual lo que no parece plural', () => {
    expect(enSingular('Transformador')).toBe('Transformador');
    expect(enSingular('Gas')).toBe('Gas');
    expect(enSingular('')).toBe('');
  });
});

describe('conjuntosConElemento', () => {
  const todos = [
    { id: 1, nombre: 'Motores', elementos: [{ id: 31 }, { id: 32 }] },
    { id: 2, nombre: 'Motor-Bomba', elementos: [{ id: 31 }] },
    { id: 3, nombre: 'Gabinetes', elementos: [{ id: 40 }] },
  ];
  it('los otros conjuntos con el mismo elemento, sin contar el que se edita', () => {
    expect(conjuntosConElemento(31, todos, 1)).toEqual(['Motor-Bomba']);
    expect(conjuntosConElemento(31, todos, '2')).toEqual(['Motores']);
    expect(conjuntosConElemento(40, todos, 3)).toEqual([]);
  });
  it('un elemento nuevo no está en ninguno', () => {
    expect(conjuntosConElemento(null, todos, 1)).toEqual([]);
  });
});

describe('hashSinParametro', () => {
  it('quita «creado» y deja lo demás', () => {
    expect(hashSinParametro('#/subestaciones/configuracion/conjunto/5?creado=1', 'creado')).toBe('#/subestaciones/configuracion/conjunto/5');
    expect(hashSinParametro('#/x/5?creado=1&seccion=partes', 'creado')).toBe('#/x/5?seccion=partes');
    expect(hashSinParametro('#/x/5', 'creado')).toBe('#/x/5');
  });
});

import { sinElementosConfirmados, resumenEquiposConjunto, textoEquiposConjunto } from '../../utils/conjuntoPagina.js';

describe('sinElementosConfirmados', () => {
  it('avisa con 0 elementos o solo «por revisar», no si está inactivo', () => {
    expect(sinElementosConfirmados({ activa: true, elementos: [] })).toBe(true);
    expect(sinElementosConfirmados({ activa: true })).toBe(true);
    expect(sinElementosConfirmados({ activa: true, elementos: [{ provisional: true }] })).toBe(true);
    expect(sinElementosConfirmados({ activa: true, elementos: [{ provisional: true }, { provisional: false }] })).toBe(false);
    expect(sinElementosConfirmados({ activa: false, elementos: [] })).toBe(false);
  });
});

describe('equipos de un conjunto uno por estación', () => {
  const e = (id, estacionId, extra = {}) => ({ id, estacionId, conjuntoId: 7, activo: true, origen: 'ADMIN', ...extra });
  it('cuenta origen y conjuntoIds, solo activos, y detalla la primera visita real', () => {
    const r = resumenEquiposConjunto([
      e(1, 1), e(2, 2, { origen: 'PRIMERA_VISITA' }), e(3, 3, { conjuntoId: 9, conjuntoIds: [9, 7] }), e(4, 4, { activo: false }), e(5, 5, { conjuntoId: 9 }),
    ], 7);
    expect(r).toEqual({ total: 3, estaciones: 3, primeraVisita: 1 });
    expect(textoEquiposConjunto(r)).toBe('3 equipos en 3 estaciones · 1 con la primera visita');
  });
  it('texto fiel sin primera visita y en singular', () => {
    expect(textoEquiposConjunto({ total: 2, estaciones: 2, primeraVisita: 0 })).toBe('2 equipos en 2 estaciones');
    expect(textoEquiposConjunto({ total: 1, estaciones: 1, primeraVisita: 0 })).toBe('1 equipo en 1 estación');
  });
});

import { cuerpoPartes as cuerpoPartesPaso, resumenElemento as resumenPaso } from '../../utils/conjuntoPagina.js';

describe('elemento con paso propio (2026-12-23)', () => {
  const alineacion = { elementoId: 7, nombre: 'Alineación', pideDetalle: true, pasoPropio: true, usaLista: false,
    repuestos: [{ id: 1, nombre: 'Lainas', unidad: 'und', vida: null }], medidas: [] };
  it('no guarda «pide detalle»: el celular no lo pregunta en su propio paso', () => {
    expect(cuerpoPartesPaso([alineacion], true)[0].pideDetalle).toBe(false);
    expect(cuerpoPartesPaso([{ ...alineacion, pasoPropio: false }], true)[0].pideDetalle).toBe(true);
  });
  it('conserva las piezas que ya tenía (no se borra nada)', () => {
    expect(cuerpoPartesPaso([alineacion], true)[0].repuestos).toHaveLength(1);
  });
  it('el resumen no promete detalle ni piezas', () => {
    expect(resumenPaso(alineacion, { conRepuestos: true })).toBe('El operario lo marca en su propio paso.');
  });
});

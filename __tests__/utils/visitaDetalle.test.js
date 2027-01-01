import { describe, it, expect } from 'vitest';
import { tarjetasDeVisita, columnasDeVisita, resumenRevisados } from '../../utils/visitaDetalle.js';

// Visita de solo la bomba en una línea motor-bomba (Electromecánico): lo de la bomba trabajado, lo del motor
// solo revisado, un repuesto en el sello y las horas en el motor.
const soloBomba = {
  conjuntos: [{ id: 60, nombre: 'Grupo motor-bomba' }],
  elementos: [
    { id: 1, nombre: 'Sello mecánico', conjuntoId: 60, equipoId: 11, equipoNombre: 'Bomba 1', estado: 'MALO', conHallazgo: true,
      hallazgoDetalle: 'Fuga por el eje', critico: true, intervenido: true },
    { id: 2, nombre: 'Cordón', conjuntoId: 60, equipoId: 11, equipoNombre: 'Bomba 1', estado: 'BUENO', intervenido: true,
      medidas: [{ nombre: 'Goteo', valor: '12', unidad: 'gotas/min' }] },
    { id: 3, nombre: 'Impulsor', conjuntoId: 60, equipoId: 11, equipoNombre: 'Bomba 1', estado: 'REGULAR', intervenido: false },
    { id: 4, nombre: 'Rodamientos del motor', conjuntoId: 60, equipoId: 10, equipoNombre: 'Motor eléctrico 1', estado: 'BUENO', intervenido: false },
    { id: 5, nombre: 'Ventilador', conjuntoId: 60, equipoId: 10, equipoNombre: 'Motor eléctrico 1', estado: 'BUENO', intervenido: false },
  ],
  repuestos: [
    { id: 90, equipoId: 11, equipoNombre: 'Bomba 1', conjuntoId: 60, conjuntoNombre: 'Grupo motor-bomba', elementoId: 1,
      elementoNombre: 'Sello mecánico', repuestoNombre: 'Sello 1,5"', cantidad: 1, unidad: 'unidad', proximoCambioFecha: '2027-06-21' },
  ],
  lecturasHoras: [{ equipoId: 10, equipoNombre: 'Motor eléctrico 1', horas: 12340, sospechosa: false }],
};

describe('tarjetasDeVisita', () => {
  it('la alineación del par sale una sola vez, en el grupo del motor y la bomba juntos; en otra línea, aparte', () => {
    const alineacion = (equipoId, equipoNombre, subsistemaId, valor) => ({ id: 9, nombre: 'Alineación láser', conjuntoId: 60, equipoId,
      equipoNombre, subsistemaId, esPar: true, intervenido: true, medidas: [{ nombre: 'Pata coja', valor }] });
    const t = tarjetasDeVisita({
      conjuntos: [{ id: 60, nombre: 'Conjunto Motor-Bomba' }],
      elementos: [
        { id: 1, nombre: 'Eje', conjuntoId: 60, equipoId: 10, equipoNombre: 'Motor 1', subsistemaId: 1, esPar: true, intervenido: true },
        alineacion(10, 'Motor 1', 1, 'No'), alineacion(11, 'Bomba 1', 1, 'No'),
        alineacion(12, 'Motor 2', 2, 'No'), alineacion(13, 'Bomba 2', 2, 'No'),
      ],
    });
    expect(t.map((x) => [x.titulo, x.trabajados.map((f) => f.nombre)])).toEqual([
      ['Motor 1', ['Eje']],
      ['Motor 1 y Bomba 1', ['Alineación láser']],
      ['Motor 2 y Bomba 2', ['Alineación láser']],
    ]);
  });

  it('la misma temperatura en dos motores que no son un par no se junta', () => {
    const m = (equipoId) => ({ id: 3, nombre: 'Temperatura', conjuntoId: 5, equipoId, equipoNombre: `Motor ${equipoId}`, intervenido: true,
      medidas: [{ nombre: 'Temperatura', valor: '60' }] });
    expect(tarjetasDeVisita({ conjuntos: [{ id: 5, nombre: 'Motores' }], elementos: [m(1), m(2)] }).map((x) => x.titulo)).toEqual(['Motor 1', 'Motor 2']);
  });

  it('reúne por equipo lo marcado, el repuesto en la fila de su elemento y las horas en el encabezado', () => {
    const [bomba, motor] = tarjetasDeVisita(soloBomba);
    expect(bomba.titulo).toBe('Bomba 1');
    expect(bomba.subtitulo).toBe('Grupo motor-bomba');
    expect(bomba.trabajados.map((f) => f.nombre)).toEqual(['Sello mecánico', 'Cordón']);
    expect(bomba.revisados.map((f) => f.nombre)).toEqual(['Impulsor']);
    const sello = bomba.trabajados[0];
    expect(sello).toMatchObject({ problema: true, que: 'Fuga por el eje', critico: true, estado: { label: 'Malo', clase: 'bad' } });
    expect(sello.repuestos).toEqual([{ clave: 90, texto: 'Sello 1,5" · 1 unidad', proximo: 'Próximo cambio: 21/06/2027', porRevisar: false }]);
    expect(bomba.trabajados[1].medidas).toBe('Goteo 12 gotas/min');
    expect(bomba.horas).toBeNull();

    expect(motor.titulo).toBe('Motor eléctrico 1');
    expect(motor.trabajados).toEqual([]);
    expect(motor.revisados).toHaveLength(2);
    expect(motor.soloCalificado).toBe(true);
    expect(motor.horas).toEqual({ texto: (12340).toLocaleString('es-CO') + ' h', sospechosa: false });
  });

  it('Eléctrico: sin equipo, el grupo es el conjunto; un conjunto sin nada marcado queda vacío y «Otro» va en su grupo', () => {
    const t = tarjetasDeVisita({
      conjuntos: [{ id: 7, nombre: 'Transformador' }, { id: 9, nombre: 'Postes' }],
      elementos: [
        { id: 5, nombre: 'Estado físico', conjuntoId: 7, detalle: 'Con óxido' },
        { id: 6, nombre: 'Viejo sin conjunto' },
      ],
      conjuntoOtro: 'Celda de medida', elementoOtro: 'Pararrayos',
    });
    expect(t.map((x) => x.titulo)).toEqual(['Transformador', 'Postes', 'Otro: Celda de medida', 'Sin conjunto']);
    expect(t[0].trabajados[0]).toMatchObject({ nombre: 'Estado físico', detalle: 'Con óxido', revisado: false });
    expect(t[1].vacia).toBe(true);
    expect(t[3].trabajados.map((f) => f.nombre)).toEqual(['Viejo sin conjunto', 'Otro: Pararrayos']);
  });

  it('un repuesto de un elemento que no se marcó tiene su propia fila; las horas de un equipo sin marcas, su propia tarjeta', () => {
    const t = tarjetasDeVisita({
      conjuntos: [{ id: 6, nombre: 'Motores' }],
      elementos: [],
      repuestos: [{ id: 1, equipoId: 3, equipoNombre: 'Motor 3', conjuntoId: 6, conjuntoNombre: 'Motores', elementoId: 8,
        elementoNombre: 'Rodamientos', elementoCompleto: true, cantidad: 2, unidad: 'unidad', proximoCambioHoras: 20000, porRevisar: true }],
      lecturasHoras: [{ equipoId: 4, equipoNombre: 'Motor 4', horas: 10, sospechosa: true }],
    });
    expect(t.map((x) => x.titulo)).toEqual(['Motores', 'Motor 3', 'Motor 4']);
    expect(t[1].trabajados[0].repuestos[0]).toMatchObject({ texto: 'Cambio total · 2 unidades', porRevisar: true });
    expect(t[1].trabajados[0].repuestos[0].proximo).toContain('a las');
    expect(t[2]).toMatchObject({ soloHoras: true, horas: { sospechosa: true } });
  });

  it('Civil (nada marcado) no tiene tarjetas', () => {
    expect(tarjetasDeVisita({ conjuntos: [], elementos: [] })).toEqual([]);
    expect(tarjetasDeVisita(null)).toEqual([]);
  });
});

describe('columnasDeVisita', () => {
  it('solo las columnas que algún elemento llena', () => {
    expect(columnasDeVisita(tarjetasDeVisita(soloBomba))).toEqual({ estado: true, problema: true, medidas: true, repuesto: true });
    expect(columnasDeVisita(tarjetasDeVisita({ conjuntos: [{ id: 1, nombre: 'Tablero' }], elementos: [{ id: 2, nombre: 'Breaker', conjuntoId: 1 }] })))
      .toEqual({ estado: false, problema: false, medidas: false, repuesto: false });
  });
});

describe('resumenRevisados', () => {
  it('cuenta los solo revisados por estado', () => {
    const [bomba, motor] = tarjetasDeVisita(soloBomba);
    expect(resumenRevisados(bomba.revisados)).toBe('1 solo revisado · 1 Regular');
    expect(resumenRevisados(motor.revisados)).toBe('2 solo revisados · 2 Bueno');
  });
});

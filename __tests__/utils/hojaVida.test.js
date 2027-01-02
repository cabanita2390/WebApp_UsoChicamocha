import { describe, it, expect } from 'vitest';
import { ESTADO_EQUIPO, ORDEN_ESTADOS, estadoEquipo, necesitaAtencion, filasResumenHojaVida, totalesResumenHojaVida, medidasTexto, estadoElemento, parDe, horasDe, algunaFueraDeRango, opcionesVidaUtil, valorDeVidaPersonalizada, vidaPersonalizadaDeValor, VIDA_OTRO } from '../../utils/hojaVida.js';

const c = (extra = {}) => ({ equipos: 2, visitas: 1, ultimaVisita: '2026-05-01', hallazgosAbiertos: 0,
  repuestosVencidos: 0, repuestosEsteMes: 0, ...extra });

describe('resumen de hoja de vida de todas las estaciones', () => {
  it('junta las estaciones del Dashboard con sus cifras; sin equipos al final; atención primero', () => {
    const filas = filasResumenHojaVida(
      [{ estacionId: 1, estacionNombre: 'Ayalas', estacionTipo: 'BOMBEO' }, { estacionId: 2, estacionNombre: 'CLAN' },
        { estacionId: 3, estacionNombre: 'Surba' }],
      [{ estacionId: 1, estacionNombre: 'Ayalas', cifras: c(), necesitanAtencion: 0, sinVisitas: 1 },
        { estacionId: 3, estacionNombre: 'Surba', cifras: c(), necesitanAtencion: 1, sinVisitas: 0 },
        { estacionId: 9, estacionNombre: 'Dren Cuche', cifras: c(), necesitanAtencion: 0, sinVisitas: 0 }]);
    expect(filas.map((f) => f.estacionNombre)).toEqual(['Surba', 'Ayalas', 'Dren Cuche', 'CLAN']);
    expect(filas.find((f) => f.estacionId === 2).cifras).toBeNull();
  });

  it('las tarjetas suman todas las estaciones con equipos y toman la última visita', () => {
    const t = totalesResumenHojaVida([
      { cifras: c({ equipos: 12, visitas: 3, hallazgosAbiertos: 1, repuestosVencidos: 2, ultimaVisita: '2026-09-20' }), necesitanAtencion: 2, sinVisitas: 4 },
      { cifras: c({ equipos: 10, repuestosEsteMes: 1 }), necesitanAtencion: 0, sinVisitas: 9 },
      { cifras: null, necesitanAtencion: 0, sinVisitas: 0 },
    ]);
    expect(t).toEqual({ equipos: 22, estacionesConEquipos: 2, estacionesConAtencion: 1, visitas: 4,
      ultimaVisita: '2026-09-20', hallazgos: 1, vencidos: 2, esteMes: 1, sinVisitas: 13 });
  });
});

describe('medidas y estado de un elemento (V61), igual que el back', () => {
  it('sin grupo van separadas por «; »; con grupo, cada grupo con su título y en orden de aparición', () => {
    expect(medidasTexto(null)).toBe('');
    expect(medidasTexto([
      { nombre: 'Pata coja', valor: 'SI', unidad: null },
      { nombre: 'Desalineación horizontal', valor: '0.12', unidad: 'mm' },
    ])).toBe('Pata coja Sí; Desalineación horizontal 0.12 mm');
    expect(medidasTexto([
      { nombre: 'Horizontal', valor: '0.42', unidad: 'mm', grupo: 'Antes de alinear' },
      { nombre: 'Horizontal', valor: '0.03', unidad: 'mm', grupo: 'Después de alinear' },
      { nombre: 'Vertical', valor: '0.10', unidad: 'mm', grupo: 'Antes de alinear' },
      { nombre: 'Temperatura', valor: '41', unidad: '°C', grupo: null },
    ])).toBe('Antes de alinear: Horizontal 0.42 mm; Vertical 0.10 mm · Después de alinear: Horizontal 0.03 mm · Temperatura 41 °C');
  });

  it('un número fuera del rango se muestra con su aviso, como en el Excel', () => {
    const medidas = [
      { nombre: 'Desalineación horizontal', valor: '25', unidad: 'mm', fueraDeRango: true, rango: '-10 a 10 mm' },
      { nombre: 'Pata coja', valor: 'NO', unidad: null, fueraDeRango: false, rango: null },
    ];
    expect(medidasTexto(medidas)).toBe('Desalineación horizontal 25 mm (fuera de rango: -10 a 10 mm); Pata coja No');
    expect(algunaFueraDeRango(medidas)).toBe(true);
    expect(algunaFueraDeRango([medidas[1]])).toBe(false);
    expect(algunaFueraDeRango(null)).toBe(false);
  });

  it('el estado se traduce y lo desconocido no sale', () => {
    expect(estadoElemento('MALO')).toEqual({ clase: 'bad', label: 'Malo' });
    expect(estadoElemento(null)).toBeNull();
  });
});

describe('par motor-bomba (V61, D25)', () => {
  const MOTOR = { id: 1, estacionId: 5, subsistemaId: 11, rolPar: 'MOTOR', activo: true, llevaHoras: true };
  const BOMBA = { id: 2, estacionId: 5, subsistemaId: 11, rolPar: 'BOMBA', activo: true, llevaHoras: false };
  it('el par es el de la misma línea con el rol contrario y activo', () => {
    expect(parDe(BOMBA, [BOMBA, MOTOR])).toBe(MOTOR);
    expect(parDe(MOTOR, [BOMBA, MOTOR])).toBe(BOMBA);
    expect(parDe(BOMBA, [{ ...MOTOR, activo: false }])).toBeNull();
    expect(parDe(BOMBA, [{ ...MOTOR, subsistemaId: 12 }])).toBeNull();
    expect(parDe({ ...BOMBA, rolPar: null }, [MOTOR])).toBeNull();
  });
  it('la bomba usa las horas de su motor; sin par, las suyas si las lleva', () => {
    expect(horasDe(BOMBA, MOTOR)).toEqual({ equipo: MOTOR, propias: false });
    expect(horasDe(MOTOR, BOMBA)).toEqual({ equipo: MOTOR, propias: true });
    expect(horasDe(BOMBA, null)).toBeNull();
  });
});

describe('estados de un equipo y válvulas', () => {
  it('«Alineación fuera de tolerancia» es ámbar, va después de «Repuesto por cambiar» y pide atención', () => {
    expect(estadoEquipo('ALINEACION_FUERA')).toMatchObject({ clase: 'warn', label: 'Alineación fuera de tolerancia', ayuda: 'la última alineación no quedó dentro' });
    expect(ORDEN_ESTADOS).toEqual(['HALLAZGO_ABIERTO', 'REPUESTO_POR_CAMBIAR', 'ALINEACION_FUERA', 'SIN_NOVEDAD', 'SIN_VISITAS']);
    expect(ORDEN_ESTADOS.every((e) => ESTADO_EQUIPO[e])).toBe(true);
    expect(necesitaAtencion('ALINEACION_FUERA')).toBe(true);
    expect(necesitaAtencion('SIN_NOVEDAD')).toBe(false);
  });

  it('una válvula no forma par con el motor ni con la bomba', () => {
    const equipos = [
      { id: 1, estacionId: 1, subsistemaId: 5, rolPar: 'MOTOR', activo: true },
      { id: 2, estacionId: 1, subsistemaId: 5, rolPar: 'VALVULA', activo: true },
    ];
    expect(parDe(equipos[1], equipos)).toBeNull();
    expect(parDe({ id: 3, estacionId: 1, subsistemaId: 5, rolPar: 'BOMBA' }, equipos)?.id).toBe(1);
  });
});

describe('vida útil «Otro…»', () => {
  it('convierte cantidad y unidad en el valor guardable; solo enteros positivos', () => {
    expect(valorDeVidaPersonalizada('5000', 'horas')).toBe('h5000');
    expect(valorDeVidaPersonalizada(18, 'meses')).toBe('m18');
    expect(valorDeVidaPersonalizada('', 'horas')).toBeNull();
    expect(valorDeVidaPersonalizada('0', 'horas')).toBeNull();
    expect(valorDeVidaPersonalizada('2.5', 'meses')).toBeNull();
    expect(valorDeVidaPersonalizada('-3', 'meses')).toBeNull();
  });

  it('un valor que no es de la lista se ve tal cual y vuelve a cantidad y unidad', () => {
    const o = opcionesVidaUtil('h3000');
    expect(o.at(-1)).toEqual({ value: 'h3000', label: '3.000 horas' });
    expect(opcionesVidaUtil('m5').at(-1).label).toBe('5 meses');
    expect(vidaPersonalizadaDeValor('h3000')).toEqual({ cantidad: '3000', unidad: 'horas' });
    expect(vidaPersonalizadaDeValor('m5')).toEqual({ cantidad: '5', unidad: 'meses' });
    expect(vidaPersonalizadaDeValor('')).toEqual({ cantidad: '', unidad: 'horas' });
    expect(VIDA_OTRO).not.toMatch(/^[mh]\d+$/);
  });
});

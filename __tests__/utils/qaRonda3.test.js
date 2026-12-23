import { describe, it, expect } from 'vitest';
import { avisoHallazgosEnOtras, opcionesVidaUtil } from '../../utils/hojaVida.js';
import { cuerpoConfirmarRepuesto, vidaInicialDe, notaPorRevisar, FILTROS, SIN_VIDA_UTIL } from '../../utils/porRevisar.js';
import { faltaPorLlenar, resumenPorEstacion } from '../../utils/equipoPagina.js';
import { contarDistintos, totalRevisadosDistintos, resumenRevisados } from '../../utils/visitaDetalle.js';
import { nivelIntervenciones, semaforoMes } from '../../utils/cronograma.js';
import { ayudaDe } from '../../utils/glosario.js';

describe('hallazgos en otras disciplinas', () => {
  it('singular, plural y varias disciplinas', () => {
    expect(avisoHallazgosEnOtras({ Eléctrico: 1 })).toBe('Tiene 1 hallazgo abierto en Eléctrico');
    expect(avisoHallazgosEnOtras({ Eléctrico: 2 })).toBe('Tiene 2 hallazgos abiertos en Eléctrico');
    expect(avisoHallazgosEnOtras({ Eléctrico: 1, Civil: 2 })).toBe('Tiene 3 hallazgos abiertos en Eléctrico y Civil');
    expect(avisoHallazgosEnOtras({ A: 1, B: 1, C: 1 })).toBe('Tiene 3 hallazgos abiertos en A, B y C');
  });
  it('tolera vacío, ceros y backend viejo', () => {
    expect(avisoHallazgosEnOtras({})).toBe('');
    expect(avisoHallazgosEnOtras(undefined)).toBe('');
    expect(avisoHallazgosEnOtras({ Civil: 0 })).toBe('');
  });
});

describe('confirmar un repuesto por revisar', () => {
  it('manda siempre cambiarVidaUtil y a lo sumo una vida útil', () => {
    expect(cuerpoConfirmarRepuesto('6313', 'm6')).toEqual({ nombre: '6313', vidaUtilMeses: 6, vidaUtilHoras: null, cambiarVidaUtil: true });
    expect(cuerpoConfirmarRepuesto('6313', 'h2000')).toEqual({ nombre: '6313', vidaUtilMeses: null, vidaUtilHoras: 2000, cambiarVidaUtil: true });
    expect(cuerpoConfirmarRepuesto('6313', '')).toEqual({ nombre: '6313', vidaUtilMeses: null, vidaUtilHoras: null, cambiarVidaUtil: true });
  });
  it('presenta elegida la vida útil que ya tiene', () => {
    expect(vidaInicialDe({ item: { vidaUtilMeses: 12 } })).toBe('m12');
    expect(vidaInicialDe({ item: {} })).toBe('');
  });
  it('la opción vacía puede llamarse «Sin vida útil»', () => {
    expect(opcionesVidaUtil('', SIN_VIDA_UTIL)[0].label).toBe(SIN_VIDA_UTIL);
    expect(opcionesVidaUtil('')[0].label).toBe('Sin fecha');
  });
  it('la nota solo menciona «Es …» si alguna fila lo ofrece', () => {
    const con = [{ tipo: 'ref', item: { opciones: [{ id: 1, nombre: 'X' }] } }];
    const sin = [{ tipo: 'ref', item: { opciones: [] } }, { tipo: 'elem', item: {} }];
    expect(notaPorRevisar(con)).toContain('«Es …»');
    expect(notaPorRevisar(sin)).not.toContain('«Es …»');
  });
  it('la pestaña de repuestos se llama Repuestos', () => {
    expect(FILTROS.find((f) => f.id === 'ref').label).toBe('Repuestos');
  });
});

describe('estación: líneas sin equipos', () => {
  const linea = { id: 7, nombre: 'Línea 1', activo: true };
  it('avisa la línea sin motor ni bomba', () => {
    expect(faltaPorLlenar([], [linea])).toBe('Línea 1: sin motor ni bomba');
    expect(faltaPorLlenar([{ activo: true, subsistemaId: 7, rolPar: 'VALVULA', tipoEquipoId: 1, serie: 'a' }], [linea])).toBe('Línea 1: sin motor ni bomba');
  });
  it('no avisa si tiene motor y bomba, ni de líneas inactivas', () => {
    expect(faltaPorLlenar([
      { activo: true, subsistemaId: 7, rolPar: 'MOTOR', tipoEquipoId: 1, serie: 'a' },
      { activo: true, subsistemaId: 7, rolPar: 'BOMBA', tipoEquipoId: 1, serie: 'a' },
    ], [linea])).toBe('');
    expect(faltaPorLlenar([], [{ ...linea, activo: false }])).toBe('');
  });
  it('cuenta las líneas activas aunque no tengan equipos', () => {
    const r = resumenPorEstacion([], { 1: [linea, { id: 8, nombre: 'Línea 2', activo: false }] }, [{ id: 1 }]);
    expect(r[1].lineas).toBe(1);
    expect(r[1].falta).toBe('Línea 1: sin motor ni bomba');
  });
  it('sin la lista de líneas cuenta las que tienen equipos', () => {
    const eq = [{ estacionId: 2, activo: true, subsistemaId: 5, rolPar: 'MOTOR', tipoEquipoId: 1, serie: 'a' }];
    expect(resumenPorEstacion(eq, {}, [{ id: 2 }])[2]).toMatchObject({ lineas: 1, equipos: 1 });
  });
});

describe('solo revisados distintos', () => {
  const f = (elementoId, conjuntoId, estado = 'Bueno') => ({ elementoId, conjuntoId, nombre: `e${elementoId}`, estado: { label: estado } });
  it('un elemento repartido al motor y a la bomba cuenta una vez', () => {
    const motor = { revisados: [f(1, 1), f(2, 1)] };
    const bomba = { revisados: [f(1, 1), f(3, 1)] };
    expect(totalRevisadosDistintos([motor, bomba])).toBe(3);
    expect(contarDistintos([...motor.revisados, ...bomba.revisados])).toBe(3);
    expect(resumenRevisados([f(1, 1), f(1, 1), f(2, 1, 'Regular')])).toBe('2 solo revisados · 1 Bueno, 1 Regular');
  });
  it('el mismo elemento en otro conjunto o en otra línea es otro', () => {
    expect(contarDistintos([f(1, 1), f(1, 2)])).toBe(2);
    expect(contarDistintos([{ ...f(1, 1), subsistemaId: 1 }, { ...f(1, 1), subsistemaId: 2 }])).toBe(2);
  });
});

describe('cumplimiento', () => {
  it('«Va por debajo del ritmo» mientras el mes no cierra', () => {
    expect(semaforoMes(0, 3, 50).l).toBe('Va por debajo del ritmo');
    expect(semaforoMes(1, 3, 100).l).toBe('Atrasado');
  });
  it('con pocos registros no hay escala', () => {
    expect(nivelIntervenciones(50, 4)).toMatchObject({ l: 'Pocos datos', pct: null });
    expect(nivelIntervenciones(50, 10).l).toBe('Muchas');
    expect(nivelIntervenciones(50).l).toBe('Muchas');
  });
});

describe('glosario', () => {
  it('explica los términos', () => {
    for (const t of ['f18', 'conjunto', 'disciplina', 'frecuenciaBase', 'componenteCritico']) expect(ayudaDe(t).length).toBeGreaterThan(10);
    expect(ayudaDe('nada')).toBe('');
  });
});

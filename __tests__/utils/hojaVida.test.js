import { describe, it, expect } from 'vitest';
import { filasResumenHojaVida, totalesResumenHojaVida } from '../../utils/hojaVida.js';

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

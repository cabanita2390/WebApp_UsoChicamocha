import { describe, it, expect } from 'vitest';
import { masRecientePrimero } from '../utils/fecha.js';

describe('masRecientePrimero', () => {
  it('ordena por fecha y, en el mismo minuto, primero el registrado de último', () => {
    const f = '2026-12-29T12:55:00';
    const filas = [{ id: 1, fechaRegistro: f }, { id: 3, fechaRegistro: f }, { id: 9, fechaRegistro: '2026-12-01T08:00:00' }, { id: 2, fechaRegistro: f }];
    expect(filas.sort(masRecientePrimero).map((r) => r.id)).toEqual([3, 2, 1, 9]);
    expect(masRecientePrimero({ refuelingId: 8, fechaRegistro: f }, { refuelingId: 7, fechaRegistro: f })).toBeLessThan(0);
  });
});

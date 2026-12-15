import { describe, it, expect } from 'vitest';
import { ICONOS_CONJUNTO, trazoIcono } from '../../config/iconosConjunto.js';

describe('íconos de conjunto', () => {
  it('trae bomba y válvula (Electromecánico) con su propio dibujo', () => {
    const codigos = ICONOS_CONJUNTO.map((i) => i.value);
    expect(codigos).toEqual(expect.arrayContaining(['BOMBA', 'VALVULA']));
    expect(new Set(ICONOS_CONJUNTO.map((i) => i.d)).size).toBe(ICONOS_CONJUNTO.length);
    expect(trazoIcono('BOMBA')).not.toBe(trazoIcono('VALVULA'));
  });

  it('sin código o con uno desconocido dibuja el genérico', () => {
    const generico = ICONOS_CONJUNTO.find((i) => i.value === 'ENERGIA').d;
    expect(trazoIcono(null)).toBe(generico);
    expect(trazoIcono('CALAVERA')).toBe(generico);
  });
});

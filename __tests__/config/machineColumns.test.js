import { describe, it, expect } from 'vitest';
import { machineColumns } from '../../config/table-definitions/machine.js';

const perteneceA = (belongsTo) => machineColumns.find((c) => c.id === 'belongsTo').accessorFn({ belongsTo });

describe('machineColumns · Pertenece a', () => {
    it('muestra «Distrito» como lo guarda el servidor («Distrito»), no «Asociación»', () => {
        expect(perteneceA('Distrito')).toBe('Distrito');
        expect(perteneceA('distrito')).toBe('Distrito');
    });

    it('muestra «Asociación» con o sin tilde', () => {
        expect(perteneceA('Asociación')).toBe('Asociación');
        expect(perteneceA('asociacion')).toBe('Asociación');
    });
});

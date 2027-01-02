import { describe, it, expect } from 'vitest';
import { fechaDeCelda } from '../../utils/fechaDeCelda.js';
import { dashboardColumns } from '../../config/table-definitions/dashboard.js';

describe('fechaDeCelda', () => {
    it('no cambia el día por el mes: 5 de marzo sigue siendo 05/03', () => {
        expect(fechaDeCelda('05/03/2027')).toBe('05/03/2027');
        expect(fechaDeCelda('2027-03-05')).toBe('05/03/2027');
        expect(fechaDeCelda('2027-03-05T00:00:00')).toBe('05/03/2027');
    });

    it('el extintor vence por mes: «2026-12» no es 30/11/2026', () => {
        expect(fechaDeCelda('2026-12')).toBe('12/2026');
    });

    it('sin fecha', () => {
        expect(fechaDeCelda(null)).toBe('N/A');
        expect(fechaDeCelda('')).toBe('N/A');
        expect(fechaDeCelda('N/A')).toBe('N/A');
    });
});

describe('inspecciones de maquinaria · Fecha y Hora', () => {
    const valor = (id, dateStamp) => dashboardColumns.find((c) => c.id === id).accessorFn({ dateStamp });

    it('muestra la hora local que guarda el servidor, sin restarle 5 horas', () => {
        expect(valor('fecha', '2026-12-27T20:46:29')).toBe('27/12/2026');
        expect(valor('hora', '2026-12-27T20:46:29')).toBe('20:46:29');
        expect(valor('hora', '2026-12-27T00:30:00')).toBe('00:30:00');
    });
});

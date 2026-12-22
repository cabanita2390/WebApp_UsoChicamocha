import { describe, it, expect } from 'vitest';
import {
    origenEjecucion, seguimientoTexto, prioridadSugerida, fechaLimiteSugerida, actividadParecida,
} from '../../utils/ordenes.js';

describe('utils/ordenes', () => {
    it('origen: una visita de orden de trabajo no es imprevisto aunque no tenga cita', () => {
        expect(origenEjecucion({ esProgramada: true }).tipo).toBe('cronograma');
        expect(origenEjecucion({ esProgramada: false }).tipo).toBe('imprevisto');
        const ot = origenEjecucion({ esProgramada: false, orden: { id: 4, consecutivo: 'OT-EB-00004', estado: 'POR_VERIFICAR' } });
        expect(ot.tipo).toBe('orden');
        expect(ot.l).toBe('Orden OT-EB-00004');
    });

    it('seguimiento: muestra la orden mientras no esté resuelto', () => {
        expect(seguimientoTexto(null)).toBeNull();
        expect(seguimientoTexto({ estado: 'ABIERTO' })).toBe('Sin atender');
        expect(seguimientoTexto({ estado: 'EN_PROCESO', orden: { consecutivo: 'OT-EB-00003' } })).toBe('En corrección · OT-EB-00003');
        expect(seguimientoTexto({ estado: 'RESUELTO', orden: { consecutivo: 'OT-EB-00003' } })).toBe('Resuelto');
    });

    it('prioridad y plazo sugeridos: requiere intervención es alta, 7 días; lo demás media, 30', () => {
        expect(prioridadSugerida('REQUIERE_INTERVENCION')).toBe('ALTA');
        expect(prioridadSugerida('CON_HALLAZGOS')).toBe('MEDIA');
        const hoy = new Date(2026, 9, 28);
        expect(fechaLimiteSugerida('ALTA', hoy)).toBe('2026-11-04');
        expect(fechaLimiteSugerida('MEDIA', hoy)).toBe('2026-11-27');
    });
});

import { fechaLimiteInvalida, fechaDMA } from '../../utils/ordenes.js';

describe('fechaLimiteInvalida', () => {
    const hoy = '2026-12-06';
    const max = '2027-12-06';
    it('una orden vencida con la fecha sin tocar se puede guardar', () => {
        expect(fechaLimiteInvalida('2026-11-01', '2026-11-01', hoy, max)).toBe(false);
    });
    it('una fecha cambiada al pasado no vale', () => {
        expect(fechaLimiteInvalida('2026-12-05', '2026-12-20', hoy, max)).toBe(true);
    });
    it('una fecha cambiada dentro del rango vale, incluidos los extremos', () => {
        expect(fechaLimiteInvalida('2026-12-06', '2026-11-01', hoy, max)).toBe(false);
        expect(fechaLimiteInvalida('2027-12-06', '2026-11-01', hoy, max)).toBe(false);
    });
    it('una fecha pasada del máximo no vale', () => {
        expect(fechaLimiteInvalida('2027-12-07', '2026-12-20', hoy, max)).toBe(true);
    });
    it('sin fecha no vale', () => {
        expect(fechaLimiteInvalida('', '2026-12-20', hoy, max)).toBe(true);
    });
});

describe('fechaDMA', () => {
    it('formatea dd/mm/aaaa', () => {
        expect(fechaDMA('2027-03-09')).toBe('09/03/2027');
        expect(fechaDMA('')).toBe('');
    });
});

describe('actividadParecida', () => {
    const catalogo = [{ id: 1, nombre: 'Cambio de rodamientos' }, { id: 2, nombre: 'Inspección general' }];
    it('reconoce la escrita aunque cambien tildes, mayúsculas o espacios', () => {
        expect(actividadParecida('  CAMBIO  de Rodamientos ', catalogo)?.id).toBe(1);
        expect(actividadParecida('inspeccion general', catalogo)?.id).toBe(2);
    });
    it('null si es distinta o está vacía', () => {
        expect(actividadParecida('Cambio de sellos', catalogo)).toBeNull();
        expect(actividadParecida('  ', catalogo)).toBeNull();
        expect(actividadParecida('x', undefined)).toBeNull();
    });
});

import { describe, it, expect } from 'vitest';
import { SECCIONES, moduloDeRuta, ubicacion } from '../../config/navegacion.js';

describe('navegación: en qué módulo estoy', () => {
    const modulo = (ruta) => moduloDeRuta(ruta)?.item.label;

    it('cada ruta cae en su módulo; gana la dirección más específica', () => {
        expect(modulo('/')).toBe('Dashboard');
        expect(modulo('/subestaciones')).toBe('Seguimiento');
        expect(modulo('/subestaciones/configuracion/equipo/4')).toBe('Configuración');
        expect(modulo('/fuel-history/VEHICULO/2')).toBe('Combustibles');
        expect(modulo('/fuel-performance-history/VEHICULO/2')).toBe('Combustibles');
        for (const r of ['/vehicle-oil-history/ABC123', '/machine-oil-history/1/MOTOR', '/moto-oil-history/X', '/moto-oil-change']) {
            expect(modulo(r)).toBe('Consolidado');
        }
        expect(moduloDeRuta('/no-existe')).toBeNull();
    });

    it('el encabezado dice sección y módulo, sin repetir el nombre', () => {
        expect(ubicacion('/fuel')).toEqual({ camino: 'Operación', titulo: 'Combustibles' });
        expect(ubicacion('/fuel-history/VEHICULO/2')).toEqual({ camino: 'Operación › Combustibles', titulo: 'Historial De Tanqueos' });
        expect(ubicacion('/').camino).toBe('Inicio › Dashboard');
        expect(ubicacion('/no-existe').camino).toBe('');
    });

    it('no hay módulos repetidos', () => {
        const hrefs = SECCIONES.flatMap((s) => s.items.map((i) => i.href));
        expect(new Set(hrefs).size).toBe(hrefs.length);
        expect(hrefs).toHaveLength(9);
    });
});

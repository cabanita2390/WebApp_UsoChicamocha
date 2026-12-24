import { describe, it, expect, vi } from 'vitest';
import { activa } from '../../utils/teclado.js';

const tecla = (key, mismo = true) => {
    const el = {};
    return { key, target: el, currentTarget: mismo ? el : {}, preventDefault: vi.fn() };
};

describe('activa', () => {
    it('Enter activa', () => expect(activa(tecla('Enter'))).toBe(true));
    it('Espacio activa y no desplaza la página', () => {
        const ev = tecla(' ');
        expect(activa(ev)).toBe(true);
        expect(ev.preventDefault).toHaveBeenCalled();
    });
    it('otras teclas no', () => {
        const ev = tecla('a');
        expect(activa(ev)).toBe(false);
        expect(ev.preventDefault).not.toHaveBeenCalled();
    });
    it('una tecla pulsada en un campo de adentro no activa la fila', () => {
        expect(activa(tecla('Enter', false))).toBe(false);
        expect(activa(tecla(' ', false))).toBe(false);
    });
});

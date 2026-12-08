import { describe, it, expect } from 'vitest';
import { destinoTab } from '../../lib/atraparFoco.js';

describe('destinoTab', () => {
    const a = { n: 'a' }, b = { n: 'b' }, c = { n: 'c' };
    const lista = [a, b, c];
    it('Tab en el último vuelve al primero', () => expect(destinoTab(lista, c, false)).toBe(a));
    it('Shift+Tab en el primero va al último', () => expect(destinoTab(lista, a, true)).toBe(c));
    it('en el medio deja al navegador', () => {
        expect(destinoTab(lista, b, false)).toBeNull();
        expect(destinoTab(lista, b, true)).toBeNull();
    });
    it('con el foco fuera del diálogo lo trae adentro', () => {
        expect(destinoTab(lista, {}, false)).toBe(a);
        expect(destinoTab(lista, {}, true)).toBe(c);
    });
    it('sin enfocables no hay destino', () => expect(destinoTab([], a, false)).toBeNull());
});

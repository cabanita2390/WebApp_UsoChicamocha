import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import ElementosIntervenidos from '../../components/views/subestaciones/dashboard/ElementosIntervenidos.svelte';
import { disciplinas } from '../../stores/disciplinas.js';
import { disciplinaFiltro } from '../../stores/subestacionesFilters.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

const FILAS = [
  { elementoId: 1, nombre: 'Rodamientos', intervenciones: 3, estaciones: 2, disciplina: 'ELECTRICO' },
  { elementoId: 2, nombre: 'Rodamientos', intervenciones: 2, estaciones: 1, disciplina: 'ELECTROMECANICO' },
  { elementoId: 3, nombre: 'Breaker', intervenciones: 1, estaciones: 1, disciplina: 'ELECTRICO' },
];

describe('ElementosIntervenidos', () => {
  beforeEach(() => {
    disciplinas.set(DISCIPLINAS_FIXTURE);
    disciplinaFiltro.set('');
  });

  it('con todas las disciplinas, un nombre repetido dice de cuál disciplina es', () => {
    render(ElementosIntervenidos, { filas: FILAS });
    expect(screen.getByRole('button', { name: 'Rodamientos · Eléctrico' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rodamientos · Electromecánico' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Breaker' })).toBeTruthy();
  });

  it('con una disciplina elegida, solo el nombre', () => {
    disciplinaFiltro.set('ELECTRICO');
    render(ElementosIntervenidos, { filas: [FILAS[0], FILAS[2]] });
    expect(screen.getByRole('button', { name: 'Rodamientos' })).toBeTruthy();
  });
});

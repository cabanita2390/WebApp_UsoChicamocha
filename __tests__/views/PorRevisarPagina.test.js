import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const authStore = writable({ currentUser: { name: 'admin', role: 'ADMIN' } });
vi.mock('../../stores/auth.js', () => ({ auth: { subscribe: (fn) => authStore.subscribe(fn) } }));

const push = vi.fn();
const querystring = writable('');
vi.mock('svelte-spa-router', () => ({
  push: (...a) => push(...a),
  querystring: { subscribe: (fn) => querystring.subscribe(fn) },
}));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: { porRevisar: vi.fn(), marcarCriticoVisto: vi.fn(), confirmarRepuesto: vi.fn(), confirmarElemento: vi.fn(), unirRepuesto: vi.fn() },
}));

import PorRevisarPagina from '../../components/views/subestaciones/config/PorRevisarPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { configuracionTab } from '../../stores/subestacionesFilters.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';
import { filasPorRevisar, avisoPorRevisar, fechaCorta, parecidaDe, otrasOpcionesDe } from '../../utils/porRevisar.js';

const DATOS = {
  repuestos: [
    { id: 13, nombre: '6313 c3', conjuntoElementoId: 7, conjuntoId: 42, conjunto: 'Motor-Bomba', elemento: 'Rodamientos', listaId: 4, lista: 'Rodamientos', disciplina: 'ELECTROMECANICO', operario: 'Orlando', fecha: '2026-12-09',
      opciones: [{ id: 12, nombre: '6313-C3' }, { id: 15, nombre: '6205-2RS' }] },
    { id: 14, nombre: 'Tornillo', conjuntoElementoId: 8, conjuntoId: 40, conjunto: 'Motores', elemento: 'Borneras', listaId: null, lista: null, disciplina: 'ELECTRICO' },
  ],
  elementos: [{ conjuntoElementoId: 9, conjuntoId: 42, conjunto: 'Motor-Bomba', elemento: 'Sello mecánico', disciplina: 'ELECTROMECANICO', destino: 'BOMBA', operario: 'Pedro', fecha: '2026-12-11' }],
  criticos: [{ ejecucionId: 500, fecha: '2026-12-10', estacionId: 1, estacion: 'Surba', operario: 'Pedro', disciplina: 'ELECTROMECANICO', texto: 'Vibra mucho' }],
  total: 4,
};

describe('utils/porRevisar', () => {
  it('una tabla con todo, cada fila dice qué es y dónde', () => {
    disciplinas.set(DISCIPLINAS_FIXTURE);
    const f = filasPorRevisar(DATOS);
    expect(f.map((x) => [x.tipo, x.escrito, x.que])).toEqual([
      ['ref', '6313 c3', 'Referencia de la lista «Rodamientos»'],
      ['ref', 'Tornillo', 'Pieza propia del elemento'],
      ['elem', 'Sello mecánico', 'Elemento nuevo'],
      ['crit', 'Vibra mucho', 'Crítico escrito'],
    ]);
    expect(f[0].donde).toBe('Electromecánico › Motor-Bomba › Rodamientos');
    expect(f[2].va).toBe('va a la bomba');
    expect(f[3].quien).toBe('Pedro · 10/12/2026');
    // Quién lo escribió y cuándo (la primera visita que lo usó); sin visita queda vacío.
    expect(f[0].quien).toBe('Orlando · 09/12/2026');
    expect(f[1].quien).toBe('');
    expect(f[2].quien).toBe('Pedro · 11/12/2026');
    expect(filasPorRevisar(null)).toEqual([]);
    expect(avisoPorRevisar({ total: 1 })).toBe('Hay 1 cosa escrita a mano por revisar');
    expect(avisoPorRevisar({ total: 0 })).toBe('');
    expect(fechaCorta('2026-01-05T10:00:00')).toBe('05/01/2026');
  });
});

describe('utils/porRevisar · unir', () => {
  it('la parecida ignora guiones y mayúsculas; las demás opciones quedan para el selector', () => {
    const [ref, propia] = filasPorRevisar(DATOS);
    expect(parecidaDe(ref)?.id).toBe(12);
    expect(otrasOpcionesDe(ref).map((o) => o.id)).toEqual([15]);
    // Sin opciones (pieza propia, elemento) no hay nada que unir.
    expect(parecidaDe(propia)).toBeNull();
    expect(otrasOpcionesDe(propia)).toEqual([]);
  });
});

describe('Página «Por revisar»', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.clearAllMocks();
    querystring.set('');
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(DISCIPLINAS_FIXTURE);
    substationAdmin.porRevisar.mockResolvedValue(DATOS);
  });

  it('filtra por chip con sus cuentas', async () => {
    render(PorRevisarPagina);
    expect(await screen.findByRole('row', { name: '6313 c3' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Todo 4/ }).getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(screen.getByRole('button', { name: /Críticos escritos 1/ }));
    expect(screen.queryByRole('row', { name: '6313 c3' })).toBeNull();
    expect(screen.getByRole('row', { name: 'Vibra mucho' })).toBeTruthy();
  });

  it('abre con el filtro pedido en la dirección', async () => {
    querystring.set('que=elem');
    render(PorRevisarPagina);
    expect(await screen.findByRole('row', { name: 'Sello mecánico' })).toBeTruthy();
    expect(screen.queryByRole('row', { name: 'Vibra mucho' })).toBeNull();
  });

  it('un crítico se marca «Visto» y la fila dice qué pasó', async () => {
    substationAdmin.marcarCriticoVisto.mockResolvedValue({});
    render(PorRevisarPagina);
    await fireEvent.click(await screen.findByRole('button', { name: 'Visto' }));
    await waitFor(() => expect(substationAdmin.marcarCriticoVisto).toHaveBeenCalledWith(500));
    expect(await screen.findByText(/✓ Visto/)).toBeTruthy();
  });

  it('«Corregir →» lleva a la lista o al conjunto donde se corrige el nombre', async () => {
    render(PorRevisarPagina);
    await screen.findByRole('row', { name: '6313 c3' });
    const enlaces = screen.getAllByRole('button', { name: 'Corregir →' });
    await fireEvent.click(enlaces[0]);
    expect(get(configuracionTab)).toBe('rep');
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion?lista=4&disciplina=ELECTROMECANICO');
    await fireEvent.click(enlaces[1]);
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/conjunto/40?seccion=partes');
  });

  it('una referencia se confirma en la misma fila y la fila dice qué pasó', async () => {
    substationAdmin.confirmarRepuesto.mockResolvedValue({ id: 13 });
    render(PorRevisarPagina);
    const fila = await screen.findByRole('row', { name: '6313 c3' });
    await fireEvent.click(within(fila).getByRole('button', { name: 'Confirmar' }));
    // Antes de confirmar pide la vida útil (con «Sin vida útil» como opción) y la manda.
    const vida = within(fila).getByLabelText('Se cambia cada, 6313 c3');
    expect(within(fila).getByRole('option', { name: 'Sin vida útil (no avisará cuándo cambiarlo)' })).toBeTruthy();
    await fireEvent.change(vida, { target: { value: 'm6' } });
    await fireEvent.click(within(fila).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(substationAdmin.confirmarRepuesto).toHaveBeenCalledWith(13,
      { nombre: '6313 c3', vidaUtilMeses: 6, vidaUtilHoras: null, cambiarVidaUtil: true }));
    expect(await within(fila).findByText('✓ Confirmada')).toBeTruthy();
  });

  it('«Es «X»» une con la parecida, y el selector ofrece las demás', async () => {
    substationAdmin.unirRepuesto.mockResolvedValue({ id: 12, nombre: '6313-C3' });
    render(PorRevisarPagina);
    const fila = await screen.findByRole('row', { name: '6313 c3' });
    const select = within(fila).getByLabelText('Unir 6313 c3 con');
    expect([...select.options].map((o) => o.textContent)).toEqual(['Es…', 'Es «6205-2RS»']);
    await fireEvent.click(within(fila).getByRole('button', { name: 'Es «6313-C3»' }));
    await waitFor(() => expect(substationAdmin.unirRepuesto).toHaveBeenCalledWith(13, 12));
    expect(await within(fila).findByText('✓ Unida con «6313-C3»')).toBeTruthy();
  });

  it('pregunta antes de unir; si se cancela no une y el selector vuelve a «Es…»', async () => {
    window.confirm.mockReturnValue(false);
    render(PorRevisarPagina);
    const fila = await screen.findByRole('row', { name: '6313 c3' });
    const select = within(fila).getByLabelText('Unir 6313 c3 con');
    await fireEvent.change(select, { target: { value: '15' } });
    expect(window.confirm).toHaveBeenCalledWith('¿Unir «6313 c3» con «6205-2RS»? Las visitas que la usaron pasan a «6205-2RS». No se puede deshacer.');
    expect(substationAdmin.unirRepuesto).not.toHaveBeenCalled();
    expect(select.value).toBe('');
  });

  it('el selector une con otra opción', async () => {
    substationAdmin.unirRepuesto.mockResolvedValue({ id: 15 });
    render(PorRevisarPagina);
    const fila = await screen.findByRole('row', { name: '6313 c3' });
    await fireEvent.change(within(fila).getByLabelText('Unir 6313 c3 con'), { target: { value: '15' } });
    await waitFor(() => expect(substationAdmin.unirRepuesto).toHaveBeenCalledWith(13, 15));
    expect(await within(fila).findByText('✓ Unida con «6205-2RS»')).toBeTruthy();
  });

  it('un elemento se confirma; no tiene «Es …»', async () => {
    substationAdmin.confirmarElemento.mockResolvedValue(null);
    render(PorRevisarPagina);
    const fila = await screen.findByRole('row', { name: 'Sello mecánico' });
    expect(within(fila).queryByLabelText(/Unir/)).toBeNull();
    await fireEvent.click(within(fila).getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(substationAdmin.confirmarElemento).toHaveBeenCalledWith(9));
    expect(await within(fila).findByText('✓ Confirmado')).toBeTruthy();
  });

  it('un error del servidor no marca la fila como hecha', async () => {
    substationAdmin.confirmarRepuesto.mockRejectedValue(new Error('No se pudo'));
    render(PorRevisarPagina);
    const fila = await screen.findByRole('row', { name: '6313 c3' });
    await fireEvent.click(within(fila).getByRole('button', { name: 'Confirmar' }));
    await fireEvent.click(within(fila).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(substationAdmin.confirmarRepuesto).toHaveBeenCalled());
    expect(within(fila).queryByText('✓ Confirmada')).toBeNull();
  });

  it('sin nada por revisar lo dice', async () => {
    substationAdmin.porRevisar.mockResolvedValue({ repuestos: [], elementos: [], criticos: [], total: 0 });
    render(PorRevisarPagina);
    expect(await screen.findByText('✓ No hay nada por revisar.')).toBeTruthy();
  });
});

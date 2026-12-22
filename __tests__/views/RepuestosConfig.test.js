import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const querystring = writable('');
vi.mock('svelte-spa-router', () => ({ push: vi.fn(), querystring: { subscribe: (fn) => querystring.subscribe(fn) } }));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarListasRepuestos: vi.fn(),
    crearListaRepuestos: vi.fn(),
    actualizarListaRepuestos: vi.fn(),
    cambiarEstadoListaRepuestos: vi.fn(),
    unirRepuesto: vi.fn(),
  },
}));

import RepuestosConfig from '../../components/views/subestaciones/config/RepuestosConfig.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';
import { referenciasDe, cuerpoLista, parecida, claveReferencia } from '../../utils/listasRepuestos.js';

const CON_REPUESTOS = DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaRepuestos: d.codigo !== 'CIVIL' }));
const RODAMIENTOS = {
  id: 4, nombre: 'Rodamientos', disciplina: 'ELECTRICO', activa: true,
  usadaEn: ['Motor-Bomba › Rodamientos del motor', 'Motor-Bomba › Rodamientos de la bomba'],
  repuestos: [
    { id: 12, nombre: '6313-C3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: 5000, provisional: false },
    { id: 13, nombre: '6313 c3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null, provisional: true },
  ],
};
const EMPAQUES = { id: 5, nombre: 'Empaques', disciplina: 'ELECTRICO', activa: true, usadaEn: [], repuestos: [] };

describe('utils/listasRepuestos', () => {
  it('las por revisar van primero y se reconoce la misma aunque cambien guiones o mayúsculas', () => {
    const refs = referenciasDe(RODAMIENTOS);
    expect(refs.map((r) => r.nombre)).toEqual(['6313 c3', '6313-C3']);
    expect(refs[1].vida).toBe('h5000');
    expect(claveReferencia(' 6313 - C3 ')).toBe(claveReferencia('6313c3'));
    expect(parecida(refs[0], refs)?.id).toBe(12);
    expect(parecida(refs[1], refs)).toBeNull();
  });

  it('envía la lista completa sin filas vacías', () => {
    const refs = [...referenciasDe(RODAMIENTOS), { id: null, nombre: ' ', unidad: 'unidad', vida: '' }];
    expect(cuerpoLista({ disciplina: 'ELECTRICO', nombre: ' Rodamientos ', referencias: refs })).toEqual({
      disciplina: 'ELECTRICO', nombre: 'Rodamientos', repuestos: [
        { id: 13, nombre: '6313 c3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null },
        { id: 12, nombre: '6313-C3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: 5000 },
      ],
    });
  });
});

describe('Pestaña Repuestos', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.clearAllMocks();
    querystring.set('');
    disciplinas.set(CON_REPUESTOS);
    substationAdmin.listarListasRepuestos.mockImplementation(async (d) => (d === 'ELECTRICO' ? [RODAMIENTOS, EMPAQUES] : []));
  });

  it('lista las listas de la disciplina; abre la que tiene por revisar con su detalle', async () => {
    render(RepuestosConfig);
    const fila = await screen.findByRole('button', { name: 'Abrir lista Rodamientos' });
    expect(fila.textContent).toContain('Motor-Bomba › Rodamientos del motor');
    expect(fila.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Nombre de la lista').value).toBe('Rodamientos');
    expect(screen.getByText('Por revisar', { selector: '.sub-badge' })).toBeTruthy();
    expect(substationAdmin.listarListasRepuestos).toHaveBeenCalledWith('ELECTRICO');

    await fireEvent.click(screen.getByRole('tab', { name: 'Electromecánico' }));
    await waitFor(() => expect(substationAdmin.listarListasRepuestos).toHaveBeenCalledWith('ELECTROMECANICO'));
    expect(await screen.findByText(/Todavía no hay listas compartidas/)).toBeTruthy();
  });

  it('cada referencia dice sus visitas; las por revisar, quién la escribió y a cuál se parece', async () => {
    substationAdmin.listarListasRepuestos.mockImplementation(async () => [{ ...RODAMIENTOS, repuestos: [
      { ...RODAMIENTOS.repuestos[0], visitas: 7 },
      { ...RODAMIENTOS.repuestos[1], visitas: 1, operario: 'Orlando', fecha: '2026-12-09' },
    ] }]);
    render(RepuestosConfig);
    await screen.findByLabelText('Nombre de la lista');
    expect(screen.getByRole('columnheader', { name: 'Visitas' })).toBeTruthy();
    const visitas = [...document.querySelectorAll('td.c-vis')].map((td) => td.textContent.trim());
    // Las por revisar van primero.
    expect(visitas).toEqual(['1', '7']);
    expect(screen.getByText('Escrita por Orlando · 09/12/2026')).toBeTruthy();
    expect(screen.getByText('se parece a «6313-C3»')).toBeTruthy();
  });

  it('en lo guardado el botón dice «Desactivar» (sale al guardar) y en lo nuevo «Quitar»', async () => {
    render(RepuestosConfig);
    await screen.findByLabelText('Nombre de la lista');
    expect(screen.getByRole('button', { name: 'Desactivar referencia 6313-C3' }).textContent).toBe('Desactivar');
    expect(screen.getByText(/«Desactivar» saca la referencia de la lista al guardar/)).toBeTruthy();
    await fireEvent.click(screen.getByText('+ Agregar referencia'));
    const nueva = screen.getByRole('button', { name: 'Quitar referencia 3' });
    expect(nueva.textContent).toBe('Quitar');
    await fireEvent.click(nueva);
    expect(screen.queryByLabelText('Referencia 3')).toBeNull();
  });

  it('«Es …» con la sugerida une al momento y la quita de la lista', async () => {
    substationAdmin.unirRepuesto.mockResolvedValue({ id: 12, nombre: '6313-C3' });
    render(RepuestosConfig);
    await fireEvent.click(await screen.findByRole('button', { name: 'Es «6313-C3»' }));
    await waitFor(() => expect(substationAdmin.unirRepuesto).toHaveBeenCalledWith(13, 12));
    expect(get(subestacionesToast)?.text).toMatch(/unida con «6313-C3»: las visitas viejas quedan con la buena/);
    expect(screen.queryByText('Por revisar', { selector: '.sub-badge' })).toBeNull();
    expect(screen.queryByText(/Cambios sin guardar/)).toBeNull();
  });

  it('confirmar, agregar una referencia y guardar la lista entera', async () => {
    substationAdmin.actualizarListaRepuestos.mockImplementation(async (id, b) => ({ ...RODAMIENTOS, repuestos: b.repuestos.map((r, i) => ({ ...r, id: r.id ?? 90 + i, provisional: false })) }));
    render(RepuestosConfig);
    await screen.findByLabelText('Nombre de la lista');
    await fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await fireEvent.click(screen.getByText('+ Agregar referencia'));
    await fireEvent.input(screen.getByLabelText('Referencia 3'), { target: { value: '6311 ZZ' } });
    expect(screen.getByText(/Cambios sin guardar en «Rodamientos»/)).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar lista'));

    await waitFor(() => expect(substationAdmin.actualizarListaRepuestos).toHaveBeenCalledWith(4, {
      disciplina: 'ELECTRICO', nombre: 'Rodamientos', repuestos: [
        { id: 13, nombre: '6313 c3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null },
        { id: 12, nombre: '6313-C3', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: 5000 },
        { id: null, nombre: '6311 ZZ', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null },
      ],
    }));
    expect(get(subestacionesToast)?.text).toMatch(/Rodamientos guardada/);
  });

  it('crear una lista la abre lista para agregar referencias', async () => {
    substationAdmin.crearListaRepuestos.mockResolvedValue({ id: 9, nombre: 'Sellos', disciplina: 'ELECTRICO', activa: true, usadaEn: [], repuestos: [] });
    render(RepuestosConfig);
    await screen.findByRole('button', { name: 'Abrir lista Rodamientos' });
    await fireEvent.click(screen.getByText('+ Nueva lista'));
    await fireEvent.input(screen.getByLabelText('Nombre de la lista nueva'), { target: { value: 'Sellos' } });
    await fireEvent.click(screen.getByText('Crear'));
    await waitFor(() => expect(substationAdmin.crearListaRepuestos).toHaveBeenCalledWith({ disciplina: 'ELECTRICO', nombre: 'Sellos', repuestos: [] }));
    expect(await screen.findByRole('button', { name: 'Abrir lista Sellos', pressed: true })).toBeTruthy();
    expect(screen.getByLabelText('Referencia 1')).toBeTruthy();
  });

  it('desactivar pide confirmación', async () => {
    substationAdmin.cambiarEstadoListaRepuestos.mockResolvedValue({ ...RODAMIENTOS, activa: false });
    render(RepuestosConfig);
    await fireEvent.click(await screen.findByText('Desactivar lista'));
    expect(substationAdmin.cambiarEstadoListaRepuestos).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Sí, desactivar'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoListaRepuestos).toHaveBeenCalledWith(4, false));
    expect(get(subestacionesToast)?.text).toBe('Rodamientos desactivada');
    expect(await screen.findByText('Reactivar')).toBeTruthy();
  });

  it('desde «Por revisar» abre la disciplina y la lista pedidas', async () => {
    querystring.set('lista=21&disciplina=ELECTROMECANICO');
    substationAdmin.listarListasRepuestos.mockImplementation(async (d) => (d === 'ELECTROMECANICO'
      ? [{ ...EMPAQUES, id: 20, disciplina: d }, { ...EMPAQUES, id: 21, nombre: 'Sellos', disciplina: d }] : [RODAMIENTOS]));
    render(RepuestosConfig);
    expect(await screen.findByRole('button', { name: 'Abrir lista Sellos', pressed: true })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Electromecánico' }).getAttribute('aria-selected')).toBe('true');
    expect(substationAdmin.listarListasRepuestos).not.toHaveBeenCalledWith('ELECTRICO');
  });

  it('sin disciplinas con repuestos lo dice', async () => {
    disciplinas.set(DISCIPLINAS_FIXTURE);
    render(RepuestosConfig);
    expect(screen.getByText('Ninguna disciplina pregunta por repuestos todavía.')).toBeTruthy();
  });
});

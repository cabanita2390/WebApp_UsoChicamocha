import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const authStore = writable({ currentUser: { name: 'admin', role: 'ADMIN' } });
vi.mock('../../stores/auth.js', () => ({ auth: { subscribe: (fn) => authStore.subscribe(fn) } }));

const push = vi.fn();
const replace = vi.fn();
const querystring = writable('');
vi.mock('svelte-spa-router', () => ({
  push: (...a) => push(...a),
  replace: (...a) => replace(...a),
  querystring: { subscribe: (fn) => querystring.subscribe(fn) },
}));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarEstaciones: vi.fn(),
    listarConjuntos: vi.fn(),
    crearEstacion: vi.fn(),
    actualizarEstacion: vi.fn(),
    cambiarEstadoEstacion: vi.fn(),
  },
}));

import EstacionPagina from '../../components/views/subestaciones/config/EstacionPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { configuracionTab } from '../../stores/subestacionesFilters.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

const ESTACIONES = [
  { id: 1, nombre: 'Surba', tipo: 'BOMBEO', frecuenciaBase: 'TRIMESTRAL', activa: true },
  { id: 2, nombre: 'CLAN', tipo: 'COMPLEMENTARIA', frecuenciaBase: 'ANUAL', activa: false },
];
const CONJUNTOS = [
  { id: 21, nombre: 'Motores', disciplina: 'ELECTRICO', activa: true },
  { id: 23, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', activa: true, esPar: true },
];
function abrir(id, q = '') {
  querystring.set(q);
  return render(EstacionPagina, { params: { id } });
}

describe('Página de una estación', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(DISCIPLINAS_FIXTURE);
    substationAdmin.listarEstaciones.mockResolvedValue(ESTACIONES);
    substationAdmin.listarConjuntos.mockResolvedValue(CONJUNTOS);
  });

  it('sus líneas y equipos se abren en la disciplina, con la estación puesta', async () => {
    disciplinas.set(DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaEquipos: d.codigo !== 'CIVIL' })));
    abrir('1');
    await fireEvent.click(await screen.findByText(/Líneas y equipos de Electromecánico/));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/disciplina/ELECTROMECANICO?seccion=lineas&estacion=1');
    await fireEvent.click(screen.getByText(/Conjuntos y equipos de Eléctrico/));
    expect(push).toHaveBeenLastCalledWith('/subestaciones/configuracion/disciplina/ELECTRICO?seccion=conjuntos');
  });

  it('Datos: guarda nombre, tipo y frecuencia', async () => {
    substationAdmin.actualizarEstacion.mockResolvedValue({ ...ESTACIONES[0], nombre: 'Surba Alta' });
    abrir('1', 'seccion=datos');
    const nombre = await screen.findByLabelText('Nombre');
    await fireEvent.input(nombre, { target: { value: 'Surba Alta' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(substationAdmin.actualizarEstacion)
      .toHaveBeenCalledWith(1, { nombre: 'Surba Alta', tipo: 'BOMBEO', frecuenciaBase: 'TRIMESTRAL' }));
    expect(get(subestacionesToast)?.text).toBe('Surba Alta guardada');
  });

  it('nueva: crea con los datos y pasa a la página de la estación creada', async () => {
    substationAdmin.crearEstacion.mockResolvedValue({ id: 9, nombre: 'Duitama' });
    abrir('nuevo');
    const nombre = await screen.findByLabelText('Nombre');
    expect(screen.queryByRole('region', { name: 'Líneas y equipos' })).toBeNull();
    await fireEvent.input(nombre, { target: { value: 'Duitama' } });
    await fireEvent.click(screen.getByText('Crear estación'));
    await waitFor(() => expect(substationAdmin.crearEstacion)
      .toHaveBeenCalledWith({ nombre: 'Duitama', tipo: 'BOMBEO', frecuenciaBase: 'TRIMESTRAL' }));
    expect(replace).toHaveBeenCalledWith('/subestaciones/configuracion/estacion/9');
  });

  it('desactivar pide confirmación en dos pasos y avisa las citas futuras retiradas', async () => {
    substationAdmin.cambiarEstadoEstacion.mockResolvedValue({ id: 1, activa: false, citasRetiradas: 3 });
    abrir('1');
    await fireEvent.click(await screen.findByText('Desactivar'));
    expect(substationAdmin.cambiarEstadoEstacion).not.toHaveBeenCalled();
    expect(screen.getByText(/¿Confirmar\? Sus citas de los próximos meses quedan en borrador/)).toBeTruthy();

    await fireEvent.click(screen.getByText('Sí, desactivar'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoEstacion).toHaveBeenCalledWith(1, false));
    expect(get(subestacionesToast)?.text)
      .toBe('Estación desactivada · 3 cita(s) futura(s) quedan en borrador para quitarse al publicar');
  });

  it('una inactiva se reactiva en un solo paso', async () => {
    substationAdmin.cambiarEstadoEstacion.mockResolvedValue({});
    abrir('2');
    await fireEvent.click(await screen.findByText('Reactivar'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoEstacion).toHaveBeenCalledWith(2, true));
  });

  it('volver lleva a la pestaña Estaciones', async () => {
    configuracionTab.set('cal');
    abrir('1');
    await fireEvent.click(await screen.findByText('← Estaciones'));
    expect(get(configuracionTab)).toBe('est');
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion');
  });

  it('una estación que no existe muestra el error', async () => {
    abrir('99');
    expect(await screen.findByText(/Esta estación no existe/)).toBeTruthy();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/svelte';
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
    listarEquipos: vi.fn(),
    listarSubsistemas: vi.fn(),
    crearEstacion: vi.fn(),
    actualizarEstacion: vi.fn(),
    cambiarEstadoEstacion: vi.fn(),
    crearSubsistema: vi.fn(),
    actualizarSubsistema: vi.fn(),
    cambiarEstadoSubsistema: vi.fn(),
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
  { id: 23, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', activa: true },
];
const LINEAS = [{ id: 5, estacionId: 1, nombre: 'Línea 1', orden: 1, activo: true, equipos: 2 }];
const EQUIPOS = [
  { id: 70, estacionId: 1, nombre: 'Motor 1', serie: 'M-1', subsistemaId: 5, rolPar: 'MOTOR', tipoEquipoId: 3,
    tipoEquipoNombre: 'Motor 200 HP', conjuntoId: 21, conjuntoIds: [21, 23], disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], activo: true },
  { id: 71, estacionId: 1, nombre: 'Bomba 1', serie: '', subsistemaId: 5, rolPar: 'BOMBA', tipoEquipoId: null,
    conjuntoId: 23, conjuntoIds: [23], disciplinas: ['ELECTROMECANICO'], activo: true },
  { id: 72, estacionId: 1, nombre: 'Tablero', serie: 'T', subsistemaId: null, rolPar: null, tipoEquipoId: 4,
    tipoEquipoNombre: 'Tablero', conjuntoId: 21, conjuntoIds: [21], disciplinas: ['ELECTRICO'], activo: true },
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
    substationAdmin.listarSubsistemas.mockResolvedValue(LINEAS);
    substationAdmin.listarEquipos.mockResolvedValue(EQUIPOS);
  });

  it('abre en «Líneas y equipos»: un grupo por línea con su par y al final «Sin línea»', async () => {
    abrir('1');
    const linea = await screen.findByRole('group', { name: 'Línea 1' });
    expect(linea.textContent).toContain('Motor 1 + Bomba 1');
    expect(screen.getByRole('group', { name: 'Sin línea' })).toBeTruthy();
    expect(substationAdmin.listarEquipos).toHaveBeenCalledWith(1);
    expect(substationAdmin.listarSubsistemas).toHaveBeenCalledWith(1);

    const motor = screen.getByRole('button', { name: 'Abrir Motor 1' });
    expect(motor.textContent).toContain('Motor 200 HP');
    expect(motor.textContent).toContain('Compartido');
    expect(motor.textContent).toContain('Eléctrico · Motores');
    expect(motor.textContent).toContain('Electromecánico · Motor-Bomba');
    expect(screen.getByRole('button', { name: 'Abrir Bomba 1' }).textContent).toContain('Sin tipo');
    expect(screen.getByText(/Falta por llenar: 1 equipo sin tipo · 1 sin serie/)).toBeTruthy();
  });

  it('un equipo abre su página y «+ Equipo» abre la de crear con la estación puesta', async () => {
    abrir('1');
    await fireEvent.click(await screen.findByRole('button', { name: 'Abrir Bomba 1' }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/71');
    await fireEvent.click(screen.getByText('+ Equipo'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/nuevo?estacion=1');
  });

  it('«+ Línea de bombeo» propone el siguiente número; renombrar y quitar en el encabezado de la línea', async () => {
    substationAdmin.crearSubsistema.mockResolvedValue({ id: 6 });
    substationAdmin.actualizarSubsistema.mockResolvedValue({});
    substationAdmin.cambiarEstadoSubsistema.mockResolvedValue({});
    abrir('1');
    await screen.findByRole('group', { name: 'Línea 1' });

    await fireEvent.click(screen.getByText('+ Línea de bombeo'));
    await waitFor(() => expect(substationAdmin.crearSubsistema).toHaveBeenCalledWith({ estacionId: 1, nombre: 'Línea 2' }));

    await fireEvent.click(await screen.findByText('Renombrar'));
    await fireEvent.input(screen.getByLabelText('Nombre de la línea'), { target: { value: 'Línea norte' } });
    await fireEvent.click(within(screen.getByRole('group', { name: 'Línea 1' })).getByText('Guardar'));
    await waitFor(() => expect(substationAdmin.actualizarSubsistema)
      .toHaveBeenCalledWith(5, { estacionId: 1, nombre: 'Línea norte', orden: 1 }));

    await fireEvent.click(await screen.findByText('Quitar'));
    expect(substationAdmin.cambiarEstadoSubsistema).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Sí, quitar'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoSubsistema).toHaveBeenCalledWith(5, false));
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
    expect(replace).toHaveBeenCalledWith('/subestaciones/configuracion/estacion/9?seccion=lineas');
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

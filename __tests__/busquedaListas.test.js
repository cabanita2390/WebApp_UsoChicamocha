import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import DataGrid from '../components/shared/DataGrid.svelte';
import { busquedaTablas, cambiarBusqueda, parametrosBusqueda } from '../stores/busquedaTablas.js';
import { createWorkOrderActions } from '../stores/data/work-orders.js';
import { createMonitoringActions } from '../stores/data/monitoring.js';
import { filtrarFilas } from '../utils/filtrarFilas.js';

// Revisión 2027-01-01: «Buscar en toda la tabla…» y las flechas de orden solo miraban la página visible.
beforeEach(() => busquedaTablas.set({}));

describe('DataGrid con la búsqueda en el servidor', () => {
  const columnas = [{ accessorKey: 'n', header: 'N' }];
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const montar = (props = {}) => {
    const { component, ...r } = render(DataGrid, { columns: columnas, data: [{ n: 'uno' }, { n: 'dos' }], totalPages: 2, totalElements: 40, manualFiltering: true, ...props });
    const buscado = vi.fn();
    component.$on('searchChange', (e) => buscado(e.detail));
    return { ...r, component, buscado, cuadro: screen.getByLabelText('Filtrar:') };
  };

  it('pide una sola vez al dejar de escribir y no esconde filas por su cuenta', async () => {
    const { buscado, cuadro } = montar();
    await fireEvent.input(cuadro, { target: { value: 'tr' } });
    vi.advanceTimersByTime(200);
    await fireEvent.input(cuadro, { target: { value: 'tres' } });
    vi.advanceTimersByTime(399);
    expect(buscado).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(buscado.mock.calls).toEqual([['tres']]);
    expect(screen.getByText('uno')).toBeTruthy();
  });

  it('con Enter busca enseguida, sin repetir, y el cuadro conserva lo buscado', async () => {
    const { buscado, cuadro, component } = montar({ busqueda: 'uno' });
    expect(cuadro.value).toBe('uno');
    await fireEvent.keyDown(cuadro, { key: 'Enter' });
    await fireEvent.input(cuadro, { target: { value: 'dos' } });
    await fireEvent.keyDown(cuadro, { key: 'Enter' });
    vi.advanceTimersByTime(1000);
    expect(buscado.mock.calls).toEqual([['dos']]);
    await component.$set({ busqueda: 'dos', data: [], mensajeVacio: 'Ninguna orden con «dos».' });
    await vi.runAllTimersAsync();
    expect(screen.getByLabelText('Filtrar:').value).toBe('dos');
    expect(screen.getByText('Ninguna orden con «dos».')).toBeTruthy();
  });
});

it('las órdenes se piden con lo buscado y el orden, también al recargar tras ejecutar', async () => {
  const fetchPaginated = vi.fn();
  const estado = { vehicleWorkOrders: { currentPage: 2, pageSize: 20 } };
  const self = {};
  Object.assign(self, createWorkOrderActions({
    subscribe: (f) => (f(estado), () => {}), get: () => estado, fetchPaginated, fetchWithAuth: vi.fn(), self,
  }));
  cambiarBusqueda('workOrders', { buscar: ' 50% ñ&x ', sorting: [{ id: 'mo_fecha', desc: true }] });
  self.fetchWorkOrders(0, 20);
  expect(fetchPaginated.mock.calls[0][4].extraQuery).toBe(`&ejecutada=false&buscar=${encodeURIComponent('50% ñ&x')}&orden=fecha,desc`);

  cambiarBusqueda('vehicleWorkOrders', { buscar: 'frenos' });
  await self.executeVehicleWorkOrder({}, false);
  const [clave, , pagina, , { extraQuery }] = fetchPaginated.mock.calls[1];
  expect([clave, pagina, extraQuery]).toEqual(['vehicleWorkOrders', 2, '&soloMotos=false&ejecutada=false&buscar=frenos']);
  expect(parametrosBusqueda('motoWorkOrders', 'vo_')).toBe('');
});

it('filtrarFilas: todas las palabras, sin tildes, y los vacíos al final', () => {
  const cols = [{ accessorKey: 'a' }, { accessorFn: (f) => f.b ?? 'N/A', id: 'b' }];
  const filas = [{ a: 'Óptimo', b: 'Camión' }, { a: 'Malo', b: null }, { a: 'Óptimo', b: 'Auto' }];
  expect(filtrarFilas(filas, cols, { buscar: 'camion OPTIMO' })).toEqual([filas[0]]);
  expect(filtrarFilas(filas, cols, { sorting: [{ id: 'b', desc: false }] })).toEqual([filas[2], filas[0], filas[1]]);
  expect(filtrarFilas(filas, cols, { sorting: [{ id: 'b', desc: true }] })).toEqual([filas[0], filas[2], filas[1]]);
  expect(filtrarFilas(filas, cols)).toEqual(filas);
});

it('las inspecciones de vehículos se buscan y ordenan en la lista completa, no en la página', async () => {
  let estado = {};
  const lista = Array.from({ length: 45 }, (_, i) => ({ placa: `AAA${100 + i}`, kilometraje: 1000 * (i + 1), fechaRegistro: new Date(2026, 10, 1 + i).toISOString() }));
  const acciones = createMonitoringActions({
    update: (f) => (estado = f(estado)), subscribe: (f) => (f(estado), () => {}), get: () => estado, setLoading: vi.fn(),
    setError: vi.fn(), fetchAll: vi.fn(), fetchPaginated: vi.fn(), fetchWithAuth: async () => lista,
  });
  cambiarBusqueda('vehicleInspections', { buscar: 'aaa100' });
  await acciones.fetchVehicleInspections(0, 20);
  expect(estado.vehicleInspections).toMatchObject({ totalElements: 1, totalPages: 1, data: [{ placa: 'AAA100' }] });

  cambiarBusqueda('vehicleInspections', { buscar: '', sorting: [{ id: 'vi_km', desc: false }] });
  await acciones.fetchVehicleInspections(0, 20);
  expect(estado.vehicleInspections.data[0].kilometraje).toBe(1000);
  cambiarBusqueda('vehicleInspections', { sorting: [{ id: 'vi_fecha', desc: true }] });
  await acciones.fetchVehicleInspections(0, 20);
  expect(estado.vehicleInspections.data[0].placa).toBe('AAA144');
});

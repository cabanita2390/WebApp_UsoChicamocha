import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { writable } from 'svelte/store';
import WorkOrdersTabbed from '../../components/views/WorkOrdersTabbed.svelte';

vi.mock('../../stores/data.js', () => ({
  data: {
    subscribe: vi.fn((callback) => {
      callback({
        workOrders: { data: [], totalElements: 0, totalPages: 0, currentPage: 0, pageSize: 20 },
        vehicleWorkOrders: { data: [], totalElements: 0, totalPages: 0, currentPage: 0, pageSize: 20 },
        motoWorkOrders: { data: [], totalElements: 0, totalPages: 0, currentPage: 0, pageSize: 20 },
        isLoading: false,
        error: null,
      });
      return () => {};
    }),
    fetchWorkOrders: vi.fn(),
    fetchVehicleWorkOrders: vi.fn(),
    fetchPendientesOrden: vi.fn(),
    executeVehicleWorkOrder: vi.fn(),
    executeWorkOrder: vi.fn(),
  },
}));

const uiStore = writable({ showWorkOrderModal: false, showVehicleWorkOrderModal: false });
vi.mock('../../stores/ui.js', () => ({
  ui: {
    subscribe: (fn) => uiStore.subscribe(fn),
    openWorkOrderModal: vi.fn(() => uiStore.set({ showWorkOrderModal: true })),
    openVehicleWorkOrderModal: vi.fn(() => uiStore.set({ showVehicleWorkOrderModal: true })),
  },
  addNotification: vi.fn(),
}));

vi.mock('../../config/table-definitions.js', () => ({
  workOrderColumns: [],
  vehicleWorkOrderColumns: [],
}));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: { obtenerEjecucion: vi.fn(), listarOrdenes: vi.fn(), listarEstaciones: vi.fn(() => Promise.resolve([])), obtenerOrden: vi.fn(() => new Promise(() => {})) },
}));

import { data } from '../../stores/data.js';
import { ui } from '../../stores/ui.js';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { ordenDetalleId } from '../../stores/subestacionesFilters.js';
import { ordenFlotaCambio, inspeccionFlotaCambio } from '../../stores/flotaEventos.js';
import { ejecucionCambio, ordenCambio } from '../../stores/subestacionesEventos.js';

const PENDIENTES = [
  { clave: 'M1', modulo: 'MAQUINARIA', activo: 'Retro 1', detalle: '012 · CAT', area: 'Sistema Frenos', estado: 'Malo', nivel: 'MALO', fecha: '2026-12-20T08:00:00', inspeccionId: 5, imprevisto: true },
  { clave: 'V1', modulo: 'VEHICULO', activo: 'ABC123', detalle: 'Toyota', area: 'Aceite', estado: 'Regular', nivel: 'REGULAR', fecha: '2026-12-21T08:00:00', inspeccionId: 8 },
  { clave: 'E1', modulo: 'ESTACION', activo: 'Ayalas', detalle: 'Civil', area: 'Pintura', estado: 'Con hallazgos', nivel: 'REGULAR', fecha: '2026-12-19T00:00:00', ejecucionId: 9 },
];

describe('WorkOrdersTabbed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    uiStore.set({});
    data.fetchPendientesOrden.mockResolvedValue(PENDIENTES);
  });

  it('desde un hallazgo abre directo esa orden en Estaciones, y de ahí se puede pasar a otra pestaña', async () => {
    ordenDetalleId.set(5);
    render(WorkOrdersTabbed);

    expect(screen.getByRole('tab', { name: 'Estaciones' }).getAttribute('aria-selected')).toBe('true');
    expect(substationAdmin.obtenerOrden).toHaveBeenCalledWith(5);
    await fireEvent.click(screen.getByRole('tab', { name: 'Motos' }));
    expect(screen.getByRole('tab', { name: 'Motos' }).getAttribute('aria-selected')).toBe('true');
    ordenDetalleId.set(null);
  });

  it('al entrar a la pestaña Vehículos pide soloMotos=false (excluye motos)', async () => {
    render(WorkOrdersTabbed);

    await fireEvent.click(screen.getByRole('tab', { name: 'Vehículos' }));

    expect(data.fetchVehicleWorkOrders).toHaveBeenCalledWith(0, 20, false);
  });

  it('al entrar a la pestaña Motos pide soloMotos=true (solo motos)', async () => {
    render(WorkOrdersTabbed);

    await fireEvent.click(screen.getByRole('tab', { name: 'Motos' }));

    expect(data.fetchVehicleWorkOrders).toHaveBeenCalledWith(0, 20, true);
  });

  it('no filtra en memoria: Vehículos y Motos piden datos al backend por separado, no una sola página compartida', async () => {
    render(WorkOrdersTabbed);

    await fireEvent.click(screen.getByRole('tab', { name: 'Vehículos' }));
    await fireEvent.click(screen.getByRole('tab', { name: 'Motos' }));

    expect(data.fetchVehicleWorkOrders).toHaveBeenCalledTimes(2);
    expect(data.fetchVehicleWorkOrders).toHaveBeenNthCalledWith(1, 0, 20, false);
    expect(data.fetchVehicleWorkOrders).toHaveBeenNthCalledWith(2, 0, 20, true);
  });

  it('abre en Pendientes con lo de todos los módulos, y se filtra por módulo y por lo malo', async () => {
    render(WorkOrdersTabbed);
    expect(await screen.findByText('Retro 1')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Pendientes (3)' })).toBeTruthy();
    expect(screen.getByText('Ayalas')).toBeTruthy();

    await fireEvent.click(screen.getByLabelText('Solo lo malo'));
    expect(screen.queryByText('ABC123')).toBeNull();
    await fireEvent.click(screen.getByLabelText('Solo lo malo'));
    await fireEvent.click(screen.getByRole('button', { name: 'Vehículos 1' }));
    expect(screen.getByText('ABC123')).toBeTruthy();
    expect(screen.queryByText('Retro 1')).toBeNull();
  });

  it('una inspección, una orden o un hallazgo nuevos actualizan Pendientes sin recargar, una vez por ráfaga', async () => {
    render(WorkOrdersTabbed);
    await screen.findByText('Retro 1');
    data.fetchPendientesOrden.mockResolvedValue(PENDIENTES.slice(1));
    [ordenFlotaCambio, inspeccionFlotaCambio, ejecucionCambio, ordenCambio].forEach((s) => s.set({ tipo: 'X' }));
    await waitFor(() => expect(screen.queryByText('Retro 1')).toBeNull(), { timeout: 2500 });
    expect(data.fetchPendientesOrden).toHaveBeenCalledTimes(2);
  });

  it('en otra pestaña se actualizan la lista abierta y el número de Pendientes', async () => {
    render(WorkOrdersTabbed);
    await screen.findByText('Retro 1');
    await fireEvent.click(screen.getByRole('tab', { name: 'Motos' }));
    data.fetchPendientesOrden.mockResolvedValue(PENDIENTES.slice(1));
    ordenFlotaCambio.set({ tipo: 'orders-updated' });
    expect(await screen.findByRole('tab', { name: 'Pendientes (2)' }, { timeout: 2500 })).toBeTruthy();
    await waitFor(() => expect(data.fetchVehicleWorkOrders).toHaveBeenLastCalledWith(0, 20, true, true));
  });

  it('crear orden abre el formulario de su módulo con la inspección, y al cerrarse recarga la lista', async () => {
    render(WorkOrdersTabbed);
    await screen.findByText('Retro 1');
    const crear = screen.getAllByRole('button', { name: 'Crear orden' });
    await fireEvent.click(crear[0]);
    const [fila, columna] = ui.openWorkOrderModal.mock.calls[0];
    expect([fila.id, fila.isUnexpected, fila[columna.accessorKey], columna.header]).toEqual([5, true, 'Malo', 'Sistema Frenos']);
    uiStore.set({ showWorkOrderModal: false });
    await waitFor(() => expect(data.fetchPendientesOrden).toHaveBeenCalledTimes(2));

    await fireEvent.click(crear[1]);
    expect(ui.openVehicleWorkOrderModal.mock.calls[0][0].idInspeccion).toBe(8);

    substationAdmin.obtenerEjecucion.mockRejectedValue(new Error('No se pudo abrir'));
    await fireEvent.click(crear[2]);
    expect(substationAdmin.obtenerEjecucion).toHaveBeenCalledWith(9);
    expect(await screen.findByText('No se pudo abrir')).toBeTruthy();
  });
});

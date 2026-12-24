import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import WorkOrderManagement from '../../components/views/WorkOrderManagement.svelte';

// Mock the data store
vi.mock('../../stores/data.js', () => ({
  data: {
    subscribe: vi.fn(),
    fetchWorkOrders: vi.fn(),
    executeWorkOrder: vi.fn(),
  },
}));

// Mock the ui store
vi.mock('../../stores/ui.js', () => ({
  addNotification: vi.fn(),
}));

import { data } from '../../stores/data.js';
import { addNotification } from '../../stores/ui.js';

const ORDEN = {
  machine: { name: 'Retroexcavadora', model: 'CAT 320' },
  order: { id: 7, consecutive: 'OT-0007', status: 'Pendiente', description: 'Revisar frenos' },
};

/** Abre «Ejecutar» en la fila, llena lo obligatorio y confirma, como lo hace el usuario. */
async function ejecutarLaOrden() {
  await fireEvent.click(screen.getByText('Ejecutar'));
  await fireEvent.input(screen.getByLabelText('Horas empleadas:'), { target: { value: '2' } });
  await fireEvent.input(screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:'), {
    target: { value: 'Se cambiaron las pastas' },
  });
  await fireEvent.click(screen.getByText('Ejecutar y Completar Orden'));
}

describe('WorkOrderManagement', () => {
  let mockDataStore;

  beforeEach(() => {
    vi.clearAllMocks();

    // Setup mock data store
    mockDataStore = {
      workOrders: {
        data: [],
        totalElements: 0,
        totalPages: 0,
        currentPage: 0,
        pageSize: 20,
      },
      isLoadingWorkOrders: false,
    };

    data.subscribe.mockImplementation((callback) => {
      callback(mockDataStore);
      return () => {};
    });
  });

  it('renders loading state when loading and no work orders', async () => {
    mockDataStore.isLoadingWorkOrders = true;
    mockDataStore.workOrders.data = [];

    render(WorkOrderManagement);

    await tick();

    // Should show loader
    expect(screen.queryByText('Refrescar')).toBeNull();
  });

  it('renders work order management interface when not loading', async () => {
    mockDataStore.isLoadingWorkOrders = false;
    mockDataStore.workOrders.data = [
      { id: 1, order: { id: 'WO001', description: 'Fix machine' }, status: 'Pending' },
    ];

    render(WorkOrderManagement);

    await tick();

    expect(screen.getByText('Refrescar')).toBeTruthy();
  });

  it('calls fetchWorkOrders when refresh button is clicked', async () => {
    mockDataStore.isLoadingWorkOrders = false;
    mockDataStore.workOrders.data = [{ id: 1, order: { id: 'WO001' } }];

    render(WorkOrderManagement);

    await tick();

    const refreshButton = screen.getByText('Refrescar');
    await fireEvent.click(refreshButton);

    expect(data.fetchWorkOrders).toHaveBeenCalledWith();
  });

  it('ejecuta la orden con lo que se escribió, avisa y cierra la ventana', async () => {
    mockDataStore.workOrders.data = [ORDEN];
    data.executeWorkOrder.mockResolvedValue();
    render(WorkOrderManagement);

    await ejecutarLaOrden();

    await waitFor(() => expect(screen.queryByText('Ejecutar Orden de Trabajo')).toBeNull());
    expect(data.executeWorkOrder).toHaveBeenCalledTimes(1);
    expect(data.executeWorkOrder).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 7, hoursSpent: 2, minutesSpent: 0, description: 'Se cambiaron las pastas' })
    );
    expect(addNotification).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Orden OT-0007 ejecutada con éxito.' })
    );
  });

  it('si la orden no se pudo ejecutar, dice por qué y deja reintentar sin perder lo escrito', async () => {
    mockDataStore.workOrders.data = [ORDEN];
    data.executeWorkOrder.mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValueOnce();
    render(WorkOrderManagement);

    await ejecutarLaOrden();

    await waitFor(() => expect(addNotification).toHaveBeenCalledTimes(1));
    expect(addNotification).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Error al ejecutar la orden: sin conexión' })
    );

    expect(screen.getByDisplayValue('Se cambiaron las pastas')).toBeTruthy();
    await fireEvent.click(await screen.findByText('Ejecutar y Completar Orden'));

    await waitFor(() => expect(screen.queryByText('Ejecutar Orden de Trabajo')).toBeNull());
    expect(data.executeWorkOrder).toHaveBeenCalledTimes(2);
    expect(data.executeWorkOrder.mock.calls[1]).toEqual(data.executeWorkOrder.mock.calls[0]);
  });

  it('al pasar de página pide la siguiente con el mismo tamaño', async () => {
    mockDataStore.workOrders = { data: [ORDEN], totalElements: 60, totalPages: 3, currentPage: 0, pageSize: 20 };
    render(WorkOrderManagement);

    await fireEvent.click(screen.getByText('Siguiente ›'));

    expect(data.fetchWorkOrders).toHaveBeenCalledWith(1, 20);
  });

  it('al cambiar cuántas se muestran vuelve a la primera página', async () => {
    mockDataStore.workOrders = { data: [ORDEN], totalElements: 60, totalPages: 3, currentPage: 2, pageSize: 20 };
    render(WorkOrderManagement);

    await fireEvent.change(screen.getByDisplayValue('Mostrar 20'), { target: { value: '50' } });

    expect(data.fetchWorkOrders).toHaveBeenCalledWith(0, 50);
  });
});

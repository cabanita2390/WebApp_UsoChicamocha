import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import VehicleOrderManagement from '../../components/views/VehicleOrderManagement.svelte';

vi.mock('../../stores/data.js', () => ({
  data: {
    subscribe: vi.fn(),
    fetchVehicleWorkOrders: vi.fn(),
    executeVehicleWorkOrder: vi.fn(),
  },
}));

vi.mock('../../stores/ui.js', () => ({
  addNotification: vi.fn(),
}));

import { data } from '../../stores/data.js';
import { addNotification } from '../../stores/ui.js';

describe('VehicleOrderManagement', () => {
  let mockDataStore;

  beforeEach(() => {
    vi.clearAllMocks();

    mockDataStore = {
      vehicleWorkOrders: {
        data: [],
        totalElements: 0,
        totalPages: 0,
        currentPage: 0,
        pageSize: 20,
      },
      isLoading: false,
      error: null,
    };

    data.subscribe.mockImplementation((callback) => {
      callback(mockDataStore);
      return () => {};
    });
  });

  it('muestra loader cuando está cargando', async () => {
    mockDataStore.isLoading = true;

    render(VehicleOrderManagement);
    await tick();

    expect(screen.queryByText('Refrescar')).toBeNull();
  });

  it('llama fetchVehicleWorkOrders al hacer clic en Refrescar', async () => {
    mockDataStore.vehicleWorkOrders.data = [
      { id: 1, description: 'Cambio de aceite', status: 'PENDIENTE' },
    ];
    data.fetchVehicleWorkOrders.mockResolvedValue();

    render(VehicleOrderManagement);
    await tick();

    await fireEvent.click(screen.getByText('Refrescar'));

    expect(data.fetchVehicleWorkOrders).toHaveBeenCalled();
  });

  it('ejecuta la orden del vehículo, avisa y cierra la ventana', async () => {
    mockDataStore.vehicleWorkOrders.data = [{
      vehicle: { placa: 'ABC123', marca: 'Toyota' },
      order: { id: 9, consecutive: 'OV-0009', status: 'Pendiente', description: 'Cambio de aceite' },
    }];
    data.executeVehicleWorkOrder.mockResolvedValue();
    render(VehicleOrderManagement);

    await fireEvent.click(screen.getByText('Ejecutar'));
    await fireEvent.input(screen.getByLabelText('Minutos empleados:'), { target: { value: '45' } });
    await fireEvent.input(screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:'), {
      target: { value: 'Aceite cambiado' },
    });
    await fireEvent.click(screen.getByText('Ejecutar y Completar Orden'));

    await waitFor(() => expect(screen.queryByText('Ejecutar Orden de Trabajo')).toBeNull());
    expect(data.executeVehicleWorkOrder).toHaveBeenCalledTimes(1);
    expect(data.executeVehicleWorkOrder).toHaveBeenCalledWith(
      expect.objectContaining({ orderId: 9, hoursSpent: 0, minutesSpent: 45, description: 'Aceite cambiado' }),
      false
    );
    expect(addNotification).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Orden OV-0009 ejecutada con éxito.' })
    );
  });

  it.each([['vehículos', false, 'vehicleWorkOrders'], ['motos', true, 'motoWorkOrders']])(
    'en %s, si falla deja reintentar sin perder lo escrito ni enviar dos veces a la vez',
    async (_, soloMotos, lista) => {
      mockDataStore[lista] = {
        data: [{ vehicle: { placa: 'ABC123' }, order: { id: 9, status: 'Pendiente', description: 'Cambio de aceite' } }],
        totalElements: 1, totalPages: 1, currentPage: 0, pageSize: 20,
      };
      let fallar;
      data.executeVehicleWorkOrder
        .mockImplementationOnce(() => new Promise((_ok, no) => { fallar = no; }))
        .mockResolvedValueOnce();
      render(VehicleOrderManagement, { props: { soloMotos } });

      await fireEvent.click(screen.getByText('Ejecutar'));
      await fireEvent.input(screen.getByLabelText('Minutos empleados:'), { target: { value: '45' } });
      await fireEvent.input(screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:'), {
        target: { value: 'Aceite cambiado' },
      });
      await fireEvent.click(screen.getByText('Ejecutar y Completar Orden'));

      // Mientras se envía, el botón no deja volver a tocar.
      expect(screen.getByText('Procesando...').disabled).toBe(true);
      fallar(new Error('sin conexión'));

      const reintentar = await screen.findByText('Ejecutar y Completar Orden');
      expect(reintentar.disabled).toBe(false);
      expect(screen.getByDisplayValue('Aceite cambiado')).toBeTruthy();
      expect(addNotification).toHaveBeenCalledWith(
        expect.objectContaining({ text: 'Error al ejecutar orden: sin conexión' })
      );
      await fireEvent.click(reintentar);

      await waitFor(() => expect(screen.queryByText('Ejecutar Orden de Trabajo')).toBeNull());
      expect(data.executeVehicleWorkOrder).toHaveBeenCalledTimes(2);
      expect(data.executeVehicleWorkOrder).toHaveBeenLastCalledWith(
        expect.objectContaining({ orderId: 9, minutesSpent: 45, description: 'Aceite cambiado' }), soloMotos
      );
    }
  );
});

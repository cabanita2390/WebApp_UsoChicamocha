import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';

const maquina = {
  machine: { id: 1, name: 'Retro Prueba' },
  currentData: { currentHourMeter: 1520, lastUpdate: '2026-12-28T11:00:00' },
};

vi.mock('../../stores/data.js', () => ({
  data: { subscribe: vi.fn(), fetchConsolidadoData: vi.fn(), updateInspectionHourMeter: vi.fn() },
}));
vi.mock('../../stores/auth.js', () => ({
  auth: { subscribe: (cb) => { cb({ currentUser: { role: 'ADMIN' } }); return () => {}; } },
}));

import Consolidado from '../../components/views/Consolidado.svelte';
import { data } from '../../stores/data.js';

describe('Corregir horómetro en el Consolidado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    data.subscribe.mockImplementation((cb) => {
      cb({ consolidated: { distrito: [maquina], asociacion: [] }, isLoadingConsolidado: false, errorConsolidado: null });
      return () => {};
    });
  });

  async function guardar(valor) {
    render(Consolidado);
    await fireEvent.click(await screen.findByText('Corregir Horómetro'));
    await fireEvent.input(screen.getByLabelText('Nuevo valor de horómetro'), { target: { value: valor } });
    await fireEvent.click(screen.getByText('Guardar'));
  }

  it('muestra en la misma ventana por qué el servidor no lo aceptó', async () => {
    data.updateInspectionHourMeter.mockRejectedValue(new Error('El último tanqueo registró 1520 h.'));
    await guardar('1515');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('El último tanqueo registró 1520 h.'));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('no deja guardar 0: significa sin lectura', async () => {
    await guardar('0');
    expect(screen.getByRole('alert').textContent).toContain('mayor a 0');
    expect(data.updateInspectionHourMeter).not.toHaveBeenCalled();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarMotivosRetraso: vi.fn(),
    crearMotivoRetraso: vi.fn(),
    actualizarMotivoRetraso: vi.fn(),
    cambiarEstadoMotivoRetraso: vi.fn(),
  },
}));
vi.mock('../../stores/subestacionesToast.js', () => ({ flash: vi.fn() }));

import MotivosRetrasoTabla from '../../components/views/subestaciones/config/MotivosRetrasoTabla.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { flash } from '../../stores/subestacionesToast.js';

describe('Motivos de retraso', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    substationAdmin.listarMotivosRetraso.mockResolvedValue([
      { id: 1, nombre: 'Lluvia', orden: 1, activo: true, visitas: 3 },
      { id: 2, nombre: 'Falta de repuesto', orden: 2, activo: true, visitas: 0 },
      { id: 3, nombre: 'Viejo', orden: 3, activo: false, visitas: 1 },
    ]);
  });

  it('muestra cuántas visitas usaron cada motivo y marca los quitados', async () => {
    render(MotivosRetrasoTabla);
    await screen.findByText('Lluvia');
    expect(screen.getByText('3 visitas')).toBeTruthy();
    expect(screen.getByText('Sin visitas')).toBeTruthy();
    expect(screen.getByText('1 visita')).toBeTruthy();
    expect(screen.getByText('Quitado')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reactivar' })).toBeTruthy();
  });

  it('dice dónde se ve el motivo', async () => {
    render(MotivosRetrasoTabla);
    await screen.findByText('Lluvia');
    const chips = [...document.querySelectorAll('.se-ve-chip')].map((c) => c.textContent);
    expect(chips).toEqual(['Celular · paso Cita', 'Detalle de la visita', 'Excel · Visitas']);
  });

  it('agrega un motivo nuevo', async () => {
    substationAdmin.crearMotivoRetraso.mockResolvedValue({ id: 4 });
    render(MotivosRetrasoTabla);
    await screen.findByText('Lluvia');
    await fireEvent.input(screen.getByLabelText('Nuevo motivo'), { target: { value: ' Paro ' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(substationAdmin.crearMotivoRetraso).toHaveBeenCalledWith({ nombre: 'Paro' });
  });

  it('un 409 se muestra con el mensaje del servidor', async () => {
    substationAdmin.crearMotivoRetraso.mockRejectedValue(new Error('Ya existe el motivo «Paro»'));
    render(MotivosRetrasoTabla);
    await screen.findByText('Lluvia');
    await fireEvent.input(screen.getByLabelText('Nuevo motivo'), { target: { value: 'Paro' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    await waitFor(() => expect(flash).toHaveBeenCalledWith('Ya existe el motivo «Paro»', { error: true }));
  });

  it('quitar pide confirmación y luego cambia el estado', async () => {
    substationAdmin.cambiarEstadoMotivoRetraso.mockResolvedValue({});
    render(MotivosRetrasoTabla);
    await screen.findByText('Lluvia');
    await fireEvent.click(screen.getAllByRole('button', { name: 'Quitar' })[0]);
    expect(substationAdmin.cambiarEstadoMotivoRetraso).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByRole('button', { name: 'Sí, quitar' }));
    expect(substationAdmin.cambiarEstadoMotivoRetraso).toHaveBeenCalledWith(1, false);
  });
});

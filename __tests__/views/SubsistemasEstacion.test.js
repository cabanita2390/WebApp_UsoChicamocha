import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarSubsistemas: vi.fn(),
    crearSubsistema: vi.fn(),
    actualizarSubsistema: vi.fn(),
    cambiarEstadoSubsistema: vi.fn(),
  },
}));

import SubsistemasEstacion from '../../components/views/subestaciones/config/SubsistemasEstacion.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';

const AYALAS = { id: 8, nombre: 'Ayalas' };

describe('Subsistemas de una estación (D12)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    substationAdmin.listarSubsistemas.mockResolvedValue([
      { id: 1, nombre: 'Subsistema 1', orden: 1, activo: true, equipos: 3 },
      { id: 2, nombre: 'Subsistema 2', orden: 2, activo: true, equipos: 0 },
    ]);
  });

  it('propone el siguiente número libre al agregar', async () => {
    substationAdmin.crearSubsistema.mockResolvedValue({ id: 3, nombre: 'Subsistema 3' });
    render(SubsistemasEstacion, { props: { estacion: AYALAS } });
    await fireEvent.click(await screen.findByRole('button', { name: '+ Agregar «Subsistema 3»' }));
    expect(substationAdmin.crearSubsistema).toHaveBeenCalledWith({ estacionId: 8, nombre: 'Subsistema 3' });
  });

  it('si el servidor no deja quitarlo (tiene equipos) se muestra el motivo', async () => {
    substationAdmin.cambiarEstadoSubsistema.mockRejectedValue(new Error('«Subsistema 1» tiene 3 equipos activos: pásalos a otro subsistema'));
    render(SubsistemasEstacion, { props: { estacion: AYALAS } });
    await screen.findByText('Subsistema 1');
    await fireEvent.click(screen.getAllByRole('button', { name: 'Quitar' })[0]);
    expect(substationAdmin.cambiarEstadoSubsistema).not.toHaveBeenCalled(); // primero confirma
    await fireEvent.click(screen.getByRole('button', { name: 'Sí, quitar' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/tiene 3 equipos activos/));
  });
});

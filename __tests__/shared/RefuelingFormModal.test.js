import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';

vi.mock('../../stores/api.js', () => ({ getFileUrl: vi.fn(), openDocumentSafely: vi.fn() }));

import RefuelingFormModal from '../../components/shared/RefuelingFormModal.svelte';

const ROW = {
  id: 9, vehicleId: 5, machineId: null, lugar: 'ALMACEN', areaCosto: 'DISTRITO', fuelTypeId: 1,
  cantidadGalones: 10, horometroKm: 55300, esFull: false, fechaRegistro: '2026-12-10T08:00:00',
};
const error = (status, message) => Object.assign(new Error(message), { status });

async function guardarCon(onSubmit) {
  render(RefuelingFormModal, { initialRow: ROW, assetEditable: false, fuelTypes: [{ id: 1, nombre: 'ACPM', unidadMedida: 'GALON' }], onSubmit });
  await fireEvent.input(screen.getByLabelText('Horómetro/Km'), { target: { value: '553000' } });
  await fireEvent.click(screen.getByText('Guardar cambios'));
}

describe('RefuelingFormModal: lectura entre tanqueos', () => {
  it('una lectura rara avisa y solo se guarda al confirmarla', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(error(409, 'Son 498000 km más.')).mockResolvedValueOnce({});
    await guardarCon(onSubmit);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Son 498000 km más.'));
    expect(onSubmit.mock.calls[0][0].get('confirmarLectura')).toBeNull();

    await fireEvent.click(screen.getByText('Sí, guardar así'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0].get('confirmarLectura')).toBe('true');
  });

  it('al cambiar la lectura el aviso se quita y se vuelve a revisar', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(error(409, 'Son 498000 km más.')).mockResolvedValueOnce({});
    await guardarCon(onSubmit);
    await screen.findByText('Sí, guardar así');
    await fireEvent.input(screen.getByLabelText('Horómetro/Km'), { target: { value: '55400' } });
    expect(screen.queryByText('Sí, guardar así')).toBeNull();
    await fireEvent.click(screen.getByText('Guardar cambios'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0].get('confirmarLectura')).toBeNull();
  });

  it('una lectura menor que la anterior muestra el error sin opción de guardar', async () => {
    await guardarCon(vi.fn().mockRejectedValue(error(400, 'La lectura es menor.')));
    expect(await screen.findByText('La lectura es menor.')).toBeTruthy();
    expect(screen.queryByText('Sí, guardar así')).toBeNull();
  });
});

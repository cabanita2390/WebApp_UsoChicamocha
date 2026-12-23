import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    operarios: vi.fn(async () => [{ id: 3, nombre: 'Orlando Operario' }]),
    listarActividades: vi.fn(async () => [{ id: 1, nombre: 'Corrección', activa: true, disciplina: 'CIVIL' }, { id: 2, nombre: 'Cambio de sello', activa: true, disciplina: 'CIVIL' }]),
    crearOrden: vi.fn(),
  },
}));

import CrearOrdenModal from '../../components/views/subestaciones/ordenes/CrearOrdenModal.svelte';

const hallazgo = {
  id: 7, disciplina: 'CIVIL', actividadId: 1, resultado: 'REQUIERE_INTERVENCION', fecha: '2026-10-12',
  estacionNombre: 'Duitama', observaciones: 'Fisura en el muro norte.',
};

/** Auditoría H-29: Escape o un clic afuera no deben borrar lo que el supervisor ya escribió. */
describe('CrearOrdenModal · cierre', () => {
  let cerrado;
  beforeEach(() => {
    cerrado = vi.fn();
    const { component } = render(CrearOrdenModal, { props: { hallazgo } });
    component.$on('close', cerrado);
  });

  it('sin nada escrito, Escape cierra', async () => {
    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(cerrado).toHaveBeenCalledTimes(1);
  });

  it('con instrucciones escritas, Escape no cierra; Cancelar sí', async () => {
    const instrucciones = await screen.findByPlaceholderText(/Qué hay que hacer/);
    await fireEvent.input(instrucciones, { target: { value: 'Sellar la fisura con mortero epóxico.' } });

    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(cerrado).not.toHaveBeenCalled();

    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(cerrado).toHaveBeenCalledTimes(1);
  });
});

describe('CrearOrdenModal · actividad escrita', () => {
  async function escribir(texto) {
    render(CrearOrdenModal, { props: { hallazgo: { ...hallazgo, actividadId: null } } });
    const lista = await screen.findByLabelText('¿Qué actividad?');
    await fireEvent.change(lista, { target: { value: 'otra' } });
    await fireEvent.input(screen.getByLabelText('Actividad escrita'), { target: { value: texto } });
  }

  it('avisa si lo escrito ya existe (sin tildes ni mayúsculas) y deja usarla', async () => {
    await escribir('CAMBIO de  sello');
    expect(screen.getByText(/Ya existe «Cambio de sello»: elígela de la lista\./)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Usar «Cambio de sello»' }));
    expect(screen.getByLabelText('¿Qué actividad?').value).toBe('2');
    expect(screen.queryByLabelText('Actividad escrita')).toBeNull();
  });

  it('si es distinta no avisa', async () => {
    await escribir('Cambio de la válvula de pie');
    expect(screen.queryByText(/Ya existe/)).toBeNull();
  });
});

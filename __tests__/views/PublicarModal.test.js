import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    resumenBorrador: vi.fn(),
    publicar: vi.fn(),
    solicitarPublicacion: vi.fn(),
    responderSolicitud: vi.fn(),
  },
}));

import PublicarModal from '../../components/views/subestaciones/cronograma/PublicarModal.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';

describe('PublicarModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    substationAdmin.resumenBorrador.mockResolvedValue({
      altas: 1, bajas: 0, estacionesAfectadas: 1,
      porEstacion: [{ estacionId: 1, estacionNombre: 'Cuche', cambios: [{ citaId: 9, mes: 11, actividadNombre: 'Muros', tipo: 'ALTA' }] }],
    });
    substationAdmin.publicar.mockReturnValue(new Promise(() => {})); // queda en curso
  });

  it('un doble o triple clic en "Publicar a móvil" publica una sola vez', async () => {
    render(PublicarModal, { props: { anio: 2026, anioActual: 2026 } });
    const boton = await screen.findByRole('button', { name: 'Publicar a móvil' });
    await vi.waitFor(() => expect(boton.disabled).toBe(false));

    boton.click();
    boton.click();
    boton.click();

    expect(substationAdmin.publicar).toHaveBeenCalledTimes(1);
  });

  it('una cita sin mes se nombra «Sin mes» en el resumen', async () => {
    substationAdmin.resumenBorrador.mockResolvedValue({
      altas: 1, bajas: 0, estacionesAfectadas: 1,
      porEstacion: [{ estacionId: 1, estacionNombre: 'Cuche', cambios: [{ citaId: 9, mes: null, actividadNombre: 'Muros', tipo: 'ALTA' }] }],
    });
    render(PublicarModal, { props: { anio: 2026, anioActual: 2026 } });
    expect(await screen.findByText(/\+1 · Sin mes · Muros/)).toBeTruthy();
  });

  it('pedir aprobación exige decir por qué', async () => {
    substationAdmin.solicitarPublicacion.mockResolvedValue({ id: 1 });
    render(PublicarModal, { props: { anio: 2026, anioActual: 2026, modo: 'solicitar', esModificacion: true } });
    await screen.findByText(/Muros/);
    const boton = screen.getByRole('button', { name: 'Pedir aprobación' });
    expect(boton.disabled).toBe(true);
    await fireEvent.input(screen.getByRole('textbox'), { target: { value: ' Bomba en reparación ' } });
    expect(boton.disabled).toBe(false);
    await fireEvent.click(boton);
    expect(substationAdmin.solicitarPublicacion).toHaveBeenCalledWith(2026, 'Bomba en reparación');
  });

  it('el administrador aprueba sin comentario, pero para no aprobar dice por qué', async () => {
    substationAdmin.responderSolicitud.mockResolvedValue({});
    const solicitud = { id: 7, solicitadaPor: 'Laura', comentario: 'Cambio de turno' };
    render(PublicarModal, { props: { anio: 2026, anioActual: 2026, modo: 'responder', solicitud } });
    await screen.findByText(/Muros/);
    expect(screen.getByText('Cambio de turno')).toBeTruthy();
    await fireEvent.click(screen.getByText('No aprobar…'));
    expect(screen.getByRole('button', { name: 'No aprobar' }).disabled).toBe(true);
    await fireEvent.click(screen.getByText('Volver'));
    await fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    await waitFor(() => expect(substationAdmin.responderSolicitud).toHaveBeenCalledWith(7, 'aprobar', null));
  });
});

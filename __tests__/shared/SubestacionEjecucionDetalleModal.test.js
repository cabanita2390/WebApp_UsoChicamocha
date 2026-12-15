import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { tick } from 'svelte';
import SubestacionEjecucionDetalleModal from '../../components/shared/SubestacionEjecucionDetalleModal.svelte';

vi.mock('../../stores/api.js', () => ({
  getFileUrl: vi.fn((path) => `http://api.test${path}`),
}));

vi.mock('../../stores/ui.js', () => ({
  ui: {
    openImageModal: vi.fn(),
    setImageModalLoading: vi.fn(),
    setImageModalUrls: vi.fn(),
  },
}));

import { ui } from '../../stores/ui.js';

const ejecucionBase = {
  id: 42,
  estacionNombre: 'Duitama',
  fecha: '2026-05-14',
  mesEjecucion: 5,
  semanaEjecucion: 2,
  tipoMantenimiento: 'PREVENTIVO',
  tipoActividad: 'INSPECCION',
  actividadNombre: 'Pintura muros',
  descripcionLibre: null,
  esProgramada: true,
  resultado: 'CON_HALLAZGOS',
  responsable: 'Juan Carlos Ochoa',
  observaciones: 'Se encontraron fisuras menores en el muro sur.',
  evidenciaPendiente: false,
  evidencias: [],
  ediciones: [],
};

describe('SubestacionEjecucionDetalleModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el loader mientras carga o si todavía no hay ejecución', () => {
    const { container } = render(SubestacionEjecucionDetalleModal, { props: { ejecucion: null, isLoading: true } });
    expect(container.querySelector('.modal-loading')).toBeTruthy();
    expect(screen.queryByText('Detalle de ejecución')).toBeNull();
  });

  it('muestra el motivo del retraso solo si la visita lo trae', () => {
    const { unmount } = render(SubestacionEjecucionDetalleModal, { props: { ejecucion: ejecucionBase } });
    expect(screen.queryByText('Motivo del retraso')).toBeNull();
    unmount();
    const r1 = render(SubestacionEjecucionDetalleModal, { props: { ejecucion: { ...ejecucionBase, motivoRetraso: 'Lluvia' } } });
    expect(screen.getByText('Motivo del retraso')).toBeTruthy();
    expect(screen.getByText('Lluvia')).toBeTruthy();
    r1.unmount();
    render(SubestacionEjecucionDetalleModal, { props: { ejecucion: { ...ejecucionBase, motivoRetrasoDetalle: 'Paro vial' } } });
    expect(screen.getByText('Otro: Paro vial')).toBeTruthy();
  });

  it('muestra los datos principales de la ejecución', () => {
    render(SubestacionEjecucionDetalleModal, { props: { ejecucion: ejecucionBase, isLoading: false } });
    expect(screen.getByText('Detalle de ejecución')).toBeTruthy();
    expect(screen.getByText('Pintura muros')).toBeTruthy();
    expect(screen.getByText('Juan Carlos Ochoa')).toBeTruthy();
    expect(screen.getByText('Se encontraron fisuras menores en el muro sur.')).toBeTruthy();
    expect(screen.getByText('Con hallazgos')).toBeTruthy();
  });

  it('muestra la descripción libre cuando no hay actividad de catálogo (registro no programado)', () => {
    render(SubestacionEjecucionDetalleModal, {
      props: { ejecucion: { ...ejecucionBase, actividadNombre: null, descripcionLibre: 'Corrección de hallazgo puntual' }, isLoading: false },
    });
    expect(screen.getByText('Corrección de hallazgo puntual')).toBeTruthy();
  });

  it('muestra el aviso de evidencia pendiente solo cuando el backend lo marca', async () => {
    const { component } = render(SubestacionEjecucionDetalleModal, {
      props: { ejecucion: { ...ejecucionBase, evidenciaPendiente: true }, isLoading: false },
    });
    expect(screen.getByText(/todavía no tiene fotos de evidencia/)).toBeTruthy();

    component.$set({ ejecucion: { ...ejecucionBase, evidenciaPendiente: false } });
    await tick();
    expect(screen.queryByText(/todavía no tiene fotos de evidencia/)).toBeNull();
  });

  it('muestra "sin fotos"/"sin ediciones" cuando vienen vacías', () => {
    render(SubestacionEjecucionDetalleModal, { props: { ejecucion: ejecucionBase, isLoading: false } });
    expect(screen.getByText('Sin fotos de evidencia.')).toBeTruthy();
    expect(screen.getByText('Sin ediciones registradas.')).toBeTruthy();
  });

  it('renderiza la galería de evidencia y agrega el prefijo /uploads/ si la ruta no lo trae (compatibilidad con evidencia anterior a V40)', () => {
    render(SubestacionEjecucionDetalleModal, {
      props: {
        ejecucion: {
          ...ejecucionBase,
          evidencias: [
            { rutaArchivo: '/uploads/subestaciones/ejecuciones/42/a.jpg', nombreOriginal: 'a.jpg' },
            { rutaArchivo: 'subestaciones/ejecuciones/42/b.jpg', nombreOriginal: 'b.jpg' },
          ],
        },
        isLoading: false,
      },
    });

    const imgs = screen.getAllByRole('img');
    expect(imgs).toHaveLength(2);
    expect(imgs[0].src).toBe('http://api.test/uploads/subestaciones/ejecuciones/42/a.jpg');
    expect(imgs[1].src).toBe('http://api.test/uploads/subestaciones/ejecuciones/42/b.jpg');
  });

  it('abre la galería del visor de imágenes global al hacer clic en una miniatura', async () => {
    render(SubestacionEjecucionDetalleModal, {
      props: {
        ejecucion: { ...ejecucionBase, evidencias: [{ rutaArchivo: '/uploads/a.jpg', nombreOriginal: 'a.jpg' }] },
        isLoading: false,
      },
    });

    await fireEvent.click(screen.getByRole('img', { name: 'a.jpg' }).parentElement);

    expect(ui.openImageModal).toHaveBeenCalled();
    expect(ui.setImageModalUrls).toHaveBeenCalledWith([{ url: 'http://api.test/uploads/a.jpg', name: 'a.jpg' }]);
  });

  it('muestra el historial de ediciones cuando existen', () => {
    render(SubestacionEjecucionDetalleModal, {
      props: {
        ejecucion: { ...ejecucionBase, ediciones: [{ usuario: 'admin', motivo: 'Se corrigió el resultado tras revisión en campo', editadoEn: '2026-05-20T10:30:00' }] },
        isLoading: false,
      },
    });
    expect(screen.getByText('admin corrigió el registro')).toBeTruthy();
    expect(screen.getByText(/Se corrigió el resultado tras revisión en campo/)).toBeTruthy();
  });

  it('dispara el evento close al hacer clic en el botón cerrar del pie, en el overlay y con la tecla Escape', async () => {
    const { component, container } = render(SubestacionEjecucionDetalleModal, { props: { ejecucion: ejecucionBase, isLoading: false } });
    const onClose = vi.fn();
    component.$on('close', onClose);

    await fireEvent.click(container.querySelector('.btn-close'));
    expect(onClose).toHaveBeenCalledTimes(1);

    await fireEvent.click(container.querySelector('.overlay'));
    expect(onClose).toHaveBeenCalledTimes(2);

    await fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('el botón ✕ de la cabecera también cierra el modal', async () => {
    const { component, container } = render(SubestacionEjecucionDetalleModal, { props: { ejecucion: ejecucionBase, isLoading: false } });
    const onClose = vi.fn();
    component.$on('close', onClose);

    await fireEvent.click(container.querySelector('.close-btn'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('no cierra al hacer clic dentro del modal (solo el overlay debe cerrar)', async () => {
    const { component, container } = render(SubestacionEjecucionDetalleModal, { props: { ejecucion: ejecucionBase, isLoading: false } });
    const onClose = vi.fn();
    component.$on('close', onClose);

    await fireEvent.click(container.querySelector('.modal'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Eléctrico: muestra qué se intervino, con el texto de "Otro"', () => {
    render(SubestacionEjecucionDetalleModal, { ejecucion: { ...ejecucionBase, disciplina: 'ELECTRICO',
      conjuntos: [{ id: 1, nombre: 'Gabinetes de control' }], elementos: [{ id: 4, nombre: 'Breaker' }],
      conjuntoOtro: null, elementoOtro: 'Celda de medida' } });

    expect(screen.getByText('Qué se intervino')).toBeTruthy();
    expect(screen.getByText('Gabinetes de control')).toBeTruthy();
    expect(screen.getByText('Breaker')).toBeTruthy();
    expect(screen.getByText('Otro: Celda de medida')).toBeTruthy();
  });

  it('Eléctrico: un grupo por conjunto con sus elementos y el texto de los que lo piden', () => {
    render(SubestacionEjecucionDetalleModal, { ejecucion: { ...ejecucionBase, disciplina: 'ELECTRICO',
      conjuntos: [{ id: 7, nombre: 'Transformador' }, { id: 1, nombre: 'Subestación' }, { id: 9, nombre: 'Postes' }],
      elementos: [
        { id: 4, nombre: 'Fusibles', conjuntoId: 1, conjuntoNombre: 'Subestación', detalle: null },
        { id: 4, nombre: 'Fusibles', conjuntoId: 7, conjuntoNombre: 'Transformador', detalle: null },
        { id: 5, nombre: 'Estado físico', conjuntoId: 7, conjuntoNombre: 'Transformador', detalle: 'Con óxido' },
      ],
      conjuntoOtro: null, elementoOtro: null } });

    expect(screen.getByText('Transformador')).toBeTruthy();
    expect(screen.getByText('Subestación')).toBeTruthy();
    expect(screen.getAllByText('Fusibles').length).toBe(2);
    expect(screen.getByText('Estado físico: Con óxido')).toBeTruthy();
    expect(screen.getByText('Sin elementos marcados')).toBeTruthy();
    expect(screen.queryByText('Sin conjunto')).toBeNull();
  });

  it('con hallazgo resalta el elemento donde está el problema y lo que le encontraron', () => {
    render(SubestacionEjecucionDetalleModal, { ejecucion: { ...ejecucionBase, disciplina: 'ELECTRICO', resultado: 'CON_HALLAZGOS',
      conjuntos: [{ id: 6, nombre: 'Motores' }],
      elementos: [
        { id: 31, nombre: 'Borneras de potencia', conjuntoId: 6, equipoNombre: 'Motor 4', conHallazgo: true, hallazgoDetalle: 'Borne T2 recalentado' },
        { id: 32, nombre: 'Cableado y conexiones', conjuntoId: 6, equipoNombre: 'Motor 2', conHallazgo: false },
      ] } });
    const conProblema = screen.getByText('Borneras de potencia', { exact: false }).closest('.chip-item');
    expect(conProblema.classList.contains('problema')).toBe(true);
    expect(conProblema.textContent).toContain('problema: Borne T2 recalentado');
    expect(screen.getByText('Cableado y conexiones').closest('.chip-item').classList.contains('problema')).toBe(false);
  });

  it('muestra la disciplina con su nombre visible', () => {
    render(SubestacionEjecucionDetalleModal, { ejecucion: { ...ejecucionBase, disciplina: 'ELECTRICO', conjuntos: [], elementos: [] } });

    expect(screen.getByText('Disciplina')).toBeTruthy();
    expect(screen.getByText('Eléctrico')).toBeTruthy();
  });

  it('Eléctrico sin nada marcado dice "No aplica"; Civil no muestra la sección', () => {
    const { unmount } = render(SubestacionEjecucionDetalleModal, { ejecucion: { ...ejecucionBase, disciplina: 'ELECTRICO', conjuntos: [], elementos: [] } });
    expect(screen.getByText(/No aplica/)).toBeTruthy();
    unmount();

    render(SubestacionEjecucionDetalleModal, { ejecucion: { ...ejecucionBase, disciplina: 'CIVIL', conjuntos: [], elementos: [] } });
    expect(screen.queryByText('Qué se intervino')).toBeNull();
  });
});

describe('SubestacionEjecucionDetalleModal: Electromecánico (V59)', () => {
  it('muestra lo medido y los componentes críticos junto a su elemento', () => {
    render(SubestacionEjecucionDetalleModal, {
      props: {
        isLoading: false,
        ejecucion: {
          ...ejecucionBase, disciplina: 'ELECTROMECANICO', resultado: 'CONFORME',
          conjuntos: [{ id: 60, nombre: 'Motor' }],
          elementos: [
            { id: 1, nombre: 'Alineación láser', conjuntoId: 60, equipoNombre: 'Motor eléctrico 1', critico: false, medidas: [
              { medidaId: 1, nombre: 'Desalineación horizontal inicial', unidad: 'mm', valor: '0.12' },
              { medidaId: 2, nombre: 'Pata coja', unidad: null, valor: 'SI' },
            ] },
            { id: 2, nombre: 'Rodamientos', conjuntoId: 60, equipoNombre: 'Motor eléctrico 1', critico: true, medidas: [] },
          ],
        },
      },
    });
    expect(screen.getByText('Desalineación horizontal inicial 0.12 mm; Pata coja Sí', { exact: false })).toBeTruthy();
    expect(screen.getByText('· crítico')).toBeTruthy();
    expect(screen.getAllByText('· crítico')).toHaveLength(1);
  });

  it('cómo quedó cada elemento, las medidas por grupo y el crítico escrito (V61)', () => {
    render(SubestacionEjecucionDetalleModal, {
      props: {
        isLoading: false,
        ejecucion: {
          ...ejecucionBase, disciplina: 'ELECTROMECANICO', resultado: 'CONFORME',
          conjuntos: [{ id: 60, nombre: 'Motor' }],
          elementos: [
            { id: 1, nombre: 'Alineación láser', conjuntoId: 60, estado: 'REGULAR', medidas: [
              { medidaId: 1, nombre: 'Horizontal', unidad: 'mm', valor: '0.42', grupo: 'Antes de alinear' },
              { medidaId: 2, nombre: 'Vertical', unidad: 'mm', valor: '0.10', grupo: 'Antes de alinear' },
              { medidaId: 3, nombre: 'Horizontal', unidad: 'mm', valor: '0.03', grupo: 'Después de alinear' },
            ] },
            { id: 2, nombre: 'Rodamientos', conjuntoId: 60, estado: null, medidas: [] },
          ],
          criticoOtro: 'Acople del ventilador', criticoOtroVisto: false,
        },
      },
    });
    expect(screen.getByText('· Regular')).toBeTruthy();
    expect(screen.queryByText('· Bueno')).toBeNull();
    expect(screen.getByText('Antes de alinear: Horizontal 0.42 mm; Vertical 0.10 mm · Después de alinear: Horizontal 0.03 mm', { exact: false })).toBeTruthy();
    expect(screen.getByText('Acople del ventilador', { exact: false })).toBeTruthy();
    expect(screen.getByText('Por revisar')).toBeTruthy();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import EjecucionPagina from '../../components/views/subestaciones/ejecucion/EjecucionPagina.svelte';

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
  disciplina: 'CIVIL',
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

const pagina = (ejecucion, extra = {}) => render(EjecucionPagina, { props: { ejecucion, isLoading: false, ...extra } });

describe('EjecucionPagina', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el cargando mientras llega la visita, con «Volver» disponible', () => {
    const { container } = render(EjecucionPagina, { props: { ejecucion: null, isLoading: true, volverTexto: 'Volver a Ejecuciones' } });
    expect(document.querySelector('.cargando')).toBeTruthy();
    expect(screen.getByText('← Volver a Ejecuciones')).toBeTruthy();
    expect(container.textContent).not.toContain('Observaciones');
  });

  it('encabezado con estación, fecha, resultado, disciplina y actividad; resumen con los datos de la visita', () => {
    pagina(ejecucionBase);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Duitama · 14 de mayo de 2026');
    expect(screen.getByText('Con hallazgos')).toBeTruthy();
    expect(screen.getByText('Civil · Pintura muros')).toBeTruthy();
    expect(screen.getByText('Juan Carlos Ochoa')).toBeTruthy();
    expect(screen.getByText('Se encontraron fisuras menores en el muro sur.')).toBeTruthy();
    expect(screen.getByText('Mayo · Semana 2')).toBeTruthy();
  });

  it('sin actividad de catálogo muestra la descripción libre', () => {
    pagina({ ...ejecucionBase, actividadNombre: null, descripcionLibre: 'Corrección de hallazgo puntual' });
    expect(screen.getByText('Civil · Corrección de hallazgo puntual')).toBeTruthy();
  });

  it('muestra el motivo del retraso solo si la visita lo trae', () => {
    const r = pagina(ejecucionBase);
    expect(screen.queryByText('Motivo del retraso')).toBeNull();
    r.unmount();
    const r1 = pagina({ ...ejecucionBase, motivoRetraso: 'Lluvia' });
    expect(screen.getByText('Lluvia')).toBeTruthy();
    r1.unmount();
    pagina({ ...ejecucionBase, motivoRetrasoDetalle: 'Paro vial' });
    expect(screen.getByText('Otro: Paro vial')).toBeTruthy();
  });

  it('avisa la evidencia pendiente solo cuando el backend la marca', () => {
    const r = pagina({ ...ejecucionBase, evidenciaPendiente: true });
    expect(screen.getByText(/todavía no tiene fotos de evidencia/)).toBeTruthy();
    r.unmount();
    pagina(ejecucionBase);
    expect(screen.queryByText(/todavía no tiene fotos de evidencia/)).toBeNull();
  });

  it('dice «sin fotos» y «sin ediciones» cuando vienen vacías', () => {
    pagina(ejecucionBase);
    expect(screen.getByText('Sin fotos de evidencia.')).toBeTruthy();
    expect(screen.getByText('Historial de ediciones (0)')).toBeTruthy();
    expect(screen.getByText('Sin ediciones registradas.')).toBeTruthy();
  });

  it('las fotos llevan el prefijo /uploads/ aunque la ruta vieja no lo traiga, y abren el visor', async () => {
    pagina({ ...ejecucionBase, evidencias: [
      { id: 1, rutaArchivo: 'subestaciones/ejecuciones/42/a.jpg', nombreOriginal: 'a.jpg' },
      { id: 2, rutaArchivo: '/uploads/subestaciones/ejecuciones/42/b.jpg', nombreOriginal: 'b.jpg' },
    ] });
    const imgs = document.querySelectorAll('.foto img');
    expect(imgs).toHaveLength(2);
    expect(imgs[0].src).toBe('http://api.test/uploads/subestaciones/ejecuciones/42/a.jpg');
    expect(imgs[1].src).toBe('http://api.test/uploads/subestaciones/ejecuciones/42/b.jpg');
    await fireEvent.click(document.querySelector('.foto'));
    expect(ui.openImageModal).toHaveBeenCalled();
    expect(ui.setImageModalUrls).toHaveBeenCalledWith([
      { url: 'http://api.test/uploads/subestaciones/ejecuciones/42/a.jpg', name: 'a.jpg' },
      { url: 'http://api.test/uploads/subestaciones/ejecuciones/42/b.jpg', name: 'b.jpg' },
    ]);
  });

  it('muestra el historial de ediciones', () => {
    pagina({ ...ejecucionBase, ediciones: [{ usuario: 'admin', motivo: 'Se corrigió el resultado tras revisión en campo', editadoEn: '2026-05-15T10:00:00' }] });
    expect(screen.getByText('Historial de ediciones (1)')).toBeTruthy();
    expect(screen.getByText('admin corrigió el registro')).toBeTruthy();
    expect(screen.getByText(/Se corrigió el resultado tras revisión en campo/)).toBeTruthy();
  });

  it('«Volver» y Escape regresan (por el historial del navegador, así «atrás» también funciona)', async () => {
    const onClose = vi.fn();
    const r = pagina(ejecucionBase);
    r.component.$on('close', onClose);
    await fireEvent.click(screen.getByText('← Volver'));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    r.unmount();

    const onClose2 = vi.fn();
    const r2 = pagina(ejecucionBase);
    r2.component.$on('close', onClose2);
    await fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(onClose2).toHaveBeenCalledTimes(1));
  });

  it('Civil no muestra «Qué se hizo»; Eléctrico sin nada marcado dice «No aplica»', () => {
    const r = pagina(ejecucionBase);
    expect(screen.queryByText('Qué se hizo')).toBeNull();
    r.unmount();
    pagina({ ...ejecucionBase, disciplina: 'ELECTRICO', conjuntos: [], elementos: [] });
    expect(screen.getByText(/No aplica/)).toBeTruthy();
  });
});

describe('EjecucionPagina: qué se hizo', () => {
  it('Eléctrico: una tarjeta por conjunto o equipo, con el texto que pide el elemento y sin columnas que no usa', () => {
    pagina({ ...ejecucionBase, disciplina: 'ELECTRICO',
      conjuntos: [{ id: 7, nombre: 'Transformador' }, { id: 1, nombre: 'Subestación' }, { id: 9, nombre: 'Postes' }],
      elementos: [
        { id: 4, nombre: 'Fusibles', conjuntoId: 1 },
        { id: 4, nombre: 'Fusibles', conjuntoId: 7 },
        { id: 5, nombre: 'Estado físico', conjuntoId: 7, detalle: 'Con óxido' },
      ],
      elementoOtro: 'Celda de medida' });
    expect(screen.getByText('Transformador')).toBeTruthy();
    expect(screen.getByText('Subestación')).toBeTruthy();
    expect(screen.getAllByText('Fusibles')).toHaveLength(2);
    expect(screen.getByText('Con óxido')).toBeTruthy();
    expect(screen.getByText('Sin elementos marcados.')).toBeTruthy();
    expect(screen.getByText('Otro: Celda de medida')).toBeTruthy();
    expect(screen.queryByText('Estado')).toBeNull();
    expect(screen.queryByText('Medidas')).toBeNull();
  });

  it('con hallazgo marca la fila del elemento con el problema y lo que le encontraron', () => {
    pagina({ ...ejecucionBase, disciplina: 'ELECTRICO',
      conjuntos: [{ id: 6, nombre: 'Motores' }],
      elementos: [
        { id: 31, nombre: 'Borneras de potencia', conjuntoId: 6, equipoId: 4, equipoNombre: 'Motor 4', conHallazgo: true, hallazgoDetalle: 'Borne T2 recalentado' },
        { id: 32, nombre: 'Cableado y conexiones', conjuntoId: 6, equipoId: 2, equipoNombre: 'Motor 2', conHallazgo: false },
      ] });
    const fila = screen.getByText('Borneras de potencia').closest('tr');
    expect(fila.classList.contains('con-problema')).toBe(true);
    expect(fila.textContent).toContain('Borne T2 recalentado');
    expect(screen.getByText('Cableado y conexiones').closest('tr').classList.contains('con-problema')).toBe(false);
    expect(screen.getByText('Motor 4')).toBeTruthy();
    expect(screen.getByText('Motor 2')).toBeTruthy();
  });

  it('Electromecánico: estado, medidas por grupo, crítico, repuesto con su próximo cambio y horas del equipo', () => {
    pagina({ ...ejecucionBase, disciplina: 'ELECTROMECANICO', resultado: 'CONFORME',
      conjuntos: [{ id: 60, nombre: 'Grupo motor-bomba' }],
      elementos: [
        { id: 1, nombre: 'Alineación láser', conjuntoId: 60, equipoId: 10, equipoNombre: 'Motor eléctrico 1', estado: 'REGULAR', medidas: [
          { nombre: 'Horizontal', unidad: 'mm', valor: '0.42', grupo: 'Antes de alinear' },
          { nombre: 'Horizontal', unidad: 'mm', valor: '0.03', grupo: 'Después de alinear' },
        ] },
        { id: 2, nombre: 'Rodamientos', conjuntoId: 60, equipoId: 10, equipoNombre: 'Motor eléctrico 1', critico: true, estado: 'BUENO' },
      ],
      repuestos: [{ id: 5, equipoId: 10, equipoNombre: 'Motor eléctrico 1', conjuntoId: 60, elementoId: 2, elementoNombre: 'Rodamientos',
        repuestoNombre: 'Rodamiento 6309', cantidad: 2, unidad: 'unidad', proximoCambioFecha: '2027-12-01', porRevisar: true }],
      lecturasHoras: [{ equipoId: 10, equipoNombre: 'Motor eléctrico 1', horas: 1500, sospechosa: true }],
      criticoOtro: 'Acople del ventilador', criticoOtroVisto: false });
    expect(screen.getByText('Regular')).toBeTruthy();
    expect(screen.getByText('Antes de alinear: Horizontal 0.42 mm · Después de alinear: Horizontal 0.03 mm')).toBeTruthy();
    expect(screen.getAllByText('crítico')).toHaveLength(1);
    const rod = screen.getByText('Rodamientos').closest('tr');
    expect(rod.textContent).toContain('Rodamiento 6309 · 2 unidades');
    expect(rod.textContent).toContain('Próximo cambio: 01/12/2027');
    expect(rod.textContent).toContain('Por revisar');
    expect(document.querySelector('.horas').textContent).toContain('no cuadra con la lectura anterior');
    expect(screen.getByText('Acople del ventilador', { exact: false })).toBeTruthy();
  });

  it('los solo revisados van plegados con su resumen; se abren solos si alguno tiene el problema', () => {
    pagina({ ...ejecucionBase, disciplina: 'ELECTROMECANICO', resultado: 'CONFORME',
      conjuntos: [{ id: 60, nombre: 'Motor' }, { id: 61, nombre: 'Bomba' }],
      elementos: [
        { id: 1, nombre: 'Rodamientos', conjuntoId: 60, estado: 'MALO', intervenido: true },
        { id: 2, nombre: 'Acople', conjuntoId: 60, estado: 'BUENO', intervenido: false },
        { id: 3, nombre: 'Sello', conjuntoId: 60, estado: 'MALO', intervenido: false, conHallazgo: true, hallazgoDetalle: 'gotea' },
        { id: 4, nombre: 'Eje', conjuntoId: 61, estado: 'REGULAR', intervenido: false },
      ] });
    const [motor, bomba] = document.querySelectorAll('details.revisados');
    expect(motor.querySelector('summary').textContent).toBe('2 solo revisados · 1 Bueno, 1 Malo');
    expect(motor.open).toBe(true);
    expect(motor.textContent).toContain('gotea');
    expect(bomba.querySelector('summary').textContent).toBe('1 solo revisado · 1 Regular');
    expect(bomba.open).toBe(false);
    // El conjunto donde no se trabajó nada lo dice en su encabezado.
    expect(screen.getAllByText('No se trabajó: solo se calificó')).toHaveLength(1);
    expect(screen.queryByText('Sin elementos marcados.')).toBeNull();
  });
});

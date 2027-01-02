import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    hojaVidaEstacion: vi.fn(),
    hojaVidaEquipo: vi.fn(),
    visitasDeEquipo: vi.fn(),
    obtenerEjecucion: vi.fn(),
    listarEquipos: vi.fn(),
  },
}));
// El botón de Excel tiene sus propias pruebas: aquí solo importa que esté.
vi.mock('../../stores/reportes.js', () => ({ catalogoReportes: vi.fn(async () => []), descargarReporte: vi.fn() }));

import HojaVidaEstacion from '../../components/views/subestaciones/hojaVida/HojaVidaEstacion.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { get } from 'svelte/store';

const DISCIPLINAS_INICIALES = get(disciplinas);

const FILAS = [
  { equipoId: 1, nombre: 'Transformador', conjuntoId: 7, conjuntoNombre: 'Transformador', compartido: false,
    estado: 'HALLAZGO_ABIERTO', ultimaVisita: '2026-03-15', visitasAnio: 4,
    proximoCambio: { repuestoNombre: 'Sílica gel', elementoNombre: 'Tarro', fecha: '2026-04-12', horas: null, vencido: true, esteMes: false }, horas: null },
  { equipoId: 3, nombre: 'Motor eléctrico 3', conjuntoId: 8, conjuntoNombre: 'Motores', compartido: true,
    estado: 'SIN_NOVEDAD', ultimaVisita: '2026-03-22', visitasAnio: 3,
    proximoCambio: { repuestoNombre: 'Terminal de ojo 4/0', elementoNombre: 'Borneras', fecha: '2026-09-22', horas: null, vencido: false, esteMes: false }, horas: 1240 },
  { equipoId: 2, nombre: 'Motor eléctrico 1', conjuntoId: 8, conjuntoNombre: 'Motores', compartido: true,
    estado: 'SIN_VISITAS', ultimaVisita: null, visitasAnio: 0, proximoCambio: null, horas: 1100 },
];
const ESTACION = {
  estacionId: 5, estacionNombre: 'Ayalas', disciplina: 'ELECTRICO', anio: 2026,
  cifras: { equipos: 3, compartidos: 2, visitas: 7, ultimaVisita: '2026-03-22', hallazgosAbiertos: 1, repuestosVencidos: 1, repuestosEsteMes: 0 },
  equipos: FILAS,
};
const MOTOR3 = {
  equipo: { id: 3, estacionId: 5, estacionNombre: 'Ayalas', conjuntoId: 8, conjuntoNombre: 'Motores', nombre: 'Motor eléctrico 3',
    origen: 'SCRIPT', disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], llevaHoras: true, marca: 'Siemens', serie: '811812',
    activo: true, ultimaLecturaHoras: 1240, ultimaLecturaFecha: '2026-03-22' },
  estado: 'HALLAZGO_ABIERTO',
  atencion: ['Hallazgo abierto desde el 15/03/2026: borne T2 recalentado. Orden OT-EB-00231 asignada a Andrés Vargas.'],
  ultimaVisita: '2026-03-22', visitasAnio: 3, hallazgosAbiertos: 1,
  proximoCambio: { repuestoNombre: 'Terminal de ojo 4/0', elementoNombre: 'Borneras', fecha: '2026-09-22', horas: null, vencido: false, esteMes: false },
  elementos: [
    { elementoId: 31, nombre: 'Borneras de potencia', vecesAnio: 3, ultimaVez: '2026-03-22', ultimaNota: 'Borne T2 recalentado',
      repuestos: 'Terminal de ojo 4/0', historia: [
        { fecha: '2026-03-22', ejecucionId: 90, origen: 'Orden OT-EB-00231', nota: null, repuesto: 'Terminal de ojo 4/0 · 1 unidad', responsable: 'Andrés Vargas' },
      ] },
    { elementoId: 32, nombre: 'Puesta a tierra', vecesAnio: 0, ultimaVez: null, ultimaNota: null, repuestos: null, historia: [] },
  ],
  repuestos: [
    { fecha: '2026-03-22', ejecucionId: 90, origen: 'Orden OT-EB-00231', repuesto: 'Terminal de ojo 4/0', elemento: 'Borneras de potencia',
      cantidad: '1 unidad', vidaUtil: '6 meses', proximoCambioFecha: '2026-09-22', proximoCambioHoras: null, estado: 'AL_DIA', porRevisar: false },
  ],
};
const VISITAS = {
  totalElements: 1, totalPages: 1,
  content: [{ ejecucionId: 90, fecha: '2026-03-22', inicio: '2026-03-18', origen: 'Orden OT-EB-00231', disciplina: 'ELECTRICO',
    actividad: 'Cambio de terminal', tipoActividad: 'MANTENIMIENTO', tipoMantenimiento: 'CORRECTIVO',
    elementos: 'Borneras de potencia', resultado: 'CONFORME', observaciones: 'Se cambia terminal', seguimiento: null,
    repuestos: 'Terminal de ojo 4/0 · 1 unidad', horas: 1240, responsable: 'Andrés Vargas' }],
};

describe('Hoja de vida de una estación', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    substationAdmin.hojaVidaEstacion.mockResolvedValue(ESTACION);
    substationAdmin.hojaVidaEquipo.mockResolvedValue(MOTOR3);
    substationAdmin.visitasDeEquipo.mockResolvedValue(VISITAS);
    substationAdmin.listarEquipos.mockResolvedValue([]);
    disciplinas.set(DISCIPLINAS_INICIALES);
  });

  it('muestra las cifras, la tabla en el orden del servidor y la leyenda de estados', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    expect(await screen.findByText('Transformador', { selector: '.nombre' })).toBeTruthy();
    expect(substationAdmin.hojaVidaEstacion).toHaveBeenCalledWith(5, 'ELECTRICO', 2026);
    const nombres = [...document.querySelectorAll('.sub-tr .nombre')].map((n) => n.firstChild.textContent.trim());
    expect(nombres).toEqual(['Transformador', 'Motor eléctrico 3', 'Motor eléctrico 1']);
    expect(screen.getByText('Sílica gel · 12/04/2026 (vencido)')).toBeTruthy();
    expect(screen.getByText(/Lo que necesita atención va primero/)).toBeTruthy();
    expect(screen.getAllByText('compartido').length).toBe(2);
  });

  it('los filtros rápidos dejan ver solo lo que necesita atención o lo que no tiene visitas', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await screen.findByText('Transformador', { selector: '.nombre' });

    await fireEvent.click(screen.getByRole('button', { name: 'Necesitan atención (1)' }));
    expect(document.querySelectorAll('.sub-tr').length).toBe(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Sin visitas (1)' }));
    expect(screen.getByText('Motor eléctrico 1', { selector: '.nombre' })).toBeTruthy();
    expect(document.querySelectorAll('.sub-tr').length).toBe(1);
  });

  it('al hacer clic en un equipo abre su hoja de vida en un modal que no se cierra al hacer clic afuera', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));

    const modal = await screen.findByRole('dialog', { name: 'Hoja de vida · Motor eléctrico 3' });
    expect(substationAdmin.hojaVidaEquipo).toHaveBeenCalledWith(3, 'ELECTRICO', 2026);
    expect(screen.getByText('Necesita atención')).toBeTruthy();
    expect(screen.getByText(/borne T2 recalentado/)).toBeTruthy();
    expect(screen.getByText('Mismo equipo en Electromecánico')).toBeTruthy();
    expect(screen.getByText('2 de 3')).toBeTruthy();

    await fireEvent.click(document.querySelector('.fondo'));
    expect(screen.getByRole('dialog', { name: 'Hoja de vida · Motor eléctrico 3' })).toBe(modal);

    await fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('las pestañas muestran visitas, la historia de cada elemento, los repuestos y la ficha', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog');

    expect(await screen.findByText('Se cambia terminal')).toBeTruthy();
    expect(screen.getByText('Horas: 1.240 h')).toBeTruthy();

    await fireEvent.click(screen.getByRole('tab', { name: 'Elementos (2)' }));
    await fireEvent.click(screen.getByRole('button', { name: /Borneras de potencia/ }));
    expect(screen.getByText('Terminal de ojo 4/0 · 1 unidad')).toBeTruthy();
    expect(screen.getByText('Nunca')).toBeTruthy();

    await fireEvent.click(screen.getByRole('tab', { name: 'Repuestos (1)' }));
    expect(screen.getByText('6 meses')).toBeTruthy();
    expect(screen.getByText('Al día')).toBeTruthy();

    await fireEvent.click(screen.getByRole('tab', { name: 'Datos y ficha' }));
    expect(screen.getByText('Siemens')).toBeTruthy();
    expect(screen.getByText('Carga inicial')).toBeTruthy();
  });

  it('con muchos cambios, la pestaña Repuestos va por páginas', async () => {
    const base = await substationAdmin.hojaVidaEquipo();
    substationAdmin.hojaVidaEquipo.mockResolvedValue({ ...base,
      repuestos: Array.from({ length: 23 }, (_, i) => ({ ...base.repuestos[0], repuesto: `Pieza ${i + 1}` })) });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await fireEvent.click(await screen.findByRole('tab', { name: 'Repuestos (23)' }));
    expect(screen.getByText('Pieza 10')).toBeTruthy();
    expect(screen.queryByText('Pieza 11')).toBeNull();
    expect(screen.getByText('Mostrando 1–10 de 23')).toBeTruthy();
    await fireEvent.click(screen.getByText('Siguiente ›', { selector: '.sub-pie-tabla button' }));
    expect(screen.getByText('Pieza 11')).toBeTruthy();
    expect(screen.queryByText('Pieza 10')).toBeNull();
  });

  it('horas que no cuadran con la lectura anterior se muestran con aviso (tarjeta y visita)', async () => {
    substationAdmin.hojaVidaEquipo.mockResolvedValue({ ...MOTOR3,
      equipo: { ...MOTOR3.equipo, ultimaLecturaHoras: 120, ultimaLecturaSospechosa: true } });
    substationAdmin.visitasDeEquipo.mockResolvedValue({ ...VISITAS,
      content: [{ ...VISITAS.content[0], horas: 120, horasSospechosas: true }] });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog', { name: 'Hoja de vida · Motor eléctrico 3' });
    expect(await screen.findByText('No cuadra con la lectura anterior: revisar')).toBeTruthy();
    expect(await screen.findByText(/no cuadra con la lectura anterior$/)).toBeTruthy();
  });

  it('una visita con hallazgo en otro equipo lo dice sin alarmar', async () => {
    substationAdmin.visitasDeEquipo.mockResolvedValue({ ...VISITAS,
      content: [{ ...VISITAS.content[0], resultado: 'CON_HALLAZGOS', seguimiento: 'Hallazgo en otro equipo: Motor eléctrico 4', hallazgoEnOtroEquipo: true }] });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    const seg = await screen.findByText('Hallazgo en otro equipo: Motor eléctrico 4');
    expect(seg.classList.contains('otro')).toBe(true);
  });

  it('anterior y siguiente pasan al otro equipo sin cerrar', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog');
    await fireEvent.click(screen.getByRole('button', { name: 'Siguiente ›' }));
    await waitFor(() => expect(substationAdmin.hojaVidaEquipo).toHaveBeenLastCalledWith(2, 'ELECTRICO', 2026));
  });

  it('la hoja de vida tiene su propio selector de disciplina y arranca en la primera con equipos (D23)', async () => {
    disciplinas.set([
      { codigo: 'CIVIL', nombre: 'Civil', usaEquipos: false },
      { codigo: 'ELECTRICO', nombre: 'Eléctrico', usaEquipos: true },
      { codigo: 'ELECTROMECANICO', nombre: 'Electromecánico', usaEquipos: true },
    ]);
    render(HojaVidaEstacion, { estacionId: 5, disciplina: null, anio: 2026 });
    await screen.findByText('Transformador', { selector: '.nombre' });
    expect(substationAdmin.hojaVidaEstacion).toHaveBeenLastCalledWith(5, 'ELECTRICO', 2026);
    const selector = screen.getByRole('tablist', { name: 'Disciplina de la hoja de vida' });
    expect(selector.textContent).not.toContain('Civil');

    await fireEvent.click(screen.getByRole('tab', { name: 'Electromecánico' }));
    await waitFor(() => expect(substationAdmin.hojaVidaEstacion).toHaveBeenLastCalledWith(5, 'ELECTROMECANICO', 2026));
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await waitFor(() => expect(substationAdmin.hojaVidaEquipo).toHaveBeenCalledWith(3, 'ELECTROMECANICO', 2026));
  });

  it('con una sola disciplina con equipos no sale el selector; arranca en la del filtro', async () => {
    disciplinas.set([{ codigo: 'ELECTRICO', nombre: 'Eléctrico', usaEquipos: true }]);
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await screen.findByText('Transformador', { selector: '.nombre' });
    expect(screen.queryByRole('tablist', { name: 'Disciplina de la hoja de vida' })).toBeNull();
  });

  it('la bomba de un par dice con qué motor va y usa sus horas (D25)', async () => {
    const BOMBA = { ...MOTOR3, equipo: { ...MOTOR3.equipo, id: 3, nombre: 'Bomba 1', llevaHoras: false, ultimaLecturaHoras: null,
      subsistemaId: 11, subsistemaNombre: 'Línea 1', rolPar: 'BOMBA' } };
    substationAdmin.hojaVidaEquipo.mockResolvedValue(BOMBA);
    substationAdmin.listarEquipos.mockResolvedValue([
      { id: 3, estacionId: 5, nombre: 'Bomba 1', subsistemaId: 11, rolPar: 'BOMBA', activo: true },
      { id: 9, estacionId: 5, nombre: 'Motor 2', subsistemaId: 12, rolPar: 'MOTOR', activo: true, ultimaLecturaHoras: 50 },
      { id: 8, estacionId: 5, nombre: 'Motor 1', subsistemaId: 11, rolPar: 'MOTOR', activo: true,
        ultimaLecturaHoras: 22500, ultimaLecturaFecha: '2026-11-02' },
    ]);
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    expect(await screen.findByText('Va en par con Motor 1')).toBeTruthy();
    expect(substationAdmin.listarEquipos).toHaveBeenCalledWith(5);
    expect(screen.getByText('22.500 h')).toBeTruthy();
    expect(screen.getByText('Las de Motor 1')).toBeTruthy();

    await fireEvent.click(screen.getByRole('tab', { name: 'Datos y ficha' }));
    expect(screen.getByText('Usa las horas de su motor, Motor 1: 22.500 h · leídas el 02/11/2026')).toBeTruthy();
    expect(screen.getByText('Va en par con Motor 1 en Línea 1')).toBeTruthy();
  });

  it('un equipo sin par no pregunta por los equipos de la estación', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog');
    expect(substationAdmin.listarEquipos).not.toHaveBeenCalled();
    expect(screen.queryByText(/Va en par con/)).toBeNull();
  });

  it('la pestaña Elementos dice cómo quedó cada uno la última vez, solo si alguno lo reportó (V61)', async () => {
    substationAdmin.hojaVidaEquipo.mockResolvedValue({ ...MOTOR3, elementos: [
      { ...MOTOR3.elementos[0], estado: 'REGULAR' },
      { ...MOTOR3.elementos[1], estado: null },
    ] });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog');
    await fireEvent.click(screen.getByRole('tab', { name: 'Elementos (2)' }));
    expect(screen.getByRole('columnheader', { name: 'Estado' })).toBeTruthy();
    expect(screen.getByText('Regular')).toBeTruthy();
  });

  it('sin ningún estado reportado no sale la columna', async () => {
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog');
    await fireEvent.click(screen.getByRole('tab', { name: 'Elementos (2)' }));
    expect(screen.queryByRole('columnheader', { name: 'Estado' })).toBeNull();
  });

  it('en la historia de cada elemento sale cómo quedó y «solo revisado»; en Visitas, el otro componente crítico', async () => {
    substationAdmin.hojaVidaEquipo.mockResolvedValue({ ...MOTOR3, elementos: [
      { ...MOTOR3.elementos[0], historia: [
        { fecha: '2026-03-22', ejecucionId: 90, origen: 'Visita', nota: 'Cambiado', repuesto: null, responsable: 'Andrés Vargas', estado: 'REGULAR', intervenido: true },
        { fecha: '2026-02-10', ejecucionId: 91, origen: 'Visita', nota: null, repuesto: null, responsable: 'Andrés Vargas', estado: 'BUENO', intervenido: false },
      ] },
      MOTOR3.elementos[1],
    ] });
    substationAdmin.visitasDeEquipo.mockResolvedValue({ ...VISITAS, content: [{ ...VISITAS.content[0], criticoOtro: 'Acople del ventilador' }] });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await fireEvent.click(await screen.findByText('Motor eléctrico 3', { selector: '.nombre' }));
    await screen.findByRole('dialog');
    expect(await screen.findByText('Otro componente crítico: Acople del ventilador')).toBeTruthy();

    await fireEvent.click(screen.getByRole('tab', { name: 'Elementos (2)' }));
    await fireEvent.click(screen.getByRole('button', { name: /Borneras de potencia/ }));
    expect(screen.getByText('Regular')).toBeTruthy();
    expect(screen.getByText('Bueno')).toBeTruthy();
    expect(screen.getAllByText('solo revisado').length).toBe(1);
  });

  it('«Alineación fuera de tolerancia» sale en la tabla, en la leyenda y cuenta como atención', async () => {
    substationAdmin.hojaVidaEstacion.mockResolvedValue({ ...ESTACION, equipos: [
      { ...ESTACION.equipos[1], estado: 'ALINEACION_FUERA' }, ...ESTACION.equipos.slice(2),
    ] });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    await screen.findByText('Motor eléctrico 3', { selector: '.nombre' });
    expect(screen.getAllByText('Alineación fuera de tolerancia').length).toBe(2);
    expect(screen.getByText(/la última alineación no quedó dentro/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Necesitan atención (1)' })).toBeTruthy();
  });

  it('sin equipos, el texto manda a Configuración › Disciplinas', async () => {
    substationAdmin.hojaVidaEstacion.mockResolvedValue({ ...ESTACION, equipos: [] });
    render(HojaVidaEstacion, { estacionId: 5, disciplina: 'ELECTRICO', anio: 2026 });
    expect(await screen.findByText(/Configuración › Disciplinas/)).toBeTruthy();
    expect(screen.queryByText(/Conjuntos y equipos/)).toBeNull();
  });
});

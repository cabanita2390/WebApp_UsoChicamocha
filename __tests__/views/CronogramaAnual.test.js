import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const authStore = writable({ currentUser: { name: 'admin', role: 'ADMIN' } });
vi.mock('../../stores/auth.js', () => ({ auth: { subscribe: (fn) => authStore.subscribe(fn) } }));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarEstaciones: vi.fn(),
    listarActividades: vi.fn(),
    obtenerCronograma: vi.fn(),
    asignar: vi.fn(),
    quitar: vi.fn(),
    restaurar: vi.fn(),
    descartarBorrador: vi.fn(),
    resumenBorrador: vi.fn(),
    publicar: vi.fn(),
    deshacerPublicacion: vi.fn(),
    copiarAnio: vi.fn(),
    ejecucionDeCita: vi.fn(),
    aniosCronograma: vi.fn(),
    responderSolicitud: vi.fn(),
    solicitarPublicacion: vi.fn(),
    cambiarSemana: vi.fn(),
    publicaciones: vi.fn(),
    solicitudesCronograma: vi.fn(),
    cambiosCronograma: vi.fn(),
  },
}));

import CronogramaAnual from '../../components/views/subestaciones/cronograma/CronogramaAnual.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import {
  cronogramaAnioInicial, cronogramaSoloAtrasadas, subestacionesActiveTab, ejecucionesFiltroInicial, detalleEstacionId, disciplinaFiltro,
} from '../../stores/subestacionesFilters.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';

const ESTACIONES = [
  { id: 1, nombre: 'Ayalas', tipo: 'BOMBEO', frecuenciaBase: 'TRIMESTRAL', activa: true },
  { id: 2, nombre: 'CLAN', tipo: 'COMPLEMENTARIA', frecuenciaBase: 'ANUAL', activa: true },
  { id: 3, nombre: 'Inactiva', tipo: 'BOMBEO', frecuenciaBase: 'ANUAL', activa: false },
];
const ACTIVIDADES = [
  { id: 10, nombre: 'Pintura puertas/ventanas', nombreCorto: 'Pintura puertas', disciplina: 'CIVIL', capturaMovilHabilitada: true, activa: true },
  { id: 11, nombre: 'Pintura muros', nombreCorto: 'Muros', disciplina: 'CIVIL', capturaMovilHabilitada: false, activa: true },
];
const cita = (id, estacionId, actividadId, mes, extra = {}) => ({
  id, estacionId, actividadId, mes, disciplina: 'CIVIL', estado: 'PUBLICADA', pendienteRetiro: false,
  tieneEjecucion: false, fechaEjecucion: null, ...extra,
});
function cronograma(extra = {}) {
  return {
    anio: 2026, anioActual: 2026, mesActual: 9,
    ultimaPublicacion: { id: 1, publicadoEn: '2026-09-20T16:05:00', usuario: 'Carga inicial', altas: 3, bajas: 0, inicial: true },
    borrador: { altas: 0, bajas: 0 },
    puedeDeshacer: false,
    citas: [
      cita(100, 1, 10, 2, { tieneEjecucion: true, fechaEjecucion: '2026-02-10' }),
      cita(101, 1, 11, 3),
      cita(102, 2, 10, 10),
    ],
    ...extra,
  };
}

const botonFiltros = () => document.querySelector('.filtros-btn');
const mesDelPanel = (l) => [...document.querySelectorAll('[role=dialog] .meses .pill')].find((b) => b.textContent === l);

describe('CronogramaAnual', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    cronogramaAnioInicial.set(null);
    subestacionesActiveTab.set('cronograma');
    ejecucionesFiltroInicial.set(null);
    detalleEstacionId.set(null);
    disciplinaFiltro.set('');
    cronogramaSoloAtrasadas.set(false);
    substationAdmin.listarEstaciones.mockResolvedValue(ESTACIONES);
    substationAdmin.listarActividades.mockResolvedValue(ACTIVIDADES);
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma());
  });

  it('muestra la grilla con estaciones activas, chips con nombre corto, % y estado publicado', async () => {
    render(CronogramaAnual);

    expect(await screen.findByText('Ayalas')).toBeTruthy();
    expect(screen.queryByText('Inactiva')).toBeNull();
    expect(screen.getByText(/2 estaciones · 3 citas en 2026 · todas las disciplinas/)).toBeTruthy();
    expect(screen.getAllByText('Pintura puertas', { selector: '.corto' })).toHaveLength(2);
    expect(screen.getByText('Muros', { selector: '.corto' })).toBeTruthy();
    expect(screen.getByText('1 de 2 · 50%')).toBeTruthy(); // Ayalas: avance del año, como el Dashboard
    expect(screen.getByText(/Publicado a móvil · 20\/09\/2026 16:05 · sin cambios pendientes/)).toBeTruthy();
    // Leyenda con conteos: también es el resumen de lo que se ve.
    expect(screen.getByText('Ejecutada').parentElement.textContent).toContain('Ejecutada 1');
    expect(screen.getByText('No ejecutada').parentElement.textContent).toContain('No ejecutada 1');
    expect(screen.queryByText(/Compacta · 2|Amplia · 5/)).toBeNull(); // ya no hay control de densidad
    expect(screen.queryByText('↶ Deshacer última publicación')).toBeNull();
  });

  it('barra BORRADOR con el conteo y "Revisar y publicar a móvil"', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({
      borrador: { altas: 2, bajas: 1 },
      citas: [cita(200, 1, 10, 11, { estado: 'BORRADOR' }), cita(201, 2, 10, 10, { pendienteRetiro: true })],
    }));
    render(CronogramaAnual);

    expect(await screen.findByText('BORRADOR')).toBeTruthy();
    expect(screen.getByText('3 cambios sin publicar')).toBeTruthy();
    expect(screen.getByText(/\(2 citas nuevas · 1 quitada\)/)).toBeTruthy();
    expect(screen.getByText('Revisar y publicar a móvil')).toBeTruthy();
  });

  it('descartar el borrador pide confirmación, llama al backend y recarga', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ borrador: { altas: 1, bajas: 0 },
      citas: [cita(200, 1, 10, 11, { estado: 'BORRADOR' })] }));
    substationAdmin.descartarBorrador.mockResolvedValue(null);
    render(CronogramaAnual);

    const boton = await screen.findByText('Descartar');
    // Si el reloj ya va en otro año que el del servidor, la carga inicial pide dos veces: se cuenta desde aquí.
    const antes = substationAdmin.obtenerCronograma.mock.calls.length;
    await fireEvent.click(boton);
    // Descartar no se puede deshacer: el primer clic solo pide confirmación.
    expect(substationAdmin.descartarBorrador).not.toHaveBeenCalled();
    expect(screen.getByText('¿Descartar 1 cambio? No se puede deshacer.')).toBeTruthy();
    await fireEvent.click(screen.getByText('Sí, descartar'));
    await waitFor(() => expect(substationAdmin.descartarBorrador).toHaveBeenCalledWith(2026));
    await waitFor(() => expect(substationAdmin.obtenerCronograma).toHaveBeenCalledTimes(antes + 1));
  });

  it('"Deshacer última publicación" solo con puedeDeshacer', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ puedeDeshacer: true,
      ultimaPublicacion: { id: 4, publicadoEn: '2026-09-24T10:48:00', usuario: 'Admin', altas: 1, bajas: 0, inicial: false } }));
    substationAdmin.deshacerPublicacion.mockResolvedValue({ publicacionId: 4, altas: 1, bajas: 0, noAplicadas: [] });
    render(CronogramaAnual);

    await fireEvent.click(await screen.findByText('↶ Deshacer última publicación'));
    // Pide confirmación: un clic no basta.
    expect(substationAdmin.deshacerPublicacion).not.toHaveBeenCalled();
    expect(screen.getByText(/¿Deshacer la última publicación\? Los técnicos dejarán de ver esos cambios en el móvil\./)).toBeTruthy();
    await fireEvent.click(screen.getByText('Cancelar'));
    expect(substationAdmin.deshacerPublicacion).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('↶ Deshacer última publicación'));
    await fireEvent.click(screen.getByText('Sí, deshacer'));
    await waitFor(() => expect(substationAdmin.deshacerPublicacion).toHaveBeenCalledWith(2026));
  });

  it('el Supervisor arma cambios, pero pide aprobación en vez de publicar', async () => {
    authStore.set({ currentUser: { name: 'sup', role: 'SUPERVISOR_OPERATIVO' } });
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ borrador: { altas: 1, bajas: 0 }, necesitaAprobacion: true,
      citas: [cita(200, 1, 10, 11, { estado: 'BORRADOR' })] }));
    render(CronogramaAnual);

    expect(await screen.findByText('Pedir aprobación')).toBeTruthy();
    expect(screen.getByText('Asignación masiva')).toBeTruthy();
    expect(screen.queryByText('Revisar y publicar a móvil')).toBeNull();
  });

  const SOLICITUD = { id: 7, solicitadaPor: 'Laura Méndez', solicitadaEn: '2026-09-22T09:00:00', altas: 1, bajas: 0, semanas: 0, comentario: 'Bomba en reparación', estado: 'PENDIENTE' };

  it('con la solicitud pendiente el Supervisor no edita y puede retirarla', async () => {
    authStore.set({ currentUser: { name: 'sup', role: 'SUPERVISOR_OPERATIVO' } });
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ borrador: { altas: 1, bajas: 0 }, necesitaAprobacion: true, solicitudPendiente: SOLICITUD,
      citas: [cita(200, 1, 10, 11, { estado: 'BORRADOR' })] }));
    substationAdmin.responderSolicitud.mockResolvedValue({ ...SOLICITUD, estado: 'RETIRADA' });
    render(CronogramaAnual);

    expect(await screen.findByText('POR APROBAR')).toBeTruthy();
    expect(screen.queryByText('Asignación masiva')).toBeNull();
    expect(screen.queryByText('Descartar')).toBeNull();
    await fireEvent.click(screen.getByText('Retirar solicitud'));
    await waitFor(() => expect(substationAdmin.responderSolicitud.mock.calls[0].slice(0, 2)).toEqual([7, 'retirar']));
  });

  it('el administrador ve quién pide los cambios y por qué', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ borrador: { altas: 1, bajas: 0 }, solicitudPendiente: SOLICITUD,
      citas: [cita(200, 1, 10, 11, { estado: 'BORRADOR' })] }));
    render(CronogramaAnual);
    expect(await screen.findByText('Laura Méndez pide aprobar cambios')).toBeTruthy();
    expect(screen.getByText(/Por qué: Bomba en reparación/)).toBeTruthy();
    expect(screen.getByText('Revisar y responder')).toBeTruthy();
    expect(screen.queryByText('Retirar solicitud')).toBeNull();
  });

  it('«Ver historial»: el administrador lo tiene aunque haya cambios o una solicitud pendientes, y dice quién aprobó', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ borrador: { altas: 1, bajas: 0 }, solicitudPendiente: SOLICITUD }));
    substationAdmin.publicaciones.mockResolvedValue([{ id: 9, publicadoEn: '2026-03-02T09:10:00', usuario: 'Ana', altas: 1, bajas: 0, comentario: 'Bomba 2' }]);
    substationAdmin.solicitudesCronograma.mockResolvedValue([{ id: 6, estado: 'APROBADA', solicitadaPor: 'Luis', solicitadaEn: '2026-03-02T08:00:00', respondidaPor: 'Ana', respondidaEn: '2026-03-02T09:10:00', publicacionId: 9 }]);
    substationAdmin.cambiosCronograma.mockResolvedValue([{ publicacionId: 9, tipo: 'SEMANA', estacionId: 1, estacionNombre: 'Ayalas', actividadId: 10, actividadNombre: 'Pintura puertas', mes: 3, semanaAntes: 1, semana: 2 }]);
    render(CronogramaAnual);
    await fireEvent.click(await screen.findByRole('button', { name: 'Ver historial' }));
    expect(await screen.findByText(/Lo pidió Luis .* Lo aprobó Ana/)).toBeTruthy();
    expect(screen.getByText('Por qué: Bomba 2')).toBeTruthy();
    expect(screen.getByText(/pasó de marzo \(semana 1\) a marzo \(semana 2\)/)).toBeTruthy();
  });

  it('«Ver historial» sale una sola vez, también con todo publicado y para el Supervisor', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma());
    const { unmount } = render(CronogramaAnual);
    expect(await screen.findAllByRole('button', { name: 'Ver historial' })).toHaveLength(1);
    unmount();
    authStore.set({ currentUser: { name: 'sup', role: 'SUPERVISOR_OPERATIVO' } });
    render(CronogramaAnual);
    expect(await screen.findAllByRole('button', { name: 'Ver historial' })).toHaveLength(1);
  });

  it('panel Filtros: "No ejecutada" deja solo las filas atrasadas; el chip del filtro lo quita', async () => {
    render(CronogramaAnual);
    await screen.findByText('Ayalas');

    await fireEvent.click(botonFiltros());
    expect(screen.getByText('Mostrar 3 citas')).toBeTruthy();
    await fireEvent.click(screen.getByText('Mes cerrado sin registro'));
    await fireEvent.click(screen.getByText('Mostrar 1 cita'));

    expect(document.querySelector('[role=dialog]')).toBeNull();
    expect(screen.getByText('Ayalas')).toBeTruthy();
    expect(screen.queryByText('CLAN')).toBeNull();
    expect(screen.getByText(/2 estaciones · 1 citas en 2026/)).toBeTruthy();
    expect(botonFiltros().textContent).toContain('1');

    await fireEvent.click(screen.getByTitle('Quitar filtro'));
    expect(screen.getByText('CLAN')).toBeTruthy();
  });

  it('panel Filtros: cerrar sin aplicar no cambia nada', async () => {
    render(CronogramaAnual);
    await screen.findByText('Ayalas');
    await fireEvent.click(botonFiltros());
    await fireEvent.click(screen.getByText('Mes cerrado sin registro'));
    await fireEvent.click(screen.getByLabelText('Cerrar'));
    expect(screen.getByText('CLAN')).toBeTruthy();
    expect(screen.queryByTitle('Quitar filtro')).toBeNull();
  });

  it('desde la tarjeta "Atrasadas" llega con "No ejecutada" puesto', async () => {
    cronogramaSoloAtrasadas.set(true);
    render(CronogramaAnual);
    await screen.findByText('Ayalas');
    expect(screen.queryByText('CLAN')).toBeNull();
    expect(screen.getByTitle('Quitar filtro').textContent).toContain('No ejecutada');
    expect(get(cronogramaSoloAtrasadas)).toBe(false); // se consume una vez
  });

  it('el filtro de meses oculta las columnas de los demás meses', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    await fireEvent.click(botonFiltros());
    await fireEvent.click(mesDelPanel('Feb'));
    await fireEvent.click(mesDelPanel('Mar'));
    await fireEvent.click(screen.getByText('Mostrar 2 citas'));

    expect([...container.querySelectorAll('.mes-h')].map((h) => h.textContent.trim())).toEqual(['Feb', 'Mar']);
    expect(container.querySelectorAll('.fila')[0].querySelectorAll('.celda')).toHaveLength(2);
    expect(screen.getByTitle('Quitar filtro').textContent).toContain('Feb, Mar');
  });

  it('panel de celda: lista las citas y "Todo lo registrado en <mes>" abre Ejecuciones filtrada', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');

    const celdaFeb = container.querySelectorAll('.fila')[0].querySelectorAll('.celda')[1];
    await fireEvent.click(celdaFeb);

    expect(screen.getByText('Febrero 2026 · 1 actividad')).toBeTruthy();
    expect(screen.getByText('✓ Ejecutada 10/02')).toBeTruthy();
    await fireEvent.click(screen.getByText('Todo lo registrado en Febrero →'));

    expect(get(ejecucionesFiltroInicial)).toEqual({ estacionId: 1, fechaInicio: '2026-02-01', fechaFin: '2026-02-28' });
    expect(get(subestacionesActiveTab)).toBe('ejecuciones');
  });

  it('en 2027 ofrece 2028 para programar y 2026 para consultar; el año pasado queda en solo lectura', async () => {
    // Simula que el servidor ya está en 2027
    substationAdmin.obtenerCronograma.mockImplementation(async (anio) => cronograma({
      anio, anioActual: 2027, mesActual: 3, puedeDeshacer: anio === 2026, citas: [cita(100, 1, 10, 2)],
    }));
    substationAdmin.aniosCronograma.mockResolvedValue({ anioActual: 2027, programables: [2027, 2028], conDatos: [2027, 2026] });
    render(CronogramaAnual);
    await screen.findByText('Ayalas');
    await waitFor(() => expect([...screen.getByLabelText('Año').options].map((o) => o.textContent))
      .toEqual(['2028', '2027', '2026 · consulta']));
    expect(screen.getByText('Asignación masiva')).toBeTruthy();       // 2027 se programa

    await fireEvent.change(screen.getByLabelText('Año'), { target: { value: '2028' } });
    await waitFor(() => expect(substationAdmin.obtenerCronograma).toHaveBeenCalledWith(2028));
    expect(screen.getByText('Asignación masiva')).toBeTruthy();       // 2028 también, sin errores
    expect(screen.queryByText(/es un año cerrado/)).toBeNull();

    await fireEvent.change(screen.getByLabelText('Año'), { target: { value: '2026' } });
    expect(await screen.findByText(/2026 es un año cerrado/)).toBeTruthy();
    expect(screen.queryByText('Asignación masiva')).toBeNull();       // solo consulta
    expect(screen.queryByText('+ Asignar actividades')).toBeNull();
    expect(screen.queryByText(/Deshacer última publicación/)).toBeNull();
  });

  it('panel de celda: "Ver registro" de una cita cumplida cierra el panel y abre su registro', async () => {
    substationAdmin.ejecucionDeCita.mockResolvedValue({ id: 900, fecha: '2026-02-10', evidencias: [] });
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    await fireEvent.click(container.querySelectorAll('.fila')[0].querySelectorAll('.celda')[1]);
    await fireEvent.click(screen.getByText('Ver registro'));
    await waitFor(() => expect(substationAdmin.ejecucionDeCita).toHaveBeenCalledWith(100));
    expect(screen.queryByText('Febrero 2026 · 1 actividad')).toBeNull(); // el panel ya no tapa el registro
  });

  it('panel de celda: quitar una cita futura y "Mes cerrado" en una pasada', async () => {
    substationAdmin.quitar.mockResolvedValue(null);
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');

    // CLAN · octubre (futuro, sin ejecución) → se puede quitar
    await fireEvent.click(container.querySelectorAll('.fila')[1].querySelectorAll('.celda')[9]);
    await fireEvent.click(screen.getByText('Quitar'));
    await waitFor(() => expect(substationAdmin.quitar).toHaveBeenCalledWith(102));
    await fireEvent.keyDown(window, { key: 'Escape' });

    // Ayalas · marzo (cerrado, sin ejecución) → "Mes cerrado", sin Quitar
    await fireEvent.click(container.querySelectorAll('.fila')[0].querySelectorAll('.celda')[2]);
    expect(screen.getByText('Mes cerrado')).toBeTruthy();
    expect(screen.queryByText('Quitar')).toBeNull();
    expect(screen.getByText('Solo web · no se captura desde móvil')).toBeTruthy();
  });

  it('asignación masiva: abre en el modo de la grilla, y la celda de una estación asigna varias actividades', async () => {
    substationAdmin.asignar.mockResolvedValue({ creadas: 1, omitidasDuplicadas: 0, omitidasMesCerrado: 0, omitidasEstacionInactiva: 0 });
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    const titulos = () => [...container.querySelectorAll('.drawer .sec > span:first-child')].map((x) => x.textContent.trim());

    // Filas por estación → "Por estación"; filas por actividad → "Por actividad".
    await fireEvent.click(screen.getByText('Asignación masiva'));
    expect(titulos()[0]).toBe('1 · Estaciones');
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Por actividad' }));
    await fireEvent.click(screen.getByText('Asignación masiva'));
    expect(titulos()[0]).toBe('1 · Disciplina y actividad');
    await fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Por estación' }));

    // CLAN · octubre → "Asignar varias actividades…": CLAN y octubre ya vienen marcados.
    await fireEvent.click(container.querySelectorAll('.fila')[1].querySelectorAll('.celda')[9]);
    await fireEvent.click(screen.getByText('Asignar varias actividades…'));
    expect(screen.getByLabelText('CLAN').checked).toBe(true);
    await fireEvent.click(container.querySelector('.drawer .act')); // Pintura puertas: ya está en oct → duplicada
    await fireEvent.click(container.querySelectorAll('.drawer .act')[1]); // Pintura muros
    expect(screen.getByText('CLAN · 2 actividades × 1 mes')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Asignar 1 cita' }));

    // Pintura puertas ya estaba completa: solo se envía Pintura muros.
    await waitFor(() => expect(get(subestacionesToast)?.text).toContain('Pintura muros · 1 cita en borrador'));
    expect(substationAdmin.asignar).toHaveBeenCalledTimes(1);
    expect(substationAdmin.asignar).toHaveBeenCalledWith({ anio: 2026, actividadId: 11, estacionIds: [2], meses: [10] });
    // Es la prueba más larga de la suite (abre varios paneles): con toda la suite en paralelo pasa de 5 s.
  }, 15000);

  it('el nombre de la estación no es clickeable (su detalle ya está en el Dashboard)', async () => {
    const { container } = render(CronogramaAnual);
    await fireEvent.click(await screen.findByText('Ayalas'));

    expect(get(detalleEstacionId)).toBeNull();
    expect(get(subestacionesActiveTab)).not.toBe('dashboard');
    expect(container.querySelector('button.nombre-btn')).toBeNull();
  });

  it('en filas por actividad, el nombre de la actividad filtra la grilla por esa actividad', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    await fireEvent.click(screen.getByRole('button', { name: 'Por actividad' }));
    const nombre = container.querySelector('button.nombre-btn');
    expect(nombre.title).toBe('Ver esta actividad por estación');
    await fireEvent.click(nombre);
    expect(container.querySelector('button.nombre-btn')).toBeNull(); // volvió a filas por estación
    expect(screen.getByTitle('Quitar filtro').textContent).toContain('Pintura puertas/ventanas');
  });

  it('año sin cronograma: ofrece copiar el año anterior como borrador', async () => {
    cronogramaAnioInicial.set(2027);
    substationAdmin.obtenerCronograma.mockImplementation(async (anio) =>
      anio === 2027 ? cronograma({ anio: 2027, citas: [], ultimaPublicacion: null }) : cronograma());
    substationAdmin.copiarAnio.mockResolvedValue({ creadas: 3 });
    render(CronogramaAnual);

    expect(await screen.findByText('2027 todavía no tiene cronograma')).toBeTruthy();
    await fireEvent.click(screen.getByText('Copiar 2026 como borrador · 3 citas'));
    await waitFor(() => expect(substationAdmin.copiarAnio).toHaveBeenCalledWith(2026, 2027));
  });

  it('si falla la carga muestra el error con "Reintentar"', async () => {
    substationAdmin.obtenerCronograma.mockRejectedValueOnce(new Error('Servidor no disponible'));
    render(CronogramaAnual);

    expect(await screen.findByText('No se pudo cargar el cronograma')).toBeTruthy();
    expect(screen.getByText('Servidor no disponible')).toBeTruthy();
    await fireEvent.click(screen.getByText('Reintentar'));
    expect(await screen.findByText('Ayalas')).toBeTruthy();
  });

  it('las celdas se abren con el teclado (Enter)', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');

    const celdaFeb = container.querySelectorAll('.fila')[0].querySelectorAll('.celda')[1];
    expect(celdaFeb.getAttribute('aria-label')).toBe('Ayalas · Febrero · 1 cita');
    await fireEvent.keyDown(celdaFeb, { key: 'Enter' });
    expect(screen.getByText('Febrero 2026 · 1 actividad')).toBeTruthy();
  });

  it('filtrar por estación también filtra el total de la grilla y el conteo de la cabecera', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    expect(screen.getByText(/2 estaciones · 3 citas en 2026/)).toBeTruthy();

    await fireEvent.click(botonFiltros());
    await fireEvent.input(screen.getByPlaceholderText('Buscar estación…'), { target: { value: 'clan' } });
    expect(screen.queryByLabelText('Ayalas')).toBeNull();
    await fireEvent.click(screen.getByLabelText('CLAN'));
    await fireEvent.click(screen.getByText('Mostrar 1 cita'));
    expect(screen.getByText(/1 estaciones · 1 citas en 2026/)).toBeTruthy();
    expect(container.querySelector('.pie-total').textContent).toBe('1');
  });

  it('el panel Filtros busca actividades sin importar tildes ni mayúsculas', async () => {
    render(CronogramaAnual);
    await screen.findByText('Ayalas');
    await fireEvent.click(botonFiltros());
    const panel = screen.getByRole('dialog');
    const buscar = screen.getByPlaceholderText('Buscar actividad…');

    await fireEvent.input(buscar, { target: { value: 'MÚROS' } });
    expect(within(panel).queryByLabelText('Pintura puertas/ventanas')).toBeNull();
    expect(within(panel).getByLabelText('Pintura muros')).toBeTruthy();

    await fireEvent.input(buscar, { target: { value: 'zzz' } });
    expect(within(panel).getByText('Ninguna actividad coincide.')).toBeTruthy();
  });

  it('las estaciones se ordenan por nombre o por avance con clic en el encabezado', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    const nombres = () => [...container.querySelectorAll('.nombre-fila .nombre')].map((n) => n.textContent);
    expect(nombres()).toEqual(['Ayalas', 'CLAN']);

    await fireEvent.click(screen.getByRole('button', { name: /^Estación/ }));
    await fireEvent.click(screen.getByRole('button', { name: /^Estación/ }));
    expect(nombres()).toEqual(['CLAN', 'Ayalas']);

    await fireEvent.click(screen.getByRole('button', { name: /^Avance/ }));
    expect(nombres()).toHaveLength(2); // sin citas publicadas (sin avance) van al final, nunca se pierden
    expect(container.querySelectorAll('.fila.alterna')).toHaveLength(1);
  });

  it('"+N más" agranda solo esa fila, "Contraer" y "Tamaño normal" la devuelven', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({
      citas: [1, 2, 3, 4, 5].map((i) => cita(300 + i, 1, i % 2 ? 10 : 11, 10)).concat(cita(310, 2, 10, 10)),
    }));
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');
    const alto = (i) => container.querySelectorAll('.fila')[i].querySelector('.nombre-fila').style.height;
    expect(alto(0)).toBe('66px');
    expect(screen.queryByText('↺ Tamaño normal')).toBeNull();

    await fireEvent.click(screen.getByText('+3 más'));
    expect(alto(0)).toBe('101px'); // caben las 5
    expect(alto(1)).toBe('66px'); // las demás filas no cambian
    expect(screen.queryByText('+3 más')).toBeNull();
    expect(screen.queryByText('Febrero 2026 · 1 actividad')).toBeNull(); // no abrió el panel de la celda

    await fireEvent.click(screen.getByText('▴ Contraer'));
    expect(alto(0)).toBe('66px');

    await fireEvent.click(screen.getByText('+3 más'));
    await fireEvent.click(screen.getByText('↺ Tamaño normal'));
    expect(alto(0)).toBe('66px');
    expect(screen.queryByText('↺ Tamaño normal')).toBeNull();
  });

  it('al cambiar de año dos veces seguidas solo se aplica la última respuesta', async () => {
    const { container } = render(CronogramaAnual);
    await screen.findByText('Ayalas');

    let responder2027;
    substationAdmin.obtenerCronograma.mockImplementation((anio) =>
      anio === 2027
        ? new Promise((r) => { responder2027 = r; })
        : Promise.resolve(cronograma()));
    const select = screen.getByLabelText('Año');
    await fireEvent.change(select, { target: { value: '2027' } });
    await fireEvent.change(select, { target: { value: '2026' } });
    await waitFor(() => expect(container.querySelector('.pie-total').textContent).toBe('3'));

    // La respuesta lenta de 2027 llega después: no debe pisar la de 2026.
    responder2027(cronograma({ anio: 2027, citas: [cita(900, 1, 10, 5)] }));
    await new Promise((r) => setTimeout(r, 0));
    expect(container.querySelector('.pie-total').textContent).toBe('3');
    expect((select).value).toBe('2026');
  });

  it('descartar avisa cuántas citas se conservaron por tener ejecución', async () => {
    substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({ borrador: { altas: 1, bajas: 0 },
      citas: [cita(200, 1, 10, 11, { estado: 'BORRADOR' })] }));
    substationAdmin.descartarBorrador.mockResolvedValue({ altasDescartadas: 0, retirosAnulados: 0, conservadasConEjecucion: 1 });
    render(CronogramaAnual);

    await fireEvent.click(await screen.findByText('Descartar'));
    await fireEvent.click(screen.getByText('Sí, descartar'));
    await waitFor(() => expect(get(subestacionesToast)?.text)
      .toBe('Borrador descartado · 1 cita(s) se conservan porque ya tienen ejecución registrada'));
  });

  describe('citas sin mes', () => {
    const sinMes = (id, estacionId, actividadId, extra = {}) => cita(id, estacionId, actividadId, null, extra);

    it('van en la columna «Sin mes» al final, fuera del avance y de «Citas por mes»', async () => {
      substationAdmin.obtenerCronograma.mockResolvedValue(cronograma({
        citas: [...cronograma().citas, sinMes(103, 1, 11), sinMes(104, 2, 10, { tieneEjecucion: true, fechaEjecucion: '2026-04-02' })],
      }));
      const { container } = render(CronogramaAnual);
      await screen.findByText('Ayalas');

      const cabecera = [...container.querySelectorAll('.cabecera .mes-h')].map((x) => x.textContent.trim());
      expect(cabecera.at(-1)).toBe('Sin mes');
      expect(cabecera).toHaveLength(13);
      expect(screen.getByText(/2 estaciones · 3 citas en 2026 \+ 2 sin mes/)).toBeTruthy();
      // Ayalas sigue en 1 de 2: la cita sin mes no entra en el avance.
      expect(screen.getByText('1 de 2 · 50%')).toBeTruthy();
      const celdaSinMes = container.querySelectorAll('.fila')[0].querySelector('.celda.sin-mes');
      expect(celdaSinMes.getAttribute('aria-label')).toBe('Ayalas · Sin mes · 1 cita');
      // El pie no las cuenta: total 3.
      expect(container.querySelector('.pie-total').textContent).toBe('3');
    });

    it('sin citas sin mes la columna solo aparece en modo asignación', async () => {
      const { container } = render(CronogramaAnual);
      await screen.findByText('Ayalas');
      expect(container.querySelector('.sin-mes-h')).toBeNull();
      await fireEvent.click(screen.getByText('+ Asignar actividades'));
      expect(container.querySelector('.sin-mes-h')).toBeTruthy();
    });

    it('la celda «Sin mes» asigna con sinMes y sin meses', async () => {
      substationAdmin.asignar.mockResolvedValue({ creadas: 1 });
      const { container } = render(CronogramaAnual);
      await screen.findByText('Ayalas');
      await fireEvent.click(screen.getByText('+ Asignar actividades'));
      await fireEvent.click(container.querySelectorAll('.fila')[0].querySelector('.celda.sin-mes'));

      expect(screen.getByText('Sin mes fijo · 2026 · 0 actividades')).toBeTruthy();
      expect(screen.queryByText(/Todo lo registrado en/)).toBeNull();
      expect(screen.getByRole('button', { name: 'Sin mes' }).getAttribute('aria-pressed')).toBe('true');
      await fireEvent.change(screen.getByLabelText('Actividad a asignar'), { target: { value: '11' } });
      await fireEvent.click(screen.getByRole('button', { name: 'Asignar sin mes fijo' }));

      await waitFor(() => expect(substationAdmin.asignar).toHaveBeenCalledWith(
        { anio: 2026, actividadId: 11, estacionIds: [1], meses: [], sinMes: true }));
      await waitFor(() => expect(get(subestacionesToast)?.text).toContain('sin mes (borrador)'));
    });

    it('asignación masiva: «Sin mes fijo» quita los meses y envía sinMes', async () => {
      substationAdmin.asignar.mockResolvedValue({ creadas: 2, omitidasDuplicadas: 0, omitidasMesCerrado: 0, omitidasEstacionInactiva: 0 });
      const { container } = render(CronogramaAnual);
      await screen.findByText('Ayalas');
      await fireEvent.click(screen.getByRole('button', { name: 'Por actividad' }));
      await fireEvent.click(screen.getByText('Asignación masiva'));

      await fireEvent.click(container.querySelectorAll('.drawer .act')[1]); // Pintura muros
      await fireEvent.click(screen.getByRole('button', { name: /^Todas/ }));
      await fireEvent.click(screen.getByRole('button', { name: 'Oct' }));
      await fireEvent.click(screen.getByLabelText(/Sin mes fijo/));
      expect(container.querySelector('.drawer .mes.on')).toBeNull();
      expect(screen.getByText('Pintura muros · 2 estaciones × sin mes fijo')).toBeTruthy();
      await fireEvent.click(screen.getByRole('button', { name: 'Asignar 2 citas' }));

      await waitFor(() => expect(substationAdmin.asignar).toHaveBeenCalledWith(
        { anio: 2026, actividadId: 11, estacionIds: [1, 2], meses: [], sinMes: true }));
    }, 15000);

  });
});

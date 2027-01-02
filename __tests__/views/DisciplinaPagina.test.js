import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const authStore = writable({ currentUser: { name: 'admin', role: 'ADMIN' } });
vi.mock('../../stores/auth.js', () => ({ auth: { subscribe: (fn) => authStore.subscribe(fn) } }));

const push = vi.fn();
const querystring = writable('');
vi.mock('svelte-spa-router', () => ({
  push: (...a) => push(...a),
  querystring: { subscribe: (fn) => querystring.subscribe(fn) },
}));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarConjuntos: vi.fn(),
    listarActividades: vi.fn(),
    listarEquipos: vi.fn(),
    listarEstaciones: vi.fn(),
    listarSubsistemas: vi.fn(),
    crearSubsistema: vi.fn(),
    actualizarSubsistema: vi.fn(),
    cambiarEstadoSubsistema: vi.fn(),
    aniosCronograma: vi.fn(),
    crearActividad: vi.fn(),
    actualizarActividad: vi.fn(),
    cambiarEstadoActividad: vi.fn(),
  },
}));

import DisciplinaPagina from '../../components/views/subestaciones/config/DisciplinaPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { configuracionTab } from '../../stores/subestacionesFilters.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

const ACTIVIDADES = [
  { id: 11, nombre: 'Pintura muros estaciones (segun estado)', nombreCorto: 'Pintura muros', disciplina: 'CIVIL',
    capturaMovilHabilitada: true, citasPublicadasAnio: 12, enUso: true, activa: true },
  { id: 14, nombre: 'Inspección infraestructura presa', nombreCorto: null, disciplina: 'CIVIL',
    capturaMovilHabilitada: false, citasPublicadasAnio: 0, enUso: false, activa: true },
  { id: 20, nombre: 'Termografía', nombreCorto: null, disciplina: 'ELECTRICO',
    capturaMovilHabilitada: true, citasPublicadasAnio: 4, enUso: false, activa: true },
];
const CONJUNTOS = [
  { id: 21, nombre: 'Gabinetes de control', disciplina: 'ELECTRICO', activa: true, enUso: true, icono: 'GABINETE',
    elementos: [{ id: 31, nombre: 'Breaker', pideDetalle: false, provisional: false },
      { id: 33, nombre: 'Bornera auxiliar', pideDetalle: false, provisional: true }] },
  { id: 22, nombre: 'Postes', disciplina: 'ELECTRICO', activa: false, enUso: false },
  { id: 23, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', activa: true, enUso: false },
];

function abrir(codigo, q = '') {
  querystring.set(q);
  return render(DisciplinaPagina, { params: { codigo } });
}

describe('Página de una disciplina', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(DISCIPLINAS_FIXTURE);
    substationAdmin.listarActividades.mockResolvedValue(ACTIVIDADES);
    substationAdmin.listarConjuntos.mockResolvedValue(CONJUNTOS);
    substationAdmin.listarEquipos.mockResolvedValue([]);
    substationAdmin.aniosCronograma.mockResolvedValue({ anioActual: 2026 });
  });

  it('no tiene «Cómo se registra»: abre en Conjuntos, o en Actividades si la disciplina no los usa', async () => {
    const { container, unmount } = abrir('ELECTROMECANICO', 'seccion=registro');
    expect(await screen.findByRole('heading', { name: 'Electromecánico' })).toBeTruthy();
    expect(container.querySelector('.migas').textContent.replace(/\s+/g, ' ').trim()).toBe('Configuración › Disciplinas › Electromecánico');
    expect(screen.queryByText('Cómo se registra')).toBeNull();
    expect(screen.queryByText('¿Los operarios la registran desde el celular?')).toBeNull();
    expect(screen.getByRole('tab', { name: /Conjuntos/ }).getAttribute('aria-selected')).toBe('true');
    unmount();

    const civil = abrir('CIVIL').container;
    expect(await screen.findByText('Pintura muros')).toBeTruthy();
    expect(civil.querySelector('section[aria-label=Actividades]').hidden).toBe(false);
  });

  it('Civil no tiene la sección Conjuntos; sus actividades salen sin columna Disciplina', async () => {
    const { container } = abrir('CIVIL', 'seccion=actividades');
    await screen.findByRole('heading', { name: 'Civil' });
    expect(screen.queryByRole('tab', { name: /Conjuntos/ })).toBeNull();
    // Queda una sola sección: no hace falta la barra de secciones.
    expect(screen.queryByRole('tab')).toBeNull();

    expect(screen.getByText('Pintura muros')).toBeTruthy();
    expect(screen.getByText('No — solo web')).toBeTruthy();
    expect(screen.queryByText('Termografía')).toBeNull();
    expect(container.querySelector('[aria-label=Actividades] .sub-th').textContent).not.toContain('Disciplina');
    expect(await screen.findByText('Citas 2026')).toBeTruthy();
  });

  it('actividades: se ordenan con clic en el encabezado', async () => {
    const { container } = abrir('CIVIL', 'seccion=actividades');
    await screen.findByText('Pintura muros');
    const primera = () => container.querySelector('[aria-label=Actividades] .sub-tr.clickable span').textContent.trim();
    expect(primera()).toBe('Pintura muros estaciones (segun estado)');
    await fireEvent.click(await screen.findByRole('button', { name: /^Citas 2026/ }));
    await fireEvent.click(screen.getByRole('button', { name: /^Citas 2026/ }));
    expect(primera()).toBe('Inspección infraestructura presa'); // 0 citas primero en ascendente
  });

  it('actividad en uso: la disciplina queda bloqueada; sin uso se puede cambiar', async () => {
    abrir('CIVIL', 'seccion=actividades');
    await fireEvent.click(await screen.findByText('Pintura muros estaciones (segun estado)'));
    expect(screen.getByLabelText(/Disciplina/).disabled).toBe(true);
    expect(screen.getByText(/No se puede cambiar: la actividad ya tiene citas o ejecuciones/)).toBeTruthy();
    await fireEvent.click(screen.getByLabelText('Cerrar'));

    await fireEvent.click(screen.getByText('Inspección infraestructura presa'));
    expect(screen.getByLabelText(/Disciplina/).disabled).toBe(false);
  });

  it('actividad: un nombre corto de más de 24 caracteres deshabilita Guardar', async () => {
    abrir('CIVIL', 'seccion=actividades');
    await fireEvent.click(await screen.findByText('Pintura muros estaciones (segun estado)'));
    await fireEvent.input(screen.getByLabelText(/Nombre corto/), { target: { value: 'x'.repeat(25) } });
    expect(within(screen.getByRole('dialog')).getByText('Guardar').disabled).toBe(true);
  });

  it('nueva actividad: abre con la disciplina de la página y vuelve a leer la lista', async () => {
    substationAdmin.crearActividad.mockResolvedValue({ id: 30 });
    abrir('ELECTRICO', 'seccion=actividades');
    await fireEvent.click(await screen.findByText('+ Nueva actividad'));
    expect(screen.getByLabelText(/Disciplina/).value).toBe('ELECTRICO');
    await fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Limpieza de celdas' } });
    await fireEvent.click(within(screen.getByRole('dialog')).getByText('Guardar'));
    await waitFor(() => expect(substationAdmin.crearActividad).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Limpieza de celdas', disciplina: 'ELECTRICO' })));
    await waitFor(() => expect(substationAdmin.listarActividades).toHaveBeenCalledTimes(2));
  });

  it('Conjuntos: solo los de la disciplina, con los «por revisar»; abrir y crear llevan a su página', async () => {
    abrir('ELECTRICO', 'seccion=conjuntos');
    expect(await screen.findByText('Gabinetes de control')).toBeTruthy();
    expect(screen.queryByText('Motor-Bomba')).toBeNull();
    expect(screen.getByText('1 por revisar')).toBeTruthy();
    expect(screen.getByText('Sin elementos')).toBeTruthy();
    // Con los elementos que vienen de los tipos: también cuentan como lo que el operario marca.
    expect(substationAdmin.listarConjuntos).toHaveBeenCalledWith({ conTipos: true });

    await fireEvent.click(screen.getByText('Gabinetes de control'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/conjunto/21');
    await fireEvent.click(screen.getByText('+ Nuevo conjunto'));
    expect(push).toHaveBeenLastCalledWith('/subestaciones/configuracion/conjunto/nuevo?disciplina=ELECTRICO');
  });

  it('el buscador de conjuntos también encuentra por sus elementos, sin tildes', async () => {
    abrir('ELECTRICO', 'seccion=conjuntos');
    await screen.findByText('Gabinetes de control');
    await fireEvent.input(screen.getByRole('searchbox', { name: 'Buscar conjunto' }), { target: { value: 'BREAKER' } });
    expect(screen.getByText('Gabinetes de control')).toBeTruthy();
    expect(screen.queryByText('Postes')).toBeNull();
  });

  describe('con hoja de vida', () => {
    const CON_HOJA_DE_VIDA = DISCIPLINAS_FIXTURE.map((d) =>
      d.codigo === 'ELECTRICO' ? { ...d, usaEquipos: true, usaRepuestos: true } : d);
    const MOTORES = {
      id: 40, nombre: 'Motores', disciplina: 'ELECTRICO', activa: true, enUso: true, icono: 'MOTOR',
      variosEquipos: true, llevaHoras: true,
      elementos: [{ id: 31, nombre: 'Borneras de potencia', pideDetalle: false, provisional: false, repuestos: [
        { id: 70, nombre: 'Terminal de ojo 4/0', unidad: 'unidad', vidaUtilMeses: 6, vidaUtilHoras: null, provisional: false },
      ] }],
    };
    const EQUIPOS = [
      { id: 54, nombre: 'Motor eléctrico 4', estacionId: 1, estacionNombre: 'Ayalas', conjuntoId: 40, serie: '711512', activo: true },
      { id: 55, nombre: 'Motor eléctrico 5', estacionId: 1, estacionNombre: 'Ayalas', conjuntoId: 40, serie: '711512', activo: true },
    ];
    beforeEach(() => disciplinas.set(CON_HOJA_DE_VIDA));
    afterEach(() => disciplinas.set(DISCIPLINAS_FIXTURE));

    it('cada conjunto dice sus partes y sus equipos en las estaciones; el buscador encuentra equipos por serie', async () => {
      substationAdmin.listarConjuntos.mockResolvedValue([MOTORES, { ...CONJUNTOS[0], variosEquipos: false }]);
      substationAdmin.listarEquipos.mockResolvedValue(EQUIPOS);
      abrir('ELECTRICO', 'seccion=conjuntos');
      expect(await screen.findByText('Varios por estación')).toBeTruthy();
      expect(screen.getByText('2 equipos en 1 estación · con horómetro')).toBeTruthy();
      expect(screen.getByText('Aún ninguno: nadie lo ha marcado')).toBeTruthy();

      const buscar = screen.getByLabelText('Buscar conjunto');
      await fireEvent.focusIn(buscar);
      await fireEvent.input(buscar, { target: { value: '711512' } });
      expect(screen.getByText(/Hay equipos con la misma serie \(711512\)/)).toBeTruthy();
      await fireEvent.click(screen.getByRole('option', { name: /Motor eléctrico 5/ }));
      expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/55');
    });
  });

  describe('líneas y equipos (disciplina con par motor-bomba)', () => {
    const LINEAS = [{ id: 5, estacionId: 1, nombre: 'Línea 1', orden: 1, activo: true, equipos: 2 }];
    const EQUIPOS = [
      { id: 70, estacionId: 1, nombre: 'Motor 1', serie: 'M-1', subsistemaId: 5, rolPar: 'MOTOR', tipoEquipoId: 3,
        tipoEquipoNombre: 'Motor 200 HP', conjuntoId: 21, conjuntoIds: [21, 23], disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], activo: true },
      { id: 71, estacionId: 1, nombre: 'Bomba 1', serie: '', subsistemaId: 5, rolPar: 'BOMBA', tipoEquipoId: null,
        conjuntoId: 23, conjuntoIds: [23], disciplinas: ['ELECTROMECANICO'], activo: true },
      { id: 72, estacionId: 1, nombre: 'Tablero', serie: 'T', subsistemaId: null, rolPar: null, tipoEquipoId: 4,
        tipoEquipoNombre: 'Tablero', conjuntoId: 21, conjuntoIds: [21], disciplinas: ['ELECTRICO'], activo: true },
    ];
    beforeEach(() => {
      disciplinas.set(DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaEquipos: d.codigo !== 'CIVIL' })));
      substationAdmin.listarConjuntos.mockResolvedValue([{ ...CONJUNTOS[0], nombre: 'Motores' }, { ...CONJUNTOS[2], esPar: true }]);
      substationAdmin.listarEstaciones.mockResolvedValue([
        { id: 2, nombre: 'Ayalas', activa: true }, { id: 1, nombre: 'Surba', activa: true }]);
      substationAdmin.listarSubsistemas.mockResolvedValue(LINEAS);
      substationAdmin.listarEquipos.mockResolvedValue(EQUIPOS);
    });
    afterEach(() => disciplinas.set(DISCIPLINAS_FIXTURE));

    it('un grupo por línea con su par y al final «Sin línea»', async () => {
      abrir('ELECTROMECANICO', 'seccion=lineas&estacion=1');
      const linea = await screen.findByRole('group', { name: 'Línea 1' });
      expect(linea.textContent).toContain('Motor 1 + Bomba 1');
      expect(screen.queryByText('Tablero')).toBeNull(); // el tablero es solo de Eléctrico: se ve en sus conjuntos
      expect(screen.getAllByRole('tab').map((t) => t.textContent.replace(/[^\p{L} ]/gu, '').trim())).toEqual(['Conjuntos', 'Líneas y equipos', 'Actividades']);
      expect(substationAdmin.listarEquipos).toHaveBeenLastCalledWith(1);
      expect(substationAdmin.listarSubsistemas).toHaveBeenCalledWith(1);

      const motor = screen.getByRole('button', { name: 'Abrir Motor 1' });
      expect(motor.textContent).toContain('Motor 200 HP');
      expect(motor.textContent).toContain('Compartido');
      expect(motor.textContent).toContain('Eléctrico · Motores');
      expect(motor.textContent).toContain('Electromecánico · Motor-Bomba');
      expect(screen.getByRole('button', { name: 'Abrir Bomba 1' }).textContent).toContain('Sin tipo');
      expect(screen.getByText(/Falta por llenar: 1 equipo sin tipo · 1 sin serie/)).toBeTruthy();
    });

    it('un equipo abre su página y «+ Equipo» abre la de crear con la estación puesta', async () => {
      abrir('ELECTROMECANICO', 'seccion=lineas&estacion=1');
      await fireEvent.click(await screen.findByRole('button', { name: 'Abrir Bomba 1' }));
      expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/71');
      await fireEvent.click(screen.getByText('+ Equipo'));
      expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/nuevo?estacion=1&conjunto=23');
    });

    it('«+ Línea de bombeo» propone el siguiente número; renombrar y quitar en el encabezado de la línea', async () => {
      substationAdmin.crearSubsistema.mockResolvedValue({ id: 6 });
      substationAdmin.actualizarSubsistema.mockResolvedValue({});
      substationAdmin.cambiarEstadoSubsistema.mockResolvedValue({});
      abrir('ELECTROMECANICO', 'seccion=lineas&estacion=1');
      await screen.findByRole('group', { name: 'Línea 1' });

      await fireEvent.click(screen.getByText('+ Línea de bombeo'));
      await waitFor(() => expect(substationAdmin.crearSubsistema).toHaveBeenCalledWith({ estacionId: 1, nombre: 'Línea 2' }));

      await fireEvent.click(await screen.findByText('Renombrar'));
      await fireEvent.input(screen.getByLabelText('Nombre de la línea'), { target: { value: 'Línea norte' } });
      await fireEvent.click(within(screen.getByRole('group', { name: 'Línea 1' })).getByText('Guardar'));
      await waitFor(() => expect(substationAdmin.actualizarSubsistema)
        .toHaveBeenCalledWith(5, { estacionId: 1, nombre: 'Línea norte', orden: 1 }));

      await fireEvent.click(await screen.findByText('Quitar'));
      expect(substationAdmin.cambiarEstadoSubsistema).not.toHaveBeenCalled();
      await fireEvent.click(screen.getByText('Sí, quitar'));
      await waitFor(() => expect(substationAdmin.cambiarEstadoSubsistema).toHaveBeenCalledWith(5, false));
    });

    it('sin estación en la dirección abre la primera que tiene equipos; Eléctrico no tiene la sección', async () => {
      const { unmount } = abrir('ELECTROMECANICO', 'seccion=lineas');
      await waitFor(() => expect(substationAdmin.listarSubsistemas).toHaveBeenCalledWith(1));
      unmount();
      abrir('ELECTRICO');
      await screen.findByRole('heading', { name: 'Eléctrico' });
      expect(screen.queryByRole('tab', { name: /Líneas/ })).toBeNull();
    });
  });

  it('«← Disciplinas» vuelve a la pestaña Disciplinas', async () => {
    abrir('CIVIL');
    await screen.findByRole('heading', { name: 'Civil' });
    await fireEvent.click(screen.getByText('← Disciplinas'));
    expect(get(configuracionTab)).toBe('disc');
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion');
  });

  it('una disciplina que no existe muestra el error', async () => {
    abrir('NAVAL');
    expect(await screen.findByText(/Esta disciplina no existe/)).toBeTruthy();
  });
});

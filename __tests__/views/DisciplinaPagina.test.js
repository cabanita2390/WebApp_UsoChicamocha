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
    aniosCronograma: vi.fn(),
    crearActividad: vi.fn(),
    actualizarActividad: vi.fn(),
    cambiarEstadoActividad: vi.fn(),
    actualizarDisciplina: vi.fn(),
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

  it('«Cómo se registra»: cada interruptor como pregunta, con su respuesta y lo que provoca', async () => {
    const { container } = abrir('ELECTROMECANICO');
    expect(await screen.findByRole('heading', { name: 'Electromecánico' })).toBeTruthy();
    expect(container.querySelector('.migas').textContent.replace(/\s+/g, ' ').trim()).toBe('Configuración › Disciplinas › Electromecánico');
    const fila = screen.getByText('¿Los operarios la registran desde el celular?').closest('[role=row]');
    expect(screen.getByRole('combobox', { name: '¿Los operarios la registran desde el celular?' }).selectedOptions[0].textContent).toBe('No');
    expect(fila.textContent).toContain('se registra solo desde la web');
    expect(screen.getByRole('combobox', { name: '¿Se elige conjunto en la visita?' }).selectedOptions[0].textContent).toBe('Debe elegir');
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(true);
  });

  it('«Cómo se registra» se cambia y guarda solo lo que cambió (PUT /disciplinas)', async () => {
    const actual = get(disciplinas).find((d) => d.codigo === 'ELECTROMECANICO');
    substationAdmin.actualizarDisciplina.mockResolvedValue({ ...actual, capturaMovil: true });
    abrir('ELECTROMECANICO');
    await screen.findByRole('heading', { name: 'Electromecánico' });

    const celular = screen.getByRole('combobox', { name: '¿Los operarios la registran desde el celular?' });
    await fireEvent.change(celular, { target: { value: celular.options[0].value } });
    // Lo que provoca cambia mientras se elige.
    expect(screen.getByText('La ven todos los operarios en el celular.')).toBeTruthy();
    expect(screen.getByText('Cambios sin guardar.')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(substationAdmin.actualizarDisciplina).toHaveBeenCalledWith('ELECTROMECANICO', { capturaMovil: true });
    await waitFor(() => expect(get(disciplinas).find((d) => d.codigo === 'ELECTROMECANICO').capturaMovil).toBe(true));
    expect(screen.queryByText('Cambios sin guardar.')).toBeNull();
  });

  it('avisa antes de guardar una combinación sin sentido, y muestra el 409 del servidor', async () => {
    substationAdmin.actualizarDisciplina.mockRejectedValue(new Error('Electromecánico tiene 2 conjuntos activos: desactívalos antes de dejar de pedir conjunto'));
    abrir('ELECTROMECANICO');
    await screen.findByRole('heading', { name: 'Electromecánico' });

    const conjuntos = screen.getByRole('combobox', { name: '¿Se elige conjunto en la visita?' });
    const no = [...conjuntos.options].findIndex((o) => o.textContent === 'No');
    await fireEvent.change(conjuntos, { target: { value: conjuntos.options[no].value } });
    // Hoja de vida sin conjunto: avisa y no deja guardar.
    const equipos = screen.getByRole('combobox', { name: '¿Sus equipos tienen hoja de vida?' });
    const si = [...equipos.options].findIndex((o) => o.textContent === 'Sí');
    await fireEvent.change(equipos, { target: { value: equipos.options[si].value } });
    expect(screen.getByRole('note').textContent).toMatch(/tiene que elegir conjunto/);
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(true);
    await fireEvent.change(equipos, { target: { value: equipos.options[1 - si].value } });
    expect(screen.queryByRole('note')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/2 conjuntos activos/)).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByRole('combobox', { name: '¿Se elige conjunto en la visita?' }).selectedOptions[0].textContent).toBe('Debe elegir');
  });

  it('Civil no tiene la sección Conjuntos; sus actividades salen sin columna Disciplina', async () => {
    const { container } = abrir('CIVIL', 'seccion=actividades');
    await screen.findByRole('heading', { name: 'Civil' });
    expect(screen.queryByRole('tab', { name: /Conjuntos/ })).toBeNull();
    expect(screen.getByRole('tab', { name: /Actividades/ }).getAttribute('aria-selected')).toBe('true');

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

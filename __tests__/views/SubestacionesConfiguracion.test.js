import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const authStore = writable({ currentUser: { name: 'admin', role: 'ADMIN' } });
vi.mock('../../stores/auth.js', () => ({ auth: { subscribe: (fn) => authStore.subscribe(fn) } }));

const push = vi.fn();
const querystring = writable('');
vi.mock('svelte-spa-router', () => ({ push: (...a) => push(...a), querystring: { subscribe: (fn) => querystring.subscribe(fn) } }));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarEstaciones: vi.fn(),
    listarActividades: vi.fn(),
    obtenerCronograma: vi.fn(),
    crearEstacion: vi.fn(),
    actualizarEstacion: vi.fn(),
    cambiarEstadoEstacion: vi.fn(),
    crearActividad: vi.fn(),
    actualizarActividad: vi.fn(),
    cambiarEstadoActividad: vi.fn(),
    listarConjuntos: vi.fn(),
    crearConjunto: vi.fn(),
    actualizarConjunto: vi.fn(),
    cambiarEstadoConjunto: vi.fn(),
    listarElementos: vi.fn(),
    crearElemento: vi.fn(),
    actualizarElemento: vi.fn(),
    cambiarEstadoElemento: vi.fn(),
    guardarElementosConjunto: vi.fn(),
    copiarAnio: vi.fn(),
    listarEquipos: vi.fn(),
    crearEquipo: vi.fn(),
    actualizarEquipo: vi.fn(),
    cambiarEstadoEquipo: vi.fn(),
    unirRepuesto: vi.fn(),
    listarSubsistemas: vi.fn(() => Promise.resolve([])),
    crearSubsistema: vi.fn(),
    actualizarSubsistema: vi.fn(),
    cambiarEstadoSubsistema: vi.fn(),
    listarMotivosRetraso: vi.fn(() => Promise.resolve([])),
    listarTiposEquipo: vi.fn(() => Promise.resolve([])),
    pasarATipo: vi.fn(),
    listarListasRepuestos: vi.fn(() => Promise.resolve([])),
    porRevisar: vi.fn(() => Promise.resolve({ elementos: [], repuestos: [], criticos: [], total: 0 })),
  },
}));

import SubestacionesConfiguracion from '../../components/views/subestaciones/SubestacionesConfiguracion.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { configuracionTab, cronogramaAnioInicial, subestacionesActiveTab } from '../../stores/subestacionesFilters.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

const ESTACIONES = [
  { id: 1, nombre: 'Ayalas', tipo: 'BOMBEO', frecuenciaBase: 'TRIMESTRAL', activa: true },
  { id: 2, nombre: 'CLAN', tipo: 'COMPLEMENTARIA', frecuenciaBase: 'ANUAL', activa: false },
];
const ACTIVIDADES = [
  { id: 11, nombre: 'Pintura muros estaciones (segun estado)', nombreCorto: 'Pintura muros', disciplina: 'CIVIL',
    capturaMovilHabilitada: true, citasPublicadasAnio: 12, enUso: true, activa: true },
  { id: 14, nombre: 'Inspección infraestructura presa', nombreCorto: null, disciplina: 'CIVIL',
    capturaMovilHabilitada: false, citasPublicadasAnio: 0, enUso: false, activa: true },
];

const CONJUNTOS = [
  { id: 21, nombre: 'Gabinetes de control', disciplina: 'ELECTRICO', activa: true, enUso: true, icono: 'GABINETE',
    elementos: [{ id: 31, nombre: 'Breaker', pideDetalle: false, provisional: false },
      { id: 33, nombre: 'Bornera auxiliar', pideDetalle: false, provisional: true }] },
  { id: 22, nombre: 'Postes', disciplina: 'ELECTRICO', activa: false, enUso: false },
];
const ELEMENTOS = [
  { id: 31, nombre: 'Breaker', disciplina: 'ELECTRICO', activa: true, enUso: false },
  { id: 32, nombre: 'Fusibles', disciplina: 'ELECTRICO', activa: true, enUso: false },
  { id: 33, nombre: 'Bornera auxiliar', disciplina: 'ELECTRICO', activa: true, enUso: false },
  { id: 34, nombre: 'Muro', disciplina: 'CIVIL', activa: true, enUso: false },
];

function cronograma(anio, citas) {
  return { anio, anioActual: 2026, mesActual: 9, citas, borrador: { altas: 0, bajas: 0 } };
}

describe('SubestacionesConfiguracion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    configuracionTab.set('est');
    cronogramaAnioInicial.set(null);
    subestacionesActiveTab.set('dashboard');
    substationAdmin.listarEstaciones.mockResolvedValue(ESTACIONES);
    substationAdmin.listarActividades.mockResolvedValue(ACTIVIDADES);
    substationAdmin.listarConjuntos.mockResolvedValue(CONJUNTOS);
    substationAdmin.listarElementos.mockResolvedValue(ELEMENTOS);
    substationAdmin.listarEquipos.mockResolvedValue([]);
    substationAdmin.obtenerCronograma.mockImplementation(async (anio) =>
      anio === 2027 ? cronograma(2027, []) : cronograma(anio, [
        { id: 1, estado: 'PUBLICADA' }, { id: 2, estado: 'PUBLICADA' }, { id: 3, estado: 'BORRADOR' },
      ]));
  });

  it('un rol distinto de ADMIN ve el aviso y no carga nada', async () => {
    authStore.set({ currentUser: { name: 'sup', role: 'SUPERVISOR_OPERATIVO' } });
    render(SubestacionesConfiguracion);

    expect(screen.getByText('Configuración disponible solo para ADMIN')).toBeTruthy();
    expect(substationAdmin.listarEstaciones).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Volver a Seguimiento'));
    expect(push).toHaveBeenCalledWith('/subestaciones');
  });

  it('lista las estaciones con su estado y sin columna Código', async () => {
    render(SubestacionesConfiguracion);

    expect(await screen.findByText('Ayalas')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy(); // contador
    expect(screen.getByText('✓ Activa')).toBeTruthy();
    expect(screen.getByText('○ Inactiva')).toBeTruthy();
    expect(screen.getByText('Trimestral')).toBeTruthy();
    expect(screen.queryByText('Código')).toBeNull();
  });

  it('la tabla de estaciones se ordena con clic en el encabezado', async () => {
    const { container } = render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    const primera = () => container.querySelector('.sub-tr.clickable span').textContent.trim();

    expect(primera()).toBe('Ayalas');
    await fireEvent.click(screen.getByRole('button', { name: /^Nombre/ }));
    await fireEvent.click(screen.getByRole('button', { name: /^Nombre/ }));
    expect(primera()).toBe('CLAN');
    await fireEvent.click(screen.getByRole('button', { name: /^Frecuencia base/ }));
    expect(primera()).toBe('Ayalas'); // trimestral antes que anual
  });

  it('la fila de una estación abre su página y «+ Nueva estación» abre la de crear', async () => {
    render(SubestacionesConfiguracion);
    await fireEvent.click(await screen.findByText('Ayalas'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/estacion/1');

    await fireEvent.click(screen.getByText('+ Nueva estación'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/estacion/nuevo');
  });

  it('sin ninguna disciplina que revise por líneas no hay columna de líneas', async () => {
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    expect(screen.queryByRole('button', { name: /^Líneas/ })).toBeNull();
  });

  it('cada estación dice sus líneas, sus equipos y lo que falta por llenar', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([
      { id: 1, estacionId: 1, nombre: 'Motor 1', subsistemaId: 5, activo: true, tipoEquipoId: 9, serie: 'A1' },
      { id: 2, estacionId: 1, nombre: 'Bomba 1', subsistemaId: 5, activo: true, tipoEquipoId: null, serie: '' },
      { id: 3, estacionId: 1, nombre: 'Motor 2', subsistemaId: 6, activo: true, tipoEquipoId: null, serie: 'B2' },
      { id: 4, estacionId: 1, nombre: 'Viejo', subsistemaId: 7, activo: false, tipoEquipoId: null, serie: '' },
    ]);
    // Las líneas son de la disciplina que revisa por par motor-bomba: la columna lo dice.
    substationAdmin.listarConjuntos.mockResolvedValue([{ id: 90, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', activa: true, esPar: true, elementos: [] }]);
    const { container } = render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    expect(screen.getByRole('button', { name: /^Líneas · Electromecánico/ })).toBeTruthy();

    const fila = [...container.querySelectorAll('.sub-tr.clickable')].find((f) => f.textContent.includes('Ayalas'));
    const celdas = [...fila.children].map((c) => c.textContent.trim());
    expect(celdas.slice(3, 6)).toEqual(['2', '3', '2 equipos sin tipo · 1 sin serie']);
    const otra = [...container.querySelectorAll('.sub-tr.clickable')].find((f) => f.textContent.includes('CLAN'));
    expect([...otra.children][4].textContent.trim()).toBe('—');
  });

  it('Calendario: copia el año siguiente y abre el Cronograma en ese año', async () => {
    substationAdmin.copiarAnio.mockResolvedValue({ creadas: 2 });
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    await fireEvent.click(screen.getByRole('tab', { name: 'Calendario' }));

    expect(screen.getByText('Preparar cronograma 2027')).toBeTruthy();
    expect(screen.getByText(/Omitir estaciones inactivas \(1\)/)).toBeTruthy();

    await fireEvent.click(screen.getByText('Copiar a 2027'));

    await waitFor(() => expect(substationAdmin.copiarAnio).toHaveBeenCalledWith(2026, 2027));
    expect(get(cronogramaAnioInicial)).toBe(2027);
    expect(get(subestacionesActiveTab)).toBe('cronograma');
    expect(push).toHaveBeenCalledWith('/subestaciones');
  });

  it('Calendario: el origen cuenta solo las citas publicadas', async () => {
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    await fireEvent.click(screen.getByRole('tab', { name: 'Calendario' }));

    expect(screen.getByText(/Copia las 2 citas de 2026 a 2027/)).toBeTruthy();
  });

  it('si falla la carga muestra el error con "Reintentar"', async () => {
    substationAdmin.listarEstaciones.mockRejectedValueOnce(new Error('Sin conexión'));
    render(SubestacionesConfiguracion);

    expect(await screen.findByText('No se pudo cargar la configuración')).toBeTruthy();
    await fireEvent.click(screen.getByText('Reintentar'));
    expect(await screen.findByText('Ayalas')).toBeTruthy();
  });

  it('cinco pestañas, cada una con su pregunta', async () => {
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    expect(screen.getAllByRole('tab').map((t) => t.textContent.trim()))
      .toEqual(['Estaciones', 'Disciplinas', 'Tipos de equipo', 'Repuestos', 'Calendario']);
    expect(screen.getByText(/¿Qué hay en cada estación\?/)).toBeTruthy();
  });

  it('Tipos de equipo: cada tipo con sus componentes, su preventivo y sus equipos; la fila abre su página', async () => {
    substationAdmin.listarTiposEquipo.mockResolvedValue([
      { id: 3, nombre: 'Motor', activo: true, equipos: 12, componentes: [{ id: 1 }, { id: 2 }], preventivo: [{ id: 1 }] },
      { id: 4, nombre: 'Válvula de aire', activo: false, equipos: 0, componentes: [], preventivo: [] },
    ]);
    configuracionTab.set('tipos');
    render(SubestacionesConfiguracion);
    const motor = await screen.findByRole('button', { name: 'Abrir Motor' });
    expect([...motor.children].map((c) => c.textContent.trim())).toEqual(['Motor', '2', '1', '12', '✓ Activo']);
    expect(screen.getByRole('button', { name: 'Abrir Válvula de aire' }).textContent).toContain('Ninguno');
    await fireEvent.click(motor);
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/tipo-equipo/3');
    await fireEvent.click(screen.getByText('+ Nuevo tipo'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/tipo-equipo/nuevo');
  });

  describe('Pasar a tipo', () => {
    const CONJ = [
      { id: 40, nombre: 'Motores', disciplina: 'ELECTRICO', activa: true, esPar: false },
      { id: 41, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', activa: true, esPar: true },
      { id: 42, nombre: 'Postes', disciplina: 'CIVIL', activa: true },
      { id: 43, nombre: 'Viejo', disciplina: 'ELECTRICO', activa: false },
    ];
    const SIMULACION = {
      simulado: true, nombre: 'Motor WEG', tipo: null,
      componentes: [{ nombre: 'Rodamientos', disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], repuestos: 2, medidas: 1 }],
      equipos: ['Motor 1 (Surba)', 'Motor 2 (Surba)'], quedanEnElConjunto: ['Acoplamiento (pieza de la línea)'],
    };

    async function abrirAsistente() {
      disciplinas.set(DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaEquipos: d.codigo !== 'CIVIL' })));
      substationAdmin.listarConjuntos.mockResolvedValue(CONJ);
      configuracionTab.set('tipos');
      render(SubestacionesConfiguracion);
      await fireEvent.click(await screen.findByText('Pasar a tipo'));
      return screen.getByRole('dialog', { name: 'Pasar a tipo' });
    }

    it('ofrece los conjuntos activos de las disciplinas con equipos, cada uno con su disciplina', async () => {
      const dlg = await abrirAsistente();
      const nombres = [...dlg.querySelectorAll('.conjuntos .check')].map((l) => l.textContent.trim());
      expect(nombres).toEqual(['Motores · Eléctrico', 'Motor-Bomba · Electromecánico']);
      expect(dlg.textContent).toContain('Los elementos también se quedan en el conjunto mientras haya celulares con la app anterior');
      expect(screen.getByText('Ver qué hará').disabled).toBe(true);
    });

    it('«Ver qué hará» simula sin crear; «Crear tipo» crea y abre la página del tipo', async () => {
      substationAdmin.pasarATipo.mockImplementation(async (b) => (b.simular ? SIMULACION : { ...SIMULACION, simulado: false, tipo: { id: 77, nombre: 'Motor WEG' } }));
      const dlg = await abrirAsistente();
      await fireEvent.click(screen.getByLabelText(/Motores/));
      await fireEvent.input(screen.getByLabelText('Nombre del tipo'), { target: { value: 'Motor WEG' } });
      // Sin conjunto por par no se pregunta el rol.
      expect(screen.queryByLabelText(/¿De qué equipo de la línea son\?/)).toBeNull();
      await fireEvent.click(screen.getByLabelText(/Que los equipos que nazcan en la primera visita sean de este tipo/));
      await fireEvent.click(screen.getByText('Ver qué hará'));

      await waitFor(() => expect(substationAdmin.pasarATipo).toHaveBeenCalledWith({
        conjuntoIds: [40], nombre: 'Motor WEG', rol: '', elementoIds: null, equipoIds: null, porDefecto: true, simular: true,
      }));
      const r = await screen.findByRole('region', { name: 'Lo que hará' });
      expect(r.textContent).toContain('Rodamientos · Eléctrico, Electromecánico');
      expect(r.textContent).toContain('2 repuestos · 1 medida');
      expect(r.textContent).toContain('Motor 2 (Surba)');
      expect(r.textContent).toContain('Acoplamiento (pieza de la línea)');
      expect(substationAdmin.pasarATipo).toHaveBeenCalledTimes(1);
      expect(dlg).toBeTruthy();

      await fireEvent.click(screen.getByText('Crear tipo'));
      await waitFor(() => expect(substationAdmin.pasarATipo).toHaveBeenLastCalledWith(expect.objectContaining({ simular: false, conjuntoIds: [40] })));
      await waitFor(() => expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/tipo-equipo/77'));
    });

    it('con un conjunto por par pide el rol (motor o bomba) y «por defecto» es para esa parte de la línea nueva', async () => {
      substationAdmin.pasarATipo.mockResolvedValue(SIMULACION);
      await abrirAsistente();
      await fireEvent.click(screen.getByLabelText(/Motor-Bomba/));
      await fireEvent.input(screen.getByLabelText('Nombre del tipo'), { target: { value: 'Bomba KSB' } });
      expect(screen.getByText('Di si es del motor o de la bomba')).toBeTruthy();
      expect(screen.getByText('Ver qué hará').disabled).toBe(true);
      await fireEvent.change(screen.getByLabelText(/¿De qué equipo de la línea son\?/), { target: { value: 'BOMBA' } });
      expect(screen.getByText(/la bomba de una línea nueva nace con este tipo/)).toBeTruthy();
      await fireEvent.click(screen.getByLabelText(/Que los equipos que nazcan/));
      await fireEvent.click(screen.getByText('Ver qué hará'));
      await waitFor(() => expect(substationAdmin.pasarATipo).toHaveBeenCalledWith(expect.objectContaining({ conjuntoIds: [41], rol: 'BOMBA', porDefecto: true })));
    });

    it('si el servidor lo rechaza, dice por qué y no cierra', async () => {
      substationAdmin.pasarATipo.mockRejectedValue(new Error('Ya existe un tipo llamado «Motor WEG»'));
      await abrirAsistente();
      await fireEvent.click(screen.getByLabelText(/Motores/));
      await fireEvent.input(screen.getByLabelText('Nombre del tipo'), { target: { value: 'Motor WEG' } });
      await fireEvent.click(screen.getByText('Crear tipo'));
      expect(await screen.findByText('Ya existe un tipo llamado «Motor WEG»')).toBeTruthy();
      expect(push).not.toHaveBeenCalled();
    });
  });

  it('avisa arriba lo que hay por revisar y lleva a su página', async () => {
    substationAdmin.porRevisar.mockResolvedValueOnce({ elementos: [{}], repuestos: [{}, {}], criticos: [], total: 3 });
    render(SubestacionesConfiguracion);
    expect(await screen.findByText('Hay 3 cosas escritas a mano por revisar')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Revisar' }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/por-revisar');
  });

  it('sin nada por revisar (o si falla) no hay aviso', async () => {
    substationAdmin.porRevisar.mockRejectedValueOnce(new Error('404'));
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    expect(screen.queryByText(/por revisar/)).toBeNull();
  });

  it('el buscador lleva a la página de lo que encuentra', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ id: 70, nombre: 'Motor 1', serie: '811812', estacionId: 1, estacionNombre: 'Ayalas', activo: true }]);
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    const caja = screen.getByRole('combobox', { name: 'Buscar en Configuración' });
    await fireEvent.input(caja, { target: { value: '8118' } });
    expect(screen.getByRole('option', { name: /Motor 1.*serie 811812/ })).toBeTruthy();
    await fireEvent.keyDown(caja, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/70');

    await fireEvent.input(caja, { target: { value: 'gabinet' } });
    await fireEvent.click(screen.getByRole('option', { name: /Gabinetes de control/ }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/conjunto/21');
    await fireEvent.input(caja, { target: { value: 'zzz' } });
    expect(screen.getByText('Nada coincide con «zzz».')).toBeTruthy();
  });

  it('el buscador general encuentra las referencias de las listas, pedidas por disciplina', async () => {
    disciplinas.set(DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaRepuestos: d.codigo === 'ELECTROMECANICO' })));
    substationAdmin.listarListasRepuestos.mockImplementation(async (d) => (d === 'ELECTROMECANICO'
      ? [{ id: 1, nombre: 'Rodamientos', disciplina: d, activa: true, usadaEn: [], repuestos: [{ id: 5, nombre: '6313 C3', activa: true }] }]
      : []));
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');

    await waitFor(() => expect(substationAdmin.listarListasRepuestos).toHaveBeenCalledWith('ELECTROMECANICO'));
    expect(substationAdmin.listarListasRepuestos).not.toHaveBeenCalledWith(undefined);
    await fireEvent.input(screen.getByRole('combobox', { name: 'Buscar en Configuración' }), { target: { value: '6313' } });
    expect((await screen.findAllByText(/6313 C3/)).length).toBeGreaterThan(0);
    disciplinas.set(DISCIPLINAS_FIXTURE);
  });

  it('Disciplinas: una fila por disciplina con conjuntos y actividades activos; la fila abre su página', async () => {
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    await fireEvent.click(screen.getByRole('tab', { name: 'Disciplinas' }));

    const fila = (n) => screen.getByText(n, { selector: '.nombre' }).closest('.sub-tr');
    expect(fila('Civil').textContent).toContain('—'); // Civil no usa conjuntos
    expect(fila('Civil').textContent).toContain('2'); // 2 actividades
    expect(fila('Eléctrico').textContent).toContain('Puede elegir');
    expect(fila('Eléctrico').textContent).toContain('1'); // 1 conjunto activo (Postes está inactivo)
    expect(fila('Electromecánico').textContent).toContain('Solo web');
    await fireEvent.click(fila('Eléctrico'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/disciplina/ELECTRICO');
  });

  it('las pestañas que se unieron llevan a la nueva: Actividades y Conjuntos a Disciplinas, Programación a Calendario', async () => {
    configuracionTab.set('elem');
    const { unmount } = render(SubestacionesConfiguracion);
    await waitFor(() => expect(get(configuracionTab)).toBe('disc'));
    unmount();
    configuracionTab.set('prog');
    render(SubestacionesConfiguracion);
    await waitFor(() => expect(get(configuracionTab)).toBe('cal'));
    expect(await screen.findByText('Preparar cronograma 2027')).toBeTruthy();
  });

  it('Calendario: copiar el año y los motivos de retraso en la misma página', async () => {
    substationAdmin.listarMotivosRetraso.mockResolvedValue([{ id: 1, nombre: 'Lluvia', activo: true }]);
    render(SubestacionesConfiguracion);
    await screen.findByText('Ayalas');
    await fireEvent.click(screen.getByRole('tab', { name: 'Calendario' }));
    expect(screen.getByText('Preparar cronograma 2027')).toBeTruthy();
    expect(await screen.findByText('Lluvia')).toBeTruthy();
  });

  it('«¿Cómo está organizado?» sale abierto la primera vez y después plegado', async () => {
    localStorage.removeItem('subestaciones.configuracion.organizacionVista');
    const { container, unmount } = render(SubestacionesConfiguracion);
    const caja = () => container.querySelector('details.organizacion');
    expect(caja().open).toBe(true);
    caja().open = false;
    await fireEvent(caja(), new Event('toggle'));
    unmount();
    const segundo = render(SubestacionesConfiguracion);
    expect(segundo.container.querySelector('details.organizacion').open).toBe(false);
  });
});

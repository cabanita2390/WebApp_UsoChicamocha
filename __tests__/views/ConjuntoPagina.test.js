import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/svelte';
import { writable, get } from 'svelte/store';

const authStore = writable({ currentUser: { name: 'admin', role: 'ADMIN' } });
vi.mock('../../stores/auth.js', () => ({ auth: { subscribe: (fn) => authStore.subscribe(fn) } }));

const push = vi.fn();
const replace = vi.fn();
const querystring = writable('');
vi.mock('svelte-spa-router', () => ({
  push: (...a) => push(...a),
  replace: (...a) => replace(...a),
  querystring: { subscribe: (fn) => querystring.subscribe(fn) },
}));

vi.mock('../../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarConjuntos: vi.fn(),
    listarElementos: vi.fn(),
    listarTiposEquipo: vi.fn(() => Promise.resolve([])),
    listarEstaciones: vi.fn(),
    listarEquipos: vi.fn(),
    crearConjunto: vi.fn(),
    actualizarConjunto: vi.fn(),
    cambiarEstadoConjunto: vi.fn(),
    guardarElementosConjunto: vi.fn(),
    crearEquipo: vi.fn(),
    actualizarEquipo: vi.fn(),
    cambiarEstadoEquipo: vi.fn(),
    unirRepuesto: vi.fn(),
    listarSubsistemas: vi.fn(() => Promise.resolve([])),
    listarListasRepuestos: vi.fn(() => Promise.resolve([])),
    crearSubsistema: vi.fn(),
    actualizarSubsistema: vi.fn(),
    cambiarEstadoSubsistema: vi.fn(),
  },
}));

import ConjuntoPagina from '../../components/views/subestaciones/config/ConjuntoPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

const CON_HOJA_DE_VIDA = DISCIPLINAS_FIXTURE.map((d) =>
  d.codigo === 'ELECTRICO' ? { ...d, usaEquipos: true, usaRepuestos: true } : d);

const ESTACIONES = [
  { id: 1, nombre: 'Ayalas', activa: true },
  { id: 2, nombre: 'Cuche', activa: true },
];
const ELEMENTOS = [
  { id: 31, nombre: 'Borneras de potencia', disciplina: 'ELECTRICO', activa: true },
  { id: 32, nombre: 'Fusibles', disciplina: 'ELECTRICO', activa: true },
  { id: 34, nombre: 'Muro', disciplina: 'CIVIL', activa: true },
];
const MOTORES = {
  id: 40, nombre: 'Motores', disciplina: 'ELECTRICO', activa: true, enUso: true, icono: 'MOTOR', version: 3,
  variosEquipos: true, llevaHoras: true,
  elementos: [
    { id: 31, nombre: 'Borneras de potencia', pideDetalle: false, provisional: false, repuestos: [
      { id: 70, nombre: 'Terminal de ojo 4/0', unidad: 'unidad', vidaUtilMeses: 6, vidaUtilHoras: null, provisional: false },
      { id: 71, nombre: 'Terminal 4/0 grande', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null, provisional: true },
    ] },
    { id: 33, nombre: 'Bornera auxiliar', pideDetalle: false, provisional: true, repuestos: [] },
  ],
};
const TRANSFORMADOR = { id: 41, nombre: 'Transformador', disciplina: 'ELECTRICO', activa: true, enUso: false, icono: 'TRANSFORMADOR',
  version: 0, variosEquipos: false, llevaHoras: false, elementos: [] };
const motor = (id, n, estacionId = 1, extra = {}) => ({
  id, nombre: `Motor eléctrico ${n}`, estacionId, estacionNombre: estacionId === 1 ? 'Ayalas' : 'Cuche', conjuntoId: 40,
  conjuntoNombre: 'Motores', origen: 'SCRIPT', disciplinas: ['ELECTRICO'], activo: true, orden: n, ...extra,
});
const EQUIPOS = [motor(51, 1), motor(53, 3, 1, { marca: 'Siemens', serie: '811812', ultimaLecturaHoras: 1240 }), motor(61, 1, 2)];

function abrir(id = '40', q = '') {
  querystring.set(q);
  return render(ConjuntoPagina, { params: { id } });
}

describe('Página de un conjunto', () => {
  beforeEach(() => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(CON_HOJA_DE_VIDA);
    substationAdmin.listarConjuntos.mockResolvedValue([MOTORES, TRANSFORMADOR]);
    substationAdmin.listarElementos.mockResolvedValue(ELEMENTOS);
    substationAdmin.listarEstaciones.mockResolvedValue(ESTACIONES);
    substationAdmin.listarEquipos.mockResolvedValue(EQUIPOS);
    substationAdmin.listarTiposEquipo.mockResolvedValue([
      { id: 9, nombre: 'Motor WEG', activo: true }, { id: 10, nombre: 'Motor viejo', activo: false }]);
  });
  afterEach(() => disciplinas.set(DISCIPLINAS_FIXTURE));

  it('un conjunto nuevo empieza por sus datos; al crearlo se queda ahí con el aviso para seguir', async () => {
    substationAdmin.crearConjunto.mockResolvedValue({ id: 45, nombre: 'Tablero de bombas' });
    abrir('nuevo', 'disciplina=ELECTRICO');
    await screen.findByText('Datos del conjunto');

    expect(screen.getByRole('tab', { name: /Elementos y repuestos/ }).disabled).toBe(true);
    expect(screen.getByRole('radio', { name: 'Genérico' }).getAttribute('aria-checked')).toBe('true');
    await fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Tablero de bombas' } });
    await fireEvent.click(screen.getByText('Crear conjunto'));

    await waitFor(() => expect(substationAdmin.crearConjunto).toHaveBeenCalledWith({
      nombre: 'Tablero de bombas', disciplina: 'ELECTRICO', icono: null, variosEquipos: false, llevaHoras: false, esPar: false,
    }));
    expect(replace).toHaveBeenCalledWith('/subestaciones/configuracion/conjunto/45?creado=1');
  });

  it('los datos se guardan solos, con la versión que se vio; la disciplina en uso no cambia', async () => {
    substationAdmin.actualizarConjunto.mockResolvedValue({ ...MOTORES, icono: 'GABINETE', version: 4 });
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');

    expect(screen.getByLabelText(/Disciplina/).disabled).toBe(true);
    expect(screen.getByText('Guardar datos').disabled).toBe(true);
    await fireEvent.click(screen.getByRole('radio', { name: 'Gabinete' }));
    expect(screen.getByText(/Cambios sin guardar en Datos/)).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar datos'));

    await waitFor(() => expect(substationAdmin.actualizarConjunto).toHaveBeenCalledWith(40, {
      nombre: 'Motores', disciplina: 'ELECTRICO', icono: 'GABINETE', variosEquipos: true, llevaHoras: true, esPar: false, version: 3,
    }));
    expect(substationAdmin.guardarElementosConjunto).not.toHaveBeenCalled();
  });

  it('«varios por estación» no se deja desmarcar si una estación tiene más de un equipo', async () => {
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');

    const casilla = screen.getByLabelText(/Hay varios por estación/);
    expect(casilla.disabled).toBe(true);
    expect(screen.getByText(/No se puede desmarcar:/).parentElement.textContent).toContain('Ayalas tiene 2');
  });

  it('si otra persona guardó mientras tanto se avisa en vez de borrar lo suyo', async () => {
    const choque = Object.assign(new Error('Otra persona guardó cambios en «Motores» mientras lo editabas.'), { status: 409 });
    substationAdmin.actualizarConjunto.mockRejectedValue(choque);
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');
    await fireEvent.click(screen.getByLabelText(/Tienen horómetro/));
    await fireEvent.click(screen.getByText('Guardar datos'));

    expect(await screen.findByText(/Otra persona guardó cambios en este conjunto mientras lo editabas/)).toBeTruthy();
    await fireEvent.click(screen.getByText('Recargar'));
    await waitFor(() => expect(substationAdmin.listarConjuntos).toHaveBeenCalledTimes(2));
  });

  it('las partes se guardan aparte: reutiliza nombres, crea los nuevos y manda la versión', async () => {
    substationAdmin.guardarElementosConjunto.mockResolvedValue({ ...MOTORES, version: 4 });
    abrir('40', 'seccion=partes');
    await screen.findByText('Elementos y repuestos', { selector: '.sec-titulo' });

    await fireEvent.click(screen.getByRole('button', { name: 'Quitar Bornera auxiliar' }));
    const campo = screen.getByLabelText('Agregar elemento');
    await fireEvent.input(campo, { target: { value: 'fusibles' } });
    expect(screen.getByText(/«Fusibles» ya existe en otro conjunto/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: '+ Agregar «Fusibles»' }));
    await fireEvent.input(campo, { target: { value: 'Rodamientos' } });
    await fireEvent.click(screen.getByRole('button', { name: '+ Agregar «Rodamientos»' }));
    await fireEvent.click(screen.getByLabelText('Pedir cómo está Rodamientos'));
    await fireEvent.click(screen.getByText('Guardar elementos'));

    await waitFor(() => expect(substationAdmin.guardarElementosConjunto).toHaveBeenCalledWith(40, [
      { elementoId: 31, nombre: 'Borneras de potencia', pideDetalle: false, pasoPropio: false, vidaUtilMeses: null, vidaUtilHoras: null,
        listaRepuestosId: 0, repuestos: [
        { id: 70, nombre: 'Terminal de ojo 4/0', unidad: 'unidad', vidaUtilMeses: 6, vidaUtilHoras: null },
        { id: 71, nombre: 'Terminal 4/0 grande', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null },
      ], medidas: [] },
      { elementoId: 32, nombre: 'Fusibles', pideDetalle: false, pasoPropio: false, vidaUtilMeses: null, vidaUtilHoras: null,
        listaRepuestosId: 0, repuestos: [], medidas: [] },
      { elementoId: null, nombre: 'Rodamientos', pideDetalle: true, pasoPropio: false, vidaUtilMeses: null, vidaUtilHoras: null,
        listaRepuestosId: 0, repuestos: [], medidas: [] },
    ], 3));
    expect(get(subestacionesToast)?.text).toMatch(/Elementos guardados/);
  });

  it('lo que se edita en los paneles de repuestos y medidas se guarda con el elemento', async () => {
    substationAdmin.guardarElementosConjunto.mockResolvedValue({ ...MOTORES, version: 4 });
    abrir('40', 'seccion=partes');
    await screen.findByText('Elementos y repuestos', { selector: '.sec-titulo' });

    await fireEvent.click(screen.getByRole('button', { name: /2 repuestos de Borneras de potencia/ }));
    await fireEvent.click(screen.getByRole('button', { name: '+ Agregar otro repuesto' }));
    const nombres = screen.getAllByLabelText('Nombre del repuesto');
    await fireEvent.input(nombres[nombres.length - 1], { target: { value: 'Tornillo de bornera' } });

    // El detalle del elemento tiene sus preguntas juntas: medidas y piezas a la vez.
    await fireEvent.click(screen.getByRole('button', { name: 'Agregar medidas a Borneras de potencia' }));
    expect(screen.getByRole('button', { name: '+ Agregar otro repuesto' })).toBeTruthy();
    await fireEvent.input(screen.getByLabelText('Nombre de la medida'), { target: { value: 'Temperatura' } });
    await fireEvent.input(screen.getByRole('textbox', { name: 'Unidad' }), { target: { value: '°C' } });
    await fireEvent.click(screen.getByText('Guardar elementos'));

    await waitFor(() => expect(substationAdmin.guardarElementosConjunto).toHaveBeenCalled());
    const [, partes] = substationAdmin.guardarElementosConjunto.mock.calls[0];
    expect(partes[0].repuestos.map((r) => r.nombre)).toEqual(['Terminal de ojo 4/0', 'Terminal 4/0 grande', 'Tornillo de bornera']);
    expect(partes[0].medidas).toEqual([expect.objectContaining({ nombre: 'Temperatura', tipo: 'NUMERO', unidad: '°C' })]);
    // Abre los dos paneles: sola tarda ~1 s, con toda la suite en paralelo pasa de 5 s.
  }, 15000);

  it('un repuesto por revisar se une al momento con «Es …»', async () => {
    substationAdmin.unirRepuesto.mockResolvedValue({ id: 70, nombre: 'Terminal de ojo 4/0' });
    abrir('40', 'seccion=partes');
    await screen.findByText('Elementos y repuestos', { selector: '.sec-titulo' });
    await fireEvent.click(screen.getByRole('button', { name: /2 repuestos de Borneras de potencia/ }));

    await fireEvent.change(screen.getByLabelText('Unir con'), { target: { value: '70' } });
    await waitFor(() => expect(substationAdmin.unirRepuesto).toHaveBeenCalledWith(71, 70));
    await waitFor(() => expect(screen.getByRole('button', { name: /1 repuesto de Borneras de potencia/ })).toBeTruthy());
    // Ya quedó guardado en el servidor: no aparece como cambio pendiente (prueba de punta a punta 01/12/2026).
    expect(screen.queryByText(/Hay cambios sin guardar en los elementos/)).toBeNull();
    expect(screen.queryByText(/Cambios sin guardar en los elementos/)).toBeNull();
  });

  it('los equipos van por estación y solo se ven: cada uno abre su página', async () => {
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');

    expect(document.querySelector('.resumen').textContent).toBe('3 equipos en 2 estaciones');
    // Ayalas está desplegada (la primera); Cuche plegada.
    expect(screen.getByText('1.240 h')).toBeTruthy();
    expect(screen.queryByText('Editar ▾')).toBeNull();
    await fireEvent.click(screen.getByRole('button', { name: 'Motor eléctrico 3' }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/53');
  });

  it('«+ Equipo en …» abre la página de crear con la estación, el conjunto y el nombre propuesto', async () => {
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    await fireEvent.click(screen.getByRole('button', { name: '+ Equipo en Ayalas' }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/nuevo?estacion=1&conjunto=40&nombre=Motor+el%C3%A9ctrico+4');
  });

  it('una estación plegada se despliega con ▸ (prueba de punta a punta 01/12/2026)', async () => {
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    // Ayalas desplegada: su Motor eléctrico 1; Cuche plegada: el suyo no se ve.
    expect(screen.getAllByText('Motor eléctrico 1').length).toBe(1);
    const cuche = screen.getByRole('button', { name: /Cuche/, expanded: false });
    await fireEvent.click(cuche);
    expect(cuche.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText('Motor eléctrico 1').length).toBe(2);
  });

  it('«+ Equipo en …» funciona aunque esa estación esté plegada', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([]);
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    await fireEvent.click(screen.getByRole('button', { name: '+ Equipo en Cuche' }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/nuevo?estacion=2&conjunto=40&nombre=Motor+1');
  });

  it('un conjunto de uno por estación explica que no hay que cargarlo y muestra las estaciones que faltan', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ ...motor(80, 1), conjuntoId: 41, nombre: 'Transformador', origen: 'PRIMERA_VISITA' }]);
    abrir('41', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');

    expect(screen.getByText('No hay que cargar nada.')).toBeTruthy();
    expect(screen.getByText('Primera visita')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Equipo en Cuche' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Equipo en Ayalas' })).toBeNull();
  });

  it('un enlace de antes a un equipo dentro del conjunto lleva a la página del equipo', async () => {
    abrir('40', 'seccion=equipos&equipo=53');
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/53'));
  });

  it('salir con cambios sin guardar pregunta antes', async () => {
    const RUTA_DISC = `/subestaciones/configuracion/disciplina/${MOTORES.disciplina}?seccion=conjuntos`;
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');
    await fireEvent.click(screen.getByText(/^← Conjuntos de /));
    // Vuelve a los conjuntos de su disciplina.
    expect(push).toHaveBeenCalledWith(RUTA_DISC);

    push.mockClear();
    await fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Motores eléctricos' } });
    await fireEvent.click(screen.getByText(/^← Conjuntos de /));
    expect(push).not.toHaveBeenCalled();
    const dialogo = screen.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    expect(within(dialogo).getByText(/cambios sin guardar en Datos/)).toBeTruthy();
    await fireEvent.click(within(dialogo).getByText('Quedarme'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await fireEvent.click(screen.getByText(/^← Conjuntos de /));
    await fireEvent.click(screen.getByText('Salir sin guardar'));
    expect(push).toHaveBeenCalledWith(RUTA_DISC);
  });

  it('desactivar pide confirmar; uno inactivo se reactiva en un paso', async () => {
    substationAdmin.cambiarEstadoConjunto.mockResolvedValue({ ...MOTORES, activa: false, version: 4 });
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');

    await fireEvent.click(screen.getByText('Desactivar conjunto'));
    expect(substationAdmin.cambiarEstadoConjunto).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Confirmar'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoConjunto).toHaveBeenCalledWith(40, false));
    expect(await screen.findByText('Reactivar conjunto')).toBeTruthy();
  });

  it('al abrir un conjunto empieza en «1 · Datos»; recién creado muestra el aviso para seguir a sus partes', async () => {
    abrir('40');
    await screen.findByText('Datos del conjunto');
    expect(screen.getByRole('tab', { name: /Datos/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText(/creado\./)).toBeNull();
  });

  it('recién creado: el aviso lleva a sus partes sin saltar solo', async () => {
    abrir('40', 'creado=1');
    await screen.findByText('Datos del conjunto');
    expect(screen.getByRole('tab', { name: /Datos/ }).getAttribute('aria-selected')).toBe('true');
    await fireEvent.click(screen.getByText('Seguir con 2 · Elementos y repuestos →'));
    expect(screen.getByRole('tab', { name: /Elementos y repuestos/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Seguir con 2 · Elementos y repuestos →')).toBeNull();
  });

  it('con solo los elementos de su tipo no avisa «Sin elementos»: el operario sí tiene qué marcar', async () => {
    const valvulas = { id: 46, nombre: 'Válvulas', disciplina: 'ELECTRICO', activa: true, enUso: false, icono: 'VALVULA',
      version: 1, variosEquipos: true, llevaHoras: false, tipoEquipoId: 9,
      elementos: [{ id: 80, nombre: 'Piloto', provisional: false, tipoEquipoId: 9, repuestos: [] }] };
    substationAdmin.listarConjuntos.mockResolvedValue([valvulas, TRANSFORMADOR]);
    abrir('46', 'seccion=partes');
    await screen.findByRole('group', { name: 'Vienen de tipos de equipo' });
    expect(screen.queryByText('Sin elementos: el técnico no tendrá qué marcar')).toBeNull();
  });

  it('de un conjunto recién creado a «nuevo» sin salir de la página: no se cae y empieza de cero', async () => {
    const { component } = abrir('40', 'creado=1');
    await screen.findByText(/Conjunto «Motores» creado/);
    querystring.set('disciplina=ELECTRICO');
    component.$set({ params: { id: 'nuevo' } });
    await screen.findByText('Crear conjunto');
    expect(screen.queryByText(/creado\./)).toBeNull();
    expect(screen.getByLabelText('Nombre').value).toBe('');
  });

  it('recién creado: el parámetro creado=1 se quita de la dirección sin navegar', async () => {
    window.location.hash = '#/subestaciones/configuracion/conjunto/40?creado=1&seccion=datos';
    const reemplazar = vi.spyOn(window.history, 'replaceState');
    abrir('40', 'creado=1&seccion=datos');
    await screen.findByText('Datos del conjunto');
    expect(reemplazar).toHaveBeenCalledWith(window.history.state, '', '#/subestaciones/configuracion/conjunto/40?seccion=datos');
    expect(window.location.hash).toBe('#/subestaciones/configuracion/conjunto/40?seccion=datos');
    reemplazar.mockRestore();
  });

  it('con varios por estación y sin equipos salen todas las estaciones para poder agregar', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([]);
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    expect(screen.getByRole('button', { name: '+ Equipo en Ayalas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Equipo en Cuche' })).toBeTruthy();
    expect(screen.getAllByText('Sin equipos cargados').length).toBe(2);
  });

  it('uno por estación: donde ya lo tiene dice por qué no hay «+ Equipo» y lleva a Datos', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ ...motor(80, 1), conjuntoId: 41, nombre: 'Transformador', origen: 'PRIMERA_VISITA' }]);
    abrir('41', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    expect(screen.getByText('Ya tiene su equipo · uno por estación')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: '¿Hay más de uno?' }));
    expect(screen.getByRole('tab', { name: /Datos/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('par motor-bomba: cada elemento dice de quién es, su paso, su lista y «¿Antes o después?»', async () => {
    const PAR = { ...MOTORES, id: 42, nombre: 'Motor-Bomba', esPar: true, elementos: [
      { id: 31, nombre: 'Borneras de potencia', pideDetalle: false, provisional: false, destino: null, repuestos: [], medidas: [] }] };
    substationAdmin.listarConjuntos.mockResolvedValue([PAR]);
    substationAdmin.listarListasRepuestos.mockResolvedValue([
      { id: 4, nombre: 'Rodamientos', disciplina: 'ELECTRICO', activa: true, repuestos: [], usadaEn: ['Motor-Bomba › Rodamientos', 'X › Y'] }]);
    substationAdmin.guardarElementosConjunto.mockResolvedValue({ ...PAR, version: 4 });
    abrir('42', 'seccion=partes');
    await screen.findByText('Elementos y repuestos', { selector: '.sec-titulo' });
    expect(screen.getByText('Falta decirlo')).toBeTruthy();
    await waitFor(() => expect(substationAdmin.listarListasRepuestos).toHaveBeenCalledWith('ELECTRICO'));

    await fireEvent.click(screen.getByRole('button', { name: 'Detalle de Borneras de potencia' }));
    await fireEvent.change(screen.getByLabelText('¿De quién es? Borneras de potencia'), { target: { value: 'BOMBA' } });
    await fireEvent.click(screen.getByLabelText('Usar una lista compartida'));
    expect(screen.getByLabelText('Lista de repuestos de Borneras de potencia').value).toBe('4');
    expect(screen.getByText(/Rodamientos · la usan 2 elementos/)).toBeTruthy();
    await fireEvent.click(screen.getByText('+ Agregar otra medida'));
    await fireEvent.input(screen.getByLabelText('Nombre de la medida'), { target: { value: 'Longitud' } });
    await fireEvent.input(screen.getByRole('textbox', { name: 'Unidad' }), { target: { value: 'cm' } });
    await fireEvent.input(screen.getByLabelText('¿Antes o después? Longitud'), { target: { value: 'Antes de alinear' } });
    expect(screen.getByText('Es de la bomba. El operario lo marca, anota Longitud (cm) y si cambió piezas elige de Rodamientos.'))
      .toBeTruthy();
    // Con paso propio el celular solo pide las medidas (2026-12-23): las piezas y «¿cómo está?» dejan de ofrecerse,
    // pero lo guardado se conserva.
    await fireEvent.click(screen.getByLabelText('¿Tiene su propio paso en el celular?'));
    expect(screen.queryByLabelText('Usar una lista compartida')).toBeNull();
    expect(screen.queryByText(/el operario escribe cómo lo encontró/)).toBeNull();
    expect(screen.getByText(/el celular no los ofrece mientras tenga su propio paso/)).toBeTruthy();
    expect(screen.getByText('Es de la bomba. El operario lo marca en su propio paso y anota Longitud (cm).')).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar elementos'));

    await waitFor(() => expect(substationAdmin.guardarElementosConjunto).toHaveBeenCalled());
    const [, partes] = substationAdmin.guardarElementosConjunto.mock.calls[0];
    expect(partes[0]).toMatchObject({ destino: 'BOMBA', pasoPropio: true, listaRepuestosId: 4 });
    expect(partes[0].medidas).toEqual([expect.objectContaining({ nombre: 'Longitud', unidad: 'cm', grupo: 'Antes de alinear' })]);
  });

  it('un elemento con lista dice su nombre aunque las listas lleguen después de dibujar (QA 2026-12-17)', async () => {
    const PAR = { ...MOTORES, id: 42, nombre: 'Motor-Bomba', esPar: true, elementos: [
      { id: 31, nombre: 'Rodamientos', pideDetalle: false, provisional: false, destino: 'AMBOS', listaRepuestosId: 4,
        repuestos: [{ id: 1, nombre: '6313 C3', unidad: 'und', vidaUtilHoras: 20000 }], medidas: [] }] };
    substationAdmin.listarConjuntos.mockResolvedValue([PAR]);
    let llegan;
    substationAdmin.listarListasRepuestos.mockReturnValue(new Promise((r) => (llegan = r)));
    abrir('42', 'seccion=partes');
    await screen.findByText('Elementos y repuestos', { selector: '.sec-titulo' });
    expect(screen.getByRole('button', { name: /Piezas de Rodamientos/ }).textContent).toContain('Falta elegir la lista');
    llegan([{ id: 4, nombre: 'Rodamientos', disciplina: 'ELECTRICO', activa: true, repuestos: [], usadaEn: [] }]);
    await waitFor(() => expect(screen.getByRole('button', { name: /Piezas de Rodamientos/ }).textContent).toContain('Lista: Rodamientos'));
  });

  it('«Es un par motor-bomba» deja fijo «Hay varios por estación» y se guarda con los datos', async () => {
    substationAdmin.actualizarConjunto.mockResolvedValue({ ...TRANSFORMADOR, esPar: true, variosEquipos: true, version: 1 });
    substationAdmin.listarEquipos.mockResolvedValue([]);
    abrir('41', 'seccion=datos');
    await screen.findByText('Datos del conjunto');
    const varios = screen.getByLabelText(/Hay varios por estación/);
    expect(varios.checked).toBe(false);
    await fireEvent.click(screen.getByLabelText('Es un par motor-bomba'));
    expect(varios.checked).toBe(true);
    expect(varios.disabled).toBe(true);
    expect(screen.getByText(/Un par siempre tiene varios: un motor y una bomba por línea/)).toBeTruthy();
    expect(screen.queryByText(/Hay uno por estación/)).toBeNull();
    await fireEvent.click(screen.getByText('Guardar datos'));
    await waitFor(() => expect(substationAdmin.actualizarConjunto).toHaveBeenCalledWith(41, expect.objectContaining({
      esPar: true, variosEquipos: true,
    })));
  });

  it('el tipo de los equipos que nacen con la primera visita se elige en Datos y 0 lo quita', async () => {
    substationAdmin.actualizarConjunto.mockResolvedValue({ ...MOTORES, tipoEquipoId: 9, tipoEquipoNombre: 'Motor WEG', version: 4 });
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');
    const select = screen.getByLabelText(/Tipo de los equipos que nacen con la primera visita/);
    expect([...select.options].map((o) => o.textContent)).toEqual(['— Ninguno', 'Motor WEG']);
    await fireEvent.change(select, { target: { value: '9' } });
    await fireEvent.click(screen.getByText('Guardar datos'));
    await waitFor(() => expect(substationAdmin.actualizarConjunto).toHaveBeenCalledWith(40, expect.objectContaining({ tipoEquipoId: 9, version: 3 })));
    // Ahora lo quita: 0 = ninguno.
    await fireEvent.change(select, { target: { value: '' } });
    await fireEvent.click(screen.getByText('Guardar datos'));
    await waitFor(() => expect(substationAdmin.actualizarConjunto).toHaveBeenLastCalledWith(40, expect.objectContaining({ tipoEquipoId: 0 })));
  });

  it('un conjunto por par ofrece el tipo del motor y el de la bomba de una línea nueva, cada uno con su rol', async () => {
    substationAdmin.listarTiposEquipo.mockResolvedValue([
      { id: 9, nombre: 'Motor WEG', activo: true, rol: 'MOTOR' }, { id: 11, nombre: 'Bomba Ruhrpumpen', activo: true, rol: 'BOMBA' },
      { id: 12, nombre: 'Válvula', activo: true, rol: 'VALVULA' }]);
    substationAdmin.listarConjuntos.mockResolvedValue([{ ...MOTORES, id: 42, esPar: true }]);
    substationAdmin.actualizarConjunto.mockResolvedValue({ ...MOTORES, id: 42, esPar: true, tipoEquipoId: 9, tipoEquipoBombaId: 11, version: 4 });
    abrir('42', 'seccion=datos');
    await screen.findByText('Datos del conjunto');
    expect(screen.queryByLabelText(/Tipo de los equipos que nacen con la primera visita/)).toBeNull();
    const motor = screen.getByLabelText('Tipo del motor de una línea nueva');
    const bomba = screen.getByLabelText('Tipo de la bomba de una línea nueva');
    expect([...motor.options].map((o) => o.textContent)).toEqual(['— Ninguno', 'Motor WEG']);
    expect([...bomba.options].map((o) => o.textContent)).toEqual(['— Ninguno', 'Bomba Ruhrpumpen']);
    await fireEvent.change(motor, { target: { value: '9' } });
    await fireEvent.change(bomba, { target: { value: '11' } });
    await fireEvent.click(screen.getByText('Guardar datos'));
    await waitFor(() => expect(substationAdmin.actualizarConjunto).toHaveBeenCalledWith(42, expect.objectContaining({
      tipoEquipoId: 9, tipoEquipoBombaId: 11 })));
  });

  it('los elementos que vienen de tipos salen aparte, de solo lectura, y no se mandan al guardar', async () => {
    const CON_TIPO = { ...MOTORES, elementos: [
      ...MOTORES.elementos,
      { id: 80, nombre: 'Rodamientos', tipoEquipoId: 9, tipoComponenteId: 5, repuestos: [{ id: 1, nombre: '6313-C3' }], medidas: [{ id: 2, nombre: 'Temperatura' }] },
      { id: 81, nombre: 'Bobinado', tipoEquipoId: 9, tipoComponenteId: 6, repuestos: [], medidas: [] }] };
    substationAdmin.listarConjuntos.mockResolvedValue([CON_TIPO, TRANSFORMADOR]);
    substationAdmin.listarEquipos.mockResolvedValue([{ ...EQUIPOS[0], tipoEquipoId: 9 }, ...EQUIPOS.slice(1)]);
    substationAdmin.guardarElementosConjunto.mockResolvedValue({ ...MOTORES, version: 4 });
    abrir('40', 'seccion=partes');
    await screen.findByText('Elementos y repuestos', { selector: '.sec-titulo' });
    expect(substationAdmin.listarConjuntos).toHaveBeenCalledWith({ conTipos: true });
    const grupo = screen.getByRole('group', { name: 'Vienen de tipos de equipo' });
    // En listado, como los propios: una fila por elemento con lo que se mide y sus piezas.
    const filas = within(within(grupo).getByRole('table', { name: 'Elementos de Motor WEG' })).getAllByRole('row').map((r) => r.textContent.replace(/\s+/g, ' '));
    expect(filas).toHaveLength(3);
    expect(filas[1]).toMatch(/Rodamientos.*Temperatura.*6313-C3/);
    expect(grupo.textContent).toContain('1 equipo · 2 elementos');
    // Dice a quién le llega cada lista.
    expect(screen.getByText(/1 equipo de «Motores» con tipo y 2 sin tipo/)).toBeTruthy();
    expect(screen.getAllByText('Solo a equipos sin tipo')).toHaveLength(2);
    await fireEvent.click(screen.getByRole('button', { name: 'Editar el tipo Motor WEG' }));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/tipo-equipo/9');
    // Los de tipo no son filas editables.
    expect(screen.queryByDisplayValue('Rodamientos')).toBeNull();
    expect(screen.getByRole('tab', { name: /Elementos y repuestos/ }).textContent).toContain('· 2');
  });

  it('un rol distinto de ADMIN no ve la página', async () => {
    authStore.set({ currentUser: { name: 'sup', role: 'SUPERVISOR_OPERATIVO' } });
    abrir('40');
    expect(screen.getByText('Configuración disponible solo para ADMIN')).toBeTruthy();
    expect(substationAdmin.listarConjuntos).not.toHaveBeenCalled();
  });
});

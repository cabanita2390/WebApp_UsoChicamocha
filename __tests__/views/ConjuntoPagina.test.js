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
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(CON_HOJA_DE_VIDA);
    substationAdmin.listarConjuntos.mockResolvedValue([MOTORES, TRANSFORMADOR]);
    substationAdmin.listarElementos.mockResolvedValue(ELEMENTOS);
    substationAdmin.listarEstaciones.mockResolvedValue(ESTACIONES);
    substationAdmin.listarEquipos.mockResolvedValue(EQUIPOS);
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
      nombre: 'Tablero de bombas', disciplina: 'ELECTRICO', icono: null, variosEquipos: false, llevaHoras: false,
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
      nombre: 'Motores', disciplina: 'ELECTRICO', icono: 'GABINETE', variosEquipos: true, llevaHoras: true, version: 3,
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
      { elementoId: 31, nombre: 'Borneras de potencia', pideDetalle: false, vidaUtilMeses: null, vidaUtilHoras: null, repuestos: [
        { id: 70, nombre: 'Terminal de ojo 4/0', unidad: 'unidad', vidaUtilMeses: 6, vidaUtilHoras: null },
        { id: 71, nombre: 'Terminal 4/0 grande', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null },
      ], medidas: [] },
      { elementoId: 32, nombre: 'Fusibles', pideDetalle: false, vidaUtilMeses: null, vidaUtilHoras: null, repuestos: [], medidas: [] },
      { elementoId: null, nombre: 'Rodamientos', pideDetalle: true, vidaUtilMeses: null, vidaUtilHoras: null, repuestos: [], medidas: [] },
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

    // Abrir las medidas cierra los repuestos: un panel a la vez.
    await fireEvent.click(screen.getByRole('button', { name: 'Agregar medidas a Borneras de potencia' }));
    expect(screen.queryByRole('button', { name: '+ Agregar otro repuesto' })).toBeNull();
    await fireEvent.input(screen.getByLabelText('Nombre de la medida'), { target: { value: 'Temperatura' } });
    await fireEvent.input(screen.getByLabelText('Unidad'), { target: { value: '°C' } });
    await fireEvent.click(screen.getByText('Guardar elementos'));

    await waitFor(() => expect(substationAdmin.guardarElementosConjunto).toHaveBeenCalled());
    const [, partes] = substationAdmin.guardarElementosConjunto.mock.calls[0];
    expect(partes[0].repuestos.map((r) => r.nombre)).toEqual(['Terminal de ojo 4/0', 'Terminal 4/0 grande', 'Tornillo de bornera']);
    expect(partes[0].medidas).toEqual([expect.objectContaining({ nombre: 'Temperatura', tipo: 'NUMERO', unidad: '°C' })]);
  });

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

  it('los equipos van por estación y cada uno se guarda en su fila', async () => {
    substationAdmin.actualizarEquipo.mockResolvedValue({});
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');

    expect(document.querySelector('.resumen').textContent).toBe('3 equipos en 2 estaciones');
    // Ayalas está desplegada (la primera); Cuche plegada.
    expect(screen.getByText('Motor eléctrico 3')).toBeTruthy();
    expect(screen.getByText('1.240 h')).toBeTruthy();
    const fila = screen.getByText('Motor eléctrico 3').closest('tr');
    await fireEvent.click(within(fila).getByRole('button', { name: 'Editar ▾' }));
    await fireEvent.input(screen.getByLabelText('Potencia o capacidad'), { target: { value: '200 HP' } });
    expect(screen.getByText('Sin guardar')).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar este equipo'));

    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalledWith(53, expect.objectContaining({
      estacionId: 1, conjuntoId: 40, nombre: 'Motor eléctrico 3', marca: 'Siemens', serie: '811812', potencia: '200 HP',
      disciplinas: ['ELECTRICO'],
    })));
    await waitFor(() => expect(substationAdmin.listarEquipos).toHaveBeenCalledTimes(2));
  });

  it('agregar un equipo propone el siguiente nombre y avisa si no sigue el patrón', async () => {
    substationAdmin.crearEquipo.mockResolvedValue({ id: 59, nombre: 'Motor eléctrico 4' });
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');

    await fireEvent.click(screen.getByRole('button', { name: '+ Agregar en Ayalas' }));
    const nombre = screen.getByLabelText('Nombre del equipo nuevo');
    expect(nombre.value).toBe('Motor eléctrico 4');
    await fireEvent.input(nombre, { target: { value: 'M7' } });
    expect(screen.getByText(/no sigue el nombre de los demás de Ayalas/)).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
    expect(substationAdmin.crearEquipo).not.toHaveBeenCalled(); // primero pide confirmar
    await fireEvent.input(nombre, { target: { value: 'Motor eléctrico 4' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

    await waitFor(() => expect(substationAdmin.crearEquipo).toHaveBeenCalledWith(expect.objectContaining({
      estacionId: 1, conjuntoId: 40, nombre: 'Motor eléctrico 4',
    })));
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

  it('«+ Agregar en …» abre el campo aunque esa estación esté plegada', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([]);
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    await fireEvent.click(screen.getByRole('button', { name: '+ Agregar en Cuche' }));
    expect(screen.getByLabelText('Nombre del equipo nuevo')).toBeTruthy();
    expect(screen.getByText('Nuevo en Cuche')).toBeTruthy();
  });

  it('un conjunto de uno por estación explica que no hay que cargarlo y muestra las estaciones que faltan', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ ...motor(80, 1), conjuntoId: 41, nombre: 'Transformador', origen: 'PRIMERA_VISITA' }]);
    abrir('41', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');

    expect(screen.getByText('No hay que cargar nada.')).toBeTruthy();
    expect(screen.getByText('Primera visita')).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Agregar en Cuche' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: '+ Agregar en Ayalas' })).toBeNull();
  });

  it('al llegar desde el buscador abre la ficha de ese equipo', async () => {
    abrir('40', 'seccion=equipos&equipo=53');
    await screen.findByText('Equipos de cada estación');
    expect(await screen.findByText(/Ficha técnica de Motor eléctrico 3/)).toBeTruthy();
  });

  it('salir con cambios sin guardar pregunta antes', async () => {
    abrir('40', 'seccion=datos');
    await screen.findByText('Datos del conjunto');
    await fireEvent.click(screen.getByText('← Conjuntos y equipos'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion');

    push.mockClear();
    await fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'Motores eléctricos' } });
    await fireEvent.click(screen.getByText('← Conjuntos y equipos'));
    expect(push).not.toHaveBeenCalled();
    const dialogo = screen.getByRole('alertdialog', { name: '¿Salir sin guardar?' });
    expect(within(dialogo).getByText(/cambios sin guardar en Datos/)).toBeTruthy();
    await fireEvent.click(within(dialogo).getByText('Quedarme'));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await fireEvent.click(screen.getByText('← Conjuntos y equipos'));
    await fireEvent.click(screen.getByText('Salir sin guardar'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion');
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

  it('con varios por estación y sin equipos salen todas las estaciones para poder agregar', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([]);
    abrir('40', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    expect(screen.getByRole('button', { name: '+ Agregar en Ayalas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Agregar en Cuche' })).toBeTruthy();
    expect(screen.getAllByText('Sin equipos cargados').length).toBe(2);
  });

  it('uno por estación: donde ya lo tiene dice por qué no hay «Agregar» y lleva a Datos', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ ...motor(80, 1), conjuntoId: 41, nombre: 'Transformador', origen: 'PRIMERA_VISITA' }]);
    abrir('41', 'seccion=equipos');
    await screen.findByText('Equipos de cada estación');
    expect(screen.getByText('Ya tiene su equipo · uno por estación')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: '¿Hay más de uno?' }));
    expect(screen.getByRole('tab', { name: /Datos/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('un rol distinto de ADMIN no ve la página', async () => {
    authStore.set({ currentUser: { name: 'sup', role: 'SUPERVISOR_OPERATIVO' } });
    abrir('40');
    expect(screen.getByText('Configuración disponible solo para ADMIN')).toBeTruthy();
    expect(substationAdmin.listarConjuntos).not.toHaveBeenCalled();
  });
});

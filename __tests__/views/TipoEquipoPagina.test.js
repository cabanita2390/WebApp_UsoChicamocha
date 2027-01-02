import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/svelte';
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
    listarTiposEquipo: vi.fn(),
    listarEquipos: vi.fn(),
    listarListasRepuestos: vi.fn(),
    crearTipoEquipo: vi.fn(),
    actualizarTipoEquipo: vi.fn(),
    cambiarEstadoTipoEquipo: vi.fn(),
    unirRepuesto: vi.fn(),
  },
}));

import TipoEquipoPagina from '../../components/views/subestaciones/config/TipoEquipoPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { configuracionTab } from '../../stores/subestacionesFilters.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

// Las casillas salen de las disciplinas con equipos (Civil no tiene).
const DISCIPLINAS = DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaEquipos: d.codigo !== 'CIVIL', usaRepuestos: d.codigo === 'ELECTROMECANICO' }));
const BOMBA = {
  id: 3, nombre: 'Bomba estándar', activo: true, equipos: 2, rol: 'BOMBA', version: 4,
  usadoEn: [
    { conjuntoId: 7, conjuntoNombre: 'Bombas', disciplina: 'ELECTROMECANICO', equipos: 2, porDefecto: false },
    { conjuntoId: 8, conjuntoNombre: 'Motores', disciplina: 'ELECTRICO', equipos: 1, porDefecto: false },
  ],
  componentes: [{ id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1', disciplinas: ['ELECTROMECANICO'], pideDetalle: false, pasoPropio: false,
    vidaUtilMeses: null, vidaUtilHoras: null, repuestos: [], medidas: [], seCambia: false }],
  preventivo: [{ id: 5, actividad: 'Engrase', periodicidad: 'Quincenal', materiales: 'Grasa', repuestoId: null, repuestoNombre: null }],
};
const LISTAS = [{ id: 4, nombre: 'Rodamientos', disciplina: 'ELECTROMECANICO', activa: true, usadaEn: [],
  repuestos: [{ id: 12, nombre: '6313-C3', vidaUtilHoras: 5000, vidaUtilMeses: null, provisional: false }] }];
const EQUIPOS = [
  { id: 70, nombre: 'Bomba 1', estacionNombre: 'Surba', subsistemaNombre: 'Línea 1', rolPar: 'BOMBA', tipoEquipoId: 3, activo: true },
  { id: 71, nombre: 'Motor 1', estacionNombre: 'Surba', tipoEquipoId: 9, activo: true },
];

function abrir(id, q = '') {
  querystring.set(q);
  return render(TipoEquipoPagina, { params: { id } });
}

describe('Página de un tipo de equipo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(DISCIPLINAS);
    substationAdmin.listarTiposEquipo.mockResolvedValue([BOMBA]);
    substationAdmin.listarEquipos.mockResolvedValue(EQUIPOS);
    substationAdmin.listarListasRepuestos.mockResolvedValue(LISTAS);
    substationAdmin.actualizarTipoEquipo.mockImplementation(async (id, b) => ({
      ...BOMBA, nombre: b.nombre,
      ...(b.componentes ? { componentes: b.componentes.map((c, i) => ({ ...c, id: c.id ?? 100 + i })) } : {}),
      ...(b.preventivo ? { preventivo: b.preventivo.map((p, i) => ({ ...p, id: p.id ?? 200 + i,
        periodicidad: p.repuestoId ? 'Cada 5000 horas' : p.periodicidad, repuestoNombre: p.repuestoId ? '6313-C3' : null })) } : {}),
    }));
  });

  const CUERPO_IMPULSOR = {
    id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1', disciplinas: ['ELECTROMECANICO'], pideDetalle: false, pasoPropio: false, saleEnF18: true,
    vidaUtilMeses: null, vidaUtilHoras: null, repuestos: [], medidas: [],
  };

  it('Componentes: una columna de casilla por disciplina con equipos, leída del store', async () => {
    abrir('3');
    await screen.findByDisplayValue('Impulsor');
    const cabeza = [...document.querySelector('table').querySelectorAll('thead th')].map((t) => t.textContent.trim());
    expect(cabeza).toEqual(['Orden', 'Código', 'Componente', 'Cantidad', 'Eléctrico', 'Electromecánico', 'Se cambia', 'Detalle', 'Quitar']);
    expect(screen.getByLabelText('Impulsor en Electromecánico').checked).toBe(true);
    expect(screen.getByLabelText('Impulsor en Eléctrico').checked).toBe(false);
    expect(screen.queryByLabelText('Impulsor en Civil')).toBeNull();
    // Si el back cambia qué disciplinas llevan equipos, las columnas cambian sin tocar el código.
    cleanup();
    disciplinas.set(DISCIPLINAS.map((d) => ({ ...d, usaEquipos: d.codigo === 'ELECTRICO' })));
    abrir('3');
    await screen.findByDisplayValue('Impulsor');
    expect([...document.querySelector('table').querySelectorAll('thead th')].map((t) => t.textContent.trim()).slice(4, 5)).toEqual(['Eléctrico']);
    expect(screen.queryByLabelText('Impulsor en Electromecánico')).toBeNull();
  });

  it('Componentes: agrega uno, marca disciplinas y guarda la lista entera con la versión, sin tocar el preventivo', async () => {
    abrir('3');
    expect(await screen.findByDisplayValue('Impulsor')).toBeTruthy();
    expect(screen.getByText(/Lo usan 2 equipos en: Bombas \(Electromecánico\), Motores \(Eléctrico\)/)).toBeTruthy();
    expect(screen.getByLabelText('Rol del tipo').value).toBe('BOMBA');
    await fireEvent.click(screen.getByText('+ Agregar componente'));
    await fireEvent.input(screen.getByLabelText('Descripción del componente 2'), { target: { value: 'Empaque' } });
    await fireEvent.input(screen.getByLabelText('Cantidad del componente 2'), { target: { value: '5 vueltas de ½"' } });
    await fireEvent.click(screen.getByLabelText('Empaque en Eléctrico'));
    await fireEvent.change(screen.getByLabelText('Rol del tipo'), { target: { value: 'MOTOR' } });
    await fireEvent.click(screen.getByText('Guardar componentes'));

    // Tiene equipos: antes de guardar pide confirmar.
    expect(substationAdmin.actualizarTipoEquipo).not.toHaveBeenCalled();
    const confirma = screen.getByText(/Este cambio se verá en 2 equipos en su próxima sincronización/);
    // Primera casilla en Eléctrico: esos equipos dejan de preguntar lo del conjunto. Electromecánico ya tenía: no cambia.
    expect(confirma.textContent).toMatch(/Eléctrico:.*lo propio del conjunto deja de salirles/);
    expect(confirma.textContent).not.toContain('Electromecánico:');
    await fireEvent.click(screen.getByText('Sí, guardar'));

    await waitFor(() => expect(substationAdmin.actualizarTipoEquipo).toHaveBeenCalledWith(3, {
      nombre: 'Bomba estándar', preventivo: null, rol: 'MOTOR', version: 4, componentes: [
        CUERPO_IMPULSOR,
        { ...CUERPO_IMPULSOR, id: null, codigo: null, descripcion: 'Empaque', cantidad: '5 vueltas de ½"', disciplinas: ['ELECTRICO'] },
      ],
    }));
    expect(get(subestacionesToast)?.text).toBe('Bomba estándar guardado');
  });

  it('un tipo sin equipos se guarda sin pedir confirmación', async () => {
    substationAdmin.listarTiposEquipo.mockResolvedValue([{ ...BOMBA, equipos: 0, usadoEn: [] }]);
    abrir('3');
    await fireEvent.input(await screen.findByDisplayValue('Impulsor'), { target: { value: 'Impulsor B' } });
    expect(screen.getByText('Ningún equipo lo usa todavía.')).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar componentes'));
    await waitFor(() => expect(substationAdmin.actualizarTipoEquipo).toHaveBeenCalled());
  });

  it('al quitar la última casilla de una disciplina se avisa que vuelve lo del conjunto', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    abrir('3');
    await fireEvent.click(await screen.findByLabelText('Impulsor en Electromecánico'));
    await fireEvent.click(screen.getByText('Guardar componentes'));
    expect(screen.getByText(/Este cambio se verá/).textContent).toMatch(/Electromecánico:.*se les vuelve a preguntar lo del conjunto/);
  });

  it('«Cancelar» en la confirmación no guarda', async () => {
    abrir('3');
    await fireEvent.input(await screen.findByDisplayValue('Impulsor'), { target: { value: 'Impulsor B' } });
    await fireEvent.click(screen.getByText('Guardar componentes'));
    await fireEvent.click(screen.getByText('Cancelar'));
    expect(substationAdmin.actualizarTipoEquipo).not.toHaveBeenCalled();
    expect(screen.queryByText(/Este cambio se verá en 2 equipos/)).toBeNull();
  });

  it('Detalle: pide cómo está, vida útil, repuestos y medidas de las disciplinas marcadas', async () => {
    abrir('3');
    await screen.findByDisplayValue('Impulsor');
    await fireEvent.click(screen.getByLabelText('Detalle de Impulsor'));
    const detalle = screen.getByRole('group', { name: 'Detalle de Impulsor' });
    // Solo hay editor de medidas para la disciplina marcada.
    expect(detalle.textContent).toContain('Lo que se mide en Electromecánico');
    expect(detalle.textContent).not.toContain('Lo que se mide en Eléctrico');
    expect(screen.getByText('—', { selector: '.c-cambia .gris' })).toBeTruthy();

    await fireEvent.click(screen.getByLabelText(/escribe cómo lo encontró/));
    await fireEvent.click(screen.getByLabelText(/propio paso/));
    // Con paso propio el celular no pide cómo está (2026-12-23): la casilla se va y se avisa qué pide.
    expect(screen.queryByLabelText(/escribe cómo lo encontró/)).toBeNull();
    expect(detalle.textContent).toContain('solo pide sus medidas');
    await fireEvent.click(screen.getByText('+ Agregar otro repuesto'));
    await fireEvent.input(screen.getByLabelText('Nombre del repuesto'), { target: { value: 'Rodamiento 6313' } });
    await fireEvent.click(screen.getByText('+ Agregar otra medida'));
    await fireEvent.input(screen.getByLabelText('Nombre de la medida'), { target: { value: 'Temperatura' } });
    await fireEvent.input(screen.getByRole('textbox', { name: 'Unidad' }), { target: { value: '°C' } });
    // Con repuestos, el componente pasa a «Se cambia».
    expect(screen.getByText('Se cambia', { selector: '.sub-badge' })).toBeTruthy();

    await fireEvent.click(screen.getByText('Guardar componentes'));
    await fireEvent.click(screen.getByText('Sí, guardar'));
    await waitFor(() => expect(substationAdmin.actualizarTipoEquipo).toHaveBeenCalled());
    const [, cuerpo] = substationAdmin.actualizarTipoEquipo.mock.calls[0];
    expect(cuerpo.componentes[0]).toMatchObject({
      pideDetalle: false, pasoPropio: true, vidaUtilMeses: null, vidaUtilHoras: null,
      repuestos: [{ id: null, nombre: 'Rodamiento 6313', unidad: 'unidad', vidaUtilMeses: null, vidaUtilHoras: null }],
      medidas: [{ disciplina: 'ELECTROMECANICO', nombre: 'Temperatura', tipo: 'NUMERO', unidad: '°C', minimo: null, maximo: null, entero: false, grupo: null }],
    });
  });

  it('Detalle: «Sale en Componentes del F18» se puede quitar para lo que solo se pregunta en la visita', async () => {
    abrir('3');
    await screen.findByDisplayValue('Impulsor');
    await fireEvent.click(screen.getByLabelText('Detalle de Impulsor'));
    const casilla = screen.getByLabelText(/Sale en «Componentes» del F18/);
    expect(casilla.checked).toBe(true);
    await fireEvent.click(casilla);
    expect(screen.getByText(/Solo se pregunta en la visita/)).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar componentes'));
    await fireEvent.click(screen.getByText('Sí, guardar'));
    await waitFor(() => expect(substationAdmin.actualizarTipoEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarTipoEquipo.mock.calls[0][1].componentes[0].saleEnF18).toBe(false);
  });

  it('409: muestra el mensaje del servidor y ofrece recargar', async () => {
    const choque = Object.assign(new Error('Otra persona guardó «Bomba estándar» mientras lo editabas. Recarga.'), { status: 409 });
    substationAdmin.actualizarTipoEquipo.mockRejectedValue(choque);
    abrir('3');
    await fireEvent.input(await screen.findByDisplayValue('Impulsor'), { target: { value: 'Impulsor B' } });
    await fireEvent.click(screen.getByText('Guardar componentes'));
    await fireEvent.click(screen.getByText('Sí, guardar'));
    expect(await screen.findByText(/Otra persona guardó «Bomba estándar»/)).toBeTruthy();
    await fireEvent.click(screen.getByText('Recargar'));
    await waitFor(() => expect(substationAdmin.listarTiposEquipo).toHaveBeenCalledTimes(2));
  });

  it('un componente sin descripción no se guarda', async () => {
    abrir('3');
    await screen.findByDisplayValue('Impulsor');
    await fireEvent.click(screen.getByText('+ Agregar componente'));
    await fireEvent.input(screen.getByLabelText('Código del componente 2'), { target: { value: 'B-02' } });
    expect(screen.getByText('Falta la descripción en 1 componente')).toBeTruthy();
    expect(screen.getByText('Guardar componentes').disabled).toBe(true);
  });

  it('Preventivo: una fila toma la periodicidad de un repuesto de las listas', async () => {
    abrir('3', 'seccion=preventivo');
    await screen.findByDisplayValue('Engrase');
    await waitFor(() => expect(substationAdmin.listarListasRepuestos).toHaveBeenCalledWith('ELECTROMECANICO'));
    expect(substationAdmin.listarListasRepuestos).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByText('+ Agregar actividad'));
    await fireEvent.input(screen.getByLabelText('Actividad 2'), { target: { value: 'Cambio de rodamientos' } });
    await fireEvent.change(screen.getByLabelText('Periodicidad de la actividad 2'), { target: { value: '12' } });
    expect(screen.getByText(/Sale «Cada 5000 horas» en la ficha\. Lo toma de Repuestos › /)).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar preventivo'));

    await waitFor(() => expect(substationAdmin.actualizarTipoEquipo).toHaveBeenCalledWith(3, {
      nombre: 'Bomba estándar', componentes: null, rol: null, version: 4, preventivo: [
        { id: 5, actividad: 'Engrase', periodicidad: 'Quincenal', materiales: 'Grasa', repuestoId: null },
        { id: null, actividad: 'Cambio de rodamientos', periodicidad: null, materiales: null, repuestoId: 12 },
      ],
    }));
  });

  it('una fila ligada a un repuesto dice de dónde lo toma y «Cambiar allá» abre esa lista', async () => {
    abrir('3', 'seccion=preventivo');
    await screen.findByDisplayValue('Engrase');
    await waitFor(() => expect(substationAdmin.listarListasRepuestos).toHaveBeenCalled());
    await fireEvent.click(screen.getByText('+ Agregar actividad'));
    await fireEvent.change(screen.getByLabelText('Periodicidad de la actividad 2'), { target: { value: '12' } });
    expect(screen.getByText(/Lo toma de Repuestos › Rodamientos › 6313-C3/)).toBeTruthy();
    // Hay un cambio sin guardar: pregunta antes de salir.
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await fireEvent.click(screen.getByRole('button', { name: 'Cambiar allá' }));
    expect(confirmar).toHaveBeenCalled();
    expect(get(configuracionTab)).toBe('rep');
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion?lista=4&disciplina=ELECTROMECANICO');
    confirmar.mockRestore();
  });

  it('Equipos de este tipo: solo los suyos, cada uno lleva a su página', async () => {
    abrir('3', 'seccion=equipos');
    const bomba = await screen.findByRole('button', { name: 'Bomba 1' });
    expect(screen.queryByRole('button', { name: 'Motor 1' })).toBeNull();
    expect(screen.getByText('Línea 1 · Bomba')).toBeTruthy();
    await fireEvent.click(bomba);
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/70');
  });

  it('nuevo: crea con su nombre y sus componentes y pasa al preventivo', async () => {
    substationAdmin.crearTipoEquipo.mockResolvedValue({ id: 8, nombre: 'Mariposa' });
    abrir('nuevo');
    const nombre = await screen.findByLabelText(/Nombre del tipo/);
    expect(screen.getByText('Crear tipo').disabled).toBe(true);
    await fireEvent.input(nombre, { target: { value: 'Mariposa' } });
    await fireEvent.input(screen.getByLabelText('Descripción del componente 1'), { target: { value: 'Disco' } });
    await fireEvent.click(screen.getByText('Crear tipo'));
    await waitFor(() => expect(substationAdmin.crearTipoEquipo).toHaveBeenCalledWith({
      nombre: 'Mariposa', rol: '', preventivo: [], componentes: [{
        id: null, codigo: null, descripcion: 'Disco', cantidad: null, disciplinas: [], pideDetalle: false, pasoPropio: false, saleEnF18: true,
        vidaUtilMeses: null, vidaUtilHoras: null, repuestos: [], medidas: [],
      }],
    }));
    expect(replace).toHaveBeenCalledWith('/subestaciones/configuracion/tipo-equipo/8?seccion=preventivo');
  });

  it('quitar pide confirmación y muestra lo que responde el servidor', async () => {
    substationAdmin.cambiarEstadoTipoEquipo.mockRejectedValue(new Error('«Bomba estándar» lo tienen 2 equipos: primero cámbiales el tipo.'));
    abrir('3');
    await fireEvent.click(await screen.findByText('Quitar tipo'));
    expect(substationAdmin.cambiarEstadoTipoEquipo).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Sí, quitar'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoTipoEquipo).toHaveBeenCalledWith(3, false));
    expect(get(subestacionesToast)?.text).toMatch(/primero cámbiales el tipo/);
  });

  it('volver lleva a la pestaña Tipos de equipo', async () => {
    abrir('3');
    await fireEvent.click(await screen.findByText('← Tipos de equipo'));
    expect(get(configuracionTab)).toBe('tipos');
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion');
  });

  it('el preventivo también ofrece los repuestos de los componentes del tipo', async () => {
    substationAdmin.listarTiposEquipo.mockResolvedValue([{ ...BOMBA, componentes: [{ ...BOMBA.componentes[0],
      repuestos: [{ id: 33, nombre: 'Sello', unidad: 'unidad', vidaUtilHoras: 3000, vidaUtilMeses: null, provisional: false }] }] }]);
    abrir('3', 'seccion=preventivo');
    await screen.findByDisplayValue('Engrase');
    await fireEvent.click(screen.getByText('+ Agregar actividad'));
    // Una opción en cada fila del preventivo (la de Engrase y la nueva).
    expect(screen.getAllByRole('option', { name: 'De Impulsor › Sello' })).toHaveLength(2);
  });

  it('ya no existe «Crear como repuesto»', async () => {
    abrir('3');
    await screen.findByDisplayValue('Impulsor');
    expect(screen.queryByText(/Crear como repuesto/)).toBeNull();
    expect(screen.queryByText('Repuesto', { selector: 'th' })).toBeNull();
  });
});

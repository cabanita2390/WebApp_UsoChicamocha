import { describe, it, expect, vi, beforeEach } from 'vitest';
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
    listarEstaciones: vi.fn(),
    listarConjuntos: vi.fn(),
    listarEquipos: vi.fn(),
    listarSubsistemas: vi.fn(),
    listarTiposEquipo: vi.fn(),
    crearEquipo: vi.fn(),
    actualizarEquipo: vi.fn(),
    cambiarEstadoEquipo: vi.fn(),
    crearSubsistema: vi.fn(),
    listarPiezasEquipo: vi.fn(),
    crearPiezaEquipo: vi.fn(),
    actualizarPiezaEquipo: vi.fn(),
    quitarPiezaEquipo: vi.fn(),
  },
}));

import EquipoPagina from '../../components/views/subestaciones/config/EquipoPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

// Eléctrico y Electromecánico llevan hoja de vida por equipo.
const DISCIPLINAS = DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaEquipos: d.codigo !== 'CIVIL' }));
const ESTACIONES = [{ id: 1, nombre: 'Surba', activa: true }, { id: 2, nombre: 'Ayalas', activa: true }];
const CONJUNTOS = [
  { id: 21, nombre: 'Motores', disciplina: 'ELECTRICO', activa: true },
  { id: 22, nombre: 'Gabinetes', disciplina: 'ELECTRICO', activa: true },
  { id: 23, nombre: 'Motor-Bomba', disciplina: 'ELECTROMECANICO', activa: true, esPar: true },
];
const LINEAS = [{ id: 5, estacionId: 1, nombre: 'Línea 1', orden: 1, activo: true }];
const TIPOS = [
  { id: 3, nombre: 'Motor 200 HP', activo: true, equipos: 4,
    componentes: [
      { id: 1, codigo: 'C1', descripcion: 'Rodamiento', cantidad: 2, disciplinas: ['ELECTRICO', 'ELECTROMECANICO'] },
      { id: 2, codigo: 'C2', descripcion: 'Ventilador', cantidad: 1, disciplinas: ['ELECTRICO'] },
      { id: 3, codigo: 'C3', descripcion: 'Placa', cantidad: 1, disciplinas: [] }],
    preventivo: [{ id: 1, actividad: 'Engrasar', periodicidad: 'Mensual', materiales: 'Grasa' }] },
  { id: 4, nombre: 'Bomba vertical', activo: true, equipos: 1, componentes: [], preventivo: [] },
];
const MOTOR = {
  id: 70, estacionId: 1, estacionNombre: 'Surba', nombre: 'Motor 1', serie: 'M-1', marca: 'Siemens',
  subsistemaId: 5, subsistemaNombre: 'Línea 1', rolPar: 'MOTOR', tipoEquipoId: 3, tipoEquipoNombre: 'Motor 200 HP',
  conjuntoId: 21, conjuntoIds: [21, 23], disciplinas: ['ELECTRICO', 'ELECTROMECANICO'], tieneManual: true,
  ubicacionManual: 'Oficina', activo: true,
};

function abrir(id, q = '') {
  querystring.set(q);
  return render(EquipoPagina, { params: { id } });
}

describe('Página de un equipo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authStore.set({ currentUser: { name: 'admin', role: 'ADMIN' } });
    disciplinas.set(DISCIPLINAS);
    substationAdmin.listarEstaciones.mockResolvedValue(ESTACIONES);
    substationAdmin.listarConjuntos.mockResolvedValue(CONJUNTOS);
    substationAdmin.listarSubsistemas.mockResolvedValue(LINEAS);
    substationAdmin.listarTiposEquipo.mockResolvedValue(TIPOS);
    substationAdmin.listarEquipos.mockResolvedValue([MOTOR]);
    substationAdmin.listarPiezasEquipo.mockResolvedValue([]);
    substationAdmin.actualizarEquipo.mockImplementation(async (id, b) => ({ ...MOTOR, ...b, id }));
  });

  it('encabezado: dónde está, «Compartido» y las migas hasta sus líneas', async () => {
    const { container } = abrir('70');
    expect(await screen.findByText('Surba · Línea 1 · Motor')).toBeTruthy();
    expect(screen.getByText('Compartido')).toBeTruthy();
    expect(container.querySelector('.migas').textContent.replace(/\s+/g, ' ').trim())
      .toBe('Configuración › Electromecánico · Surba › Motor 1');
    expect(screen.getByText('← Electromecánico · Surba')).toBeTruthy();
  });

  it('Ficha: la línea que ya tiene se ve en el selector aunque las líneas lleguen después', async () => {
    let soltar;
    substationAdmin.listarSubsistemas.mockReturnValue(new Promise((r) => { soltar = r; }));
    abrir('70');
    await screen.findByText('Surba · Línea 1 · Motor');
    soltar(LINEAS);
    await waitFor(() => expect(screen.getByLabelText('Línea de bombeo').value).toBe('5'));
  });

  it('Ficha: guarda el cuerpo completo con lo guardado de las otras secciones', async () => {
    abrir('70');
    const serie = await screen.findByLabelText('No. de serie');
    await fireEvent.input(serie, { target: { value: 'M-1B' } });
    expect(screen.getByText('Cambios sin guardar en la ficha.')).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar ficha'));

    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    const [id, body] = substationAdmin.actualizarEquipo.mock.calls[0];
    expect(id).toBe(70);
    expect(body).toMatchObject({
      estacionId: 1, conjuntoId: 21, otrosConjuntoIds: [23], disciplinas: ['ELECTRICO', 'ELECTROMECANICO'],
      serie: 'M-1B', marca: 'Siemens', subsistemaId: 5, rolPar: 'MOTOR', tipoEquipoId: 3, tieneManual: true,
      ubicacionManual: 'Oficina',
    });
    expect(get(subestacionesToast)?.text).toBe('Motor 1 guardado');
  });

  it('Ficha: sin línea no se elige el lugar en el par', async () => {
    abrir('70');
    await waitFor(() => expect(screen.getByLabelText('Línea de bombeo').value).toBe('5'));
    await fireEvent.change(screen.getByLabelText('Línea de bombeo'), { target: { value: '' } });
    expect(screen.getByLabelText(/Lugar en la línea/).disabled).toBe(true);
    await fireEvent.click(screen.getByText('Guardar ficha'));
    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarEquipo.mock.calls[0][1]).toMatchObject({ subsistemaId: null, rolPar: '' });
  });

  it('de un equipo a «nuevo» sin salir de la página: empieza de cero, sin el tipo ni los conjuntos del anterior', async () => {
    substationAdmin.listarConjuntos.mockResolvedValue(CONJUNTOS.map((c) => (c.id === 23 ? { ...c, esPar: true } : c)));
    const { component } = abrir('70', 'seccion=tipo');
    expect(await screen.findByText('Rodamiento')).toBeTruthy();
    querystring.set('estacion=1');
    component.$set({ params: { id: 'nuevo' } });
    await screen.findByText('Crear equipo');
    expect(screen.getByLabelText('Nombre').value).toBe('');
    // Con el Motor 1 quedaba su conjunto por par (Motor-Bomba) y el lugar no ofrecía «Válvula».
    await waitFor(() => expect(screen.getByLabelText('Línea de bombeo').querySelectorAll('option').length).toBeGreaterThan(1));
    await fireEvent.change(screen.getByLabelText('Línea de bombeo'), { target: { value: '5' } });
    const lugares = [...screen.getByLabelText(/Lugar en la línea/).querySelectorAll('option')].map((o) => o.textContent.trim());
    expect(lugares).toContain('Válvula');
  });

  it('Piezas y mantenimiento: muestra lo del tipo y cambiarlo manda solo el tipo nuevo', async () => {
    abrir('70', 'seccion=tipo');
    expect(await screen.findByText('Rodamiento')).toBeTruthy();
    expect(screen.getByText('Engrasar')).toBeTruthy();
    expect(screen.getByText(/lo usan 4 equipos/)).toBeTruthy();

    await fireEvent.change(screen.getByLabelText('¿De qué tipo es?'), { target: { value: '4' } });
    expect(screen.queryByRole('table', { name: 'Piezas de este equipo' })).toBeNull();
    expect(screen.getByText('Sin piezas todavía.')).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar tipo'));
    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarEquipo.mock.calls[0][1]).toMatchObject({ tipoEquipoId: 4, serie: 'M-1' });
  });

  it('V75: el listado dice dónde se ve cada pieza: lo que es solo del celular no dice F18', async () => {
    const soloCelular = { id: 9, descripcion: 'Válvulas mariposa', disciplinas: ['ELECTRICO'], saleEnF18: false };
    substationAdmin.listarTiposEquipo.mockResolvedValue([{ ...TIPOS[0], componentes: [...TIPOS[0].componentes, soloCelular] }, TIPOS[1]]);
    abrir('70', 'seccion=tipo');
    const fila = async (n) => (await screen.findByText(n)).closest('tr').textContent;
    expect(await fila('Rodamiento')).toContain('Eléctrico, Electromecánico, F18');
    expect(await fila('Válvulas mariposa')).toContain('Eléctrico');
    expect(await fila('Válvulas mariposa')).not.toContain('F18');
  });

  it('lo del conjunto que también se le pregunta sale en el mismo listado; lo que su tipo reemplaza, no', async () => {
    substationAdmin.listarConjuntos.mockResolvedValue([
      { ...CONJUNTOS[0], elementos: [{ id: 50, nombre: 'Borneras' }] }, CONJUNTOS[1],
      { ...CONJUNTOS[2], elementos: [{ id: 51, nombre: 'Alineación láser', pasoPropio: true, destino: 'AMBOS' }, { id: 52, nombre: 'Sello', destino: 'BOMBA' }] }]);
    abrir('70', 'seccion=tipo');
    expect((await screen.findByText('Alineación láser')).closest('tr').textContent).toContain('«Motor-Bomba»');
    expect(screen.queryByText('Borneras')).toBeNull();
    expect(screen.queryByText('Sello')).toBeNull();
    // Sin tipo, vuelve lo del conjunto (menos lo de la bomba).
    await fireEvent.change(screen.getByLabelText('¿De qué tipo es?'), { target: { value: '' } });
    expect(within(screen.getByRole('table', { name: 'Piezas de este equipo' })).getByText('Borneras')).toBeTruthy();
    expect(screen.queryByText('Sello')).toBeNull();
  });

  it('V74: los componentes del tipo salen en un listado con «Lo tiene»; lo desmarcado va en componentesQuitados', async () => {
    abrir('70', 'seccion=tipo');
    // Un componente en dos disciplinas sale una sola vez; el que no se pregunta en ninguna no se puede desmarcar.
    expect((await screen.findByLabelText('Lo tiene: Rodamiento')).checked).toBe(true);
    expect(screen.getByLabelText('Lo tiene: Ventilador').checked).toBe(true);
    expect(screen.queryByLabelText('Lo tiene: Placa')).toBeNull();
    expect(screen.getByText('Guardar tipo').disabled).toBe(true);

    await fireEvent.click(screen.getByLabelText('Lo tiene: Ventilador'));
    expect(screen.getByText('Cambio sin guardar en el tipo.')).toBeTruthy();
    await fireEvent.click(screen.getByText('Guardar tipo'));
    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarEquipo.mock.calls[0][1]).toMatchObject({ tipoEquipoId: 3, componentesQuitados: [2] });
  });

  it('V74: lo que ya estaba quitado sale desmarcado, y cambiar el tipo empieza sin quitados', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ ...MOTOR, componentesQuitados: [2] }]);
    abrir('70', 'seccion=tipo');
    expect((await screen.findByLabelText('Lo tiene: Ventilador')).checked).toBe(false);
    await fireEvent.change(screen.getByLabelText('¿De qué tipo es?'), { target: { value: '4' } });
    expect(screen.queryByLabelText('Lo tiene: Ventilador')).toBeNull();
    await fireEvent.click(screen.getByText('Guardar tipo'));
    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarEquipo.mock.calls[0][1]).toMatchObject({ tipoEquipoId: 4, componentesQuitados: [] });
  });

  it('V74: guardar la ficha manda lo guardado de los componentes quitados sin cambiarlo', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([{ ...MOTOR, componentesQuitados: [2] }]);
    abrir('70');
    await fireEvent.input(await screen.findByLabelText('No. de serie'), { target: { value: 'X' } });
    await fireEvent.click(screen.getByText('Guardar ficha'));
    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarEquipo.mock.calls[0][1]).toMatchObject({ componentesQuitados: [2] });
  });

  const VARIADOR = { id: 90, codigo: 'X-1', descripcion: 'Variador', cantidad: '1', disciplinas: ['ELECTRICO'], saleEnF18: true,
    repuestos: [{ id: 7, nombre: 'Tarjeta ACS580', unidad: 'unidad' }], medidas: [] };

  it('V78: «+ Pieza solo de este equipo» la guarda aparte del tipo y sale en el mismo listado', async () => {
    substationAdmin.crearPiezaEquipo.mockResolvedValue(VARIADOR);
    abrir('70', 'seccion=tipo');
    await fireEvent.click(await screen.findByText('+ Pieza solo de este equipo'));
    const editor = within(screen.getByRole('group', { name: 'Pieza solo de este equipo' }));
    // Empieza marcada donde lo revisan; sin nombre no se guarda.
    expect(editor.getByLabelText('Celular · Eléctrico').checked).toBe(true);
    expect(editor.getByText('Guardar pieza').disabled).toBe(true);
    await fireEvent.input(editor.getByLabelText('Pieza'), { target: { value: ' Variador ' } });
    await fireEvent.click(editor.getByLabelText('Celular · Electromecánico'));
    await fireEvent.click(editor.getByText('Guardar pieza'));
    await waitFor(() => expect(substationAdmin.crearPiezaEquipo).toHaveBeenCalled());
    expect(substationAdmin.crearPiezaEquipo.mock.calls[0]).toMatchObject([70,
      { id: null, descripcion: 'Variador', disciplinas: ['ELECTRICO'], saleEnF18: true, repuestos: [], medidas: [] }]);
    const fila = (await screen.findByText('Variador')).closest('tr').textContent;
    expect(fila).toContain('Solo este equipo');
    expect(fila).toContain('Eléctrico, F18');
    expect(fila).toContain('Tarjeta ACS580');
    expect(substationAdmin.actualizarEquipo).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Lo tiene: Rodamiento')).toBeTruthy();
  });

  it('V78: una pieza propia se edita y se quita; quitarla pide confirmación', async () => {
    substationAdmin.listarPiezasEquipo.mockResolvedValue([VARIADOR]);
    substationAdmin.actualizarPiezaEquipo.mockImplementation(async (_, id, b) => ({ ...VARIADOR, ...b, id }));
    substationAdmin.quitarPiezaEquipo.mockResolvedValue(null);
    abrir('70', 'seccion=tipo');
    await fireEvent.click(await screen.findByLabelText('Editar Variador'));
    const editor = within(screen.getByRole('group', { name: 'Editar Variador' }));
    expect(editor.getByText('Guardar pieza').disabled).toBe(true);
    await fireEvent.input(editor.getByLabelText('Cantidad'), { target: { value: '2' } });
    await fireEvent.click(editor.getByText('Guardar pieza'));
    await waitFor(() => expect(substationAdmin.actualizarPiezaEquipo).toHaveBeenCalledWith(70, 90,
      expect.objectContaining({ cantidad: '2', repuestos: [expect.objectContaining({ id: 7 })] })));

    await fireEvent.click(await screen.findByLabelText('Quitar Variador'));
    expect(substationAdmin.quitarPiezaEquipo).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Sí, quitar'));
    await waitFor(() => expect(screen.queryByText('Variador')).toBeNull());
    expect(substationAdmin.quitarPiezaEquipo).toHaveBeenCalledWith(70, 90);
  });

  it('V78: si ya la tiene, se ve por qué y no se pierde lo escrito; salir con la pieza a medias pregunta', async () => {
    substationAdmin.crearPiezaEquipo.mockRejectedValue(new Error('«Rodamiento»: Motor 1 ya la recibe de su tipo.'));
    abrir('70', 'seccion=tipo');
    await fireEvent.click(await screen.findByText('+ Pieza solo de este equipo'));
    await fireEvent.input(screen.getByLabelText('Pieza'), { target: { value: 'Rodamiento' } });
    await fireEvent.click(screen.getByText('Guardar pieza'));
    expect(await screen.findByText(/ya la recibe de su tipo/)).toBeTruthy();
    expect(screen.getByLabelText('Pieza').value).toBe('Rodamiento');
    await fireEvent.click(screen.getByText('← Electromecánico · Surba'));
    expect(screen.getByRole('alertdialog').textContent).toContain('Piezas y mantenimiento');
    expect(push).not.toHaveBeenCalled();
  });

  it('«Editar el tipo» lleva a la página del tipo', async () => {
    abrir('70', 'seccion=tipo');
    await fireEvent.click(await screen.findByText('Editar el tipo →'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/tipo-equipo/3');
  });

  it('Dónde aparece: un conjunto por disciplina; quitar el de origen pasa el origen al otro', async () => {
    abrir('70', 'seccion=donde');
    const electrico = await screen.findByRole('combobox', { name: /Eléctrico/ });
    expect(electrico.value).toBe('21');
    expect(screen.getByRole('combobox', { name: /Electromecánico/ }).value).toBe('23');
    expect(screen.queryByRole('combobox', { name: /Civil/ })).toBeNull();

    await fireEvent.change(electrico, { target: { value: '' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(substationAdmin.actualizarEquipo).toHaveBeenCalled());
    expect(substationAdmin.actualizarEquipo.mock.calls[0][1])
      .toMatchObject({ conjuntoId: 23, otrosConjuntoIds: [], disciplinas: ['ELECTROMECANICO'] });
  });

  it('Dónde aparece: sin ningún conjunto no se guarda', async () => {
    abrir('70', 'seccion=donde');
    await fireEvent.change(await screen.findByRole('combobox', { name: /Eléctrico/ }), { target: { value: '' } });
    await fireEvent.change(screen.getByRole('combobox', { name: /Electromecánico/ }), { target: { value: '' } });
    expect(screen.getByText(/Debe revisarse en al menos un conjunto/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar' }).disabled).toBe(true);
  });

  it('dar de baja pide confirmación', async () => {
    substationAdmin.cambiarEstadoEquipo.mockResolvedValue({ activo: false });
    abrir('70');
    await fireEvent.click(await screen.findByText('Dar de baja'));
    expect(substationAdmin.cambiarEstadoEquipo).not.toHaveBeenCalled();
    await fireEvent.click(screen.getByText('Sí, dar de baja'));
    await waitFor(() => expect(substationAdmin.cambiarEstadoEquipo).toHaveBeenCalledWith(70, false));
    expect(await screen.findByText('Reactivar')).toBeTruthy();
  });

  it('salir con cambios pregunta antes', async () => {
    abrir('70');
    await fireEvent.input(await screen.findByLabelText('Marca'), { target: { value: 'ABB' } });
    await fireEvent.click(screen.getByText('← Electromecánico · Surba'));
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole('alertdialog').textContent).toContain('Ficha');
    await fireEvent.click(screen.getByText('Salir sin guardar'));
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion/disciplina/ELECTROMECANICO?seccion=lineas&estacion=1');
  });

  it('nuevo: con la estación, el conjunto y el nombre de la dirección; crea y pasa a su tipo', async () => {
    substationAdmin.crearEquipo.mockResolvedValue({ id: 80, nombre: 'Motor 3', estacionNombre: 'Surba' });
    abrir('nuevo', 'estacion=1&conjunto=21&nombre=Motor%203');
    expect(await screen.findByDisplayValue('Motor 3')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Dónde aparece' })).toBeNull();
    expect(substationAdmin.listarEquipos).toHaveBeenCalledWith(1);

    await fireEvent.click(screen.getByText('Crear equipo'));
    await waitFor(() => expect(substationAdmin.crearEquipo).toHaveBeenCalled());
    expect(substationAdmin.crearEquipo.mock.calls[0][0]).toMatchObject({
      estacionId: 1, conjuntoId: 21, otrosConjuntoIds: [], disciplinas: ['ELECTRICO'], nombre: 'Motor 3', tipoEquipoId: 0,
      orden: 1,
    });
    expect(replace).toHaveBeenCalledWith('/subestaciones/configuracion/equipo/80?seccion=tipo');
  });

  it('nuevo: avisa si el nombre no sigue el de los demás del conjunto en la estación y lo pone al final', async () => {
    substationAdmin.listarEquipos.mockResolvedValue([
      { id: 1, nombre: 'Motor eléctrico 1', conjuntoId: 21, conjuntoIds: [21], activo: true, orden: 1 },
      { id: 2, nombre: 'Motor eléctrico 2', conjuntoId: 21, conjuntoIds: [21], activo: true, orden: 4 },
    ]);
    substationAdmin.crearEquipo.mockResolvedValue({ id: 81, nombre: 'M3', estacionNombre: 'Surba' });
    abrir('nuevo', 'estacion=1&conjunto=21&nombre=Motor%20el%C3%A9ctrico%203');
    await screen.findByDisplayValue('Motor eléctrico 3');
    await waitFor(() => expect(substationAdmin.listarEquipos).toHaveBeenCalled());
    expect(screen.queryByText(/no sigue el nombre/)).toBeNull();

    await fireEvent.input(screen.getByLabelText('Nombre'), { target: { value: 'M3' } });
    expect(screen.getByText(/«M3» no sigue el nombre de los demás de «Motores» en Surba/)).toBeTruthy();
    await fireEvent.click(screen.getByText('Crear equipo'));
    await waitFor(() => expect(substationAdmin.crearEquipo).toHaveBeenCalled());
    expect(substationAdmin.crearEquipo.mock.calls[0][0]).toMatchObject({ nombre: 'M3', orden: 5 });
  });

  it('nuevo: sin conjunto no se puede crear', async () => {
    abrir('nuevo', 'estacion=1');
    await fireEvent.input(await screen.findByLabelText('Nombre'), { target: { value: 'Tablero' } });
    expect(screen.getByText('Crear equipo').disabled).toBe(true);
    await fireEvent.change(screen.getByLabelText(/¿En qué conjunto lo revisan\?/), { target: { value: '22' } });
    expect(screen.getByText('Crear equipo').disabled).toBe(false);
  });

  it('«+ Línea» crea la siguiente línea de la estación y la deja elegida', async () => {
    substationAdmin.crearSubsistema.mockResolvedValue({ id: 6, nombre: 'Línea 2', activo: true });
    abrir('70');
    await screen.findByLabelText(/Línea de bombeo/);
    await fireEvent.click(screen.getByText('+ Línea'));
    await waitFor(() => expect(substationAdmin.crearSubsistema).toHaveBeenCalledWith({ estacionId: 1, nombre: 'Línea 2' }));
    await waitFor(() => expect(screen.getByLabelText(/Línea de bombeo/).value).toBe('6'));
  });

  it('un equipo que no existe muestra el error', async () => {
    abrir('999');
    expect(await screen.findByText(/Este equipo no existe/)).toBeTruthy();
  });
});

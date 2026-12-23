import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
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
    listarConjuntos: vi.fn(),
    crearRepuestoDesdeTipo: vi.fn(),
  },
}));

import TipoEquipoPagina from '../../components/views/subestaciones/config/TipoEquipoPagina.svelte';
import { substationAdmin } from '../../stores/substationAdmin.js';
import { subestacionesToast } from '../../stores/subestacionesToast.js';
import { configuracionTab } from '../../stores/subestacionesFilters.js';
import { disciplinas } from '../../stores/disciplinas.js';
import { DISCIPLINAS_FIXTURE } from '../__mocks__/disciplinas.js';

const DISCIPLINAS = DISCIPLINAS_FIXTURE.map((d) => ({ ...d, usaRepuestos: d.codigo === 'ELECTROMECANICO' }));
const BOMBA = {
  id: 3, nombre: 'Bomba estándar', activo: true, equipos: 2,
  componentes: [{ id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1' }],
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
    substationAdmin.listarConjuntos.mockResolvedValue([]);
    substationAdmin.actualizarTipoEquipo.mockImplementation(async (id, b) => ({
      ...BOMBA, nombre: b.nombre,
      ...(b.componentes ? { componentes: b.componentes.map((c, i) => ({ ...c, id: c.id ?? 100 + i })) } : {}),
      ...(b.preventivo ? { preventivo: b.preventivo.map((p, i) => ({ ...p, id: p.id ?? 200 + i,
        periodicidad: p.repuestoId ? 'Cada 5000 horas' : p.periodicidad, repuestoNombre: p.repuestoId ? '6313-C3' : null })) } : {}),
    }));
  });

  it('Componentes: agrega uno y guarda la lista entera sin tocar el preventivo', async () => {
    abrir('3');
    expect(await screen.findByDisplayValue('Impulsor')).toBeTruthy();
    expect(screen.getByText(/Lo usan 2 equipos/)).toBeTruthy();
    await fireEvent.click(screen.getByText('+ Agregar componente'));
    await fireEvent.input(screen.getByLabelText('Descripción del componente 2'), { target: { value: 'Empaque' } });
    await fireEvent.input(screen.getByLabelText('Cantidad del componente 2'), { target: { value: '5 vueltas de ½"' } });
    await fireEvent.click(screen.getByText('Guardar componentes'));

    await waitFor(() => expect(substationAdmin.actualizarTipoEquipo).toHaveBeenCalledWith(3, {
      nombre: 'Bomba estándar', preventivo: null, componentes: [
        { id: 1, codigo: 'B-01', descripcion: 'Impulsor', cantidad: '1' },
        { id: null, codigo: null, descripcion: 'Empaque', cantidad: '5 vueltas de ½"' },
      ],
    }));
    expect(get(subestacionesToast)?.text).toBe('Bomba estándar guardado');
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
      nombre: 'Bomba estándar', componentes: null, preventivo: [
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
      nombre: 'Mariposa', componentes: [{ id: null, codigo: null, descripcion: 'Disco', cantidad: null }], preventivo: [],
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

  describe('Crear como repuesto', () => {
    const CONJUNTOS = [{ id: 5, nombre: 'Bomba', disciplina: 'ELECTROMECANICO', activa: true, elementos: [
      { id: 12, nombre: 'Rodamientos', repuestos: [{ id: 12, nombre: '6313-C3' }] },
      { id: 13, nombre: 'Sello mecánico', repuestos: [] },
    ] }];
    const CON_PIEZAS = { ...BOMBA, componentes: [
      ...BOMBA.componentes,
      { id: 2, codigo: null, descripcion: 'Rodamiento 6313-C3', cantidad: '2' },
      { id: 3, codigo: null, descripcion: 'Retenedor', cantidad: '1' },
      { id: 4, codigo: null, descripcion: 'Carcasa', cantidad: '1' },
    ], preventivo: [{ id: 5, actividad: 'Cambio de retenedores', periodicidad: 'Cada 4000 horas', materiales: null, repuestoId: null }] };

    beforeEach(() => {
      substationAdmin.listarTiposEquipo.mockResolvedValue([CON_PIEZAS]);
      substationAdmin.listarConjuntos.mockResolvedValue(CONJUNTOS);
      substationAdmin.crearRepuestoDesdeTipo.mockResolvedValue({ id: 90, nombre: 'Retenedor' });
    });

    it('dice cuál ya es repuesto y ofrece crear el que no, con elemento y vida propuestos', async () => {
      abrir('3');
      expect(await screen.findByText('Ya es repuesto de Bomba › Rodamientos')).toBeTruthy();
      expect(screen.queryByLabelText('Crear «Carcasa» como repuesto')).toBeNull();
      await fireEvent.click(screen.getByLabelText('Crear «Retenedor» como repuesto'));

      expect(screen.getByLabelText('Elemento del repuesto').value).toBe('5:13');
      expect(screen.getByLabelText('Nombre del repuesto').value).toBe('Retenedor');
      expect(screen.getByLabelText('Vida útil del repuesto').value).toBe('4000');
      await fireEvent.click(screen.getByText('Crear repuesto'));

      await waitFor(() => expect(substationAdmin.crearRepuestoDesdeTipo).toHaveBeenCalledWith(3, {
        conjuntoId: 5, elementoId: 13, nombre: 'Retenedor', unidad: null, vidaUtilMeses: null, vidaUtilHoras: 4000 }));
      expect(get(subestacionesToast)?.text).toMatch(/Retenedor ahora es repuesto de Bomba › Sello mecánico/);
      expect(await screen.findByText('Ya es repuesto de Bomba › Sello mecánico')).toBeTruthy();
    });

    it('si el servidor lo rechaza, el panel muestra por qué y sigue abierto', async () => {
      substationAdmin.crearRepuestoDesdeTipo.mockRejectedValue(new Error('«Retenedor» ya es repuesto de «Sello mecánico»'));
      abrir('3');
      await fireEvent.click(await screen.findByLabelText('Crear «Retenedor» como repuesto'));
      await fireEvent.click(screen.getByText('Crear repuesto'));
      expect(await screen.findByText('«Retenedor» ya es repuesto de «Sello mecánico»')).toBeTruthy();
      expect(screen.getByText('Crear repuesto')).toBeTruthy();
    });

    it('sin disciplinas con repuestos no aparece la columna', async () => {
      disciplinas.set(DISCIPLINAS.map((d) => ({ ...d, usaRepuestos: false })));
      abrir('3');
      expect(await screen.findByDisplayValue('Retenedor')).toBeTruthy();
      expect(screen.queryByText('Repuesto')).toBeNull();
      expect(substationAdmin.listarConjuntos).not.toHaveBeenCalled();
    });
  });
});

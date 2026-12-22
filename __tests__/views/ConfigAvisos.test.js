import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import { get } from 'svelte/store';

const push = vi.fn();
vi.mock('svelte-spa-router', () => ({ push: (...a) => push(...a), querystring: { subscribe: (fn) => { fn(''); return () => {}; } } }));
vi.mock('../../stores/substationAdmin.js', () => ({ substationAdmin: { copiarAnio: vi.fn(), unirRepuesto: vi.fn() } }));

import ProgramacionPanel from '../../components/views/subestaciones/config/ProgramacionPanel.svelte';
import ActividadesTabla from '../../components/views/subestaciones/config/ActividadesTabla.svelte';
import ElementosDelConjunto from '../../components/views/subestaciones/config/ElementosDelConjunto.svelte';
import { configuracionTab } from '../../stores/subestacionesFilters.js';

describe('avisos de Configuración', () => {
  it('Calendario: las citas sin mes también se copian', () => {
    render(ProgramacionPanel, { props: { anioActual: 2026, citasOrigen: 10, citasDestino: 0 } });
    expect(screen.getByText(/Las citas sin mes también se copian\./)).toBeTruthy();
  });

  it('Actividades: las escritas a mano en una orden no salen en la tabla', () => {
    render(ActividadesTabla, { props: { actividades: [], anioActual: 2026 } });
    expect(screen.getByText('Las actividades escritas a mano en una orden son de un solo uso y no salen aquí.')).toBeTruthy();
  });
});

describe('ElementosDelConjunto · lista compartida y nombre compartido', () => {
  const LISTAS = [{ id: 4, nombre: 'Rodamientos', disciplina: 'ELECTROMECANICO', activa: true, usadaEn: [] }];
  const lista = [{ elementoId: 31, nombre: 'Rodamientos del motor', pideDetalle: false, provisional: false, vida: '', destino: '',
    pasoPropio: false, usaLista: true, listaRepuestosId: '4', repuestos: [], medidas: [] }];
  const TODOS = [
    { id: 40, nombre: 'Motor-Bomba', elementos: [{ id: 31 }] },
    { id: 41, nombre: 'Motores', elementos: [{ id: 31 }] },
    { id: 42, nombre: 'Gabinetes', elementos: [{ id: 99 }] },
  ];

  beforeEach(() => push.mockClear());

  function abrir(props = {}) {
    render(ElementosDelConjunto, { props: { lista, conRepuestos: true, conjunto: 'Motor-Bomba', listas: LISTAS, todos: TODOS, conjuntoId: 40, ...props } });
    return fireEvent.click(screen.getByRole('button', { name: 'Detalle de Rodamientos del motor' }));
  }

  it('«Ver la lista →» abre la lista elegida en la pestaña Repuestos', async () => {
    await abrir();
    await fireEvent.click(screen.getByRole('button', { name: 'Ver la lista →' }));
    expect(get(configuracionTab)).toBe('rep');
    expect(push).toHaveBeenCalledWith('/subestaciones/configuracion?lista=4&disciplina=ELECTROMECANICO');
  });

  it('avisa que el nombre también está en otros conjuntos', async () => {
    await abrir();
    expect(screen.getByText('Este nombre también está en: Motores. Cambiar el nombre lo cambia allá también.')).toBeTruthy();
  });

  it('si el nombre no está en otro conjunto, no avisa', async () => {
    await abrir({ todos: [TODOS[0], TODOS[2]] });
    expect(screen.queryByText(/Este nombre también está en/)).toBeNull();
  });
});

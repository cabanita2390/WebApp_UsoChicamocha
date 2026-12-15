import { describe, it, expect, vi, beforeEach } from 'vitest';
import { get } from 'svelte/store';

vi.mock('../stores/substationAdmin.js', () => ({
  substationAdmin: {
    listarEstaciones: vi.fn(),
    listarActividades: vi.fn(),
    obtenerCronograma: vi.fn(),
    aniosCronograma: vi.fn(),
  },
}));

import { crearCargaCronograma } from '../stores/cronograma.js';
import { substationAdmin } from '../stores/substationAdmin.js';

const cron = (anio, citas = [{ id: 1, estado: 'PUBLICADA' }]) => ({ anio, anioActual: 2026, mesActual: 9, citas });

beforeEach(() => {
  vi.resetAllMocks();
  substationAdmin.listarEstaciones.mockResolvedValue([{ id: 1 }]);
  substationAdmin.listarActividades.mockResolvedValue([{ id: 10 }]);
  substationAdmin.aniosCronograma.mockResolvedValue({ anios: [2026] });
  substationAdmin.obtenerCronograma.mockImplementation((a) => Promise.resolve(cron(a)));
});

describe('crearCargaCronograma', () => {
  it('sin año pedido abre el año actual que dice el servidor', async () => {
    const carga = crearCargaCronograma();
    const anioNavegador = get(carga).anio;
    await carga.inicio();
    const s = get(carga);
    expect(s.cargando).toBe(false);
    expect(s.anio).toBe(2026);
    expect(s.cron.anio).toBe(2026);
    expect(s.estaciones).toEqual([{ id: 1 }]);
    expect(s.hoy).toEqual({ anioActual: 2026, mesActual: 9 });
    if (anioNavegador !== 2026) expect(substationAdmin.obtenerCronograma).toHaveBeenCalledWith(anioNavegador);
  });

  it('con año pedido se queda en ese año', async () => {
    const carga = crearCargaCronograma({ anioPedido: 2025 });
    await carga.inicio();
    expect(get(carga).anio).toBe(2025);
    expect(get(carga).cron.anio).toBe(2025);
  });

  it('un año vacío cuenta las citas publicadas del anterior para copiarlas', async () => {
    substationAdmin.obtenerCronograma.mockImplementation((a) =>
      Promise.resolve(a === 2027 ? cron(a, []) : cron(a, [{ estado: 'PUBLICADA' }, { estado: 'PUBLICADA' }, { estado: 'BORRADOR' }])));
    const carga = crearCargaCronograma({ anioPedido: 2027 });
    await carga.inicio();
    expect(get(carga).citasOrigenCopia).toBe(2);
  });

  it('si se cambia de año dos veces seguidas, una respuesta lenta no pisa la última', async () => {
    const carga = crearCargaCronograma({ anioPedido: 2026 });
    await carga.inicio();
    let soltarLenta;
    substationAdmin.obtenerCronograma.mockImplementation((a) =>
      a === 2025 ? new Promise((r) => (soltarLenta = () => r(cron(2025)))) : Promise.resolve(cron(a)));
    const lenta = carga.cambiarAnio(2025);
    await carga.cambiarAnio(2027);
    soltarLenta();
    await lenta;
    expect(get(carga).cron.anio).toBe(2027);
    expect(get(carga).recargando).toBe(false);
  });

  it('un error al empezar queda en errorCarga', async () => {
    substationAdmin.listarEstaciones.mockRejectedValue(new Error('sin red'));
    const carga = crearCargaCronograma();
    await carga.inicio();
    expect(get(carga).errorCarga).toBe('sin red');
    expect(get(carga).cargando).toBe(false);
  });
});

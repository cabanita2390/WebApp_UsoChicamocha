import { describe, it, expect } from 'vitest';
import {
  rutaDisciplina, rutaEstacion, rutaEquipo, rutaTipoEquipo, rutaPorRevisar, pestanaVigente, buscarEnConfiguracion, registroDe, cambiosRegistro, problemaRegistro,
} from '../../utils/configuracion.js';

const ESTACIONES = [{ id: 1, nombre: 'Surba', activa: true }, { id: 2, nombre: 'Surbata', activa: false }];
const EQUIPOS = [
  { id: 70, nombre: 'Motor 1', serie: '6313-AB', estacionId: 1, estacionNombre: 'Surba', activo: true },
  { id: 71, nombre: 'Bomba 1', serie: null, estacionId: 1, activo: false },
];
const CONJUNTOS = [{ id: 40, nombre: 'Motores', disciplina: 'ELECTRICO', elementos: [
  { id: 31, nombre: 'Rodamientos', repuestos: [{ id: 90, nombre: '6313-C3' }] },
  { id: 32, nombre: 'Borneras', repuestos: [] },
] }];
const datos = { estaciones: ESTACIONES, equipos: EQUIPOS, conjuntos: CONJUNTOS, disciplinaLabel: () => 'Eléctrico' };

describe('utils/configuracion', () => {
  it('rutas de las páginas, sin parámetros vacíos', () => {
    expect(rutaDisciplina('ELECTRICO', { seccion: 'conjuntos' })).toBe('/subestaciones/configuracion/disciplina/ELECTRICO?seccion=conjuntos');
    expect(rutaEstacion(3)).toBe('/subestaciones/configuracion/estacion/3');
    expect(rutaEquipo('nuevo', { estacion: 1, conjunto: '', nombre: 'Motor 3' }))
      .toBe('/subestaciones/configuracion/equipo/nuevo?estacion=1&nombre=Motor+3');
    expect(rutaTipoEquipo(5, { seccion: 'preventivo' })).toBe('/subestaciones/configuracion/tipo-equipo/5?seccion=preventivo');
    expect(rutaPorRevisar({ que: 'crit' })).toBe('/subestaciones/configuracion/por-revisar?que=crit');
    expect(pestanaVigente('conj')).toBe('disc');
    expect(pestanaVigente('rep')).toBe('rep');
    expect(pestanaVigente('xyz')).toBe('est');
  });

  it('el buscador encuentra estaciones, equipos por serie, conjuntos, elementos y referencias', () => {
    expect(buscarEnConfiguracion(datos, 's')).toEqual([]);
    expect(buscarEnConfiguracion(datos, 'surb').map((r) => [r.tipo, r.texto, r.detalle]))
      .toEqual([['est', 'Surba', ''], ['est', 'Surbata', 'Inactiva']]);
    const serie = buscarEnConfiguracion(datos, '6313');
    expect(serie.map((r) => [r.tipo, r.texto])).toEqual([['eq', 'Motor 1'], ['ref', '6313-C3']]);
    expect(serie[0]).toMatchObject({ detalle: 'Surba · serie 6313-AB', ruta: '/subestaciones/configuracion/equipo/70' });
    expect(serie[1]).toMatchObject({ detalle: 'Motores › Rodamientos', ruta: '/subestaciones/configuracion/conjunto/40?seccion=partes' });
    // La misma referencia escrita con espacio y minúsculas.
    expect(buscarEnConfiguracion(datos, '6313 c3').map((r) => r.texto)).toEqual(['6313-C3']);
    expect(buscarEnConfiguracion(datos, 'bornera')[0]).toMatchObject({ tipo: 'elem', detalle: 'en Motores (Eléctrico)' });
    expect(buscarEnConfiguracion(datos, 'motor').map((r) => r.tipo)).toEqual(['eq', 'conj']);
    expect(buscarEnConfiguracion(datos, 'bomba')[0].detalle).toBe('Surba · dado de baja');
  });

  it('«Cómo se registra»: manda solo lo que cambió y avisa las mismas combinaciones que rechaza el back', () => {
    const base = registroDe({ capturaMovil: false, conjuntos: 'OBLIGATORIO', usaEquipos: true });
    expect(base).toEqual({ capturaMovil: false, conjuntos: 'OBLIGATORIO', usaEquipos: true, usaRepuestos: false, usaCriticos: false, usaEstado: false });
    expect(cambiosRegistro(base, { ...base })).toEqual({});
    expect(cambiosRegistro(base, { ...base, capturaMovil: true, usaEstado: true })).toEqual({ capturaMovil: true, usaEstado: true });

    expect(problemaRegistro(base, true)).toBeNull();
    expect(problemaRegistro({ ...base, conjuntos: 'NO' }, true)).toMatch(/tiene que elegir conjunto/);
    expect(problemaRegistro({ ...base, usaEquipos: false, usaRepuestos: true }, true)).toMatch(/hoja de vida de un equipo/);
    expect(problemaRegistro({ ...base, usaCriticos: true }, false)).toMatch(/no marca elementos/);
  });
});

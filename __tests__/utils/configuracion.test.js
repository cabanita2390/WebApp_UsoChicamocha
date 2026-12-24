import { describe, it, expect } from 'vitest';
import {
  rutaListaRepuestos, rutaDisciplina, rutaEstacion, rutaEquipo, rutaTipoEquipo, rutaPorRevisar, pestanaVigente, buscarEnConfiguracion,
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
const TIPOS = [{ id: 5, nombre: 'Bomba estándar', activo: true }, { id: 6, nombre: 'Válvula de control', activo: false }];
const LISTAS = [{ id: 4, nombre: 'Rodamientos', disciplina: 'ELECTROMECANICO', repuestos: [{ id: 12, nombre: '6205-2RS' }] }];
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

  it('el buscador encuentra tipos de equipo y referencias de listas compartidas, con su ruta', () => {
    const d = { ...datos, tipos: TIPOS, listas: LISTAS };
    expect(buscarEnConfiguracion(d, 'bomba est').map((r) => [r.tipo, r.texto, r.ruta]))
      .toEqual([['tipo', 'Bomba estándar', '/subestaciones/configuracion/tipo-equipo/5']]);
    expect(buscarEnConfiguracion(d, 'valvula')[0]).toMatchObject({ tipo: 'tipo', detalle: 'Inactivo' });
    const ref = buscarEnConfiguracion(d, '6205 2rs');
    expect(ref).toHaveLength(1);
    expect(ref[0]).toMatchObject({ tipo: 'ref', texto: '6205-2RS', detalle: 'Lista Rodamientos (Eléctrico)', pestana: 'rep',
      ruta: '/subestaciones/configuracion?lista=4&disciplina=ELECTROMECANICO' });
    expect(rutaListaRepuestos(4, 'ELECTRICO')).toBe('/subestaciones/configuracion?lista=4&disciplina=ELECTRICO');
  });
});

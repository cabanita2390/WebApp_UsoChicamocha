import { describe, it, expect } from 'vitest';
import { faltaPorLlenar } from '../../utils/equipoPagina.js';
import { disciplinaConMasEquipos } from '../../utils/hojaVida.js';
import { conteoDeGrupo, tarjetasDeVisita } from '../../utils/visitaDetalle.js';
import { usaLicencia } from '../../utils/usuarios.js';
import { isoAMostrar, mascaraFecha, mostrarAIso, errorDeFecha } from '../../utils/fecha.js';
import { guardarUltimaRuta, rutaParaRestaurar, recordarSonido, sonidoYaActivado } from '../../utils/preferencias.js';
import { puedeVerRuta } from '../../config/route-access.js';
import { posicionBurbuja } from '../../utils/ayudaTermino.js';
import { partesDe, cuerpoPartes, admitePiezaUnica, piezaUnicaDe } from '../../utils/conjuntoPagina.js';

const almacenDe = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };

describe('W8 hoja de vida: disciplina con más equipos', () => {
  const resumen = (n) => Array.from({ length: n }, (_, i) => ({ estacionId: i + 1, estacionNombre: `E${i}`, cifras: { equipos: 2 }, necesitanAtencion: 0, sinVisitas: 0 }));
  it('elige la de más equipos; empata por orden; vacío si no hay', () => {
    expect(disciplinaConMasEquipos([{ codigo: 'ELECTRICO', resumen: resumen(1) }, { codigo: 'ELECTROMECANICO', resumen: resumen(3) }])).toBe('ELECTROMECANICO');
    expect(disciplinaConMasEquipos([{ codigo: 'A', resumen: [] }, { codigo: 'B', resumen: [] }])).toBe('A');
    expect(disciplinaConMasEquipos([])).toBe(null);
  });
});

describe('W9 grupos de la visita', () => {
  it('cuenta trabajados y solo revisados distintos', () => {
    const e = {
      conjuntos: [{ id: 1, nombre: 'Motor' }],
      elementos: [
        { id: 1, nombre: 'A', conjuntoId: 1, equipoId: 5, intervenido: true },
        { id: 2, nombre: 'B', conjuntoId: 1, equipoId: 5, intervenido: false },
        { id: 3, nombre: 'C', conjuntoId: 1, equipoId: 5, intervenido: false },
      ],
    };
    const [t] = tarjetasDeVisita(e);
    expect(conteoDeGrupo(t)).toBe('1 trabajado · 2 solo revisados');
    expect(conteoDeGrupo({ trabajados: [], revisados: [] })).toBe('');
  });
});

describe('W10 usuarios', () => {
  it('la licencia solo para quien maneja o ya tiene datos', () => {
    expect(usaLicencia('OPERARIO')).toBe(true);
    expect(usaLicencia('SUPERVISOR_OPERATIVO')).toBe(true);
    expect(usaLicencia('ADMIN')).toBe(false);
    expect(usaLicencia('ADMIN', { licenseExpiry: '2027-01-01' })).toBe(true);
  });
});

describe('W11 fechas dd/mm/aaaa', () => {
  it('muestra, enmascara y convierte', () => {
    expect(isoAMostrar('2026-12-25')).toBe('25/12/2026');
    expect(isoAMostrar('')).toBe('');
    expect(mascaraFecha('2512')).toBe('25/12');
    expect(mascaraFecha('25122026999')).toBe('25/12/2026');
    expect(mascaraFecha('25/1')).toBe('25/1');
    expect(mostrarAIso('25/12/2026')).toBe('2026-12-25');
    expect(mostrarAIso('31/02/2026')).toBe(null);
    expect(mostrarAIso('25/12')).toBe(null);
  });
  it('valida obligatorio, formato y rango', () => {
    expect(errorDeFecha('', { required: true })).not.toBe('');
    expect(errorDeFecha('')).toBe('');
    expect(errorDeFecha('31/02/2026')).not.toBe('');
    expect(errorDeFecha('01/01/2026', { min: '2026-06-01' })).toContain('01/06/2026');
    expect(errorDeFecha('01/01/2027', { max: '2026-12-31' })).toContain('31/12/2026');
    expect(errorDeFecha('15/06/2026', { min: '2026-06-01', max: '2026-12-31' })).toBe('');
  });
});

describe('W12 recordar sonido y última sección', () => {
  it('el sonido se recuerda', () => {
    const a = almacenDe();
    expect(sonidoYaActivado(a)).toBe(false);
    recordarSonido(a);
    expect(sonidoYaActivado(a)).toBe(true);
  });
  it('reabre la última ruta solo desde la raíz y si el rol la ve', () => {
    const a = almacenDe();
    guardarUltimaRuta(a, '/subestaciones');
    expect(rutaParaRestaurar(a, '/', 'OPERARIO', puedeVerRuta)).toBe('/subestaciones');
    expect(rutaParaRestaurar(a, '/fuel', 'OPERARIO', puedeVerRuta)).toBe(null);
    guardarUltimaRuta(a, '/users');
    expect(rutaParaRestaurar(a, '/', 'SUPERVISOR_OPERATIVO', puedeVerRuta)).toBe(null);
    expect(rutaParaRestaurar(a, '/', 'ADMIN', puedeVerRuta)).toBe('/users');
    guardarUltimaRuta(a, '/');
    expect(rutaParaRestaurar(a, '/', 'ADMIN', puedeVerRuta)).toBe('/users');
    expect(rutaParaRestaurar(almacenDe(), '/', 'ADMIN', puedeVerRuta)).toBe(null);
  });
});

describe('W13 burbuja de ayuda', () => {
  const ventana = { ancho: 800, alto: 600 };
  it('abajo y centrada; arriba si abajo no cabe; sin salirse a los lados', () => {
    expect(posicionBurbuja({ left: 400, top: 100, bottom: 118, width: 18 }, { ancho: 200, alto: 60 }, ventana)).toEqual({ left: 309, top: 124 });
    expect(posicionBurbuja({ left: 400, top: 560, bottom: 578, width: 18 }, { ancho: 200, alto: 60 }, ventana).top).toBe(494);
    expect(posicionBurbuja({ left: 2, top: 100, bottom: 118, width: 18 }, { ancho: 200, alto: 60 }, ventana).left).toBe(8);
    expect(posicionBurbuja({ left: 790, top: 100, bottom: 118, width: 18 }, { ancho: 200, alto: 60 }, ventana).left).toBe(592);
  });
});

describe('W14 línea con solo uno de los dos', () => {
  const linea = { id: 7, nombre: 'Línea 1', activo: true };
  const eq = (rolPar) => ({ activo: true, subsistemaId: 7, rolPar, tipoEquipoId: 1, serie: 'a' });
  it('dice cuál falta con el nombre real de la línea', () => {
    expect(faltaPorLlenar([eq('MOTOR')], [linea])).toBe('Línea 1: falta la bomba');
    expect(faltaPorLlenar([eq('BOMBA')], [{ ...linea, nombre: 'Línea 2' }].map((l) => l))).toBe('Línea 2: falta el motor');
    expect(faltaPorLlenar([eq('MOTOR'), eq('BOMBA')], [linea])).toBe('');
  });
});

describe('pieza única', () => {
  it('solo en un par y en elementos de los dos o sin decir', () => {
    expect(admitePiezaUnica({ destino: 'AMBOS' }, true)).toBe(true);
    expect(admitePiezaUnica({ destino: '' }, true)).toBe(true);
    expect(admitePiezaUnica({ destino: 'MOTOR' }, true)).toBe(false);
    expect(admitePiezaUnica({ destino: 'AMBOS' }, false)).toBe(false);
  });
  it('se lee y se manda; un elemento solo del motor deja de ser pieza única', () => {
    const partes = partesDe({ elementos: [{ id: 1, nombre: 'Acoplamiento', destino: 'AMBOS', piezaUnica: true }, { id: 2, nombre: 'X', destino: 'MOTOR', piezaUnica: true }] });
    expect(partes[0].piezaUnica).toBe(true);
    const [a, x] = cuerpoPartes(partes, false, { esPar: true });
    expect(a.piezaUnica).toBe(true);
    expect(x.piezaUnica).toBe(false);
    expect(piezaUnicaDe({ destino: 'BOMBA', piezaUnica: true })).toBe(false);
    expect('piezaUnica' in cuerpoPartes(partes, false, { esPar: false })[0]).toBe(false);
  });
});

import { notaCompartidosRevisados } from '../../utils/visitaDetalle.js';

describe('notaCompartidosRevisados (W9)', () => {
    const fila = (id) => ({ elementoId: id, conjuntoId: 1, subsistemaId: 3 });
    it('aclara cuando lo compartido sale en los dos grupos', () => {
        const tarjetas = [{ revisados: [fila(1), fila(2)] }, { revisados: [fila(2), fila(3)] }];
        expect(notaCompartidosRevisados(tarjetas)).toContain('cuenta una vez');
    });
    it('no dice nada si los grupos suman lo mismo que el total', () => {
        expect(notaCompartidosRevisados([{ revisados: [fila(1)] }, { revisados: [fila(2)] }])).toBe('');
    });
});

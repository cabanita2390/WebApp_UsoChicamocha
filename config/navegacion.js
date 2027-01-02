import { normalizeAppPath, getPageTitle } from './page-titles.js';

/**
 * El mapa del sistema: secciones del menú lateral y sus módulos. Lo usan el menú (qué se muestra y qué va marcado) y el
 * encabezado (dónde estoy), así nunca dicen cosas distintas. Qué ve cada rol lo decide `puedeVerRuta`.
 * `rutas`: páginas que se abren desde el módulo pero no cuelgan de su dirección (los historiales).
 */
export const SECCIONES = [
    {
        id: 'inicio', label: 'Inicio', items: [
            {
                href: '/', label: 'Dashboard', titulo: 'Panel principal — inspecciones pre-operativas',
                icono: 'M10,20V14H14V20H19V12H22L12,3L2,12H5V20H10Z',
            },
        ],
    },
    {
        id: 'operacion', label: 'Operación', items: [
            {
                href: '/work-orders', label: 'Órdenes de Trabajo', titulo: 'Órdenes de trabajo: Pendientes · Maquinaria · Vehículos · Motos · Estaciones',
                icono: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1s-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2m-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1m0 14h-5v-2h5v2m3-4h-8v-2h8v2m0-4h-8V7h8v2z',
            },
            {
                href: '/fuel', label: 'Combustibles', titulo: 'Tanqueo, suministro, dashboard financiero, almacén, rendimiento y distribución',
                rutas: ['/fuel-history', '/fuel-performance-history'],
                icono: 'M19.77,7.23L19.78,7.22L16.06,3.5L15,4.56L17.11,6.67C16.17,7 15.5,7.93 15.5,9A2.5,2.5 0 0,0 18,11.5C18.36,11.5 18.69,11.42 19,11.29V18.5A1,1 0 0,1 18,19.5A1,1 0 0,1 17,18.5V14A2,2 0 0,0 15,12H14V4A2,2 0 0,0 12,2H6A2,2 0 0,0 4,4V20H14V13.5H15.5V18.5A2.5,2.5 0 0,0 18,21A2.5,2.5 0 0,0 20.5,18.5V9C20.5,8.31 20.22,7.68 19.77,7.23M12,10H6V4H12V10Z',
            },
        ],
    },
    {
        id: 'flota', label: 'Maquinaria y flota', items: [
            {
                href: '/inventory', label: 'Inventario', titulo: 'Inventario: Maquinaria · Vehículos · Motos',
                icono: 'M3,4H7V8H3V4M9,5V7H21V5H9M3,10H7V14H3V10M9,11V13H21V11H9M3,16H7V20H3V16M9,17V19H21V17H9Z',
            },
            {
                href: '/consolidado', label: 'Consolidado', titulo: 'Consolidado de aceites y estado: Maquinaria · Vehículos · Motos',
                rutas: ['/vehicle-oil-history', '/machine-oil-history', '/moto-oil-history', '/moto-oil-change'],
            },
            {
                href: '/oil-management', label: 'Marcas de aceite', titulo: 'Marcas de aceite del catálogo compartido',
                icono: 'M12 2C12 2 7 9 7 13A5 5 0 0 0 17 13C17 9 12 2 12 2Z',
            },
        ],
    },
    {
        id: 'estaciones', label: 'Estaciones de Bombeo', items: [
            {
                href: '/subestaciones', label: 'Seguimiento', titulo: 'Estaciones de Bombeo: dashboard, resumen por actividad, ejecuciones y cronograma anual',
                icono: 'M12 7V3H2v18h20V7H12zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm10 12h-8v-2h2v-2h-2v-2h2v-2h-2V9h8v10zm-2-8h-2v2h2v-2zm0 4h-2v2h2v-2z',
            },
            {
                href: '/subestaciones/configuracion', label: 'Configuración', titulo: 'Configuración de Estaciones de Bombeo: estaciones, actividades y programación',
                icono: 'M12 15.5A3.5 3.5 0 0 1 8.5 12 3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5 3.5 3.5 0 0 1-3.5 3.5m7.43-2.53c.04-.32.07-.64.07-.97s-.03-.66-.07-1l2.11-1.63c.19-.15.24-.42.12-.64l-2-3.46c-.12-.22-.39-.31-.61-.22l-2.49 1c-.52-.39-1.06-.73-1.69-.98l-.37-2.65A.506.506 0 0 0 14 2h-4c-.25 0-.46.18-.5.42l-.37 2.65c-.63.25-1.17.59-1.69.98l-2.49-1c-.22-.09-.49 0-.61.22l-2 3.46c-.13.22-.07.49.12.64L4.57 11c-.04.34-.07.67-.07 1s.03.65.07.97l-2.11 1.66c-.19.15-.25.42-.12.64l2 3.46c.12.22.39.3.61.22l2.49-1.01c.52.4 1.06.74 1.69.99l.37 2.65c.04.24.25.42.5.42h4c.25 0 .46-.18.5-.42l.37-2.65c.63-.26 1.17-.59 1.69-.99l2.49 1.01c.22.08.49 0 .61-.22l2-3.46c.12-.22.07-.49-.12-.64l-2.11-1.66Z',
            },
        ],
    },
    {
        id: 'administracion', label: 'Administración', items: [
            {
                href: '/users', label: 'Usuarios', titulo: 'Usuarios del sistema',
                icono: 'M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z',
            },
        ],
    },
];

const cuelgaDe = (ruta, base) => ruta === base || (base !== '/' && ruta.startsWith(`${base}/`));

/** { seccion, item } de una ruta; gana la dirección más específica. null si no es de ningún módulo. */
export function moduloDeRuta(path) {
    const ruta = normalizeAppPath(path);
    let mejor = null;
    for (const seccion of SECCIONES) {
        for (const item of seccion.items) {
            for (const base of [item.href, ...(item.rutas ?? [])]) {
                if (cuelgaDe(ruta, base) && base.length > (mejor?.largo ?? 0)) mejor = { seccion, item, largo: base.length };
            }
        }
    }
    return mejor && { seccion: mejor.seccion, item: mejor.item };
}

/** Lo que dice el encabezado: { camino: 'Operación › Combustibles', titulo: 'Historial De Tanqueos' }. */
export function ubicacion(path) {
    const titulo = getPageTitle(path);
    const m = moduloDeRuta(path);
    if (!m) return { camino: '', titulo };
    // No repetir el módulo cuando el título ya es su nombre.
    const repetido = m.item.label.toLowerCase() === titulo.toLowerCase();
    return { camino: repetido ? m.seccion.label : `${m.seccion.label} › ${m.item.label}`, titulo };
}

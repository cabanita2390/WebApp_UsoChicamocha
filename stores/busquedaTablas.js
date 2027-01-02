import { writable, get } from 'svelte/store';

/**
 * Lo que se buscó y el orden elegido en cada lista paginada, por la clave de la lista en `data`. Vive aquí para que
 * también lo lleven las recargas por un aviso del servidor o después de crear o ejecutar una orden.
 */
export const busquedaTablas = writable({});

const VACIA = { buscar: '', sorting: [] };
export const busquedaDe = (todas, clave) => todas[clave] ?? VACIA;

export function cambiarBusqueda(clave, cambio) {
    busquedaTablas.update((t) => ({ ...t, [clave]: { ...busquedaDe(t, clave), ...cambio } }));
}

/** Parámetros para el servidor. La columna va sin el prefijo de su tabla (`mo_fecha` → `fecha`). */
export function parametrosBusqueda(clave, prefijo = '') {
    const { buscar, sorting } = busquedaDe(get(busquedaTablas), clave);
    let q = buscar.trim() ? `&buscar=${encodeURIComponent(buscar.trim())}` : '';
    if (sorting.length) {
        const { id, desc } = sorting[0];
        q += `&orden=${encodeURIComponent(id.startsWith(prefijo) ? id.slice(prefijo.length) : id)},${desc ? 'desc' : 'asc'}`;
    }
    return q;
}

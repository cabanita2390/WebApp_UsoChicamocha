import { writable } from 'svelte/store';

/**
 * Vista elegida en cada lista de órdenes de flota: '' = todas, 'false' = por ejecutar, 'true' = completadas (es el
 * parámetro `ejecutada` del servidor). La clave es la de la lista en `data`; como en Estaciones, abre en lo que falta.
 */
export const ordenesVista = writable({ workOrders: 'false', vehicleWorkOrders: 'false', motoWorkOrders: 'false' });

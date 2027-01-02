import { writable } from 'svelte/store';
import { ejecucionCambio, ordenCambio, escuchar } from './subestacionesEventos.js';

/** Último aviso del servidor de una orden de flota creada o ejecutada (lo publica useWebSocketNotifications). */
export const ordenFlotaCambio = writable(null);

/** Último aviso de una inspección nueva de máquina, vehículo o moto. */
export const inspeccionFlotaCambio = writable(null);

/** Las listas de órdenes de maquinaria, vehículos y motos. */
export function alCambiarOrdenesFlota(recargar, espera = 800) {
    return escuchar([ordenFlotaCambio], recargar, espera);
}

/** «Pendientes» sale de las inspecciones, las órdenes de flota y los hallazgos y órdenes de estaciones: recarga con todo. */
export function alCambiarPendientes(recargar, espera = 800) {
    return escuchar([ordenFlotaCambio, inspeccionFlotaCambio, ejecucionCambio, ordenCambio], recargar, espera);
}

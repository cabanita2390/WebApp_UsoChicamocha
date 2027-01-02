import { writable } from 'svelte/store';

/**
 * Último aviso del backend (WebSocket /topic/subestaciones/ejecuciones): una ejecución se
 * registró o se editó. Lo publica useWebSocketNotifications; las vistas de subestaciones lo
 * escuchan con alCambiarEjecuciones para recargar sin que el usuario refresque.
 */
export const ejecucionCambio = writable(null);

/**
 * Llama a `recargar(evento)` cuando llega un aviso nuevo (no con el valor que ya había al
 * suscribirse). Agrupa ráfagas: si llegan varios seguidos (cola offline del móvil sincronizando)
 * recarga una sola vez. Devuelve la función para cancelar (usar en onDestroy).
 */
export function alCambiarEjecuciones(recargar, espera = 800) {
    return escuchar([ejecucionCambio], recargar, espera);
}

/**
 * Último aviso de /topic/subestaciones/ordenes: una orden de trabajo se creó, se ejecutó desde el
 * móvil, se verificó… La pestaña Órdenes de trabajo y el detalle de la ejecución recargan con él.
 */
export const ordenCambio = writable(null);

/** Igual que alCambiarEjecuciones, para las órdenes de trabajo. */
export function alCambiarOrdenes(recargar, espera = 800) {
    return escuchar([ordenCambio], recargar, espera);
}

/** Una sola recarga por ráfaga, aunque los avisos lleguen de varios stores. */
export function escuchar(stores, recargar, espera) {
    let listo = false;
    let timer = null;
    const cancelar = stores.map((store) => store.subscribe((evento) => {
        if (!listo || !evento) return;
        clearTimeout(timer);
        timer = setTimeout(() => recargar(evento), espera);
    }));
    listo = true;
    return () => {
        clearTimeout(timer);
        cancelar.forEach((c) => c());
    };
}

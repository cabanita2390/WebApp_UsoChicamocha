import { writable, get } from 'svelte/store';
import { substationAdmin } from './substationAdmin.js';
import { flash } from './subestacionesToast.js';

/**
 * Carga del Cronograma Anual: estaciones, actividades, el cronograma del año elegido y los años
 * del selector. La pantalla solo lee el estado y llama a inicio / recargar / cambiarAnio.
 *
 * Estado: { anio, cron, estaciones, actividades, infoAnios, hoy, cargando, recargando,
 * errorCarga, citasOrigenCopia }.
 *
 * @param {{ anioPedido?: number | null }} opciones anioPedido: el año con que se llegó a la
 *   pantalla (desde otra vista). Sin él se abre el año actual que diga el servidor.
 */
export function crearCargaCronograma({ anioPedido = null } = {}) {
    // "Hoy" lo manda el servidor en cada GET /cronograma; hasta entonces, el del navegador.
    const ahora = new Date();
    const hoyNavegador = { anioActual: ahora.getFullYear(), mesActual: ahora.getMonth() + 1 };
    const estado = writable({
        anio: anioPedido ?? hoyNavegador.anioActual,
        cron: null,
        estaciones: [],
        actividades: [],
        infoAnios: null,
        hoy: hoyNavegador,
        cargando: true,
        recargando: false,
        errorCarga: '',
        citasOrigenCopia: 0,
    });
    const poner = (cambios) => estado.update((s) => ({ ...s, ...cambios }));

    // Cada carga lleva un número: si el usuario cambia de año dos veces seguidas, solo se aplica
    // la respuesta de la última petición (una respuesta lenta del año anterior no pisa la nueva).
    let secuencia = 0;

    async function cargarCronograma() {
        const mia = ++secuencia;
        const { anio: pedido, citasOrigenCopia } = get(estado);
        const r = await substationAdmin.obtenerCronograma(pedido);
        let origenCopia = citasOrigenCopia;
        if (!r.citas.length) {
            const origen = await substationAdmin.obtenerCronograma(pedido - 1);
            origenCopia = origen.citas.filter((c) => c.estado === 'PUBLICADA').length;
        }
        if (mia !== secuencia) return;
        poner({ cron: r, citasOrigenCopia: origenCopia, hoy: { anioActual: r.anioActual, mesActual: r.mesActual } });
    }

    async function inicio() {
        poner({ cargando: true, errorCarga: '' });
        try {
            const [estaciones, actividades] = await Promise.all([
                substationAdmin.listarEstaciones(),
                substationAdmin.listarActividades(),
            ]);
            poner({ estaciones, actividades });
            // Si no llega, el selector ofrece lo de siempre (actual y siguiente): no bloquea la grilla.
            Promise.resolve()
                .then(() => substationAdmin.aniosCronograma())
                .then((infoAnios) => poner({ infoAnios }))
                .catch(() => {});
            await cargarCronograma();
            const { anio, hoy } = get(estado);
            if (anioPedido == null && anio !== hoy.anioActual) {
                poner({ anio: hoy.anioActual });
                await cargarCronograma();
            }
        } catch (e) {
            poner({ errorCarga: e.message });
        } finally {
            poner({ cargando: false });
        }
    }

    /** Vuelve a leer el año que se está viendo; un error sale como aviso, no tapa la grilla. */
    async function recargar() {
        poner({ recargando: true });
        const mia = secuencia + 1;
        try {
            await cargarCronograma();
        } catch (e) {
            if (mia === secuencia) flash(e.message, { error: true });
        } finally {
            if (mia === secuencia) poner({ recargando: false });
        }
    }

    function cambiarAnio(anio) {
        poner({ anio });
        return recargar();
    }

    return { subscribe: estado.subscribe, inicio, recargar, cambiarAnio };
}

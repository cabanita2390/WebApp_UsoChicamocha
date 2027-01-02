import { get as leer } from 'svelte/store';
import { ordenesVista } from '../ordenesVista.js';
import { parametrosBusqueda } from '../busquedaTablas.js';

/** Filtro de la vista elegida; un servidor anterior lo ignora y manda todas. */
const filtroVista = (key) => {
    const v = leer(ordenesVista)[key];
    return v ? `&ejecutada=${v}` : '';
};

/**
 * `self` es una referencia al objeto final de acciones (ver stores/data.js) — se
 * necesita porque create*WorkOrder llama a su propio fetch* hermano para refrescar
 * la página actual, igual que en el archivo original antes de dividirlo.
 */
export function createWorkOrderActions({ get, subscribe, fetchPaginated, fetchWithAuth, self }) {
    return {
        // Órdenes de Trabajo
        fetchWorkOrders: (page = 0, size = 20, silencioso = false) => fetchPaginated('workOrders', 'order/all', page, size, { extraQuery: filtroVista('workOrders') + parametrosBusqueda('workOrders', 'mo_'), loadingKey: 'isLoadingWorkOrders', errorKey: 'errorWorkOrders', silencioso }),
        /** Órdenes de flota por ejecutar y completadas, por módulo: [{ modulo, porEjecutar, completadas }]. */
        fetchConteosOrdenes: () => fetchWithAuth('order/conteos'),
        /** Lo que está mal en todo el sistema y todavía no tiene orden (máquinas, vehículos, motos y estaciones). */
        fetchPendientesOrden: () => fetchWithAuth('order/pendientes'),
        createWorkOrder: async (newWorkOrder) => {
            await fetchWithAuth('order', { method: 'POST', body: JSON.stringify(newWorkOrder) });
            const currentState = get({ subscribe });
            self.fetchWorkOrders(currentState.workOrders.currentPage, currentState.workOrders.pageSize);
        },
        // Órdenes de Trabajo — Vehículos
        // soloMotos: null/undefined = sin filtrar, true = solo motos, false = excluye motos.
        // El filtro se resuelve en el backend (antes de paginar); true guarda en
        // `motoWorkOrders`, null/false guardan en `vehicleWorkOrders`.
        fetchVehicleWorkOrders: (page = 0, size = 20, soloMotos = null, silencioso = false) => {
            const key = soloMotos === true ? 'motoWorkOrders' : 'vehicleWorkOrders';
            const extraQuery = soloMotos === null ? '' : `&soloMotos=${soloMotos}${filtroVista(key)}${parametrosBusqueda(key, 'vo_')}`;
            return fetchPaginated(key, 'order/vehicle/all', page, size, { extraQuery, silencioso });
        },
        // No refresca vehicleWorkOrders tras crear: esta acción se dispara desde
        // Inspecciones de Vehículos (no desde WorkOrdersTabbed), y un refresco sin
        // filtro aquí competía en carrera contra el fetch filtrado por soloMotos
        // de WorkOrdersTabbed, además de poder dejar datos sin filtrar en el store
        // que bloqueaban el fetch filtrado al entrar luego a esa pestaña (bug real
        // detectado probando en navegador — ver App.svelte routeLoaded).
        createVehicleWorkOrder: async (payload) => {
            await fetchWithAuth('order/vehicle', { method: 'POST', body: JSON.stringify(payload) });
        },
        executeWorkOrder: async (executionData) => {
            await fetchWithAuth('results/execute', { method: 'POST', body: JSON.stringify(executionData) });
            const currentState = get({ subscribe });
            self.fetchWorkOrders(currentState.workOrders.currentPage, currentState.workOrders.pageSize);
        },
        executeVehicleWorkOrder: async (executionData, soloMotos = null) => {
            await fetchWithAuth('results/execute', { method: 'POST', body: JSON.stringify(executionData) });
            const currentState = get({ subscribe });
            const key = soloMotos === true ? 'motoWorkOrders' : 'vehicleWorkOrders';
            self.fetchVehicleWorkOrders(currentState[key].currentPage, currentState[key].pageSize, soloMotos);
        },
    };
}

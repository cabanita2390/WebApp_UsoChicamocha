import { get as leer } from 'svelte/store';
import { busquedaDe, busquedaTablas, parametrosBusqueda } from '../busquedaTablas.js';
import { filtrarFilas } from '../../utils/filtrarFilas.js';
import { vehicleInspectionReportColumns } from '../../config/table-definitions/vehicle-inspections.js';
import { normalizePlaca } from '../../lib/textFormat.js';

/** Columnas cuyo texto no sirve para ordenar: la fecha dd/mm/aaaa y el kilometraje con puntos. */
const ORDEN_VEHICULOS = { vi_fecha: (f) => f.fechaRegistro, vi_km: (f) => f.kilometraje };

export function createMonitoringActions({ update, get, subscribe, setLoading, setError, fetchAll, fetchPaginated, fetchWithAuth }) {
    return {
        // Monitoreo Vehículos y Motos
        fetchVehicleMonitoring: () => fetchAll('vehicleMonitoring', 'vehicle/monitoring/consolidated', { loadingKey: 'isLoadingVehicleMonitoring', errorKey: 'errorVehicleMonitoring' }),
        fetchMotoMonitoring: () => fetchAll('motoMonitoring', 'moto/monitoring/consolidated', { loadingKey: 'isLoadingMotoMonitoring', errorKey: 'errorMotoMonitoring' }),
        
        /**
         * Última inspección por vehículo (excluye motos). Una fila por placa, la más reciente.
         * El backend devuelve un array completo; la paginación es en cliente.
         */
        fetchVehicleInspections: async (page = 0, size = 20, options = {}) => {
            const reload = options.reload === true;
            setLoading(true, 'isLoadingVehicleInspections');
            try {
                const prev = get({ subscribe });
                let list = Array.isArray(prev.vehicleInspectionsFull) ? prev.vehicleInspectionsFull : [];
                if (reload || list.length === 0) {
                    const result = await fetchWithAuth('vehicle-inspection/reports/latest');
                    list = Array.isArray(result) ? result : [];
                    list = [...list].sort((a, b) => {
                        const ta = a.fechaRegistro ? new Date(a.fechaRegistro).getTime() : 0;
                        const tb = b.fechaRegistro ? new Date(b.fechaRegistro).getTime() : 0;
                        return tb - ta;
                    });
                }
                // La lista completa ya está aquí: se busca y se ordena toda antes de cortar la página.
                const filas = filtrarFilas(list, vehicleInspectionReportColumns, busquedaDe(leer(busquedaTablas), 'vehicleInspections'), ORDEN_VEHICULOS);
                const totalElements = filas.length;
                const totalPages = Math.max(1, Math.ceil(totalElements / size) || 1);
                const safePage = Math.min(Math.max(0, page), totalPages - 1);
                const start = safePage * size;
                const slice = filas.slice(start, start + size);
                update((s) => ({
                    ...s,
                    vehicleInspectionsFull: list,
                    vehicleInspections: {
                        data: slice,
                        totalPages,
                        totalElements,
                        currentPage: safePage,
                        pageSize: size,
                    },
                    isLoadingVehicleInspections: false,
                    errorVehicleInspections: null,
                }));
                return slice;
            } catch (err) {
                setError(err.message, { loadingKey: 'isLoadingVehicleInspections', errorKey: 'errorVehicleInspections' });
                throw err;
            }
        },
        getVehicleByPlaca: (placa) =>
            fetchWithAuth(`vehicle/${encodeURIComponent(normalizePlaca(placa))}`),
        getMotoByPlaca: (placa) =>
            fetchWithAuth(`moto/${encodeURIComponent(normalizePlaca(placa))}`),
        validateVehicleKilometraje: (placa, kilometraje) => {
            const q = new URLSearchParams({ placa: normalizePlaca(placa), kilometraje: String(kilometraje) });
            return fetchWithAuth(`vehicle-inspection/validar-kilometraje?${q.toString()}`);
        },
        /** Última inspección por placa (API deduplica por moto). */
        fetchMotoInspections: (page = 0, size = 20) => fetchPaginated('motoInspections', 'moto/inspections/reports', page, size, { extraQuery: parametrosBusqueda('motoInspections', 'moto_'), loadingKey: 'isLoadingMotoInspections', errorKey: 'errorMotoInspections' }),
    };
}

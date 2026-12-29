import { formatLocalDate } from './helpers.js';

/**
 * Descripción con pipes: Origen|Sector|Condición|Detalle|Tarea (5+ segmentos).
 * Texto libre: intenta partir por " — " / raya (títulos tipo seed); si no, el resumen va en Origen
 * y el texto completo en Detalle (Sector/Condición/Tarea como N/A si no aplica).
 */
export function parseWorkOrderDescription(description) {
    const raw = description == null ? '' : String(description).trim();
    const NA = 'N/A';

    if (!raw) {
        return {
            origen: '',
            sector: '',
            condicion: '',
            detalle: '',
            tareaAsignada: '',
            structured: false,
        };
    }

    const parts = raw.split('|').map((p) => (p == null ? '' : String(p).trim()));
    if (parts.length >= 5) {
        return {
            origen: parts[0] !== '' ? parts[0] : NA,
            sector: parts[1] !== '' ? parts[1] : NA,
            condicion: parts[2] !== '' ? parts[2] : NA,
            detalle: parts[3] !== '' ? parts[3] : NA,
            tareaAsignada: parts[4] !== '' ? parts[4] : NA,
            structured: true,
        };
    }

    // Texto libre: partir por raya larga / em dash entre espacios (muy habitual en descripciones del sistema)
    const dashPieces = raw.split(/\s+[—\u2014\u2013]\s+/).map((s) => s.trim()).filter(Boolean);
    if (dashPieces.length >= 2) {
        return {
            origen: dashPieces[0] || NA,
            sector: dashPieces[1] || NA,
            condicion: dashPieces.length > 2 ? dashPieces[2] : NA,
            detalle: raw,
            tareaAsignada: dashPieces.length > 3 ? dashPieces.slice(3).join(' — ') : NA,
            structured: false,
        };
    }

    // Una sola frase: mostrar en Origen (visible en columna estrecha) y repetir en Detalle para lectura cómoda
    const short = raw.length > 72 ? `${raw.slice(0, 69)}…` : raw;
    return {
        origen: short,
        sector: NA,
        condicion: NA,
        detalle: raw,
        tareaAsignada: NA,
        structured: false,
    };
}

const CONDICION_COLOR = { malo: 'red', regular: 'yellow', 'óptimo': 'green', optimo: 'green' };
const ESPECIALIDAD = { MECANICO: 'Mecánico', ELECTRICO: 'Eléctrico', ESTRUCTURAL: 'Estructural' };
const CATEGORIA = { PREVENTIVO: 'Preventivo', CORRECTIVO: 'Correctivo' };

const oRaya = (v) => (v == null || v === '' || v === 'N/A' ? '—' : v);

function estadoOrden(status) {
    const s = String(status ?? '').toLowerCase();
    if (s === 'done' || s === 'completada') return { label: 'Completada', color: 'green' };
    return s === '' || s === 'pending' || s === 'pendiente' ? { label: 'Por ejecutar', color: 'yellow' } : { label: status, color: 'gray' };
}

function tiempoEmpleado(orden) {
    if (orden?.timeSpent) return orden.timeSpent;
    const h = orden?.hoursSpent ?? 0;
    const m = orden?.minutesSpent ?? 0;
    return [h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ') || '—';
}

const descripcion = (campo) => (row) => oRaya(parseWorkOrderDescription(row.order?.description)[campo]);

/** Lo que no cabe en la lista y se lee en el detalle de la orden. */
export const datosExtraOrden = [
    { accessorFn: (row) => tiempoEmpleado(row.order), header: 'Tiempo' },
    { accessorFn: descripcion('origen'), header: 'Origen' },
    { accessorFn: (row) => oRaya(ESPECIALIDAD[row.order?.maintenanceType] ?? row.order?.maintenanceType), header: 'Especialidad' },
    { accessorFn: (row) => oRaya(CATEGORIA[row.order?.maintenanceCategory] ?? row.order?.maintenanceCategory), header: 'Mantenimiento' },
    { accessorFn: (row) => oRaya(row.order?.assignerUser?.fullName), header: 'Asignada por' },
];

/**
 * Columnas de una lista de órdenes de flota, en el orden de la de Estaciones: qué orden, de qué activo, qué hay que hacer,
 * a quién y en qué va. Lo demás se lee en el detalle (`datosExtraOrden`). `id` es el prefijo de las columnas y `activo` la del equipo.
 */
const columnasOrden = (id, activo) => {
    return [
        { accessorFn: (row) => row.order?.consecutive ?? '—', id: `${id}consecutive`, header: 'Orden', size: 130 },
        { ...activo, id: `${id}activo`, size: 200 },
        { accessorFn: descripcion('sector'), id: `${id}sector`, header: 'Qué revisar', size: 130 },
        {
            accessorFn: descripcion('condicion'), id: `${id}condicion`, header: 'Condición', size: 90,
            meta: {
                isTextBadge: true,
                getBadge: (row) => {
                    const c = parseWorkOrderDescription(row.order?.description).condicion;
                    const color = CONDICION_COLOR[String(c).toLowerCase()];
                    return color ? { label: c, color } : null;
                },
            },
        },
        { accessorFn: descripcion('detalle'), id: `${id}detalle`, header: 'Trabajo pedido', size: 220, meta: { isMultiline: true } },
        { accessorFn: descripcion('tareaAsignada'), id: `${id}asignado_a`, header: 'Asignada a', size: 150 },
        {
            accessorFn: (row) => estadoOrden(row.order?.status).label, id: `${id}status`, header: 'Estado', size: 110,
            meta: { isTextBadge: true, getBadge: (row) => estadoOrden(row.order?.status) },
        },
        {
            accessorFn: (row) => (row.order?.date ? formatLocalDate(String(row.order.date).slice(0, 10)) : '—'), id: `${id}fecha`, header: 'Creada', size: 95,
            // Por la fecha real: el texto dd/mm/aaaa ordenaría por el día del mes.
            sortingFn: (a, b) => String(a.original.order?.date ?? '').localeCompare(String(b.original.order?.date ?? '')),
        },
        { id: `${id}ver`, header: '', size: 110, meta: { isVerDetalleAction: true } },
        { id: `${id}execute`, header: '', size: 110, meta: { isExecuteAction: true, cellClass: 'col-fija' } },
    ];
};

export const workOrderColumns = columnasOrden('mo_', {
    header: 'Máquina',
    accessorFn: (row) => [row.machine?.name, row.machine?.model, row.machine?.numInterIdentification].filter(Boolean).join(' - ') || '—',
});

/** Órdenes de trabajo vinculadas a inspecciones pre-operativas de vehículos. DTO: OrderWithVehicleDTO. */
export const vehicleWorkOrderColumns = columnasOrden('vo_', {
    header: 'Vehículo',
    accessorFn: (row) => [row.vehicle?.placa, row.vehicle?.marca, row.vehicle?.tipoVehiculo].filter(Boolean).join(' - ') || '—',
});

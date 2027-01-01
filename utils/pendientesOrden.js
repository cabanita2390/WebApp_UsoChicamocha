/** «Pendientes» de Órdenes de trabajo (GET order/pendientes): filtros y datos para el formulario de cada módulo. */
export const MODULOS = [
    { id: '', varios: 'Todos' },
    { id: 'MAQUINARIA', uno: 'Maquinaria', varios: 'Maquinaria' },
    { id: 'VEHICULO', uno: 'Vehículo', varios: 'Vehículos' },
    { id: 'MOTO', uno: 'Moto', varios: 'Motos' },
    { id: 'ESTACION', uno: 'Estación', varios: 'Estaciones' },
];

const plano = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function filtrarPendientes(pendientes, { modulo = '', soloMalo = false, buscar = '' } = {}) {
    const q = plano(buscar).trim();
    return pendientes.filter((p) => (!modulo || p.modulo === modulo) && (!soloMalo || p.nivel === 'MALO')
        && (!q || plano([p.activo, p.detalle, p.area, p.observaciones].join(' ')).includes(q)));
}

/** { '': total, MAQUINARIA: n, … } */
export function contarPorModulo(pendientes) {
    const n = { '': pendientes.length };
    pendientes.forEach((p) => (n[p.modulo] = (n[p.modulo] ?? 0) + 1));
    return n;
}

/**
 * La fila y la columna que espera WorkOrderModal, como si se hubiera hecho clic en la celda de la inspección. El
 * título de la columna queda en la orden y es con lo que el servidor sabe que esa área ya tiene orden.
 */
export function filaParaOrden(p) {
    const columna = { header: p.area, accessorKey: 'estado' };
    return p.modulo === 'MAQUINARIA'
        ? { columna, fila: { id: p.inspeccionId, isUnexpected: p.imprevisto, estado: p.estado, machine: { name: p.activo, numInterIdentification: p.detalle } } }
        : { columna, fila: { idInspeccion: p.inspeccionId, estado: p.estado, placa: p.activo, marca: p.detalle } };
}

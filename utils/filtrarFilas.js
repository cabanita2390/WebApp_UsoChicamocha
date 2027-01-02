const limpio = (v) => String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Lo que muestra la columna en esa fila (los `accessorKey` sin punto son un campo de la fila). */
const valor = (columna, fila) => (columna.accessorFn ? columna.accessorFn(fila) : columna.accessorKey ? fila[columna.accessorKey] : null);

/**
 * Busca y ordena una lista que ya está completa en el navegador, con la misma regla del servidor (TablaEnMemoria): todas
 * las palabras, en cualquier columna, sin tildes ni mayúsculas; lo que no tiene dato va al final.
 * `ordenar`: { idColumna: (fila) => valor } para las columnas cuyo texto no sirve para ordenar (fechas, números).
 */
export function filtrarFilas(filas, columnas, { buscar = '', sorting = [] } = {}, ordenar = {}) {
    const palabras = limpio(buscar).split(/\s+/).filter(Boolean);
    const visibles = palabras.length === 0 ? [...filas] : filas.filter((f) => {
        const texto = columnas.map((c) => limpio(valor(c, f))).join('\n');
        return palabras.every((p) => texto.includes(p));
    });
    const s = sorting[0];
    const columna = s && columnas.find((c) => (c.id ?? c.accessorKey) === s.id);
    if (!columna) return visibles;
    const clave = (f) => {
        const v = ordenar[s.id] ? ordenar[s.id](f) : valor(columna, f);
        return v == null || v === '' || v === 'N/A' ? null : typeof v === 'number' ? v : limpio(v);
    };
    return visibles.map((f) => [clave(f), f]).sort(([a], [b]) => {
        if (a === null || b === null) return (a === null) - (b === null);
        const r = a < b ? -1 : a > b ? 1 : 0;
        return s.desc ? -r : r;
    }).map(([, f]) => f);
}

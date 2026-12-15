/**
 * Tipos de equipo (V61): la clase de máquina («Bomba estándar», «Motor») con los componentes y el mantenimiento
 * preventivo que salen en el F18 de cada equipo de ese tipo. Funciones puras para probarlas sin la pantalla.
 */

const texto = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());

/** «1 Componentes» como se edita: todo texto (la cantidad también, como en el papel: «5 vueltas de ½"»). */
export const componentesDe = (t) =>
    (t?.componentes ?? []).map((c) => ({ id: c.id ?? null, codigo: c.codigo ?? "", descripcion: c.descripcion ?? "", cantidad: c.cantidad ?? "" }));

/**
 * «2 Preventivo» como se edita. Una fila con repuesto toma la periodicidad de su vida útil («Cada 5000 horas»):
 * la escrita se deja vacía para no confundir.
 */
export const preventivoDe = (t) =>
    (t?.preventivo ?? []).map((p) => ({
        id: p.id ?? null,
        actividad: p.actividad ?? "",
        periodicidad: p.repuestoId != null ? "" : (p.periodicidad ?? ""),
        materiales: p.materiales ?? "",
        repuestoId: p.repuestoId != null ? String(p.repuestoId) : "",
        // Lo que sale hoy en la ficha, para mostrarlo mientras no se cambie el repuesto.
        periodicidadRepuesto: p.repuestoId != null ? (p.periodicidad ?? "") : "",
        repuestoNombre: p.repuestoNombre ?? "",
    }));

export const componenteVacio = () => ({ id: null, codigo: "", descripcion: "", cantidad: "" });
export const preventivoVacio = () => ({ id: null, actividad: "", periodicidad: "", materiales: "", repuestoId: "", periodicidadRepuesto: "", repuestoNombre: "" });

/** Las filas que se envían: sin las vacías (una fila recién agregada sin escribir no cuenta). */
export const cuerpoComponentes = (filas) =>
    filas.filter((c) => texto(c.descripcion) || texto(c.codigo) || texto(c.cantidad))
        .map((c) => ({ id: c.id, codigo: texto(c.codigo), descripcion: String(c.descripcion ?? "").trim(), cantidad: texto(c.cantidad) }));

export const cuerpoPreventivo = (filas) =>
    filas.filter((p) => texto(p.actividad) || texto(p.periodicidad) || texto(p.materiales) || p.repuestoId)
        .map((p) => ({
            id: p.id,
            actividad: String(p.actividad ?? "").trim(),
            periodicidad: p.repuestoId ? null : texto(p.periodicidad),
            materiales: texto(p.materiales),
            repuestoId: p.repuestoId ? Number(p.repuestoId) : null,
        }));

/** Lo que falta para guardar una sección; null si está bien (el servidor exige la descripción y la actividad). */
export function problemaComponentes(filas) {
    const sinDescripcion = cuerpoComponentes(filas).filter((c) => !c.descripcion).length;
    return sinDescripcion ? `Falta la descripción en ${sinDescripcion === 1 ? "1 componente" : `${sinDescripcion} componentes`}` : null;
}
export function problemaPreventivo(filas) {
    const sinActividad = cuerpoPreventivo(filas).filter((p) => !p.actividad).length;
    return sinActividad ? `Falta la actividad en ${sinActividad === 1 ? "1 fila" : `${sinActividad} filas`}` : null;
}

/** «Cada 5000 horas» / «Cada 6 meses» con la vida útil de un repuesto (lo mismo que escribe el servidor). */
export function periodicidadDeRepuesto(r) {
    if (r?.vidaUtilHoras != null) return `Cada ${r.vidaUtilHoras} horas`;
    if (r?.vidaUtilMeses != null) return r.vidaUtilMeses === 1 ? "Cada mes" : `Cada ${r.vidaUtilMeses} meses`;
    return "";
}

/**
 * Los repuestos que pueden dar la periodicidad: los de las listas compartidas que tienen vida útil, como
 * [{ id, nombre: «Rodamientos › 6313-C3», periodicidad }].
 */
export function repuestosConVida(listas) {
    return listas
        .flatMap((l) => (l.repuestos ?? [])
            .filter((r) => !r.provisional && (r.vidaUtilHoras != null || r.vidaUtilMeses != null))
            .map((r) => ({ id: r.id, nombre: `${l.nombre} › ${r.nombre}`, periodicidad: periodicidadDeRepuesto(r) })))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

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
 * [{ id, nombre: «Rodamientos › 6313-C3», periodicidad, listaId, disciplina }].
 */
export function repuestosConVida(listas) {
    return listas
        .flatMap((l) => (l.repuestos ?? [])
            .filter((r) => !r.provisional && (r.vidaUtilHoras != null || r.vidaUtilMeses != null))
            .map((r) => ({ id: r.id, nombre: `${l.nombre} › ${r.nombre}`, periodicidad: periodicidadDeRepuesto(r), listaId: l.id, disciplina: l.disciplina })))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

// ---- Un componente de la ficha como repuesto del elemento (lo ve el celular en el paso «Repuestos») ----

/** Minúsculas, sin tildes ni separadores: «Núcleo de acople» → «nucleodeacople» (como la clave del servidor). */
export const clave = (s) =>
    String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

const palabras = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Pieza que se cambia (palabra clave) → nombre del elemento donde suele ir, de lo más a lo menos específico. */
const PIEZAS = [
    { pieza: /rodamiento|chumacera/, elemento: ["rodamiento"] },
    { pieza: /retenedor|sello|reten\b/, elemento: ["sello", "retenedor"] },
    { pieza: /cordon|empaquetadura|plumbaginado/, elemento: ["cordon", "empaquetadura", "prensa"] },
    { pieza: /prensa/, elemento: ["prensa"] },
    { pieza: /acople|acoplamiento|nucleo/, elemento: ["acople", "acoplamiento"] },
    { pieza: /\beje\b|camisa/, elemento: ["eje"] },
    { pieza: /aceite|grasa|lubric/, elemento: ["lubric", "aceite"] },
    { pieza: /impulsor|caracol|anillo|buje/, elemento: ["impulsor", "bomba"] },
    { pieza: /empaque|junta|filtro/, elemento: [] },
];

/** Vale la pena ofrecerlo como repuesto: trae una referencia (un número) o es una pieza que se cambia. */
export const tieneReferencia = (descripcion) => {
    const p = palabras(descripcion);
    return /\d/.test(p) || PIEZAS.some((x) => x.pieza.test(p));
};

/** El nombre que se propone: «Rodamiento 6313-C3» → «6313-C3» (el elemento ya dice que es un rodamiento). */
export function nombreSugerido(descripcion) {
    const d = String(descripcion ?? "").trim().replace(/\s+/g, " ");
    const resto = d.replace(/^rodamientos?\s+(de\s+)?/i, "").trim();
    return resto && /\d/.test(resto) ? resto : d;
}

/**
 * Los elementos que pueden llevar repuestos: los de los conjuntos activos de las disciplinas con repuestos, como
 * [{ valor: "5:12", conjuntoId, elementoId, texto: «Bomba › Rodamientos», elemento, disciplina, lista, repuestos: [nombres] }].
 */
export function elementosConRepuestos(conjuntos, disciplinasConRepuestos) {
    return (conjuntos ?? [])
        .filter((c) => c.activa !== false && disciplinasConRepuestos.includes(c.disciplina))
        .flatMap((c) => (c.elementos ?? []).filter((e) => !e.provisional).map((e) => ({
            valor: `${c.id}:${e.id}`, conjuntoId: c.id, elementoId: e.id, conjunto: c.nombre, elemento: e.nombre,
            texto: `${c.nombre} › ${e.nombre}`, disciplina: c.disciplina, lista: e.listaRepuestosNombre ?? null,
            repuestos: (e.repuestos ?? []).filter((r) => !r.provisional && r.activo !== false).map((r) => r.nombre),
        })));
}

/**
 * Dónde ya es repuesto: «Bomba › Rodamientos» si algún repuesto de esos elementos se llama igual o su nombre (de 4 o
 * más letras) está dentro de la descripción («Rodamiento 6313-C3» contiene «6313-C3»); null si en ninguno.
 */
export function yaEsRepuesto(descripcion, elementos) {
    const d = clave(descripcion);
    if (!d) return null;
    const sugerido = clave(nombreSugerido(descripcion));
    const e = elementos.find((x) => x.repuestos.some((r) => {
        const k = clave(r);
        return k === d || k === sugerido || (k.length >= 4 && d.includes(k));
    }));
    return e ? e.texto : null;
}

/** El elemento que se propone, por la palabra clave; primero en los conjuntos de los equipos de este tipo. */
export function elementoSugerido(descripcion, elementos, conjuntosPreferidos = []) {
    const p = palabras(descripcion);
    const regla = PIEZAS.find((x) => x.pieza.test(p));
    if (!regla) return null;
    const orden = [...elementos].sort((a, b) =>
        Number(conjuntosPreferidos.includes(b.conjuntoId)) - Number(conjuntosPreferidos.includes(a.conjuntoId)));
    for (const nombre of regla.elemento) {
        const e = orden.find((x) => clave(x.elemento).includes(nombre));
        if (e) return e.valor;
    }
    return null;
}

/**
 * Cada cuánto se cambia, si el preventivo lo dice: la fila cuya actividad nombra la pieza («Cambio de rodamientos»
 * con «Cada 5000 horas») → { valor: 5000, unidad: "horas" }; null si no hay.
 */
export function vidaSugerida(descripcion, preventivo) {
    const p = palabras(descripcion);
    const regla = PIEZAS.find((x) => x.pieza.test(p));
    const primera = p.match(/[a-z]{4,}/)?.[0];
    for (const fila of preventivo ?? []) {
        const act = palabras(fila.actividad);
        const nombra = (regla && regla.pieza.test(act)) || (primera && act.includes(primera.replace(/s$/, "")));
        if (!nombra) continue;
        const m = palabras(fila.periodicidadRepuesto || fila.periodicidad).match(/cada\s+(\d+)\s+(hora|mes)/);
        if (m) return { valor: Number(m[1]), unidad: m[2] === "hora" ? "horas" : "meses" };
        if (/cada\s+mes\b/.test(palabras(fila.periodicidad))) return { valor: 1, unidad: "meses" };
    }
    return null;
}

/** Lo que se manda a POST /tipos-equipo/{id}/repuestos; null si falta el elemento o el nombre. */
export function cuerpoRepuestoDesdeTipo({ elemento, nombre, unidad, vida, unidadVida }) {
    const [conjuntoId, elementoId] = String(elemento ?? "").split(":").map(Number);
    if (!conjuntoId || !elementoId || !String(nombre ?? "").trim()) return null;
    const n = vida === "" || vida == null ? null : Number(vida);
    return {
        conjuntoId, elementoId, nombre: String(nombre).trim(), unidad: texto(unidad),
        vidaUtilMeses: n && unidadVida === "meses" ? n : null,
        vidaUtilHoras: n && unidadVida === "horas" ? n : null,
    };
}

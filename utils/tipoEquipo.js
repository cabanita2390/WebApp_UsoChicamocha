/**
 * Tipos de equipo: la clase de máquina («Bomba estándar», «Motor») es la PLANTILLA de sus equipos (V74). Cada componente
 * dice en qué disciplinas aparece (las casillas), cada cuánto se cambia entero, sus repuestos y lo que se mide, y
 * además sale en el F18 con su cantidad. Funciones puras para probarlas sin la pantalla.
 */
import { vidaUtilAValor, valorAVidaUtil } from "./hojaVida.js";
import { medidaDe, cuerpoMedida, problemaMedida } from "./conjuntoPagina.js";

const texto = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());

/** Copia profunda de lo que se edita (los componentes llevan listas adentro). */
export const clonar = (x) => JSON.parse(JSON.stringify(x));

/** A qué equipo de una línea motor-bomba van los componentes del tipo. */
export const ROLES = [
    { value: "", label: "Sin rol" },
    { value: "MOTOR", label: "Motor" },
    { value: "BOMBA", label: "Bomba" },
    { value: "VALVULA", label: "Válvula" },
];
export const rolDe = (t) => t?.rol ?? "";

let contador = 0;

/**
 * «1 Componentes» como se edita: todo texto (la cantidad también, como en el papel: «5 vueltas de ½"»). `codigos` son las
 * disciplinas con casilla (las que usan equipos): cada una trae su lista de medidas, aunque vacía, para poder editarla.
 */
export const componentesDe = (t, codigos = []) =>
    (t?.componentes ?? []).map((c) => {
        const medidasPor = {};
        for (const d of new Set([...codigos, ...(c.disciplinas ?? []), ...(c.medidas ?? []).map((m) => m.disciplina)])) {
            medidasPor[d] = { medidas: (c.medidas ?? []).filter((m) => m.disciplina === d).map(medidaDe) };
        }
        return {
            uid: c.id != null ? `c${c.id}` : `n${++contador}`,
            id: c.id ?? null,
            codigo: c.codigo ?? "",
            descripcion: c.descripcion ?? "",
            cantidad: c.cantidad ?? "",
            disciplinas: [...(c.disciplinas ?? [])],
            pideDetalle: !!c.pideDetalle,
            pasoPropio: !!c.pasoPropio,
            // V75: false = solo se pregunta en la visita («Válvulas mariposa» es la válvula entera, no una pieza del papel).
            saleEnF18: c.saleEnF18 !== false,
            vida: vidaUtilAValor(c),
            repuestos: (c.repuestos ?? []).map((r) => ({
                id: r.id ?? null, nombre: r.nombre ?? "", unidad: r.unidad ?? "unidad", vida: vidaUtilAValor(r), provisional: !!r.provisional,
            })),
            medidasPor,
        };
    });

/** Un componente se cambia si tiene repuestos o una vida útil de cambio total (lo mismo que dice el servidor). */
export const seCambia = (c) => !!c.vida || (c.repuestos ?? []).some((r) => texto(r.nombre));

/** La lista de disciplinas con esa casilla puesta o quitada (las demás se conservan, en su orden). */
export const conDisciplina = (lista, codigo, marcada) =>
    marcada ? (lista.includes(codigo) ? lista : [...lista, codigo]) : lista.filter((d) => d !== codigo);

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


export const componenteVacio = (codigos = []) => ({
    uid: `n${++contador}`, id: null, codigo: "", descripcion: "", cantidad: "", disciplinas: [], pideDetalle: false, pasoPropio: false, saleEnF18: true,
    vida: "", repuestos: [], medidasPor: Object.fromEntries(codigos.map((d) => [d, { medidas: [] }])),
});
export const preventivoVacio = () => ({ id: null, actividad: "", periodicidad: "", materiales: "", repuestoId: "", periodicidadRepuesto: "", repuestoNombre: "" });

/**
 * Las filas que se envían: sin las vacías (una fila recién agregada sin escribir no cuenta). Las medidas van solo de las
 * disciplinas marcadas (cada una con la suya) y los repuestos sin nombre no se envían. «Cambio total» viaja con los repuestos.
 */
export const cuerpoComponentes = (filas) =>
    filas.filter((c) => texto(c.descripcion) || texto(c.codigo) || texto(c.cantidad))
        .map((c) => ({
            id: c.id,
            codigo: texto(c.codigo),
            descripcion: String(c.descripcion ?? "").trim(),
            cantidad: texto(c.cantidad),
            disciplinas: [...(c.disciplinas ?? [])],
            // Con paso propio el celular no pide cómo está (2026-12-23).
            pideDetalle: !c.pasoPropio && !!c.pideDetalle,
            pasoPropio: !!c.pasoPropio,
            // Sin ninguna casilla solo puede salir en el F18.
            saleEnF18: c.saleEnF18 !== false || !(c.disciplinas ?? []).length,
            ...valorAVidaUtil(c.vida),
            repuestos: (c.repuestos ?? [])
                .filter((r) => texto(r.nombre))
                .map((r) => ({ id: r.id, nombre: r.nombre.trim(), unidad: r.unidad, ...valorAVidaUtil(r.vida) })),
            medidas: (c.disciplinas ?? []).flatMap((d) => (c.medidasPor?.[d]?.medidas ?? [])
                .filter((m) => texto(m.nombre))
                .map((m) => {
                    // eslint-disable-next-line no-unused-vars
                    const { id, ...cuerpo } = cuerpoMedida(m);
                    return { disciplina: d, ...cuerpo };
                })),
        }));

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
    if (sinDescripcion) return `Falta la descripción en ${sinDescripcion === 1 ? "1 componente" : `${sinDescripcion} componentes`}`;
    const malas = filas.find((c) => (c.disciplinas ?? []).some((d) => (c.medidasPor?.[d]?.medidas ?? []).some((m) => texto(m.nombre) && problemaMedida(m))));
    return malas ? `Revisa las medidas de «${String(malas.descripcion).trim() || "un componente"}»` : null;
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


/**
 * Las opciones de «Periodicidad» agrupadas (prueba del tipo al límite 2026-12-23: salían mezcladas y dos listas con el
 * mismo nombre en dos disciplinas se veían iguales): primero los repuestos de este tipo, luego las listas compartidas de
 * cada disciplina. [{ titulo, opciones: [{ id, nombre, ... }] }], sin grupos vacíos. `actual` es el repuesto que ya
 * tiene la fila y no está en ninguna (de otra lista o quitado): va en su propio grupo para no perderlo.
 */
export function gruposPeriodicidad(propios, compartidos, etiquetaDisciplina = (d) => d, actual = null) {
    const grupos = [{ titulo: "De este tipo", opciones: propios ?? [] }];
    const porDisciplina = new Map();
    for (const r of compartidos ?? []) {
        const d = r.disciplina ?? "";
        if (!porDisciplina.has(d)) porDisciplina.set(d, []);
        porDisciplina.get(d).push(r);
    }
    for (const [d, opciones] of porDisciplina) {
        grupos.push({ titulo: d ? `Listas compartidas · ${etiquetaDisciplina(d)}` : "Listas compartidas", opciones });
    }
    if (actual && !grupos.some((g) => g.opciones.some((r) => String(r.id) === String(actual.id)))) {
        grupos.push({ titulo: "El que tiene ahora", opciones: [actual] });
    }
    return grupos.filter((g) => g.opciones.length);
}

/**
 * Las medidas que se quitan al desmarcar la disciplina de un componente (al guardar dejan de pedirse en las visitas):
 * sus nombres, para avisar antes (prueba del tipo al límite 2026-12-23).
 */
export const medidasDeDisciplina = (c, codigo) => (c?.medidasPor?.[codigo]?.medidas ?? []).map((m) => texto(m.nombre)).filter(Boolean);

/** El aviso antes de desmarcarla; null si no tiene medidas. */
export function avisoQuitarDisciplina(c, codigo, nombreDisciplina) {
    const medidas = medidasDeDisciplina(c, codigo);
    if (!medidas.length) return null;
    const cuales = medidas.length === 1 ? `su medida «${medidas[0]}»` : `sus ${medidas.length} medidas (${medidas.join(", ")})`;
    return `Si quitas ${nombreDisciplina} de «${c.descripcion || "este componente"}», al guardar se quitan ${cuales} en ${nombreDisciplina}. ¿Seguir?`;
}

/** Las medidas de cada disciplina marcada, para el resumen de la fila: «2 medidas». */
export const cuantasMedidas = (c) => (c.disciplinas ?? []).reduce((n, d) => n + (c.medidasPor?.[d]?.medidas ?? []).filter((m) => texto(m.nombre)).length, 0);

/** «Motores (Eléctrico), Motor (Electromecánico)»: dónde se ven los componentes del tipo, de `usadoEn`. */
export const textoUsadoEn = (usadoEn, etiquetaDisciplina = (d) => d) =>
    (usadoEn ?? []).map((u) => `${u.conjuntoNombre} (${etiquetaDisciplina(u.disciplina)})`).join(", ");

/** Los repuestos de los componentes ya guardados que tienen vida útil: la periodicidad del preventivo puede tomarla de ahí. */
export function repuestosDeComponentes(componentes) {
    return (componentes ?? []).flatMap((c) => (c.repuestos ?? [])
        .filter((r) => r.id != null && !r.provisional && r.vida)
        .map((r) => ({ id: r.id, nombre: `${String(c.descripcion).trim()} › ${r.nombre}`, periodicidad: periodicidadDeRepuesto(valorAVidaUtil(r.vida)), listaId: null, disciplina: null })));
}

/** Otra persona guardó el tipo mientras se editaba (409 por versión). */
export const esChoqueDeTipo = (error) => error?.status === 409 && String(error.message ?? "").startsWith("Otra persona guardó");

/**
 * De dónde se pueden copiar referencias ya escritas (rodamientos que sirven en varias máquinas): los demás componentes
 * de este tipo, los de los otros tipos y las listas compartidas. [{ value, label, grupo, repuestos }], sin los vacíos.
 */
export function fuentesDeRepuestos(uid, componentes, otrosTipos = [], listas = []) {
    const utiles = (lista) => (lista ?? []).filter((r) => texto(r.nombre) && !r.provisional);
    const fuente = (value, nombre, grupo, lista) => ({ value, label: `${nombre} (${utiles(lista).length})`, grupo, repuestos: utiles(lista) });
    return [
        ...componentes.filter((c) => c.uid !== uid).map((c) => fuente(`c-${c.uid}`, texto(c.descripcion) ?? "Componente", "De este tipo", c.repuestos)),
        ...otrosTipos.flatMap((t) => (t.componentes ?? []).map((c) => fuente(`t-${t.id}-${c.id}`, c.descripcion, t.nombre, componentesDe({ componentes: [c] })[0].repuestos))),
        ...listas.map((l) => fuente(`l-${l.id}`, l.nombre, "Listas compartidas", (l.repuestos ?? []).map((r) => ({ ...r, vida: vidaUtilAValor(r) })))),
    ].filter((f) => f.repuestos.length);
}

/** Los repuestos con los de la fuente al final, como copias propias; los que ya están (por nombre) no se repiten. */
export function conReferenciasDe(repuestos, fuente) {
    const clave = (r) => String(r.nombre).trim().toLowerCase();
    const ya = new Set((repuestos ?? []).map(clave));
    return [...(repuestos ?? []), ...fuente.repuestos.filter((r) => !ya.has(clave(r)))
        .map((r) => ({ id: null, nombre: String(r.nombre).trim(), unidad: r.unidad ?? "unidad", vida: r.vida ?? "", provisional: false }))];
}

// ---- Asistente «Pasar a tipo» ----

/** ¿Alguno de los conjuntos elegidos es por par motor-bomba? (entonces hay que decir el rol). */
export const hayPar = (conjuntos, ids) => (conjuntos ?? []).some((c) => ids.map(Number).includes(c.id) && c.esPar);

/** Lo que falta para pedir el asistente; null si está bien. */
export function problemaPasarATipo({ conjuntoIds, nombre, rol }, conjuntos) {
    if (!conjuntoIds.length) return "Elige al menos un conjunto";
    if (!texto(nombre)) return "Falta el nombre del tipo";
    if (hayPar(conjuntos, conjuntoIds) && rol !== "MOTOR" && rol !== "BOMBA") return "Di si es del motor o de la bomba";
    return null;
}

/** El cuerpo del asistente: los elementos y los equipos los decide el servidor (por defecto). */
export const cuerpoPasarATipo = ({ conjuntoIds, nombre, rol, porDefecto }, simular) => ({
    conjuntoIds: conjuntoIds.map(Number),
    nombre: String(nombre).trim(),
    rol: rol ?? "",
    elementoIds: null,
    equipoIds: null,
    porDefecto: !!porDefecto,
    simular: !!simular,
});

/** Cada elemento que viene de un tipo, agrupado por tipo, para la sección de solo lectura del conjunto. */
export function elementosPorTipo(elementos, tipos = []) {
    const grupos = new Map();
    for (const e of elementos ?? []) {
        if (e.tipoEquipoId == null) continue;
        if (!grupos.has(e.tipoEquipoId)) grupos.set(e.tipoEquipoId, { tipoEquipoId: e.tipoEquipoId, nombre: tipos.find((t) => t.id === e.tipoEquipoId)?.nombre ?? `Tipo ${e.tipoEquipoId}`, elementos: [] });
        grupos.get(e.tipoEquipoId).elementos.push(e);
    }
    return [...grupos.values()];
}

/**
 * Las disciplinas donde, al guardar los componentes, los equipos del tipo cambian de fuente (una sola por equipo,
 * CatalogoElementos.paraEquipo del backend): con la primera casilla dejan de preguntarse los elementos del conjunto; al
 * quitar la última vuelven. Solo donde el tipo tiene equipos (`usadoEn`). { pasanAlTipo: [codigo], vuelvenAlConjunto: [codigo] }
 */
export function cambiosDeFuente(antes, ahora, usadoEn) {
    const con = (lista, d) => (lista ?? []).some((c) => (c.disciplinas ?? []).includes(d));
    const usadas = [...new Set((usadoEn ?? []).filter((u) => u.equipos > 0).map((u) => u.disciplina))];
    return {
        pasanAlTipo: usadas.filter((d) => !con(antes, d) && con(ahora, d)),
        vuelvenAlConjunto: usadas.filter((d) => con(antes, d) && !con(ahora, d)),
    };
}

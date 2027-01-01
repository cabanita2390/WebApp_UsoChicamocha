/**
 * Configuración de Estaciones de Bombeo, ordenada como el mundo real (rediseño del 11/12):
 * ¿Qué hay? (Estaciones) · ¿Qué se revisa? (Disciplinas) · ¿Con qué piezas? (Tipos de equipo, Repuestos)
 * · ¿Cuándo? (Calendario). Funciones puras: rutas de las páginas y pestañas.
 */

export const RUTA_CONFIGURACION = "/subestaciones/configuracion";

/** Dirección de una página de Configuración, con sus parámetros (sin los vacíos). */
function ruta(tipo, id, params = {}) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
        if (v != null && v !== "") q.set(k, String(v));
    }
    const qs = q.toString();
    return `${RUTA_CONFIGURACION}/${tipo}/${encodeURIComponent(id)}${qs ? `?${qs}` : ""}`;
}

/** Página de una disciplina (código), con la sección a abrir. */
export const rutaDisciplina = (codigo, { seccion, estacion } = {}) => ruta("disciplina", codigo, { seccion, estacion });
/** La disciplina revisa por líneas de bombeo: algún conjunto activo es de par motor-bomba. */
export const conLineas = (codigo, conjuntos = []) => conjuntos.some((c) => c.disciplina === codigo && c.activa && c.esPar);
/** Los nombres de las disciplinas que revisan por líneas de bombeo. */
export const nombresPorLinea = (disciplinas = [], conjuntos = []) => disciplinas.filter((d) => conLineas(d.codigo, conjuntos)).map((d) => d.nombre);
/** Dónde se ven los equipos de una estación en una disciplina: sus líneas o, si no trabaja por líneas, sus conjuntos. */
export const rutaEquiposDe = (codigo, conjuntos, estacion) =>
    conLineas(codigo, conjuntos) ? rutaDisciplina(codigo, { seccion: "lineas", estacion }) : rutaDisciplina(codigo, { seccion: "conjuntos" });
/** Página de una estación («nuevo» para crear). */
export const rutaEstacion = (id, { seccion } = {}) => ruta("estacion", id, { seccion });
/**
 * Página de un equipo («nuevo» para crear, con la estación, el conjunto, la línea y el nombre propuesto ya
 * puestos).
 */
export const rutaEquipo = (id, { seccion, estacion, conjunto, linea, nombre } = {}) =>
    ruta("equipo", id, { seccion, estacion, conjunto, linea, nombre });
/** Página de un tipo de equipo («nuevo» para crear). */
export const rutaTipoEquipo = (id, { seccion } = {}) => ruta("tipo-equipo", id, { seccion });
/** Página «Por revisar», opcionalmente filtrada. */
export const rutaPorRevisar = ({ que } = {}) => `${RUTA_CONFIGURACION}/por-revisar${que ? `?que=${que}` : ""}`;

/**
 * Pestañas de Configuración, cada una con la pregunta que responde. «Por revisar» no es pestaña: se abre
 * desde el aviso de arriba.
 */
export const PESTANAS = [
    { id: "est", label: "Estaciones", pregunta: "¿Qué hay en cada estación?" },
    { id: "disc", label: "Disciplinas", pregunta: "¿Qué revisa el operario y cómo lo registra?" },
    { id: "tipos", label: "Tipos de equipo", pregunta: "¿Qué piezas y qué mantenimiento tiene cada clase de máquina?" },
    { id: "rep", label: "Repuestos", pregunta: "¿Qué referencias se eligen al cambiar una pieza y cada cuánto se cambia?" },
    { id: "cal", label: "Calendario", pregunta: "¿Cómo se arma el año?" },
];

/**
 * Pestañas de antes que se unieron: quien las tenía abiertas llega a la nueva. Actividades y conjuntos
 * viven ahora dentro de cada disciplina; programación y motivos de retraso, en Calendario.
 */
const PESTANAS_VIEJAS = { act: "disc", conj: "disc", elem: "disc", eq: "disc", prog: "cal", motivos: "cal" };

/** La pestaña que se abre: la pedida si existe, la nueva si era una vieja, si no Estaciones. */
export function pestanaVigente(id) {
    if (PESTANAS.some((p) => p.id === id)) return id;
    return PESTANAS_VIEJAS[id] ?? "est";
}

/** Clave de localStorage: «¿Cómo está organizado?» se muestra abierto solo la primera vez. */
export const CLAVE_ORGANIZACION_VISTA = "subestaciones.configuracion.organizacionVista";

/**
 * Filas de la lista de disciplinas: cuántos conjuntos y actividades activos tiene cada una. Las actividades
 * de un solo uso (escritas en una orden) no llegan en la lista.
 */
export function filasDisciplinas(disciplinas, conjuntos, actividades) {
    return disciplinas.map((d) => {
        const nConjuntos = conjuntos.filter((c) => c.disciplina === d.codigo && c.activa).length;
        return {
            ...d,
            nConjuntos,
            sinConjuntos: sinConjuntosActivos(d, nConjuntos),
            nActividades: actividades.filter((a) => a.disciplina === d.codigo && a.activa).length,
        };
    });
}

export const AVISO_SIN_CONJUNTOS = "Sin conjuntos: el celular no podrá registrar esta disciplina";

/** La disciplina pide conjuntos (OPCIONAL u OBLIGATORIO) y no tiene ninguno activo. */
export function sinConjuntosActivos(disciplina, nConjuntosActivos) {
    const pide = disciplina?.conjuntos === "OPCIONAL" || disciplina?.conjuntos === "OBLIGATORIO";
    return pide && !nConjuntosActivos;
}

/** «Debe elegir», «Puede elegir» o «No»: la pregunta «¿Se elige conjunto en la visita?». */
export function textoConjuntos(valor) {
    if (valor === "OBLIGATORIO") return "Debe elegir";
    if (valor === "OPCIONAL") return "Puede elegir";
    return "No";
}

const normal = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// Referencias como «6313-C3» se encuentran también escritas «6313 c3».
const compacto = (t) => normal(t).replace(/[\s\-_.\/]+/g, "");
const coincide = (texto, q) => normal(texto).includes(normal(q)) || (compacto(q).length >= 3 && compacto(texto).includes(compacto(q)));

/** Qué es cada resultado del buscador, en el orden en que salen. */
export const TIPOS_RESULTADO = { est: "Estación", eq: "Equipo", tipo: "Tipo de equipo", conj: "Conjunto", elem: "Elemento", ref: "Referencia" };

/** Dirección de una lista compartida, abierta en la pestaña Repuestos (la pestaña la pone quien navega). */
export const rutaListaRepuestos = (id, disciplina) => `${RUTA_CONFIGURACION}?lista=${encodeURIComponent(id)}&disciplina=${encodeURIComponent(disciplina)}`;

/**
 * «Buscar en Configuración»: estaciones, equipos (por nombre o serie), conjuntos, elementos y referencias de lo que la
 * pantalla ya cargó (no hace falta servidor). Cada resultado sabe a qué página lleva:
 * [{ key, tipo, texto, detalle, ruta }], a lo sumo `max`, desde 2 letras.
 */
export function buscarEnConfiguracion({ estaciones = [], equipos = [], conjuntos = [], tipos = [], listas = [], disciplinaLabel = (c) => c }, q, max = 12) {
    if (normal(q).length < 2) return [];
    const nombreEstacion = new Map(estaciones.map((s) => [s.id, s.nombre]));
    const r = [];
    for (const s of estaciones) {
        if (coincide(s.nombre, q)) r.push({ key: `est-${s.id}`, tipo: "est", texto: s.nombre, detalle: s.activa ? "" : "Inactiva", ruta: rutaEstacion(s.id) });
    }
    for (const e of equipos) {
        if (coincide(e.nombre, q) || coincide(e.serie, q)) {
            r.push({
                key: `eq-${e.id}`, tipo: "eq", texto: e.nombre,
                detalle: [e.estacionNombre ?? nombreEstacion.get(e.estacionId), e.serie ? `serie ${e.serie}` : null, e.activo === false ? "dado de baja" : null].filter(Boolean).join(" · "),
                ruta: rutaEquipo(e.id),
            });
        }
    }
    for (const t of tipos) {
        if (coincide(t.nombre, q)) r.push({ key: `tipo-${t.id}`, tipo: "tipo", texto: t.nombre, detalle: t.activo === false ? "Inactivo" : "", ruta: rutaTipoEquipo(t.id) });
    }
    for (const c of conjuntos) {
        const de = `${c.nombre} (${disciplinaLabel(c.disciplina)})`;
        if (coincide(c.nombre, q)) r.push({ key: `conj-${c.id}`, tipo: "conj", texto: c.nombre, detalle: disciplinaLabel(c.disciplina), ruta: `${RUTA_CONFIGURACION}/conjunto/${c.id}` });
        for (const el of c.elementos ?? []) {
            const partes = `${RUTA_CONFIGURACION}/conjunto/${c.id}?seccion=partes`;
            if (coincide(el.nombre, q)) r.push({ key: `elem-${c.id}-${el.id}`, tipo: "elem", texto: el.nombre, detalle: `en ${de}`, ruta: partes });
            for (const rep of el.repuestos ?? []) {
                if (coincide(rep.nombre, q)) r.push({ key: `ref-${c.id}-${rep.id}`, tipo: "ref", texto: rep.nombre, detalle: `${c.nombre} › ${el.nombre}`, ruta: partes });
            }
        }
    }
    // Referencias de las listas compartidas (pestaña Repuestos); las propias de un elemento ya salen arriba.
    for (const l of listas) {
        for (const rep of l.repuestos ?? []) {
            if (coincide(rep.nombre, q)) {
                r.push({ key: `lref-${l.id}-${rep.id}`, tipo: "ref", texto: rep.nombre, detalle: `Lista ${l.nombre} (${disciplinaLabel(l.disciplina)})`,
                    ruta: rutaListaRepuestos(l.id, l.disciplina), pestana: "rep" });
            }
        }
    }
    return r.slice(0, max);
}

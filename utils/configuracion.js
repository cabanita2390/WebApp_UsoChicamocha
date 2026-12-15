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
export const rutaDisciplina = (codigo, { seccion } = {}) => ruta("disciplina", codigo, { seccion });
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
    return disciplinas.map((d) => ({
        ...d,
        nConjuntos: conjuntos.filter((c) => c.disciplina === d.codigo && c.activa).length,
        nActividades: actividades.filter((a) => a.disciplina === d.codigo && a.activa).length,
    }));
}

/** «Debe elegir», «Puede elegir» o «No»: la pregunta «¿Se elige conjunto en la visita?». */
export function textoConjuntos(valor) {
    if (valor === "OBLIGATORIO") return "Debe elegir";
    if (valor === "OPCIONAL") return "Puede elegir";
    return "No";
}

/** Respuestas de un interruptor Sí / No. */
const SI_NO = [{ value: true, label: "Sí" }, { value: false, label: "No" }];
/** Respuestas de «¿Se elige conjunto en la visita?». */
export const OPCIONES_CONJUNTOS = ["OBLIGATORIO", "OPCIONAL", "NO"].map((v) => ({ value: v, label: textoConjuntos(v) }));

/** Lo que se edita en «Cómo se registra» (PUT /disciplinas/{codigo}). */
export const CAMPOS_REGISTRO = ["capturaMovil", "conjuntos", "usaEquipos", "usaRepuestos", "usaCriticos", "usaEstado"];

/** Los valores actuales de una disciplina, para el formulario. */
export function registroDe(d) {
    return {
        capturaMovil: !!d?.capturaMovil,
        conjuntos: d?.conjuntos ?? "NO",
        usaEquipos: !!d?.usaEquipos,
        usaRepuestos: !!d?.usaRepuestos,
        usaCriticos: !!d?.usaCriticos,
        usaEstado: !!d?.usaEstado,
    };
}

/** Solo lo que cambió (el back deja igual lo que no viene); {} si nada. */
export function cambiosRegistro(base, borrador) {
    return Object.fromEntries(CAMPOS_REGISTRO.filter((c) => base[c] !== borrador[c]).map((c) => [c, borrador[c]]));
}

/**
 * Por qué una respuesta no se puede elegir con lo demás como está (las mismas reglas del back, para
 * avisar antes de guardar); null si se puede.
 */
export function problemaRegistro(r, usaElementos) {
    if (r.usaEquipos && r.conjuntos === "NO") return "Para que sus equipos tengan hoja de vida, la visita tiene que elegir conjunto.";
    if (r.usaRepuestos && !r.usaEquipos) return "Los repuestos se anotan en la hoja de vida de un equipo: primero «¿Sus equipos tienen hoja de vida?».";
    if ((r.usaCriticos || r.usaEstado) && !usaElementos) return "El componente crítico y el estado se preguntan por elemento, y esta disciplina no marca elementos.";
    return null;
}

/**
 * «Cómo se registra» una disciplina: cada interruptor escrito como pregunta, con su respuesta, lo que
 * provoca, el campo que la guarda y sus opciones (Configuración los cambia con PUT /disciplinas).
 */
export function comoSeRegistra(d) {
    const si = (v) => (v ? "Sí" : "No");
    return [
        {
            campo: "capturaMovil",
            opciones: SI_NO,
            pregunta: "¿Los operarios la registran desde el celular?",
            respuesta: si(d.capturaMovil),
            consecuencia: d.capturaMovil ? "La ven todos los operarios en el celular." : "No sale en el celular: se registra solo desde la web.",
        },
        {
            campo: "conjuntos",
            opciones: OPCIONES_CONJUNTOS,
            pregunta: "¿Se elige conjunto en la visita?",
            respuesta: textoConjuntos(d.conjuntos),
            consecuencia: "Celular · paso 2 «¿Qué se intervino?».",
        },
        {
            campo: "usaEquipos",
            opciones: SI_NO,
            pregunta: "¿Sus equipos tienen hoja de vida?",
            respuesta: si(d.usaEquipos),
            consecuencia: d.usaEquipos ? "Pregunta «¿Cuál?» y llena el F18." : "Las visitas no se atan a un equipo.",
        },
        {
            campo: "usaRepuestos",
            opciones: SI_NO,
            pregunta: "¿Se anotan repuestos cambiados?",
            respuesta: si(d.usaRepuestos),
            consecuencia: d.usaRepuestos ? "Agrega el paso «Repuestos» y las horas del horómetro." : "No hay paso «Repuestos».",
        },
        {
            campo: "usaCriticos",
            opciones: SI_NO,
            pregunta: "¿Se pregunta por componentes críticos?",
            respuesta: si(d.usaCriticos),
            consecuencia: "Celular · paso «Resultado».",
        },
        {
            campo: "usaEstado",
            opciones: SI_NO,
            pregunta: "¿Se pregunta el estado (Bueno / Regular / Malo)?",
            respuesta: si(d.usaEstado),
            consecuencia: "Celular · paso «Resultado», por cada elemento marcado.",
        },
    ];
}

const normal = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
// Referencias como «6313-C3» se encuentran también escritas «6313 c3».
const compacto = (t) => normal(t).replace(/[\s\-_.\/]+/g, "");
const coincide = (texto, q) => normal(texto).includes(normal(q)) || (compacto(q).length >= 3 && compacto(texto).includes(compacto(q)));

/** Qué es cada resultado del buscador, en el orden en que salen. */
export const TIPOS_RESULTADO = { est: "Estación", eq: "Equipo", conj: "Conjunto", elem: "Elemento", ref: "Referencia" };

/**
 * «Buscar en Configuración»: estaciones, equipos (por nombre o serie), conjuntos, elementos y referencias de lo que la
 * pantalla ya cargó (no hace falta servidor). Cada resultado sabe a qué página lleva:
 * [{ key, tipo, texto, detalle, ruta }], a lo sumo `max`, desde 2 letras.
 */
export function buscarEnConfiguracion({ estaciones = [], equipos = [], conjuntos = [], disciplinaLabel = (c) => c }, q, max = 12) {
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
    return r.slice(0, max);
}

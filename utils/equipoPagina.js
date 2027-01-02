/**
 * Página de un equipo (Configuración › Electromecánico · Surba › Bomba 1): su ficha F18, su tipo de equipo y en qué
 * conjunto de cada disciplina lo revisan. El equipo se edita solo aquí; la estación y el conjunto lo muestran y
 * llevan a esta página. Funciones puras para probarlas sin la pantalla.
 */

/**
 * Lugar del equipo en su línea (V61): motor y bomba forman el par; las válvulas necesitan línea, puede haber varias
 * por línea y no forman par.
 */
export const LUGARES = [
    { value: "", label: "—" },
    { value: "MOTOR", label: "Motor" },
    { value: "BOMBA", label: "Bomba" },
    { value: "VALVULA", label: "Válvula" },
];
/**
 * Los lugares que se ofrecen: en un conjunto por par solo van el motor y la bomba (decisión 2026-12-23: el celular
 * no muestra ahí una válvula y el servidor la rechaza). Si ya era válvula se deja a la vista para que se vea y se
 * cambie.
 */
export const lugaresPara = (enPar, actual = "") =>
    LUGARES.filter((l) => !enPar || l.value !== "VALVULA" || actual === "VALVULA");
export const lugarTexto = (rol) => LUGARES.find((l) => l.value === (rol ?? ""))?.label ?? "—";

const texto = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());

/** Lo que se edita en «1 Ficha (F18)». Para uno nuevo, con la estación, la línea y el nombre propuestos. */
export function fichaDe(e, inicial = {}) {
    return {
        estacionId: e?.estacionId != null ? String(e.estacionId) : (inicial.estacionId ?? ""),
        // Solo al crear: el conjunto donde se revisa primero (su origen).
        conjuntoId: e?.conjuntoId != null ? String(e.conjuntoId) : (inicial.conjuntoId ?? ""),
        nombre: e?.nombre ?? inicial.nombre ?? "",
        codigo: e?.codigo ?? "",
        cargoResponsable: e?.cargoResponsable ?? "",
        marca: e?.marca ?? "",
        modelo: e?.modelo ?? "",
        serie: e?.serie ?? "",
        anioAdquisicion: e?.anioAdquisicion ?? "",
        potencia: e?.potencia ?? "",
        subsistemaId: e?.subsistemaId != null ? String(e.subsistemaId) : (inicial.subsistemaId ?? ""),
        rolPar: e?.rolPar ?? "",
        tieneManual: e?.tieneManual == null ? "" : String(e.tieneManual),
        ubicacionManual: e?.ubicacionManual ?? "",
        observaciones: e?.observaciones ?? "",
    };
}

/** «¿De qué tipo es?»: el id como texto, "" sin tipo. */
export const tipoDe = (e) => (e?.tipoEquipoId != null ? String(e.tipoEquipoId) : "");

/** Los componentes del tipo que este equipo NO tiene (V74), como números y en orden. */
export const quitadosDe = (e) => [...(e?.componentesQuitados ?? [])].map(Number).sort((a, b) => a - b);

/** «Lo tiene» puesto o quitado para un componente. */
export const conQuitado = (quitados, id, loTiene) =>
    (loTiene ? quitados.filter((q) => q !== id) : [...new Set([...quitados, id])]).sort((a, b) => a - b);

/**
 * «3 Dónde aparece»: por cada disciplina con hoja de vida por equipo, el conjunto donde lo revisan ("" = no lo
 * revisan en esa). Un equipo aparece en un conjunto por disciplina (D10).
 */
export function dondeDe(e, conjuntos, codigosDisciplina) {
    const ids = new Set(e?.conjuntoIds ?? (e?.conjuntoId != null ? [e.conjuntoId] : []));
    const r = {};
    for (const codigo of codigosDisciplina) {
        const c = conjuntos.find((x) => x.disciplina === codigo && ids.has(x.id));
        r[codigo] = c ? String(c.id) : "";
    }
    return r;
}

/** Los conjuntos elegidos en «Dónde aparece», en números. */
export const conjuntosElegidos = (donde) => Object.values(donde).filter(Boolean).map(Number);

/**
 * El cuerpo completo que espera el servidor (PUT y POST piden todo): la ficha, el tipo y dónde aparece. Cada sección
 * se guarda por su lado mandando lo guardado de las otras. El origen se conserva si sigue elegido; si no, pasa al
 * primero que quede. tipoEquipoId: 0 quita el tipo. componentesQuitados (V74) solo si se pasa `quitados`. rolPar: "" quita el lugar en el par. Las disciplinas son las de
 * los conjuntos elegidos más las que ya tenía y «Dónde aparece» no pregunta (compartido sin conjunto propio todavía).
 */
export function cuerpoEquipo({ ficha, tipo, donde, conjuntos, origenId, disciplinasPrevias = [], quitados }) {
    const elegidos = conjuntosElegidos(donde);
    const origen = elegidos.includes(Number(origenId)) ? Number(origenId) : (elegidos[0] ?? Number(origenId));
    const disciplinas = [...new Set([
        ...elegidos.map((id) => conjuntos.find((c) => c.id === id)?.disciplina).filter(Boolean),
        ...disciplinasPrevias.filter((d) => !(d in donde)),
    ])];
    const subsistemaId = ficha.subsistemaId === "" || ficha.subsistemaId == null ? null : Number(ficha.subsistemaId);
    return {
        estacionId: Number(ficha.estacionId),
        conjuntoId: origen,
        otrosConjuntoIds: elegidos.filter((id) => id !== origen),
        disciplinas,
        nombre: ficha.nombre.trim(),
        codigo: texto(ficha.codigo),
        cargoResponsable: texto(ficha.cargoResponsable),
        marca: texto(ficha.marca),
        modelo: texto(ficha.modelo),
        serie: texto(ficha.serie),
        anioAdquisicion: ficha.anioAdquisicion === "" || ficha.anioAdquisicion == null ? null : Number(ficha.anioAdquisicion),
        potencia: texto(ficha.potencia),
        observaciones: texto(ficha.observaciones),
        subsistemaId,
        // Sin línea no hay par.
        rolPar: subsistemaId == null ? "" : (ficha.rolPar ?? ""),
        tieneManual: ficha.tieneManual === "" ? null : ficha.tieneManual === "true",
        ubicacionManual: ficha.ubicacionManual?.trim() ?? "",
        tipoEquipoId: tipo === "" || tipo == null ? 0 : Number(tipo),
        // V74: lo que el equipo no tiene del tipo (sin tipo no hay nada que quitar); sin `quitados` no se manda y el servidor no lo cambia.
        ...(quitados !== undefined ? { componentesQuitados: tipo === "" || tipo == null ? [] : quitados } : {}),
    };
}

/** «Surba · Línea 1 · Bomba»: dónde está el equipo, para el encabezado. */
export function ubicacion(e) {
    return [e?.estacionNombre, e?.subsistemaNombre, e?.rolPar ? lugarTexto(e.rolPar) : null].filter(Boolean).join(" · ");
}

/**
 * Las líneas de una estación con sus equipos, para «2 Líneas y equipos»: un grupo por línea activa (y las quitadas
 * que aún tienen equipos), en su orden, y al final «Sin línea». Cada grupo dice su par: «Motor 1 + Bomba 1».
 */
export function gruposPorLinea(equipos, lineas) {
    const porOrden = (a, b) => Number(b.activo) - Number(a.activo) || (a.orden ?? 0) - (b.orden ?? 0)
        || a.nombre.localeCompare(b.nombre, "es", { numeric: true });
    const grupos = [...lineas]
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, "es", { numeric: true }))
        .map((l) => {
            const suyos = equipos.filter((e) => e.subsistemaId === l.id).sort(porOrden);
            const motor = suyos.find((e) => e.activo && e.rolPar === "MOTOR");
            const bomba = suyos.find((e) => e.activo && e.rolPar === "BOMBA");
            const valvulas = suyos.filter((e) => e.activo && e.rolPar === "VALVULA").map((e) => e.nombre);
            return {
                key: `l-${l.id}`,
                linea: l,
                titulo: l.nombre,
                par: motor || bomba ? [motor?.nombre, bomba?.nombre].filter(Boolean).join(" + ") : "",
                // Las válvulas van en la línea pero no cuentan: el par está completo con motor y bomba.
                valvulas,
                parCompleto: !!(motor && bomba),
                equipos: suyos,
            };
        })
        .filter((g) => g.linea.activo || g.equipos.length);
    const sinLinea = equipos.filter((e) => e.subsistemaId == null || !lineas.some((l) => l.id === e.subsistemaId)).sort(porOrden);
    if (sinLinea.length || !grupos.length) grupos.push({ key: "sin", linea: null, titulo: "Sin línea", par: "", valvulas: [], parCompleto: false, equipos: sinLinea });
    return grupos;
}

/** «Línea 3» si ya hay 1 y 2 (cuenta también los «Subsistema N» de antes). */
export function proponerLinea(lineas) {
    const usados = lineas.filter((l) => l.activo).map((l) => Number((l.nombre.match(/(\d+)\s*$/) ?? [])[1])).filter(Boolean);
    let n = 1;
    while (usados.includes(n)) n += 1;
    return `Línea ${n}`;
}

/**
 * Lo que falta por llenar en una estación, para guiar la carga de datos: «3 equipos sin tipo · 2 sin serie ·
 * Línea 2: sin motor ni bomba · Línea 1: falta la bomba». `lineasEstacion` son las líneas (subsistemas) de la estación, tengan equipos o no.
 * Vacío si no falta nada.
 */
export function faltaPorLlenar(equiposEstacion, lineasEstacion = []) {
    const activos = equiposEstacion.filter((e) => e.activo);
    const sinTipo = activos.filter((e) => e.tipoEquipoId == null).length;
    const sinSerie = activos.filter((e) => !texto(e.serie)).length;
    // Una línea con solo uno de los dos dice cuál falta; sin ninguno, que faltan los dos.
    const sinPar = (lineasEstacion ?? [])
        .filter((l) => l.activo !== false)
        .map((l) => {
            const hayMotor = activos.some((e) => e.subsistemaId === l.id && e.rolPar === "MOTOR");
            const hayBomba = activos.some((e) => e.subsistemaId === l.id && e.rolPar === "BOMBA");
            if (hayMotor && hayBomba) return null;
            return `${l.nombre}: ${!hayMotor && !hayBomba ? "sin motor ni bomba" : hayMotor ? "falta la bomba" : "falta el motor"}`;
        })
        .filter(Boolean);
    return [
        sinTipo ? `${sinTipo} ${sinTipo === 1 ? "equipo" : "equipos"} sin tipo` : null,
        sinSerie ? `${sinSerie} sin serie` : null,
        ...sinPar,
    ].filter(Boolean).join(" · ");
}

/**
 * Lo de cada estación para la lista de Configuración: { [estacionId]: { lineas, equipos, falta } }.
 * Las líneas se cuentan aunque no tengan equipos (vienen de su propia lista); si no se pudo traer la lista,
 * se cuentan las que tienen equipos.
 * @param {Array} equipos todos los equipos
 * @param {Object} lineasPorEstacion { [estacionId]: subsistema[] } (puede faltar una estación)
 * @param {Array} estaciones para incluir también las que no tienen equipos
 */
export function resumenPorEstacion(equipos, lineasPorEstacion = {}, estaciones = []) {
    const todos = new Set([...estaciones.map((s) => s.id), ...equipos.map((e) => e.estacionId), ...Object.keys(lineasPorEstacion).map(Number)]);
    const r = {};
    for (const id of todos) {
        if (id == null) continue;
        const suyos = equipos.filter((e) => e.estacionId === id);
        const lineas = lineasPorEstacion[id];
        // Una estación sin equipos ni líneas no tiene nada que resumir (la lista muestra «—»).
        if (!suyos.length && !(lineas ?? []).length) continue;
        const activas = lineas ? lineas.filter((l) => l.activo !== false) : null;
        const conEquipos = new Set(suyos.filter((e) => e.activo && e.subsistemaId != null).map((e) => e.subsistemaId));
        // La lista de líneas más las que ya tienen equipos (por si la lista no las trajo).
        const ids = new Set([...(activas ?? []).map((l) => l.id), ...conEquipos]);
        r[id] = {
            lineas: ids.size,
            equipos: suyos.filter((e) => e.activo).length,
            falta: faltaPorLlenar(suyos, activas ?? []),
        };
    }
    return r;
}

const clave = (t) => String(t ?? "").trim().toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");

/**
 * Los tipos que se ofrecen a un equipo (prueba del tipo al límite 2026-12-23, B): los activos sin rol o del lugar del
 * equipo en su línea; sin lugar, todos. El que ya tiene se deja a la vista aunque no cuadre, para poder cambiarlo.
 */
export const tiposParaLugar = (tipos, rolPar, actualId) => (tipos ?? []).filter((t) =>
    String(t.id) === String(actualId ?? "") || (t.activo && (!t.rol || !rolPar || t.rol === rolPar)));

/** «Bomba horizontal es un tipo de bomba y este equipo es motor»; null si cuadra. */
export function tipoNoCuadra(tipo, rolPar) {
    if (!tipo?.rol || !rolPar || tipo.rol === rolPar) return null;
    return `«${tipo.nombre}» es un tipo de ${lugarTexto(tipo.rol).toLowerCase()} y este equipo es ${lugarTexto(rolPar).toLowerCase()} en su línea: elige un tipo de ${lugarTexto(rolPar).toLowerCase()} o uno sin rol.`;
}

/**
 * Lo que deja de preguntarse en las visitas al cambiar de tipo: los componentes del tipo anterior que no están (con
 * el mismo nombre y disciplina) en el nuevo. [{ codigo, nombre, componentes: ["Rodamientos", …] }], en el orden de
 * `disciplinas`.
 *
 * `suyos`: los conjuntos donde aparece el equipo (con sus elementos propios) y `rolPar`, su lugar en la línea. Con un
 * tipo que tiene componentes en la disciplina, lo del conjunto deja de preguntarse (una sola fuente por equipo,
 * CatalogoElementos.paraEquipo del backend): ponerle tipo a un equipo que no tenía también quita cosas, y se avisa.
 */
export function loQueDejaDePreguntarse(antes, nuevo, disciplinas, suyos = [], rolPar = null) {
    return (disciplinas ?? [])
        .map((d) => {
            const conjunto = suyos.find((c) => c.disciplina === d.codigo);
            const quedan = new Set(loQueSePregunta(nuevo, d.codigo, conjunto, rolPar).map(clave));
            return {
                codigo: d.codigo,
                nombre: d.nombre,
                componentes: loQueSePregunta(antes, d.codigo, conjunto, rolPar).filter((n) => !quedan.has(clave(n))),
            };
        })
        .filter((g) => g.componentes.length);
}

/** «Rodamientos del motor» y «Rodamientos de la bomba» son «rodamientos» (como CatalogoElementos.claveSinRol). */
const claveSinRol = (t) => clave(t).replace(/ (del motor|de la bomba)$/, "");
const deLosDos = (e) => !e.destino || e.destino === "AMBOS";

/**
 * Los elementos propios del conjunto que se le preguntan a un equipo (CatalogoElementos.propioValePara): sin componentes
 * de su tipo ahí, todos los suyos; con ellos, solo lo que es de la línea y no de la máquina.
 */
function propiosQueValen(delTipo, conjunto, rolPar) {
    const ya = new Set(delTipo.map(claveSinRol));
    return (conjunto?.elementos ?? [])
        .filter((e) => e.tipoEquipoId == null)
        .filter((e) => !(conjunto.esPar && rolPar && !deLosDos(e) && e.destino !== rolPar))
        .filter((e) => !delTipo.length || e.pasoPropio || e.piezaUnica || (conjunto.esPar && deLosDos(e) && !ya.has(claveSinRol(e.nombre))));
}

const componentesEn = (tipo, codigo) => (tipo?.componentes ?? []).filter((c) => (c.disciplinas ?? []).includes(codigo));

/** Los nombres de lo que se le pregunta en una disciplina a un equipo de ese tipo en ese conjunto. */
function loQueSePregunta(tipo, codigo, conjunto, rolPar) {
    const delTipo = componentesEn(tipo, codigo).map((c) => c.descripcion);
    const ya = new Set(delTipo.map(clave));
    return [...delTipo, ...propiosQueValen(delTipo, conjunto, rolPar).map((e) => e.nombre).filter((n) => !ya.has(clave(n)))];
}

/**
 * Las piezas de un equipo en un solo listado (28/12): primero los componentes de su tipo, después lo que se le pregunta
 * del conjunto donde lo revisan y al final las piezas solo suyas (V78). `suyos` son los conjuntos del equipo y `propias`,
 * sus piezas; si el tipo o el conjunto traen una con el mismo nombre que una suya, vale la suya (como en el servidor).
 * [{ key, componenteId (null = no es del tipo), propia (la pieza solo suya o null), nombre, codigo, cantidad, donde: [«Eléctrico», «F18»], medidas, repuestos, conjunto }]
 */
export function piezasDelEquipo(tipo, disciplinas, suyos = [], rolPar = null, propias = []) {
    const suyas = new Set((propias ?? []).map((p) => claveSinRol(p.descripcion)));
    const nombres = (lista) => [...new Set((lista ?? []).map((x) => x.nombre).filter(Boolean))];
    const delTipo = (tipo?.componentes ?? []).filter((c) => !suyas.has(claveSinRol(c.descripcion))).map((c) => {
        const en = (disciplinas ?? []).filter((d) => (c.disciplinas ?? []).includes(d.codigo)).map((d) => d.nombre);
        return {
            key: `t${c.id}`, componenteId: c.id, propia: null, nombre: c.descripcion, codigo: c.codigo ?? "", cantidad: c.cantidad ?? "",
            sePregunta: en.length > 0, donde: [...en, ...(c.saleEnF18 !== false ? ["F18"] : [])],
            medidas: nombres(c.medidas), repuestos: nombres(c.repuestos), conjunto: "",
        };
    });
    const delConjunto = (disciplinas ?? []).flatMap((d) => {
        const conjunto = suyos.find((c) => c.disciplina === d.codigo);
        return propiosQueValen(componentesEn(tipo, d.codigo).map((c) => c.descripcion), conjunto, rolPar).filter((e) => !suyas.has(claveSinRol(e.nombre))).map((e) => ({
            key: `c${conjunto.id}-${e.id}`, componenteId: null, propia: null, nombre: e.nombre, codigo: "", cantidad: "",
            sePregunta: true, donde: [d.nombre], medidas: nombres(e.medidas), repuestos: nombres(e.repuestos), conjunto: conjunto.nombre,
        }));
    });
    const soloSuyas = (propias ?? []).map((c) => {
        const en = (disciplinas ?? []).filter((d) => (c.disciplinas ?? []).includes(d.codigo) && suyos.some((x) => x.disciplina === d.codigo))
            .map((d) => d.nombre);
        return {
            key: `p${c.id}`, componenteId: null, propia: c, nombre: c.descripcion, codigo: c.codigo ?? "", cantidad: c.cantidad ?? "",
            sePregunta: en.length > 0, donde: [...en, ...(c.saleEnF18 !== false ? ["F18"] : [])],
            medidas: nombres(c.medidas), repuestos: nombres(c.repuestos), conjunto: "",
        };
    });
    return [...delTipo, ...delConjunto, ...soloSuyas];
}

/**
 * A quién se le pregunta un elemento propio del conjunto cuando ahí hay equipos con tipo: "todos" (es de la línea: paso
 * propio, pieza única o de los dos en un par), "algunos" (hay tipos que ya lo traen) o "sinTipo".
 */
export function aQuienSePregunta(elemento, { esPar = false, delTipo = [] } = {}) {
    if (elemento.pasoPropio || elemento.piezaUnica) return "todos";
    if (!esPar || !deLosDos(elemento)) return "sinTipo";
    return delTipo.some((e) => claveSinRol(e.nombre) === claveSinRol(elemento.nombre)) ? "algunos" : "todos";
}

/**
 * Los equipos activos del conjunto según de dónde salen sus preguntas: { porTipo: { [tipoId]: n }, conTipo, sinTipo }.
 * Uno cuyo tipo no trae nada a este conjunto cuenta sin tipo: se le preguntan los elementos propios.
 */
export function equiposPorFuente(equipos, delTipo) {
    const tiposAqui = new Set((delTipo ?? []).map((e) => e.tipoEquipoId));
    const r = { porTipo: {}, conTipo: 0, sinTipo: 0 };
    for (const e of (equipos ?? []).filter((x) => x.activo)) {
        if (!tiposAqui.has(e.tipoEquipoId)) r.sinTipo += 1;
        else {
            r.conTipo += 1;
            r.porTipo[e.tipoEquipoId] = (r.porTipo[e.tipoEquipoId] ?? 0) + 1;
        }
    }
    return r;
}

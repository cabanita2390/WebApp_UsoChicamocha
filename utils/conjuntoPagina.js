/**
 * Lógica de la página de un conjunto (Configuración › Conjuntos y equipos › Motores): sus datos, sus partes
 * y los equipos de cada estación. Funciones puras para probarlas sin la pantalla.
 */
import { vidaUtilAValor, valorAVidaUtil } from "./hojaVida.js";

/** Dirección de la página de un conjunto («nuevo» para crear), con la sección a abrir. */
export function rutaConjunto(id, { seccion, disciplina } = {}) {
    const q = new URLSearchParams();
    if (seccion) q.set("seccion", seccion);
    if (disciplina) q.set("disciplina", disciplina);
    const qs = q.toString();
    return `/subestaciones/configuracion/conjunto/${id}${qs ? `?${qs}` : ""}`;
}

/** Lo que se edita en «Datos» a partir del conjunto (o vacío para uno nuevo). */
export function datosDe(conjunto, disciplinaInicial = "") {
    return {
        nombre: conjunto?.nombre ?? "",
        disciplina: conjunto?.disciplina ?? disciplinaInicial,
        icono: conjunto?.icono ?? null,
        variosEquipos: !!conjunto?.variosEquipos,
        llevaHoras: !!conjunto?.llevaHoras,
        // Conjunto por par motor-bomba (V61): el operario elige la línea y cada elemento dice si es del motor o de la bomba.
        esPar: !!conjunto?.esPar,
        // V74: el tipo de los equipos que nacen con la primera visita ("" = ninguno); en un par, el del motor de la línea
        // nueva, y tipoEquipoBombaId el de su bomba.
        tipoEquipoId: conjunto?.tipoEquipoId != null ? String(conjunto.tipoEquipoId) : "",
        tipoEquipoBombaId: conjunto?.tipoEquipoBombaId != null ? String(conjunto.tipoEquipoBombaId) : "",
    };
}

/** Lo que se edita en «Elementos y repuestos»: los elementos del conjunto con su vida útil («Cambio total») y sus repuestos. */
export function partesDe(conjunto) {
    // Los que vienen de un tipo de equipo (V74) no se editan aquí ni se mandan al guardar.
    return (conjunto?.elementos ?? []).filter((e) => e.tipoEquipoId == null).map((e) => ({
        elementoId: e.id,
        nombre: e.nombre,
        pideDetalle: !!e.pideDetalle,
        provisional: !!e.provisional,
        vida: vidaUtilAValor(e),
        // V61: de quién es en un par («» = falta decirlo), su propio paso en el celular y la lista compartida que usa.
        destino: e.destino ?? "",
        pasoPropio: !!e.pasoPropio,
        // Compartido por el motor y la bomba pero UNA sola pieza (Acoplamiento): el celular no pregunta «¿En cuál?» en sus repuestos.
        piezaUnica: !!e.piezaUnica,
        usaLista: e.listaRepuestosId != null,
        listaRepuestosId: e.listaRepuestosId != null ? String(e.listaRepuestosId) : "",
        repuestos: (e.repuestos ?? []).map((r) => ({
            id: r.id,
            nombre: r.nombre,
            unidad: r.unidad ?? "unidad",
            vida: vidaUtilAValor(r),
            provisional: !!r.provisional,
        })),
        medidas: (e.medidas ?? []).map(medidaDe),
    }));
}

/** Una medida (D13) como la edita la página: números como texto y opciones una por línea. */
export function medidaDe(m = {}) {
    return {
        id: m.id ?? null,
        nombre: m.nombre ?? "",
        tipo: m.tipo ?? "NUMERO",
        unidad: m.unidad ?? "",
        minimo: m.minimo ?? "",
        maximo: m.maximo ?? "",
        entero: !!m.entero,
        opciones: (m.opciones ?? []).join("\n"),
        // «¿Antes o después?» (V61): texto libre; «» = sin grupo.
        grupo: m.grupo ?? "",
    };
}

const numeroONulo = (v) => (String(v ?? "").trim() === "" ? null : Number(String(v).replace(",", ".")));

/** Lo que se envía de una medida: solo los campos de su tipo. */
export function cuerpoMedida(m) {
    const base = { id: m.id, nombre: m.nombre.trim(), tipo: m.tipo, grupo: String(m.grupo ?? "").trim() || null };
    if (m.tipo === "NUMERO") {
        return { ...base, unidad: m.unidad.trim() || null, minimo: numeroONulo(m.minimo), maximo: numeroONulo(m.maximo), entero: !!m.entero };
    }
    if (m.tipo === "OPCION") {
        return { ...base, opciones: opcionesDe(m.opciones) };
    }
    return base;
}

/** Las opciones escritas una por línea, sin vacías. */
export const opcionesDe = (texto) =>
    String(texto ?? "")
        .split("\n")
        .map((o) => o.trim())
        .filter(Boolean);

/** Lo que falta para que una medida se pueda guardar; null si está bien (el servidor valida lo mismo). */
export function problemaMedida(m) {
    if (!String(m.nombre ?? "").trim()) return "Falta el nombre";
    if (m.tipo === "OPCION" && new Set(opcionesDe(m.opciones).map((o) => o.toLowerCase())).size < 2) return "Escribe al menos dos opciones, una por línea";
    if (m.tipo === "NUMERO") {
        const min = numeroONulo(m.minimo);
        const max = numeroONulo(m.maximo);
        if ((min !== null && Number.isNaN(min)) || (max !== null && Number.isNaN(max))) return "El mínimo y el máximo deben ser números";
        if (min !== null && max !== null && min > max) return "El mínimo es mayor que el máximo";
    }
    return null;
}

/**
 * Lo que se envía al guardar las partes, con las medidas de cada elemento (D13). Sin hoja de vida (conRepuestos = false) no se mandan repuestos y el
 * servidor no los toca (ni la vida útil del elemento, que viaja junto con los repuestos); los repuestos sin nombre (una fila vacía) no se envían.
 * V61: «¿De quién es?» solo en un par (fuera de un par no se toca); la lista compartida va con los repuestos (0 = piezas propias). Las piezas
 * propias se conservan aunque se use una lista: el celular ofrece las de la lista.
 */
export function cuerpoPartes(partes, conRepuestos, { esPar = false } = {}) {
    return partes.map((e) => ({
        elementoId: e.elementoId,
        nombre: e.nombre,
        // Con paso propio el celular no pide cómo está (2026-12-23): no se guarda un «pide detalle» que no se usa.
        pideDetalle: e.pasoPropio ? false : e.pideDetalle,
        pasoPropio: !!e.pasoPropio,
        ...(esPar ? { destino: e.destino ?? "", piezaUnica: piezaUnicaDe(e) } : {}),
        ...(conRepuestos
            ? {
                  ...valorAVidaUtil(e.vida),
                  listaRepuestosId: e.usaLista && e.listaRepuestosId ? Number(e.listaRepuestosId) : 0,
                  repuestos: (e.repuestos ?? [])
                      .filter((r) => String(r.nombre ?? "").trim())
                      .map((r) => ({ id: r.id, nombre: r.nombre.trim(), unidad: r.unidad, ...valorAVidaUtil(r.vida) })),
              }
            : {}),
        // Las medidas (D13) van siempre; una fila sin nombre (recién abierta) no se envía.
        medidas: (e.medidas ?? []).filter((m) => String(m.nombre ?? "").trim()).map(cuerpoMedida),
    }));
}

/** «Una sola pieza para motor y bomba» solo tiene sentido en un elemento de los dos (o aún sin decir de quién es). */
export const admitePiezaUnica = (e, esPar) => !!esPar && (!e?.destino || e.destino === "AMBOS");

/** Lo que se manda: si el elemento ya es solo del motor o de la bomba, deja de ser una pieza única. */
export const piezaUnicaDe = (e) => (e?.destino === "MOTOR" || e?.destino === "BOMBA" ? false : !!e?.piezaUnica);

/** «¿De quién es?» en un par motor-bomba. */
export const DESTINOS = [
    { value: "MOTOR", label: "Del motor" },
    { value: "BOMBA", label: "De la bomba" },
    { value: "AMBOS", label: "De los dos" },
];
export const destinoTexto = (d) => DESTINOS.find((x) => x.value === d)?.label ?? "Falta decirlo";

/** Los grupos («¿Antes o después?») que ya se usan en el conjunto, para ofrecerlos al escribir. */
export const gruposUsados = (partes) =>
    [...new Set(partes.flatMap((e) => (e.medidas ?? []).map((m) => String(m.grupo ?? "").trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

const conY = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/**
 * Lo que hace el operario con un elemento, en una frase, al pie de su detalle: «El operario lo marca en su propio paso,
 * anota Longitud (cm) y Anillos, y si cambió piezas elige de Rodamientos.»
 */
export function resumenElemento(e, { esPar = false, conRepuestos = false, listas = [] } = {}) {
    const medidas = (e.medidas ?? []).filter((m) => String(m.nombre ?? "").trim())
        .map((m) => (m.tipo === "NUMERO" && String(m.unidad ?? "").trim() ? `${m.nombre.trim()} (${m.unidad.trim()})` : m.nombre.trim()));
    const partes = [];
    if (medidas.length) partes.push(`anota ${conY(medidas)}`);
    // En su propio paso el celular solo pide las medidas.
    if (e.pideDetalle && !e.pasoPropio) partes.push("escribe cómo está");
    if (conRepuestos && !e.pasoPropio) {
        const lista = e.usaLista ? listas.find((l) => String(l.id) === String(e.listaRepuestosId)) : null;
        const propias = (e.repuestos ?? []).filter((r) => String(r.nombre ?? "").trim()).length;
        if (lista) partes.push(`si cambió piezas elige de ${lista.nombre}`);
        else if (!e.usaLista && propias) partes.push(`si cambió piezas elige entre ${propias === 1 ? "1 propia" : `${propias} propias`}`);
    }
    const de = esPar ? ({ MOTOR: "Es del motor. ", BOMBA: "Es de la bomba. ", AMBOS: "Es del motor y de la bomba. " }[e.destino] ?? "") : "";
    const frase = `El operario lo marca${e.pasoPropio ? " en su propio paso" : ""}`;
    if (!partes.length) return `${de}${frase}.`;
    if (partes.length === 1) return `${de}${frase} y ${partes[0]}.`;
    return `${de}${frase}, ${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}.`;
}

/** Cambió algo frente a lo guardado (para el punto «sin guardar» y para preguntar antes de salir). */
export const cambio = (a, b) => JSON.stringify(a) !== JSON.stringify(b);

/**
 * Estaciones con más de un equipo activo del conjunto, la que más primero: [{ estacion, cantidad }]. Mientras
 * haya alguna, «Hay varios por estación» no se puede desmarcar (el servidor también lo rechaza).
 */
export function estacionesConVarios(equipos) {
    const porEstacion = new Map();
    for (const e of equipos) {
        if (!e.activo) continue;
        porEstacion.set(e.estacionNombre, (porEstacion.get(e.estacionNombre) ?? 0) + 1);
    }
    return [...porEstacion.entries()]
        .filter(([, n]) => n > 1)
        .map(([estacion, cantidad]) => ({ estacion, cantidad }))
        .sort((a, b) => b.cantidad - a.cantidad || a.estacion.localeCompare(b.estacion, "es"));
}

/**
 * Grupos de la sección «Equipos»: una fila por estación con sus equipos (activos primero, en su orden).
 * conTodas: también las estaciones activas sin ningún equipo (en los conjuntos de uno por estación se ve cuáles faltan).
 */
export function gruposPorEstacion(equipos, estaciones, { conTodas = false } = {}) {
    const grupos = new Map();
    for (const s of estaciones) {
        if (conTodas && s.activa) grupos.set(s.id, { estacionId: s.id, estacionNombre: s.nombre, equipos: [] });
    }
    for (const e of equipos) {
        if (!grupos.has(e.estacionId)) grupos.set(e.estacionId, { estacionId: e.estacionId, estacionNombre: e.estacionNombre, equipos: [] });
        grupos.get(e.estacionId).equipos.push(e);
    }
    const porOrden = (a, b) => Number(b.activo) - Number(a.activo) || (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, "es", { numeric: true });
    return [...grupos.values()]
        .map((g) => ({ ...g, equipos: [...g.equipos].sort(porOrden), activos: g.equipos.filter((e) => e.activo).length }))
        .sort((a, b) => a.estacionNombre.localeCompare(b.estacionNombre, "es"));
}

/** «Motor eléctrico 3» → { base: «Motor eléctrico», numero: 3 }; sin número al final, numero = null. */
function partirNombre(nombre) {
    const m = String(nombre ?? "").trim().match(/^(.*?)[\s-]*(\d+)$/);
    return m ? { base: m[1].trim(), numero: Number(m[2]) } : { base: String(nombre ?? "").trim(), numero: null };
}

/**
 * Un equipo del conjunto, en singular: «Motores» → «Motor», «Gabinetes de potencia» → «Gabinete de potencia»,
 * «Luces» → «Luz», «Interruptores» → «Interruptor». Solo la primera palabra; lo que no parezca plural queda igual.
 */
export function enSingular(nombre) {
    const texto = String(nombre ?? "").trim();
    const [primera, ...resto] = texto.split(/\s+/);
    if (!primera || primera.length <= 3) return texto;
    let singular = primera;
    if (/iones$/i.test(primera)) singular = primera.slice(0, -5) + "ión";
    else if (/ces$/i.test(primera)) singular = primera.slice(0, -3) + "z";
    else if (/[rlndj]es$/i.test(primera)) singular = primera.slice(0, -2);
    else if (/[^s]s$/i.test(primera)) singular = primera.slice(0, -1);
    return [singular, ...resto].join(" ");
}

/**
 * El nombre que se propone para un equipo nuevo en una estación: el patrón que ya usan sus equipos
 * («Motor eléctrico 7» si hay del 1 al 6). Si no hay ninguno, el del conjunto en singular («Motor 1» en
 * «Motores»), y para uno por estación, el nombre del conjunto tal cual.
 */
export function proponerNombre(equiposDeEstacion, conjunto, todosLosEquipos = []) {
    if (!conjunto?.variosEquipos) return conjunto?.nombre ?? "";
    const conNumero = equiposDeEstacion.map((e) => partirNombre(e.nombre)).filter((p) => p.numero != null);
    const fuente = conNumero.length ? conNumero : todosLosEquipos.map((e) => partirNombre(e.nombre)).filter((p) => p.numero != null);
    if (!fuente.length) return `${enSingular(conjunto.nombre)} 1`;
    // La base más usada; el número sigue al mayor de esa estación.
    const cuenta = new Map();
    for (const p of fuente) cuenta.set(p.base, (cuenta.get(p.base) ?? 0) + 1);
    const base = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const mayor = Math.max(0, ...conNumero.filter((p) => p.base === base).map((p) => p.numero));
    return `${base} ${mayor + 1}`;
}

/**
 * ¿El nombre sigue el patrón de los demás de la estación? Si no («M7» entre «Motor eléctrico N»), se avisa:
 * con nombres mezclados el móvil ya no sabe preguntar «¿Cuál motor eléctrico?».
 */
export function sigueElPatron(nombre, equiposDeEstacion) {
    const bases = new Set(equiposDeEstacion.map((e) => partirNombre(e.nombre)).filter((p) => p.numero != null).map((p) => p.base.toLowerCase()));
    if (!bases.size) return true;
    const p = partirNombre(nombre);
    return p.numero != null && bases.has(p.base.toLowerCase());
}

/** Año fuera de rango (el servidor acepta 1900–2100). */
export const anioInvalido = (v) => v !== "" && v != null && (Number(v) < 1900 || Number(v) > 2100);

/** Es el aviso del servidor de que otra persona guardó el conjunto mientras se editaba (409 por versión). */
export const esChoqueDeVersion = (error) => error?.status === 409 && String(error.message ?? "").startsWith("Otra persona guardó cambios");

/**
 * Lo que encuentra el buscador de la lista: equipos por nombre o serie (con su conjunto y estación).
 * Se busca sin mayúsculas ni tildes; las series se comparan por contenido.
 */
export function buscarEquipos(equipos, conjuntos, q, max = 8) {
    const norm = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    const t = norm(q);
    if (t.length < 2) return [];
    const nombreConjunto = new Map(conjuntos.map((c) => [c.id, c.nombre]));
    return equipos
        .filter((e) => nombreConjunto.has(e.conjuntoId) && (norm(e.nombre).includes(t) || norm(e.serie).includes(t)))
        .slice(0, max)
        .map((e) => ({ ...e, conjuntoNombre: nombreConjunto.get(e.conjuntoId) }));
}

/** Series repetidas entre los resultados (dos placas iguales: hay que revisar). */
export function seriesRepetidas(equipos) {
    const vistas = new Map();
    for (const e of equipos) {
        const s = String(e.serie ?? "").trim();
        if (s) vistas.set(s, (vistas.get(s) ?? 0) + 1);
    }
    return [...vistas.entries()].filter(([, n]) => n > 1).map(([s]) => s);
}

/** Cómo nació un equipo, con palabras del usuario. */
export const ORIGEN_EQUIPO = { SCRIPT: "Carga inicial", ADMIN: "Configuración", PRIMERA_VISITA: "Primera visita" };

const CAMPOS_FICHA = ["codigo", "marca", "modelo", "potencia", "serie", "anioAdquisicion", "cargoResponsable"];

/**
 * «Sin ficha» si no tiene ningún dato; «Completa» si tiene todos los de la placa (marca, modelo,
 * potencia, serie y año); si no, «Parcial» (y faltaEnFicha dice cuáles faltan).
 */
export function estadoFicha(e) {
    const n = CAMPOS_FICHA.filter((k) => e[k] != null && e[k] !== "").length + (e.tieneManual != null ? 1 : 0);
    return n === 0 ? "Sin ficha" : faltaEnFicha(e).length === 0 ? "Completa" : "Parcial";
}

/** Los datos principales de la placa que aún faltan, en palabras del usuario: «modelo, año». */
const PRINCIPALES = [["marca", "marca"], ["modelo", "modelo"], ["potencia", "potencia"], ["serie", "serie"], ["anioAdquisicion", "año"]];
export function faltaEnFicha(e) {
    return PRINCIPALES.filter(([k]) => e[k] == null || e[k] === "").map(([, etiqueta]) => etiqueta);
}

const PREFIJO_CONJUNTO = "#/subestaciones/configuracion/conjunto/";

/** ¿Este hash (con «#») sigue siendo la página de un conjunto? Cambiar de sección o de equipo (?query) no es salir. */
export function esHashDeConjunto(hash) {
    return typeof hash === "string" && hash.startsWith(PREFIJO_CONJUNTO);
}

/** De «#/ruta?x=1» a «/ruta?x=1», lo que recibe `push` de svelte-spa-router. */
export function rutaDeHash(hash) {
    return typeof hash === "string" && hash.startsWith("#") ? hash.slice(1) : hash;
}

const miles = (n) => String(Math.trunc(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** Cada cuánto se cambia algo completo: «cada 6 meses», «cada 1 mes», «cada 2.000 h»; null si no tiene. Acepta { vidaUtilMeses, vidaUtilHoras }. */
export function textoVidaUtil({ vidaUtilMeses, vidaUtilHoras } = {}) {
    if (vidaUtilMeses > 0) return `cada ${miles(vidaUtilMeses)} ${vidaUtilMeses === 1 ? "mes" : "meses"}`;
    if (vidaUtilHoras > 0) return `cada ${miles(vidaUtilHoras)} h`;
    return null;
}

/** Lo mismo desde el valor del editor («m6» / «h2000» / «»). */
export const textoVidaUtilDeValor = (valor) => textoVidaUtil(valorAVidaUtil(valor));

/**
 * Resumen de la vida útil del «Cambio total» de los elementos de un conjunto, para la lista:
 * { total, con, texto: «3 de 5 elementos con vida útil» | «Sin vida útil definida», detalle: «Borneras: cada 6 meses · …» }.
 */
export function resumenVidaUtil(elementos = []) {
    const lista = elementos ?? [];
    const con = lista.map((e) => ({ nombre: e.nombre, texto: textoVidaUtil(e) })).filter((e) => e.texto);
    return {
        total: lista.length,
        con: con.length,
        texto: con.length
            ? `${con.length} de ${lista.length} ${lista.length === 1 ? "elemento" : "elementos"} con vida útil`
            : "Sin vida útil definida",
        detalle: con.map((e) => `${e.nombre}: ${e.texto}`).join(" · "),
    };
}

/**
 * Los otros conjuntos que tienen este mismo elemento (el nombre se comparte: cambiarlo en uno lo cambia en todos).
 * @param {number|null} elementoId el elemento del catálogo; null si es nuevo
 * @param {Array<{id, nombre, elementos}>} conjuntos todos los de Configuración
 * @param {number|string|null} conjuntoId el conjunto que se está editando
 * @returns {string[]} nombres de conjunto, sin repetir
 */
export function conjuntosConElemento(elementoId, conjuntos, conjuntoId) {
    if (elementoId == null) return [];
    const nombres = (conjuntos ?? [])
        .filter((c) => String(c.id) !== String(conjuntoId) && (c.elementos ?? []).some((e) => e.id === elementoId))
        .map((c) => c.nombre);
    return [...new Set(nombres)];
}

/** «#/ruta?creado=1&seccion=partes» → «#/ruta?seccion=partes» (sin el parámetro; sin «?» si no queda nada). */
export function hashSinParametro(hash, nombre) {
  const i = (hash ?? "").indexOf("?");
  if (i < 0) return hash ?? "";
  const params = new URLSearchParams(hash.slice(i + 1));
  params.delete(nombre);
  const resto = params.toString();
  return resto ? `${hash.slice(0, i)}?${resto}` : hash.slice(0, i);
}

export const AVISO_SIN_ELEMENTOS = "Sin elementos: el técnico no tendrá qué marcar";

/**
 * true si el conjunto no tiene ningún elemento confirmado (los «por revisar» que escribió un operario con
 * «Otro» no cuentan): el técnico no tendría qué marcar. Un conjunto inactivo nunca avisa.
 */
export function sinElementosConfirmados(conjunto) {
  if (!conjunto || conjunto.activa === false) return false;
  return !(conjunto.elementos ?? []).some((e) => !e.provisional);
}

/**
 * Cuántos equipos activos hay de un conjunto «Uno por estación» y cuántos de ellos nacieron con la primera
 * visita. Un equipo cuenta en el conjunto de origen (`conjuntoId`) y en los demás donde aparece (`conjuntoIds`, D10).
 * Devuelve { total, estaciones, primeraVisita }.
 */
export function resumenEquiposConjunto(equipos, conjuntoId) {
  const propios = (equipos ?? []).filter(
    (e) => e.activo && (e.conjuntoId === conjuntoId || (e.conjuntoIds ?? []).includes(conjuntoId)),
  );
  return {
    total: propios.length,
    estaciones: new Set(propios.map((e) => e.estacionId)).size,
    primeraVisita: propios.filter((e) => e.origen === "PRIMERA_VISITA").length,
  };
}

/** «2 equipos en 2 estaciones · 1 con la primera visita» (solo detalla los que de verdad nacieron así). */
export function textoEquiposConjunto({ total, estaciones, primeraVisita }) {
  const s = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
  const base = `${s(total, "equipo", "equipos")} en ${s(estaciones, "estación", "estaciones")}`;
  return primeraVisita ? `${base} · ${primeraVisita} con la primera visita` : base;
}

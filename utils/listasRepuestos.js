/**
 * Listas de repuestos compartidas (V61): «Rodamientos» la usan el motor y la bomba de cada Motor-Bomba. Las piezas
 * propias de un elemento no van aquí: se editan en el elemento. Funciones puras para probarlas sin la pantalla.
 */
import { vidaUtilAValor, valorAVidaUtil } from "./hojaVida.js";

/** Las referencias como se editan: las por revisar primero (es lo que hay que atender), luego en su orden. */
export function referenciasDe(lista) {
    const filas = (lista?.repuestos ?? []).map((r, i) => ({
        id: r.id ?? null,
        nombre: r.nombre ?? "",
        unidad: r.unidad ?? "unidad",
        vida: vidaUtilAValor(r),
        provisional: !!r.provisional,
        // Cuántas visitas la usaron y quién la escribió y cuándo (solo en las por revisar): los pone el back.
        visitas: r.visitas ?? null,
        operario: r.operario ?? null,
        fecha: r.fecha ?? null,
        i,
    }));
    return filas.sort((a, b) => Number(b.provisional) - Number(a.provisional) || a.i - b.i).map(({ i, ...r }) => r);
}

export const referenciaVacia = () => ({ id: null, nombre: "", unidad: "unidad", vida: "", provisional: false, visitas: null, operario: null, fecha: null });

/** Lo que se envía: la lista completa de referencias (reemplaza la anterior), sin filas vacías. */
export const cuerpoLista = ({ disciplina, nombre, referencias }) => ({
    disciplina,
    nombre: String(nombre ?? "").trim(),
    repuestos: referencias
        .filter((r) => String(r.nombre ?? "").trim())
        .map((r) => ({ id: r.id, nombre: r.nombre.trim(), unidad: r.unidad, ...valorAVidaUtil(r.vida) })),
});

/** Por revisar de una lista (lo escribió un operario con «Otro»). */
export const porRevisarDe = (lista) => (lista?.repuestos ?? []).filter((r) => r.provisional).length;

/**
 * Clave para reconocer la misma referencia aunque cambien guiones, espacios, puntos o mayúsculas
 * («6313 C3» = «6313-c3»). Sirve para sugerir con cuál unir una escrita a mano.
 */
export const claveReferencia = (t) =>
    String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s\-_.\/]+/g, "");

/** La confirmada que parece la misma que una escrita a mano, o null. */
export function parecida(r, referencias) {
    const k = claveReferencia(r.nombre);
    return referencias.find((o) => o.id && !o.provisional && o.id !== r.id && claveReferencia(o.nombre) === k) ?? null;
}

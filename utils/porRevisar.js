/**
 * «Por revisar» (V61): lo que los operarios escribieron a mano en el celular. Referencias («Otro» en Repuestos),
 * elementos («Otro» en ¿Qué revisaste?) y críticos escritos (pregunta 21). Funciones puras para la página.
 */
import { disciplinaLabel } from "../stores/disciplinas.js";
import { claveReferencia } from "./listasRepuestos.js";
import { vidaUtilAValor, valorAVidaUtil } from "./hojaVida.js";

export const FILTROS = [
    { id: "todo", label: "Todo" },
    { id: "ref", label: "Repuestos" },
    { id: "elem", label: "Elementos" },
    { id: "crit", label: "Críticos escritos" },
];

const DESTINO = { MOTOR: "va al motor", BOMBA: "va a la bomba", AMBOS: "va al motor y a la bomba" };

/** «Eléctrico › Motores › Rodamientos», y «va a la bomba» si es de un par. */
const donde = (x) => [disciplinaLabel(x.disciplina), x.conjunto, x.elemento].filter(Boolean).join(" › ");

/** Fecha corta «12/12/2026» (las fechas llegan como «2026-12-12»). */
export function fechaCorta(iso) {
    const m = String(iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** Una tabla con todo: [{ key, tipo, escrito, que, donde, va, quien }] en el orden Referencias · Elementos · Críticos. */
export function filasPorRevisar(datos) {
    if (!datos) return [];
    return [
        ...(datos.repuestos ?? []).map((r) => ({
            key: `ref-${r.id}`, tipo: "ref", item: r, escrito: r.nombre,
            que: r.lista ? `Referencia de la lista «${r.lista}»` : "Pieza propia del elemento",
            donde: donde(r), va: "", quien: [r.operario, fechaCorta(r.fecha)].filter(Boolean).join(" · "),
        })),
        ...(datos.elementos ?? []).map((e) => ({
            key: `elem-${e.conjuntoElementoId}`, tipo: "elem", item: e, escrito: e.elemento,
            que: "Elemento nuevo", donde: [disciplinaLabel(e.disciplina), e.conjunto].filter(Boolean).join(" › "),
            va: DESTINO[e.destino] ?? "", quien: [e.operario, fechaCorta(e.fecha)].filter(Boolean).join(" · "),
        })),
        ...(datos.criticos ?? []).map((c) => ({
            key: `crit-${c.ejecucionId}`, tipo: "crit", item: c, escrito: c.texto,
            que: "Crítico escrito", donde: [disciplinaLabel(c.disciplina), c.estacion].filter(Boolean).join(" › "),
            va: "", quien: [c.operario, fechaCorta(c.fecha)].filter(Boolean).join(" · "),
        })),
    ];
}

/** Cuántas hay de cada filtro: { todo, ref, elem, crit }. */
export function cuentas(datos) {
    const ref = (datos?.repuestos ?? []).length;
    const elem = (datos?.elementos ?? []).length;
    const crit = (datos?.criticos ?? []).length;
    return { todo: ref + elem + crit, ref, elem, crit };
}

/** El aviso de arriba de Configuración: «Hay 5 cosas escritas a mano por revisar». Vacío si no hay ninguna. */
export function avisoPorRevisar(datos) {
    const n = datos?.total ?? cuentas(datos).todo;
    if (!n) return "";
    return n === 1 ? "Hay 1 cosa escrita a mano por revisar" : `Hay ${n} cosas escritas a mano por revisar`;
}

/** Las confirmadas del mismo elemento o lista con las que se puede unir una referencia: [{ id, nombre }]. */
export const opcionesDe = (f) => (f?.tipo === "ref" ? (f.item?.opciones ?? []) : []);

/** La opción que parece la misma que lo escrito (sin tildes, guiones ni mayúsculas), o null: «Es «6313-C3»». */
export function parecidaDe(f) {
    const k = claveReferencia(f?.escrito);
    return opcionesDe(f).find((o) => claveReferencia(o.nombre) === k) ?? null;
}

/** Las demás opciones, para el selector «Es…» (sin la parecida, que ya tiene su botón). */
export function otrasOpcionesDe(f) {
    const p = parecidaDe(f);
    return opcionesDe(f).filter((o) => o.id !== p?.id);
}

/** Pregunta antes de unir una pieza escrita por un operario con una que ya existe (no se puede deshacer). */
export const confirmacionUnir = (escrito, destino) =>
  `¿Unir «${escrito}» con «${destino}»? Las visitas que la usaron pasan a «${destino}». No se puede deshacer.`;


/** Texto de la opción vacía al confirmar: sin vida útil el sistema no avisa cuándo cambiarla. */
export const SIN_VIDA_UTIL = "Sin vida útil (no avisará cuándo cambiarlo)";

/** Lo que se muestra elegido al confirmar una referencia: su vida útil actual («m6», «h2000») o «» si no tiene. */
export const vidaInicialDe = (f) => vidaUtilAValor(f?.item ?? {});

/** Cuerpo del PATCH /repuestos/{id}/confirmar. Siempre `cambiarVidaUtil: true`: lo elegido (incluso «sin vida útil») se guarda. */
export const cuerpoConfirmarRepuesto = (nombre, vida) => ({ nombre, ...valorAVidaUtil(vida), cambiarVidaUtil: true });

/** La nota de abajo de la tabla: «Es …» solo se nombra si alguna fila de verdad lo ofrece. */
export function notaPorRevisar(filas) {
    const hayEs = (filas ?? []).some((f) => f.tipo === "ref" && opcionesDe(f).length > 0);
    return `«Confirmar» la deja tal como la escribió el operario${hayEs ? "; «Es …» la une con la que ya existe (las visitas viejas quedan con la buena)" : ""}; «Corregir →» abre su lista o su conjunto para cambiarle el nombre.`;
}

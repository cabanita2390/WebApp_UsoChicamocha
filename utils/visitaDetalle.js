/**
 * Página de una visita de estaciones (detalle de ejecución): lo de cada equipo junto en una tarjeta.
 * El back manda por separado los elementos marcados, los repuestos y las horas; aquí se reúnen por
 * equipo (o por conjunto, si el conjunto no tiene equipos) para que una fila sea un elemento con su
 * estado, su problema, lo medido y el repuesto que se le cambió. Sirve igual para las 3 disciplinas:
 * Civil no trae nada de esto y la página no muestra la sección.
 */
import { algunaFueraDeRango, cantidadTexto, estadoElemento, horasTexto, medidasTexto } from './hojaVida.js';
import { fechaCorta } from './cronograma.js';

const SIN_CONJUNTO = 'sin';

/**
 * Las tarjetas de «Qué se hizo», en el orden de los conjuntos de la visita.
 * Cada una: { clave, titulo, subtitulo, trabajados[], revisados[], horas, soloCalificado, soloHoras, vacia }.
 * Cada fila: { clave, nombre, detalle, critico, problema, que, estado, medidas, fueraDeRango, revisado, repuestos[] }.
 */
export function tarjetasDeVisita(e) {
    if (!e) return [];
    const tarjetas = new Map();
    const tarjeta = (clave, base) => {
        if (!tarjetas.has(clave)) tarjetas.set(clave, { clave, filas: [], horas: null, ...base });
        return tarjetas.get(clave);
    };
    const conjuntos = e.conjuntos ?? [];
    const elementos = e.elementos ?? [];
    // Por id; un registro viejo con el nombre del equipo y sin id se agrupa por el nombre.
    const delEquipo = (id, nombre, conjuntoNombre) =>
        tarjeta(id != null ? `e${id}` : `n${nombre}`, { titulo: nombre, subtitulo: conjuntoNombre && conjuntoNombre !== nombre ? conjuntoNombre : null });

    for (const c of conjuntos) {
        const { sueltos: suyos, delPar } = separarDelPar(elementos.filter((m) => m.conjuntoId === c.id));
        if (!suyos.length && !delPar.length) tarjeta(`c${c.id}`, { titulo: c.nombre, subtitulo: null });
        for (const m of suyos) {
            const t = m.equipoId != null || m.equipoNombre ? delEquipo(m.equipoId, m.equipoNombre ?? c.nombre, c.nombre)
                : tarjeta(`c${c.id}`, { titulo: c.nombre, subtitulo: null });
            t.filas.push(fila(m));
        }
        for (const marcas of delPar) {
            tarjeta(`p${c.id}-${marcas[0].subsistemaId ?? ''}`, {
                titulo: marcas.map((m) => m.equipoNombre).filter(Boolean).join(' y '), subtitulo: c.nombre,
            }).filas.push(fila(marcas[0]));
        }
    }
    if (e.conjuntoOtro) tarjeta('otro', { titulo: `Otro: ${e.conjuntoOtro}`, subtitulo: null });

    // Visitas anteriores al ajuste: elementos sin conjunto, en su propio grupo al final.
    const sueltos = elementos.filter((m) => m.conjuntoId == null || !conjuntos.some((c) => c.id === m.conjuntoId));
    for (const m of sueltos) tarjeta(SIN_CONJUNTO, { titulo: 'Sin conjunto', subtitulo: null }).filas.push(fila(m));
    if (e.elementoOtro) {
        tarjeta(SIN_CONJUNTO, { titulo: 'Sin conjunto', subtitulo: null }).filas.push(fila({ nombre: `Otro: ${e.elementoOtro}` }));
    }

    // Cada repuesto en la fila de su elemento; si el elemento no se marcó, una fila propia.
    for (const r of e.repuestos ?? []) {
        const t = r.equipoId != null ? delEquipo(r.equipoId, r.equipoNombre, r.conjuntoNombre)
            : r.conjuntoId != null ? tarjeta(`c${r.conjuntoId}`, { titulo: r.conjuntoNombre ?? 'Sin conjunto', subtitulo: null })
                : tarjeta(SIN_CONJUNTO, { titulo: 'Sin conjunto', subtitulo: null });
        let f = t.filas.find((x) => x.elementoId === r.elementoId && (r.conjuntoId == null || x.conjuntoId === r.conjuntoId));
        if (!f) {
            f = fila({ id: r.elementoId, nombre: r.elementoNombre, conjuntoId: r.conjuntoId });
            t.filas.push(f);
        }
        f.repuestos.push(repuesto(r));
    }

    // Las horas van en el encabezado del equipo; si en el equipo no se marcó nada, su tarjeta solo las muestra.
    for (const l of e.lecturasHoras ?? []) {
        delEquipo(l.equipoId, l.equipoNombre, null).horas = { texto: horasTexto(l.horas), sospechosa: !!l.sospechosa };
    }

    return [...tarjetas.values()].map((t) => {
        const trabajados = t.filas.filter((f) => !f.revisado);
        const revisados = t.filas.filter((f) => f.revisado);
        const { filas, ...resto } = t;
        return {
            ...resto,
            trabajados,
            revisados,
            soloCalificado: !trabajados.length && revisados.length > 0,
            soloHoras: !filas.length && !!t.horas,
            vacia: !filas.length && !t.horas,
        };
    });
}

/**
 * Lo que se midió en el par motor-bomba (la alineación) se guarda en los dos equipos, pero es una sola medición: sale
 * una vez, en el grupo «Motor 1 y Bomba 1», como en el formulario. Lo demás sigue en el grupo de su equipo.
 */
function separarDelPar(marcas) {
    const grupos = new Map();
    for (const m of marcas) {
        if (!m.esPar || m.intervenido === false || !m.medidas?.length) continue;
        const clave = `${m.id}|${m.subsistemaId ?? ''}|${medidasTexto(m.medidas)}`;
        grupos.set(clave, [...(grupos.get(clave) ?? []), m]);
    }
    const delPar = [...grupos.values()].filter((g) => g.length > 1);
    return { delPar, sueltos: marcas.filter((m) => !delPar.some((g) => g.includes(m))) };
}

function fila(m) {
    return {
        clave: `${m.conjuntoId ?? SIN_CONJUNTO}-${m.id ?? m.nombre}`,
        elementoId: m.id ?? null,
        conjuntoId: m.conjuntoId ?? null,
        subsistemaId: m.subsistemaId ?? null,
        nombre: m.nombre,
        detalle: m.detalle ?? null,
        critico: !!m.critico,
        problema: !!m.conHallazgo,
        que: m.hallazgoDetalle ?? null,
        estado: estadoElemento(m.estado),
        medidas: medidasTexto(m.medidas),
        fueraDeRango: algunaFueraDeRango(m.medidas),
        // false = solo se calificó cómo está, no se trabajó en él (V68); null/ausente = se intervino.
        revisado: m.intervenido === false,
        repuestos: [],
    };
}

function repuesto(r) {
    const proximo = r.proximoCambioFecha ? `Próximo cambio: ${fechaCorta(r.proximoCambioFecha)}`
        : r.proximoCambioHoras ? `Próximo cambio: a las ${horasTexto(r.proximoCambioHoras)}` : null;
    return {
        clave: r.id,
        texto: `${r.elementoCompleto ? 'Cambio total' : r.repuestoNombre} · ${cantidadTexto(r.cantidad, r.unidad)}`,
        proximo,
        porRevisar: !!r.porRevisar,
    };
}

/** Qué columnas usa la visita: las que ningún elemento llena no se muestran (Eléctrico no tiene estado ni medidas). */
export function columnasDeVisita(tarjetas) {
    const filas = tarjetas.flatMap((t) => [...t.trabajados, ...t.revisados]);
    return {
        estado: filas.some((f) => f.estado),
        problema: filas.some((f) => f.problema),
        medidas: filas.some((f) => f.medidas),
        repuesto: filas.some((f) => f.repuestos.length),
    };
}

/** Clave de un elemento de la visita: él + su conjunto (+ su línea si la trae). Un compartido repartido al motor y a la bomba es uno. */
const claveElemento = (f) => `${f.elementoId ?? f.nombre}|${f.conjuntoId ?? ''}|${f.subsistemaId ?? ''}`;

/** Cuántos elementos DISTINTOS hay en la lista (no filas por equipo). */
export function contarDistintos(filas) {
    return new Set((filas ?? []).map(claveElemento)).size;
}

/** Cuántos elementos distintos de toda la visita quedaron «solo revisados» (un compartido de motor y bomba cuenta una vez). */
export const totalRevisadosDistintos = (tarjetas) => contarDistintos((tarjetas ?? []).flatMap((t) => t.revisados));

/**
 * Aclaración del total cuando los grupos suman más (QA ronda 4: «4 + 7» con «8 en total»): lo compartido del motor
 * y la bomba sale en el grupo de cada uno, pero en el total cuenta una vez. Vacío si suman lo mismo.
 */
export function notaCompartidosRevisados(tarjetas) {
    const sumaGrupos = (tarjetas ?? []).reduce((n, t) => n + contarDistintos(t.revisados), 0);
    return sumaGrupos > totalRevisadosDistintos(tarjetas)
        ? ' (lo compartido del motor y la bomba sale en los dos grupos y aquí cuenta una vez)'
        : '';
}

/**
 * Lo que dice el encabezado de un grupo: «4 trabajados · 7 solo revisados». Cuenta igual que el total de
 * la visita (elementos distintos; trabajado = intervenido, solo revisado = intervenido false).
 */
export function conteoDeGrupo(t) {
    const trabajados = contarDistintos(t?.trabajados);
    const revisados = contarDistintos(t?.revisados);
    return [
        trabajados ? `${trabajados} ${trabajados === 1 ? 'trabajado' : 'trabajados'}` : null,
        revisados ? `${revisados} ${revisados === 1 ? 'solo revisado' : 'solo revisados'}` : null,
    ].filter(Boolean).join(' · ');
}

/** «6 solo revisados · 5 Bueno, 1 Regular». */
export function resumenRevisados(revisados) {
    const n = contarDistintos(revisados);
    const cuenta = new Map();
    const vistos = new Set();
    for (const f of revisados) {
        if (vistos.has(claveElemento(f))) continue;
        vistos.add(claveElemento(f));
        if (f.estado) cuenta.set(f.estado.label, (cuenta.get(f.estado.label) ?? 0) + 1);
    }
    const estados = ['Bueno', 'Regular', 'Malo'].filter((l) => cuenta.has(l)).map((l) => `${cuenta.get(l)} ${l}`);
    return `${n} solo revisado${n === 1 ? '' : 's'}${estados.length ? ` · ${estados.join(', ')}` : ''}`;
}

/**
 * Conjuntos de la visita cuyas marcas quedaron sin equipo (no entran en ninguna hoja de vida).
 * Solo cuenta en disciplinas que usan equipos. Devuelve { conjuntos[], todos }: `todos` si ninguna marca
 * de conjunto tiene equipo; `conjuntos` son los nombres de los afectados (sin repetir).
 */
export function marcasSinEquipo(e, usaEquipos) {
    const vacio = { conjuntos: [], todos: false };
    if (!usaEquipos || !e) return vacio;
    const marcas = (e.elementos ?? []).filter((m) => m.conjuntoId != null);
    const sin = marcas.filter((m) => m.equipoId == null);
    if (!sin.length) return vacio;
    const nombres = new Map((e.conjuntos ?? []).map((c) => [c.id, c.nombre]));
    const lista = [...new Set(sin.map((m) => m.conjuntoNombre ?? nombres.get(m.conjuntoId) ?? 'Sin nombre'))];
    return { conjuntos: lista, todos: sin.length === marcas.length };
}

/** Texto del aviso «Sin equipo»; null si no hay nada que avisar. */
export function avisoSinEquipo(info) {
    if (!info?.conjuntos.length) return null;
    const base = 'Sin equipo: no está en ninguna hoja de vida';
    return info.todos ? base : `${base} (${info.conjuntos.join(', ')})`;
}

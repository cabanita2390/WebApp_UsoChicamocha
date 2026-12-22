/**
 * Textos y reglas de la hoja de vida (V55) que la web muestra igual en la tabla, el modal y
 * Configuración. Los nombres de elementos y repuestos siempre vienen del back (catálogo): aquí solo
 * van los estados y las opciones de vida útil.
 */
import { fechaCorta } from './cronograma.js';

/** Estado de un equipo (lo calcula el back), con la clase de .sub-badge y la explicación de la leyenda. */
export const ESTADO_EQUIPO = {
    HALLAZGO_ABIERTO: { clase: 'bad', label: 'Hallazgo abierto', ayuda: 'una visita reportó un problema y aún no se cierra' },
    REPUESTO_POR_CAMBIAR: { clase: 'warn', label: 'Repuesto por cambiar', ayuda: 'llegó o pasó la fecha de cambio' },
    ALINEACION_FUERA: { clase: 'warn', label: 'Alineación fuera de tolerancia', ayuda: 'la última alineación no quedó dentro' },
    SIN_VISITAS: { clase: 'neu', label: 'Sin visitas', ayuda: 'nadie lo ha revisado este año' },
    SIN_NOVEDAD: { clase: 'ok', label: 'Sin novedad', ayuda: 'nada pendiente' },
};

/** Orden de la leyenda (el mismo de la tabla: lo que necesita atención primero). */
export const ORDEN_ESTADOS = ['HALLAZGO_ABIERTO', 'REPUESTO_POR_CAMBIAR', 'ALINEACION_FUERA', 'SIN_NOVEDAD', 'SIN_VISITAS'];

export const estadoEquipo = (codigo) => ESTADO_EQUIPO[codigo] ?? ESTADO_EQUIPO.SIN_NOVEDAD;

/** ¿Necesita atención? (filtro rápido de la tabla) */
export const necesitaAtencion = (codigo) => codigo === 'HALLAZGO_ABIERTO' || codigo === 'REPUESTO_POR_CAMBIAR' || codigo === 'ALINEACION_FUERA';

/** Estado de un repuesto cambiado (pestaña Repuestos del modal). */
export const ESTADO_REPUESTO = {
    VENCIDO: { clase: 'bad', label: 'Vencido' },
    ESTE_MES: { clase: 'warn', label: 'Este mes' },
    AL_DIA: { clase: 'ok', label: 'Al día' },
    SIN_FECHA: { clase: 'neu', label: 'Sin fecha' },
    REEMPLAZADO: { clase: 'neu', label: 'Ya se volvió a cambiar' },
};

export const estadoRepuesto = (codigo) => ESTADO_REPUESTO[codigo] ?? ESTADO_REPUESTO.SIN_FECHA;

/**
 * «Sílica gel · 12/04/2026 (vencido)», «Ventilador · 3240 horas»; null si no hay próximo cambio.
 * @param {{ repuestoNombre, fecha, horas, vencido, esteMes }} p
 */
export function proximoCambioTexto(p) {
    if (!p) return null;
    const cuando = p.fecha ? fechaCorta(p.fecha) : `${Number(p.horas).toLocaleString('es-CO')} horas`;
    return `${p.repuestoNombre} · ${cuando}${p.vencido ? ' (vencido)' : p.esteMes ? ' (este mes)' : ''}`;
}

/** Clase de color del próximo cambio: rojo si venció, ámbar si vence este mes. */
export const proximoCambioClase = (p) => (!p ? '' : p.vencido ? 'bad' : p.esteMes ? 'warn' : '');

/**
 * Opciones de «Cambiar cada» en Configuración. El valor es «m6» (meses) o «h2000» (horas); «» = sin fecha.
 */
export const OPCIONES_VIDA_UTIL = [
    { value: '', label: 'Sin fecha' },
    { value: 'm1', label: '1 mes' },
    { value: 'm2', label: '2 meses' },
    { value: 'm3', label: '3 meses' },
    { value: 'm6', label: '6 meses' },
    { value: 'm12', label: '1 año' },
    { value: 'm24', label: '2 años' },
    { value: 'm36', label: '3 años' },
    { value: 'h500', label: '500 horas' },
    { value: 'h1000', label: '1.000 horas' },
    { value: 'h2000', label: '2.000 horas' },
    { value: 'h4000', label: '4.000 horas' },
    { value: 'h8000', label: '8.000 horas' },
];

/** { vidaUtilMeses, vidaUtilHoras } → «m6» / «h2000» / «». */
export function vidaUtilAValor({ vidaUtilMeses, vidaUtilHoras } = {}) {
    if (vidaUtilMeses) return `m${vidaUtilMeses}`;
    if (vidaUtilHoras) return `h${vidaUtilHoras}`;
    return '';
}

/** «m6» → { vidaUtilMeses: 6, vidaUtilHoras: null }. */
export function valorAVidaUtil(valor) {
    const m = /^([mh])(\d+)$/.exec(valor ?? '');
    if (!m) return { vidaUtilMeses: null, vidaUtilHoras: null };
    const n = Number(m[2]);
    return m[1] === 'm' ? { vidaUtilMeses: n, vidaUtilHoras: null } : { vidaUtilMeses: null, vidaUtilHoras: n };
}

/** Las opciones de vida útil más el valor actual si no está en la lista (p. ej. 5 meses cargado por script). */
export function opcionesVidaUtil(valorActual, sinLabel) {
    const base = sinLabel ? OPCIONES_VIDA_UTIL.map((o) => (o.value === '' ? { ...o, label: sinLabel } : o)) : OPCIONES_VIDA_UTIL;
    if (!valorActual || OPCIONES_VIDA_UTIL.some((o) => o.value === valorActual)) return base;
    const { vidaUtilMeses, vidaUtilHoras } = valorAVidaUtil(valorActual);
    const label = vidaUtilMeses ? `${vidaUtilMeses} meses` : `${Number(vidaUtilHoras).toLocaleString('es-CO')} horas`;
    return [...base, { value: valorActual, label }];
}

/** Marca de la opción «Otro…» del selector de vida útil (no es un valor guardable). */
export const VIDA_OTRO = '__otro';

/** («5000», 'horas') → «h5000»; null si no es un entero positivo. Para la opción «Otro…». */
export function valorDeVidaPersonalizada(cantidad, unidad) {
    const n = Number(String(cantidad ?? '').trim());
    if (!Number.isInteger(n) || n < 1) return null;
    return `${unidad === 'meses' ? 'm' : 'h'}${n}`;
}

/** «h5000» → { cantidad: '5000', unidad: 'horas' }; vacío para lo que no es un valor de vida útil. */
export function vidaPersonalizadaDeValor(valor) {
    const m = /^([mh])(\d+)$/.exec(valor ?? '');
    return m ? { cantidad: m[2], unidad: m[1] === 'm' ? 'meses' : 'horas' } : { cantidad: '', unidad: 'horas' };
}

export const UNIDADES = ['unidad', 'kg', 'metro', 'litro', 'galón', 'juego'];

/** «1 unidad», «2 unidades», «1,5 kg». */
export function cantidadTexto(cantidad, unidad = 'unidad') {
    const n = Number(cantidad);
    const numero = n.toLocaleString('es-CO', { maximumFractionDigits: 2 });
    const u = unidad === 'unidad' && n !== 1 ? 'unidades' : unidad;
    return `${numero} ${u}`;
}

/** Horas con separador de miles: «1.240 h». */
export const horasTexto = (h) => (h == null ? '—' : `${Number(h).toLocaleString('es-CO')} h`);

/** «Inspección», «Mantenimiento · Correctivo». */
export function tipoVisitaTexto(tipoActividad, tipoMantenimiento) {
    const t = { INSPECCION: 'Inspección', MANTENIMIENTO: 'Mantenimiento' }[tipoActividad] ?? tipoActividad ?? '';
    const m = { PREVENTIVO: 'Preventivo', CORRECTIVO: 'Correctivo', PREDICTIVO: 'Predictivo' }[tipoMantenimiento] ?? '';
    return [t, m].filter(Boolean).join(' · ');
}

/**
 * Filas del resumen de hoja de vida del Dashboard: cada estación del Dashboard con sus cifras
 * (null si aún no tiene equipos de la disciplina), más las que tienen equipos y no salen en el
 * Dashboard. Lo que necesita atención primero; después las de más equipos sin visitas; las que no
 * tienen equipos, al final.
 * @param {Array<{estacionId, estacionNombre, estacionTipo}>} estaciones filas del Dashboard
 * @param {Array<{estacionId, estacionNombre, cifras, necesitanAtencion, sinVisitas}>} resumen del back
 */
export function filasResumenHojaVida(estaciones, resumen) {
    const porId = new Map((resumen ?? []).map((r) => [r.estacionId, r]));
    const filas = (estaciones ?? []).map((e) => {
        const r = porId.get(e.estacionId);
        porId.delete(e.estacionId);
        return {
            estacionId: e.estacionId, estacionNombre: e.estacionNombre, estacionTipo: e.estacionTipo,
            cifras: r?.cifras ?? null, necesitanAtencion: r?.necesitanAtencion ?? 0, sinVisitas: r?.sinVisitas ?? 0,
        };
    });
    for (const r of porId.values()) {
        filas.push({ estacionId: r.estacionId, estacionNombre: r.estacionNombre, estacionTipo: null,
            cifras: r.cifras, necesitanAtencion: r.necesitanAtencion, sinVisitas: r.sinVisitas });
    }
    return filas.sort((a, b) =>
        (b.cifras ? 1 : 0) - (a.cifras ? 1 : 0)
        || b.necesitanAtencion - a.necesitanAtencion
        || b.sinVisitas - a.sinVisitas
        || a.estacionNombre.localeCompare(b.estacionNombre, 'es'));
}

/** Sumas de las tarjetas del resumen (todas las estaciones). */
export function totalesResumenHojaVida(filas) {
    const con = filas.filter((f) => f.cifras);
    const suma = (fn) => con.reduce((t, f) => t + fn(f), 0);
    const ultimas = con.map((f) => f.cifras.ultimaVisita).filter(Boolean).sort();
    return {
        equipos: suma((f) => f.cifras.equipos),
        estacionesConEquipos: con.length,
        estacionesConAtencion: con.filter((f) => f.necesitanAtencion > 0).length,
        visitas: suma((f) => f.cifras.visitas),
        ultimaVisita: ultimas.length ? ultimas[ultimas.length - 1] : null,
        hallazgos: suma((f) => f.cifras.hallazgosAbiertos),
        vencidos: suma((f) => f.cifras.repuestosVencidos),
        esteMes: suma((f) => f.cifras.repuestosEsteMes),
        sinVisitas: suma((f) => f.sinVisitas),
    };
}

/** Un valor medido para leerlo (D13): «SI» / «NO» guardados son «Sí» / «No»; lo demás tal cual. */
export const valorMedida = (v) => (v === 'SI' ? 'Sí' : v === 'NO' ? 'No' : v);

/** Alguna medida se salió del rango de Configuración (se guardó igual; solo avisa). */
export const algunaFueraDeRango = (medidas) => (medidas ?? []).some((m) => m.fueraDeRango);

/**
 * Lo medido, igual que el back (FormatoMedidas), para que el detalle, la hoja de vida, el Excel y el
 * F18 digan lo mismo: «Pata coja Sí; Desalineación horizontal 0.12 mm». Con grupo (V61), cada grupo
 * con su título y en el orden de su primera medida: «Antes de alinear: Horizontal 0.42 mm; Vertical
 * 0.10 mm · Después de alinear: Horizontal 0.03 mm». '' si no se midió nada. Un número fuera del rango de
 * Configuración se guardó igual y lleva «(fuera de rango: 0 a 500 cm)», como en el Excel.
 */
export function medidasTexto(medidas) {
    const porGrupo = new Map();
    for (const m of medidas ?? []) {
        const g = m.grupo ?? '';
        porGrupo.set(g, [...(porGrupo.get(g) ?? []), m]);
    }
    return [...porGrupo]
        .map(([g, ms]) => (g ? `${g}: ` : '')
            + ms.map((m) => `${m.nombre} ${valorMedida(m.valor)}${m.unidad ? ` ${m.unidad}` : ''}`
                + (m.fueraDeRango && m.rango ? ` (fuera de rango: ${m.rango})` : '')).join('; '))
        .join(' · ');
}

/** Cómo quedó un elemento (V61), con la clase de .sub-badge. */
export const ESTADO_ELEMENTO = {
    BUENO: { clase: 'ok', label: 'Bueno' },
    REGULAR: { clase: 'warn', label: 'Regular' },
    MALO: { clase: 'bad', label: 'Malo' },
};

export const estadoElemento = (codigo) => ESTADO_ELEMENTO[codigo] ?? null;

/**
 * El otro del par motor-bomba de un equipo (V61, D25): el de la misma estación y la misma línea con
 * el rol contrario, activo. null si el equipo no es de un par o su pareja no está.
 * @param {{id, estacionId, subsistemaId, rolPar}} equipo
 * @param {Array} equipos los de su estación (GET /equipos/configuracion)
 */
export function parDe(equipo, equipos) {
    // Solo motor y bomba forman par: una válvula no tiene pareja.
    if ((equipo?.rolPar !== 'MOTOR' && equipo?.rolPar !== 'BOMBA') || !equipo.subsistemaId) return null;
    const otro = equipo.rolPar === 'MOTOR' ? 'BOMBA' : 'MOTOR';
    return (equipos ?? []).find((e) => e.id !== equipo.id && e.activo !== false && e.estacionId === equipo.estacionId
        && e.subsistemaId === equipo.subsistemaId && e.rolPar === otro) ?? null;
}

/**
 * De dónde salen las horas de un equipo: la bomba de un par usa las de su motor (D25). null si no
 * lleva horas. { equipo, propias } dice de quién son las horas que se muestran.
 */
export function horasDe(equipo, par) {
    if (equipo?.rolPar === 'BOMBA' && par) return { equipo: par, propias: false };
    return equipo?.llevaHoras ? { equipo, propias: true } : null;
}

/**
 * Aviso de un equipo compartido con hallazgos abiertos en OTRAS disciplinas (`hallazgosEnOtras`: { "Eléctrico": 1 }).
 * «Tiene 1 hallazgo abierto en Eléctrico», «Tiene 3 hallazgos abiertos en Eléctrico y Civil». Vacío si no hay
 * ninguno o si el back no manda el campo (versión vieja).
 */
export function avisoHallazgosEnOtras(hallazgosEnOtras) {
    const pares = Object.entries(hallazgosEnOtras ?? {}).filter(([, n]) => Number(n) > 0);
    if (!pares.length) return '';
    const total = pares.reduce((suma, [, n]) => suma + Number(n), 0);
    const nombres = pares.map(([d]) => d);
    const dondeTexto = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0];
    return `Tiene ${total} ${total === 1 ? 'hallazgo abierto' : 'hallazgos abiertos'} en ${dondeTexto}`;
}

/**
 * La disciplina con más equipos cargados. `porDisciplina`: [{ codigo, resumen }] (lo que devuelve el back
 * por disciplina); empata por el orden recibido; sin ninguna con equipos, la primera.
 */
export function disciplinaConMasEquipos(porDisciplina) {
    let mejor = null, max = -1;
    for (const { codigo, resumen } of porDisciplina ?? []) {
        const n = totalesResumenHojaVida(filasResumenHojaVida([], resumen ?? [])).equipos;
        if (n > max) { max = n; mejor = codigo; }
    }
    return mejor;
}

/**
 * Lógica del Cronograma Anual, portada 1:1 del mockup "Subestaciones Civil v2"
 * (renderVals / chip / bulkVals) como funciones puras. Diferencias con el mockup:
 *  - los meses van de 1 a 12 (el mockup usaba 0..11);
 *  - "hoy" (anioActual, mesActual) lo manda el servidor en GET /cronograma;
 *  - el borrador vive en el servidor: una cita es "nueva" si estado = BORRADOR y
 *    "se quitará" si pendienteRetiro = true;
 *  - una cita puede no tener mes (mes = null, V62): se hace cuando se pueda hasta el 31/12, va
 *    en la columna «Sin mes» y no cuenta en el avance, en el semáforo ni en «Citas por mes».
 */
import { MESES_LARGOS } from '../config/subestaciones.js';
import { disciplinaSigla } from '../stores/disciplinas.js';

export const COLOR = { ok: '#006300', warn: '#c98500', bad: '#d03b3b' };
export const BADGE = {
    ok: { c: '#006300', bg: '#e8f1e8' },
    warn: { c: '#8a5b00', bg: '#faf1de' },
    bad: { c: '#d03b3b', bg: '#fbeaea' },
    neu: { c: '#52514e', bg: '#f0f0ee' },
};
/** Badges de ejecución (Detalle por estación y Resumen por actividad): símbolo + color. */
export const RESULTADO = {
    CONFORME: { ...BADGE.ok, g: '✓', l: 'Conforme' },
    CON_HALLAZGOS: { ...BADGE.warn, g: '!', l: 'Con hallazgos' },
    REQUIERE_INTERVENCION: { ...BADGE.bad, g: '✕', l: 'Requiere intervención' },
};
export const SEGUIMIENTO = {
    // "Abierto" se leía como "ya se abrió una orden": es lo contrario, nadie lo atiende todavía.
    ABIERTO: { ...BADGE.bad, g: '●', l: 'Sin atender' },
    EN_PROCESO: { ...BADGE.warn, g: '⧗', l: 'En corrección' },
    RESUELTO: { ...BADGE.ok, g: '✓', l: 'Resuelto' },
};
/**
 * Imprevistos (ejecuciones sin cita): terracota suave. Distinto del rojo del semáforo y de los
 * hallazgos: no es una alarma, es "ojo, esto no estaba planeado" para notar si se repite.
 */
export const IMPREVISTO = { c: '#a6532f', bg: '#f8ece4', fila: '#fbf3ee' };

/** Porcentaje entero (0-100) de parte sobre total; null si total es 0. */
export function porcentaje(parte, total) {
    return total ? Math.round((parte / total) * 100) : null;
}

/**
 * Semáforo del mes en curso: compara el avance de las citas del mes contra cuánto del mes ya
 * pasó. Al empezar el mes nadie sale en rojo; al final, ir en 10% sí. null si no hay citas.
 */
export function semaforoMes(cumple, programado, transcurrido) {
    if (!programado) return null;
    const avance = (cumple / programado) * 100;
    const pct = Math.round(avance);
    if (avance >= 100) return { ...BADGE.ok, color: COLOR.ok, g: '▲', l: 'Mes completo', pct };
    const diferencia = avance - Number(transcurrido ?? 0);
    if (diferencia >= -10) return { ...BADGE.ok, color: COLOR.ok, g: '▲', l: 'Al día', pct };
    if (diferencia >= -30) return { ...BADGE.warn, color: COLOR.warn, g: '■', l: 'Algo atrasado', pct };
    // «Atrasado» solo cuando el mes ya se acabó; a mitad de mes todavía hay tiempo de alcanzar.
    const cerrado = Number(transcurrido ?? 0) >= 100;
    return { ...BADGE.bad, color: COLOR.bad, g: '▼', l: cerrado ? 'Atrasado' : 'Va por debajo del ritmo', pct };
}

/**
 * Tamaño Normal de la grilla (vista por estación / por actividad): alto de fila y ancho mínimo
 * de cada mes. El usuario puede arrastrar bordes para leer mejor, pero siempre abre así.
 */
export const NORMAL = {
    est: { h: 66, w: 104 },
    act: { h: 70, w: 172 },
};
export const NOMBRE_W = 220;
export const TOTAL_W = 64;
/** Límites del arrastre: columna de nombres, cada mes y cada fila (px). */
export const LIMITES = { nombre: [160, 480], mes: [72, 420], fila: [44, 360] };
/** Alto de un chip más el espacio entre chips, y el relleno de la celda (px). */
const ALTO_CHIP = 19;
const RELLENO_CELDA = 6;

/** Cuántos chips caben en una celda de alto `h` (con `columnas` chips por renglón). */
export function capacidadCelda(h, columnas = 1) {
    return Math.max(1, Math.floor((h - RELLENO_CELDA) / ALTO_CHIP)) * columnas;
}

/** Alto para que `n` chips se vean todos. */
export function altoParaChips(n, columnas = 1) {
    return ALTO_CHIP * Math.ceil(Math.max(1, n) / columnas) + RELLENO_CELDA;
}

/** Chips que se muestran en la celda y cuántos quedan en "+N más" (el botón ocupa el lugar de uno). */
export function recortarChips(chips, capacidad) {
    if (chips.length <= capacidad) return { chips, mas: 0 };
    return { chips: chips.slice(0, capacidad - 1), mas: chips.length - capacidad + 1 };
}

/**
 * Mes cerrado = anterior al actual del año en curso; años pasados cerrados completos, futuros
 * abiertos. Una cita sin mes (mes null) tiene plazo hasta el 31/12: se cierra con su año.
 */
export function mesCerrado(anio, mes, { anioActual, mesActual }) {
    if (mes == null) return anio < anioActual;
    return anio < anioActual || (anio === anioActual && mes < mesActual);
}

export const esSinMes = (cita) => cita.mes == null;

/** "Septiembre", o "Sin mes" para una cita sin mes fijo. */
export const nombreMes = (mes) => (mes == null ? 'Sin mes' : MESES_LARGOS[mes - 1]);

/** Ayuda de la columna «Sin mes» y de la opción de la asignación. */
export const AYUDA_SIN_MES = 'Se hace cuando se pueda, hasta el 31 de diciembre. No cuenta en el avance del año.';

/** 'ok' ejecutada · 'bad' no ejecutada (mes cerrado) · 'pen' programada. */
export function estadoCita(cita, anio, hoy) {
    if (cita.tieneEjecucion) return 'ok';
    if (mesCerrado(anio, cita.mes, hoy)) return 'bad';
    return 'pen';
}

export const esNueva = (c) => c.estado === 'BORRADOR';
export const seQuita = (c) => !!c.pendienteRetiro;
export const cambiaSemana = (c) => !!c.cambioSemana;
export const esCambio = (c) => esNueva(c) || seQuita(c) || cambiaSemana(c);

/** Semanas de un mes para acomodar las citas (V76); null = sin semana. La 4 va del 22 a fin de mes. */
export const SEMANAS = [1, 2, 3, 4, null];

/** «8 al 14». */
export function rangoSemana(anio, mes, semana) {
    const desde = (semana - 1) * 7 + 1;
    return `${desde} al ${semana === 4 ? new Date(anio, mes, 0).getDate() : desde + 6}`;
}

/** Las citas del mes en sus 5 columnas: [{ semana, citas }]. Los cambios primero, como en la grilla. */
export function citasPorSemana(citas, mes) {
    const delMes = citas.filter((c) => c.mes === mes);
    return SEMANAS.map((semana) => ({
        semana, citas: delMes.filter((c) => (c.semana ?? null) === semana).sort(cambiosPrimero),
    }));
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/** «3 citas nuevas · 1 quitada · 2 cambian de semana». */
export function textoCambios({ altas = 0, bajas = 0, semanas = 0, detalle = [] } = {}) {
    // Un traslado de mes viene contado como una nueva y una quitada: se dice como lo que es.
    const meses = detalle.filter((d) => d.tipo === 'MES').length;
    altas -= meses;
    bajas -= meses;
    return [
        meses && `${meses} ${meses === 1 ? 'pasa' : 'pasan'} a otro mes`,
        altas ? plural(altas, 'cita nueva', 'citas nuevas') : null,
        bajas ? plural(bajas, 'quitada', 'quitadas') : null,
        semanas ? plural(semanas, 'cambia de semana', 'cambian de semana') : null,
    ].filter(Boolean).join(' · ') || 'Sin cambios';
}

const enMes = (mes, semana) => (mes == null ? '«Sin mes»'
    : `${MESES_LARGOS[mes - 1].toLowerCase()} (${semana ? `semana ${semana}` : 'sin semana'})`);

/**
 * Los cambios de una entrada del historial, uno por renglón: { estacion, actividad, tipo, texto }.
 * Pasar una cita de mes se guarda como una quitada y una agregada de la misma actividad en la misma estación: cuando hay
 * justo una de cada una se cuenta como el paso que fue; si hay varias no se sabe cuál es cuál y van por separado.
 */
export function detalleCambios(cambios) {
    const grupos = new Map();
    for (const c of cambios ?? []) {
        const k = `${c.estacionId}-${c.actividadId}`;
        grupos.set(k, [...(grupos.get(k) ?? []), c]);
    }
    return [...grupos.values()].flatMap((g) => {
        const fila = (tipo, texto) => ({ estacion: g[0].estacionNombre, actividad: g[0].actividadNombre, tipo, texto });
        const altas = g.filter((c) => c.tipo === 'ALTA');
        const bajas = g.filter((c) => c.tipo === 'BAJA');
        const paso = altas.length === 1 && bajas.length === 1;
        return [
            ...(paso ? [fila('MES', `pasó de ${enMes(bajas[0].mes, bajas[0].semanaAntes)} a ${enMes(altas[0].mes, altas[0].semana)}`)] : [
                ...bajas.map((c) => fila('BAJA', `se quitó de ${enMes(c.mes, c.semanaAntes)}`)),
                ...altas.map((c) => fila('ALTA', `se agregó en ${enMes(c.mes, c.semana)}`)),
            ]),
            ...g.filter((c) => c.tipo === 'SEMANA').map((c) => fila('PASO', `pasó de ${enMes(c.mes, c.semanaAntes)} a ${enMes(c.mes, c.semana)}`)),
        ];
    });
}

/** «Lo pidió Luis el 02/03/2026 08:00 · Lo aprobó Ana el 02/03/2026 09:10»; null si se publicó sin solicitud. */
function textoAprobacion(s) {
    if (!s) return null;
    return `Lo pidió ${s.solicitadaPor} el ${fechaHora(s.solicitadaEn)} · Lo aprobó ${s.respondidaPor ?? 'un administrador'} el ${fechaHora(s.respondidaEn)}`;
}

const SOLICITUD = {
    PENDIENTE: ['Esperando aprobación', 'warn'],
    RECHAZADA: ['No aprobada', 'bad'],
    RETIRADA: ['Solicitud retirada', 'neu'],
};

/**
 * Publicaciones y solicitudes del año en una sola línea de tiempo, lo más reciente primero. Una solicitud aprobada no
 * sale aparte: es la publicación, que ya trae su comentario.
 */
export function historialDelAnio(publicaciones, solicitudes, cambios = []) {
    const detalle = (campo, id) => detalleCambios((cambios ?? []).filter((c) => c[campo] === id));
    const aprobadas = new Map((solicitudes ?? []).filter((s) => s.estado === 'APROBADA' && s.publicacionId != null).map((s) => [s.publicacionId, s]));
    return [
        ...(publicaciones ?? []).map((p, i, todas) => ({
            clave: `p${p.id}`, fecha: p.publicadoEn, quien: p.usuario, altas: p.altas, bajas: p.bajas, semanas: p.semanas, comentario: p.comentario,
            aprobacion: textoAprobacion(aprobadas.get(p.id)), detalle: detalle('publicacionId', p.id),
            // La primera publicación del año no necesita motivo; vienen de la más reciente a la más vieja.
            sinMotivo: !p.comentario && i < todas.length - 1,
            titulo: p.revertida ? 'Publicación deshecha' : 'Publicado', clase: p.revertida ? 'neu' : 'ok',
            respuesta: p.revertida && p.revertidaPor ? `La deshizo ${p.revertidaPor} el ${fechaHora(p.revertidaEn)}` : null,
        })),
        ...(solicitudes ?? []).filter((s) => SOLICITUD[s.estado]).map((s) => ({
            clave: `s${s.id}`, fecha: s.solicitadaEn, quien: s.solicitadaPor, altas: s.altas, bajas: s.bajas, semanas: s.semanas, comentario: s.comentario,
            detalle: detalle('solicitudId', s.id),
            titulo: SOLICITUD[s.estado][0], clase: SOLICITUD[s.estado][1],
            respuesta: s.respuesta ? `${s.respuesta}${s.respondidaPor ? ` (${s.respondidaPor})` : ''}` : null,
        })),
    ].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
}

export function fechaCorta(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
}

/** "20/09/2026 16:05" */
export function fechaHora(iso) {
    if (!iso) return '';
    const [f, h = ''] = iso.split('T');
    return `${fechaCorta(f)} ${h.slice(0, 5)}`.trim();
}

/** Nombre que va en el chip: el nombre corto (P2) o el nombre completo (se recorta con CSS). */
export const nombreChip = (actividad) => actividad?.nombreCorto || actividad?.nombre || '';

/**
 * Estado que ve el usuario (leyenda y filtro de Estado): 'new' borrador nuevo, 'ok' ejecutada,
 * 'bad' no ejecutada, 'cur' pendiente del mes actual (sin visita del mes actual), 'pen' programada.
 */
export function estadoVisible(cita, anio, hoy) {
    if (esNueva(cita)) return 'new';
    const e = estadoCita(cita, anio, hoy);
    if (e === 'pen' && anio === hoy.anioActual && cita.mes === hoy.mesActual) return 'cur';
    return e;
}

/** Estados de la leyenda y del filtro, en el orden del panel de Filtros. */
export const ESTADOS_CITA = [
    { value: 'bad', l: 'No ejecutada', g: '✕', c: BADGE.bad.c, bg: BADGE.bad.bg, bd: '0', ayuda: 'Mes cerrado sin registro' },
    { value: 'cur', l: 'Pendiente (mes actual)', g: '⧗', c: BADGE.warn.c, bg: BADGE.warn.bg, bd: '0', ayuda: 'Del mes actual, sin registro' },
    { value: 'ok', l: 'Ejecutada', g: '✓', c: BADGE.ok.c, bg: BADGE.ok.bg, bd: '0', ayuda: 'Con registro desde el móvil' },
    { value: 'pen', l: 'Programada', g: '', c: '#52514e', bg: '#fff', bd: '1px solid rgba(11,11,11,0.14)', ayuda: 'Meses que vienen' },
    { value: 'new', l: 'Nueva (borrador)', g: '+', c: '#1f5fae', bg: '#dbe9fb', bd: '1.5px solid #2a78d6', ayuda: 'Sin publicar a móvil' },
];

/** Datos de un chip de cita (mockup: chip()). */
export function chip(cita, { anio, hoy, actividad, disciplinaFiltrada }) {
    const e = estadoCita(cita, anio, hoy);
    let st;
    if (e === 'ok') st = { bg: BADGE.ok.bg, c: BADGE.ok.c, g: '✓', bd: '0', t: `Ejecutada ${fechaCorta(cita.fechaEjecucion)}` };
    else if (e === 'bad') st = { bg: BADGE.bad.bg, c: BADGE.bad.c, g: '✕', bd: '0', t: 'No ejecutada' };
    // La pendiente del mes en curso se ve "Pendiente (mes actual)" igual que en los detalles (no como una futura).
    else if (anio === hoy.anioActual && cita.mes === hoy.mesActual) st = { bg: BADGE.warn.bg, c: BADGE.warn.c, g: '⧗', bd: '0', t: 'Pendiente (mes actual)' };
    else st = { bg: '#fff', c: '#52514e', g: '', bd: '1px solid rgba(11,11,11,0.14)', t: esSinMes(cita) ? 'Hasta el 31/12' : 'Programada' };
    if (esNueva(cita)) st = { ...st, bd: '1.5px solid #2a78d6', bg: '#dbe9fb', c: '#1f5fae', g: '+', t: 'Borrador · nueva' };
    const cambio = cambiaSemana(cita) && !esNueva(cita) && !seQuita(cita);
    if (cambio) st = { ...st, bd: '1.5px dashed #2a78d6', t: `${st.t} · Borrador: cambia de semana` };
    return {
        id: cita.id,
        estado: e,
        g: st.g,
        c: st.c,
        bg: st.bg,
        bd: st.bd,
        tachada: seQuita(cita),
        dTag: disciplinaFiltrada ? '' : disciplinaSigla(cita.disciplina),
        short: nombreChip(actividad),
        semana: cita.semana ? `S${cita.semana}` : '',
        title: `${actividad?.nombre ?? ''} · ${nombreMes(cita.mes)}${cita.semana ? `, semana ${cita.semana}` : ''} · ${st.t}`,
    };
}

/** Filtros del panel "Filtros": cada uno es una lista de valores; vacía = todos. */
export const filtrosVacios = () => ({ disciplinas: [], estados: [], tipos: [], estacionIds: [], actividadIds: [], meses: [] });

/** Cuántos grupos de filtro están puestos (el número del botón "Filtros"). */
export const filtrosActivos = (f) => Object.values(f).filter((v) => v.length > 0).length;

/**
 * Citas visibles del año según los filtros (mockup: fC). Con "ver solo los cambios" se
 * ignoran los demás filtros. `estacionesPorId` hace falta solo para filtrar por tipo de estación.
 */
export function filtrarCitas(citas, { anio, hoy, filtros = filtrosVacios(), soloCambios, estacionesPorId }) {
    const { disciplinas, estados, tipos, estacionIds, actividadIds, meses } = filtros;
    return citas.filter((c) => {
        if (soloCambios) return esCambio(c);
        if (disciplinas.length && !disciplinas.includes(c.disciplina)) return false;
        if (actividadIds.length && !actividadIds.includes(c.actividadId)) return false;
        if (estacionIds.length && !estacionIds.includes(c.estacionId)) return false;
        if (meses.length && !meses.includes(c.mes)) return false;
        if (tipos.length && !tipos.includes(estacionesPorId?.get(c.estacionId)?.tipo)) return false;
        if (estados.length && !estados.includes(estadoVisible(c, anio, hoy))) return false;
        return true;
    });
}

/** Las nuevas y las que se quitan van primero en la celda. */
const cambiosPrimero = (a, b) => (esCambio(b) ? 1 : 0) - (esCambio(a) ? 1 : 0);

function agrupar(citas, clave) {
    const idx = new Map();
    for (const c of citas) {
        const k = clave(c);
        if (!idx.has(k)) idx.set(k, []);
        idx.get(k).push(c);
    }
    for (const l of idx.values()) l.sort(cambiosPrimero);
    return idx;
}

/** Celda (mockup: cells.map): todos los chips (la grilla recorta según el alto de la fila) y conteos. */
function celda(lista, m, { anio, hoy, seleccion, modoEdicion, chipDe }) {
    const chips = lista.map(chipDe);
    const n = lista.length;
    const ok = chips.filter((c) => c.estado === 'ok').length;
    const bad = chips.filter((c) => c.estado === 'bad').length;
    const hayCambios = lista.some(esCambio);
    const actual = anio === hoy.anioActual && m === hoy.mesActual;
    return {
        mes: m,
        n,
        okN: ok,
        badN: bad,
        // Citas que cuentan para el avance: las publicadas (un borrador todavía no es del cronograma).
        publicadasN: lista.filter((c) => !esNueva(c)).length,
        chips,
        mostrarMas: modoEdicion && n === 0,
        seleccionada: seleccion,
        hayCambios,
        actual,
        sinMes: m == null,
        trimestre: m != null && (m - 1) % 3 === 0,
        wOk: n ? (ok / n) * 100 : 0,
        wBad: n ? (bad / n) * 100 : 0,
        wPen: n ? ((n - ok - bad) / n) * 100 : 0,
    };
}

/**
 * Avance del año de la fila, el mismo del Dashboard y del Resumen: citas ejecutadas de las
 * publicadas, neutro (sin semáforo). "—" si la fila no tiene citas publicadas. Recibe solo las
 * celdas de los 12 meses: las citas sin mes no cuentan.
 */
function pctFila(celdas) {
    const publicadas = celdas.reduce((x, c) => x + c.publicadasN, 0);
    const ejecutadas = celdas.reduce((x, c) => x + c.okN, 0);
    if (!publicadas) return { pct: null, pctL: '—', badge: { color: '#898781', g: '', l: 'Sin citas publicadas este año' } };
    const pct = porcentaje(ejecutadas, publicadas);
    return {
        pct,
        pctL: `${ejecutadas} de ${publicadas} · ${pct}%`,
        badge: { color: '#3d3c39', g: '', l: `Avance del año: ${ejecutadas} de ${publicadas} citas ejecutadas` },
    };
}

const MESES_1_12 = Array.from({ length: 12 }, (_, i) => i + 1);
/** Las 12 celdas de los meses y, de última, la de «Sin mes» (se separa en fila.sinMes). */
const MESES_Y_SIN_MES = [...MESES_1_12, null];

/**
 * Filas de la grilla por estación (mockup: cronRows). `estaciones` ya viene filtrada
 * (activas + buscador); `citas` ya filtradas con filtrarCitas.
 */
export function filasPorEstacion({ estaciones, citas, actividadesPorId, anio, hoy, disciplinaFiltrada,
    celdaSeleccionada, modoEdicion, soloConCitas }) {
    const idx = agrupar(citas, (c) => `${c.estacionId}-${c.mes}`);
    const filas = estaciones.map((s, ri) => {
        const celdas = MESES_Y_SIN_MES.map((m) => celda(idx.get(`${s.id}-${m}`) ?? [], m, {
            anio, hoy, modoEdicion,
            seleccion: celdaSeleccionada?.estacionId === s.id && celdaSeleccionada?.mes === m,
            chipDe: (c) => chip(c, { anio, hoy, actividad: actividadesPorId.get(c.actividadId), disciplinaFiltrada }),
        }));
        const [sinMes] = celdas.splice(12, 1);
        return {
            key: `est-${s.id}`,
            id: s.id,
            nombre: s.nombre,
            sub: s.tipo === 'BOMBEO' ? 'Bombeo' : 'Compl.',
            alterna: ri % 2 === 1,
            celdas,
            sinMes,
            total: celdas.reduce((x, c) => x + c.n, 0),
            ...pctFila(celdas),
        };
    });
    return soloConCitas ? filas.filter((f) => f.total + f.sinMes.n > 0) : filas;
}

/** Filas por actividad (mockup: cronBy === 'act'): chips con el nombre de la estación. */
export function filasPorActividad({ actividades, estacionesVisibles, citas, estacionesPorId, anio, hoy,
    celdaSeleccionada, modoEdicion, soloConCitas, disciplinaLabel }) {
    const visibles = new Set(estacionesVisibles.map((s) => s.id));
    const idx = agrupar(citas.filter((c) => visibles.has(c.estacionId)), (c) => `${c.actividadId}-${c.mes}`);
    const filas = actividades.map((a, ri) => {
        const celdas = MESES_Y_SIN_MES.map((m) => celda(idx.get(`${a.id}-${m}`) ?? [], m, {
            anio, hoy, modoEdicion,
            seleccion: celdaSeleccionada?.actividadId === a.id && celdaSeleccionada?.mes === m,
            chipDe: (c) => {
                const ch = chip(c, { anio, hoy, actividad: a, disciplinaFiltrada: true });
                const est = estacionesPorId.get(c.estacionId)?.nombre ?? '';
                return { ...ch, short: est, title: `${est} · ${ch.title}` };
            },
        }));
        const [sinMes] = celdas.splice(12, 1);
        const nEst = new Set(citas.filter((c) => c.actividadId === a.id && visibles.has(c.estacionId)).map((c) => c.estacionId)).size;
        return {
            key: `act-${a.id}`,
            id: a.id,
            nombre: a.nombre,
            sub: `${disciplinaLabel(a.disciplina)} · ${nEst} ${nEst === 1 ? 'estación' : 'estaciones'}`,
            alterna: ri % 2 === 1,
            celdas,
            sinMes,
            total: celdas.reduce((x, c) => x + c.n, 0),
            ...pctFila(celdas),
        };
    });
    return soloConCitas ? filas.filter((f) => f.total + f.sinMes.n > 0) : filas;
}

/** Totales del pie "Citas por mes" (sobre las estaciones visibles). Las citas sin mes no entran. */
export function totalesPorMes(citas, estacionesVisibles) {
    const visibles = new Set(estacionesVisibles.map((s) => s.id));
    return MESES_1_12.map((m) => citas.filter((c) => c.mes === m && visibles.has(c.estacionId)).length);
}

/** Frecuencias de la Asignación masiva: cada cuántos meses. */
export const PRESETS = [
    ['Mensual', 1, 'MENSUAL'],
    ['Bimestral', 2, 'BIMESTRAL'],
    ['Trimestral', 3, 'TRIMESTRAL'],
    ['Semestral', 6, 'SEMESTRAL'],
    ['Anual', 12, 'ANUAL'],
];

/** Meses de una frecuencia desde un mes (1..12), sin los meses cerrados (mockup: applyPre). */
export function mesesDePreset(paso, desde, anio, hoy) {
    const meses = [];
    for (let m = desde; m <= 12; m += paso) {
        if (!mesCerrado(anio, m, hoy)) meses.push(m);
    }
    return meses;
}

/**
 * Pares estación × mes nuevos y duplicados contra las citas vigentes del año (mockup: bulkVals).
 * Para citas sin mes, meses = [null]: cuenta como un mes más.
 */
export function paresAsignacion(citasVigentes, actividadId, estacionIds, meses) {
    const existentes = new Set(citasVigentes.filter((c) => c.actividadId === actividadId)
        .map((c) => `${c.estacionId}-${c.mes}`));
    let nuevas = 0;
    let duplicadas = 0;
    for (const e of estacionIds) {
        for (const m of meses) {
            existentes.has(`${e}-${m}`) ? duplicadas++ : nuevas++;
        }
    }
    return { nuevas, duplicadas };
}

/**
 * Años del selector. "cronograma": los años con datos + el actual y el siguiente (en 2027 ofrece
 * 2028 solo; los pasados se ven en modo consulta). "consulta" (Resumen y detalles): los años con
 * datos hasta el actual. Siempre incluye el que está elegido. Sin respuesta del servidor (null),
 * lo de siempre: actual y siguiente / actual y anterior. Del más reciente al más antiguo.
 */
export function aniosParaSelector(info, anioActual, modo, seleccionado = null) {
    const conDatos = info?.conDatos ?? [anioActual - 1];
    const base = modo === 'cronograma'
        ? [...conDatos, ...(info?.programables ?? [anioActual, anioActual + 1])]
        : [...conDatos.filter((a) => a <= anioActual), anioActual];
    if (seleccionado != null) base.push(Number(seleccionado));
    return [...new Set(base.map(Number))].sort((a, b) => b - a);
}

/** Cortes de criticidad del Excel de indicadores: Alto ≥ 12 % de las intervenciones, Medio ≥ 6 % (igual que el back). */
export const CRITICIDAD_ALTA = 12;
export const CRITICIDAD_MEDIA = 6;

/**
 * Nivel de criticidad de una estación según qué parte de todas las intervenciones del año le tocó.
 * participacion: 0-100, o null si todavía no hay intervenciones.
 */
export function nivelCriticidad(participacion) {
    if (participacion == null) return { ...BADGE.neu, l: '—', orden: 0 };
    if (participacion >= CRITICIDAD_ALTA) return { ...BADGE.bad, l: 'Alto', orden: 3 };
    if (participacion >= CRITICIDAD_MEDIA) return { ...BADGE.warn, l: 'Medio', orden: 2 };
    return { ...BADGE.ok, l: 'Bajo', orden: 1 };
}

/**
 * Peso de una estación entre las intervenciones del año (columna «Intervenciones» del Panel).
 * Mide qué parte de todos los registros del año le tocó; no es una alarma. Mismos cortes que el Excel.
 * participacion: 0-100, o null si todavía no hay intervenciones.
 */
export const MIN_REGISTROS_INTERVENCIONES = 10;

/** `totalRegistros`: registros del año en todas las estaciones; con muy pocos la escala no dice nada («Pocos datos»). */
export function nivelIntervenciones(participacion, totalRegistros = Infinity) {
    if (participacion == null) return { ...BADGE.neu, l: '—', pct: null, orden: 0 };
    if (totalRegistros < MIN_REGISTROS_INTERVENCIONES) return { ...BADGE.neu, l: 'Pocos datos', pct: null, orden: 0 };
    const pct = Math.round(participacion);
    if (participacion >= CRITICIDAD_ALTA) return { ...BADGE.warn, l: 'Muchas', pct, orden: 3 };
    if (participacion >= CRITICIDAD_MEDIA) return { ...BADGE.neu, l: 'Algunas', pct, orden: 2 };
    return { ...BADGE.neu, l: 'Pocas', pct, orden: 1 };
}

export const AYUDA_INTERVENCIONES = `Qué parte de todos los registros del año le tocó a la estación: Muchas desde ${CRITICIDAD_ALTA} %, Algunas desde ${CRITICIDAD_MEDIA} %, Pocas por debajo. Solo compara estaciones entre sí.`;
export const AYUDA_EJECUTADO = 'Registros del año de la estación: mantenimiento · inspección · total.';

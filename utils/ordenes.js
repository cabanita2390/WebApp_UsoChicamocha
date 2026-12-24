/**
 * Órdenes de trabajo de estación (OT-EB): estados, prioridades y el origen de una ejecución.
 * Ver DOCUMENTOS/CIVILWEB/ORDENES_TRABAJO_ESTACIONES.md.
 */
import { BADGE, IMPREVISTO } from './cronograma.js';

/** Color propio de las órdenes: distinto del semáforo y de la terracota de los imprevistos. */
export const ORDEN = { c: '#4146b8', bg: '#ecedfb' };

export const ORDEN_ESTADO = {
    ASIGNADA: { ...BADGE.warn, g: '●', l: 'Asignada', ayuda: 'En el móvil del operario' },
    POR_VERIFICAR: { c: ORDEN.c, bg: ORDEN.bg, g: '◐', l: 'Por verificar', ayuda: 'El operario ya registró el trabajo' },
    CERRADA: { ...BADGE.ok, g: '✓', l: 'Cerrada', ayuda: 'Verificada: el hallazgo quedó resuelto' },
    ANULADA: { ...BADGE.neu, g: '✕', l: 'Anulada', ayuda: 'No procede' },
};

export const PRIORIDAD = {
    ALTA: { ...BADGE.bad, l: 'Alta', dias: 7 },
    MEDIA: { ...BADGE.warn, l: 'Media', dias: 30 },
};

/** Prioridad sugerida: "Requiere intervención" es alta. */
export const prioridadSugerida = (resultado) => (resultado === 'REQUIERE_INTERVENCION' ? 'ALTA' : 'MEDIA');

/** Fecha límite sugerida (yyyy-mm-dd) según la prioridad, contada desde `hoy` (Date). */
export function fechaLimiteSugerida(prioridad, hoy = new Date()) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + (PRIORIDAD[prioridad]?.dias ?? 30));
    return isoLocal(d);
}

export function isoLocal(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * De dónde viene una ejecución: una cita del cronograma, una orden de trabajo o un imprevisto.
 * Las visitas de órdenes no son imprevistos (no tienen cita, pero estaban planeadas).
 */
export function origenEjecucion(e) {
    if (e?.orden) return { tipo: 'orden', l: `Orden ${e.orden.consecutivo}`, corto: 'Orden de trabajo', ...ORDEN };
    if (e?.esProgramada) return { tipo: 'cronograma', l: 'Cronograma', corto: 'Cronograma', c: '#52514e', bg: '#f0f0ee' };
    return { tipo: 'imprevisto', l: 'Imprevisto', corto: 'Imprevisto', c: IMPREVISTO.c, bg: IMPREVISTO.bg };
}

export const SEGUIMIENTO_COLOR = { ABIERTO: 'red', EN_PROCESO: 'yellow', RESUELTO: 'green' };
/** ABIERTO = nadie lo atiende todavía (sin orden); EN_PROCESO = tiene una orden de trabajo en curso. */
export const SEGUIMIENTO_LABEL = { ABIERTO: 'Sin atender', EN_PROCESO: 'En corrección', RESUELTO: 'Resuelto' };

/** "Sin atender", "En corrección · OT-EB-00003"… para la columna Seguimiento; null si es Conforme. */
export function seguimientoTexto(s) {
    if (!s) return null;
    const base = SEGUIMIENTO_LABEL[s.estado] ?? s.estado;
    return s.orden && s.estado !== 'RESUELTO' ? `${base} · ${s.orden.consecutivo}` : base;
}

/**
 * ¿La fecha límite editada no vale? El servidor solo la valida si cambió: una orden vencida se puede editar
 * (instrucciones, operario) sin tocar su fecha. Si cambió, debe quedar entre `hoy` y `maximo` (yyyy-mm-dd).
 */
export function fechaLimiteInvalida(nueva, original, hoy, maximo) {
    if (!nueva) return true;
    if (nueva === original) return false;
    return nueva < hoy || nueva > maximo;
}

/** yyyy-mm-dd a dd/mm/aaaa. */
export function fechaDMA(iso) {
    const [a, m, d] = String(iso ?? '').split('-');
    return a && m && d ? `${d}/${m}/${a}` : '';
}

/**
 * La actividad del catálogo que ya dice lo mismo que el texto escrito (sin tildes, mayúsculas ni
 * espacios de más), o null. Sirve para avisar «Ya existe «X»: elígela de la lista».
 */
export function actividadParecida(texto, actividades) {
    const normal = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const buscada = normal(texto);
    if (!buscada) return null;
    return (actividades ?? []).find((a) => normal(a.nombre) === buscada) ?? null;
}

/**
 * Qué falta para poder crear una orden (lista vacía = completa). Los textos son los del formulario.
 * `hoy` y `maximo` son yyyy-mm-dd.
 */
export function faltaParaCrearOrden({ asignadoAId, actividadId, esOtra, actividadTexto, fechaLimite, hoy, maximo, instrucciones }) {
    const falta = [];
    if (!asignadoAId) falta.push('operario');
    if (esOtra ? !String(actividadTexto ?? '').trim() : !actividadId) falta.push('actividad');
    if (!fechaLimite) falta.push('fecha límite');
    else if (fechaLimite < hoy || fechaLimite > maximo) falta.push('fecha límite válida');
    if (!String(instrucciones ?? '').trim()) falta.push('instrucciones');
    return falta;
}

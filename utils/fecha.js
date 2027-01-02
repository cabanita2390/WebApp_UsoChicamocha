/**
 * Fechas de los formularios: se muestran y se escriben como dd/mm/aaaa, pero el valor que viaja a los
 * stores y al API sigue siendo aaaa-mm-dd (lo que da y recibe `<input type="date">`).
 */

/** «2026-12-25» → «25/12/2026»; vacío o inválido → «». */
export function isoAMostrar(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Lo que se va escribiendo → «dd/mm/aaaa» con las barras puestas solas (solo deja dígitos, máximo 8). */
export function mascaraFecha(texto) {
    const d = String(texto ?? '').replace(/\D/g, '').slice(0, 8);
    if (d.length <= 2) return d;
    if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
    return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** «25/12/2026» → «2026-12-25»; null si está incompleta o no existe (31/02/2026). */
export function mostrarAIso(texto) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto ?? '');
    if (!m) return null;
    const [, dd, mm, aaaa] = m;
    const f = new Date(Number(aaaa), Number(mm) - 1, Number(dd));
    if (f.getFullYear() !== Number(aaaa) || f.getMonth() !== Number(mm) - 1 || f.getDate() !== Number(dd)) return null;
    return `${aaaa}-${mm}-${dd}`;
}

/** Mensaje de validez de lo escrito; «» si está bien (o vacío y no es obligatorio). */
export function errorDeFecha(texto, { min = '', max = '', required = false } = {}) {
    if (!texto) return required ? 'Escribe la fecha como dd/mm/aaaa.' : '';
    const iso = mostrarAIso(texto);
    if (!iso) return 'Escribe una fecha válida como dd/mm/aaaa.';
    if (min && iso < min) return `La fecha no puede ser anterior al ${isoAMostrar(min)}.`;
    if (max && iso > max) return `La fecha no puede ser posterior al ${isoAMostrar(max)}.`;
    return '';
}

/** El registro más reciente primero; si dos quedaron en el mismo minuto, el que se registró de último. */
export const masRecientePrimero = (a, b) =>
    new Date(b.fechaRegistro) - new Date(a.fechaRegistro) || (b.refuelingId ?? b.id ?? 0) - (a.refuelingId ?? a.id ?? 0);

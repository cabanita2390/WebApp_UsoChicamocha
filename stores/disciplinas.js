import { writable, derived, get } from 'svelte/store';

/**
 * Disciplinas de Subestaciones y lo que hace cada una (GET /substation/disciplinas). El back es
 * la única fuente: la web no tiene nombres ni reglas de disciplina escritos en su código.
 * Cada disciplina: { codigo, nombre, sigla, orden, capturaMovil, conjuntos (NO | OPCIONAL |
 * OBLIGATORIO), usaElementos, usaEquipos, usaRepuestos,
 * usaCriticos (V59: «¿Se intervino algún componente crítico?»), usaEstado (V61: Bueno / Regular / Malo) }.
 */
export const disciplinas = writable([]);

/** true cuando ya se leyeron del back: las pantallas de Estaciones esperan a esto para dibujarse. */
export const disciplinasListas = writable(false);

/** Para los <select> y filtros: [{ value, label }] en el orden del back. */
export const opcionesDisciplina = derived(disciplinas, (l) => l.map((d) => ({ value: d.codigo, label: d.nombre })));

let carga = null;

function pedir() {
    if (!carga) {
        // api.js se carga aquí y no arriba: las utilidades puras (cronograma, filtros) usan los
        // nombres de este módulo sin arrastrar la sesión.
        carga = import('./api.js')
            .then(({ default: fetchWithAuth }) => fetchWithAuth('substation/disciplinas'))
            .then((lista) => {
                disciplinas.set([...(lista ?? [])].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0)));
                disciplinasListas.set(true);
            })
            // Lista o fallida, la próxima vez decide disciplinasListas (si falló, se reintenta).
            .finally(() => {
                carga = null;
            });
    }
    return carga;
}

/** Lee las disciplinas una vez por carga de la página; si falla, se puede reintentar. */
export function cargarDisciplinas() {
    if (get(disciplinasListas)) {
        return Promise.resolve();
    }
    return pedir();
}

/**
 * Vuelve a leerlas aunque ya estén (Configuración las cambia: sin esto otras pantallas verían las banderas
 * de antes hasta recargar). Conserva la lista actual mientras llega la nueva, así nada parpadea.
 */
export function recargarDisciplinas() {
    return pedir();
}

/** La disciplina con ese código, o undefined. */
export const disciplinaDe = (codigo) => get(disciplinas).find((d) => d.codigo === codigo);

/** Nombre visible de la disciplina; el código si el back no la conoce. */
export const disciplinaLabel = (codigo) => disciplinaDe(codigo)?.nombre ?? codigo ?? '';

/** Sigla corta para las celdas del cronograma ("C", "E", "M"). */
export const disciplinaSigla = (codigo) => disciplinaDe(codigo)?.sigla ?? '';

/** La disciplina marca conjuntos en "¿Qué se intervino?". */
export const usaConjuntos = (codigo) => {
    const c = disciplinaDe(codigo)?.conjuntos;
    return c === 'OPCIONAL' || c === 'OBLIGATORIO';
};

/** La disciplina marca elementos en "¿Qué se intervino?". */
export const usaElementos = (codigo) => disciplinaDe(codigo)?.usaElementos === true;

/** La disciplina marca equipos (Motor 3) y tiene hoja de vida por equipo (V55). */
export const usaEquipos = (codigo) => disciplinaDe(codigo)?.usaEquipos === true;

/** La visita pregunta por repuestos cambiados y horas (hoja de vida). */
export const usaRepuestos = (codigo) => disciplinaDe(codigo)?.usaRepuestos === true;

/** El paso Resultado pregunta por componentes críticos (V59). */
export const usaCriticos = (codigo) => disciplinaDe(codigo)?.usaCriticos === true;

/** Cada elemento marcado dice cómo quedó: Bueno, Regular o Malo (V61). */
export const usaEstado = (codigo) => disciplinaDe(codigo)?.usaEstado === true;

/** Posición en el orden del back (las desconocidas al final). */
export const ordenDisciplina = (codigo) => {
    const i = get(disciplinas).findIndex((d) => d.codigo === codigo);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
};

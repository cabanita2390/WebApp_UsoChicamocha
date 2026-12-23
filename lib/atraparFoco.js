/**
 * Acción Svelte para diálogos: al montar enfoca el primer elemento enfocable (si el foco no está ya adentro),
 * mantiene Tab / Shift+Tab dentro del diálogo y, al cerrarse, devuelve el foco a lo que lo tenía antes.
 *   <div role="dialog" aria-modal="true" use:atraparFoco>
 */
const ENFOCABLES = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Enfocables visibles del nodo, en orden de documento. */
export function enfocablesDe(node) {
    return Array.from(node.querySelectorAll(ENFOCABLES)).filter(
        (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && (el.offsetParent !== null || el === document.activeElement),
    );
}

/** A dónde va el foco con Tab (o Shift+Tab) para no salir del diálogo; null si el navegador puede seguir solo. */
export function destinoTab(lista, activo, atras) {
    if (!lista.length) return null;
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    if (atras && (activo === primero || !lista.includes(activo))) return ultimo;
    if (!atras && (activo === ultimo || !lista.includes(activo))) return primero;
    return null;
}

export function atraparFoco(node) {
    const previo = document.activeElement;
    if (!node.contains(document.activeElement)) {
        const [primero] = enfocablesDe(node);
        if (primero) primero.focus();
        else {
            if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1');
            node.focus();
        }
    }

    function onKeydown(e) {
        if (e.key !== 'Tab') return;
        const destino = destinoTab(enfocablesDe(node), document.activeElement, e.shiftKey);
        if (destino) {
            e.preventDefault();
            destino.focus();
        } else if (!enfocablesDe(node).length) {
            e.preventDefault();
        }
    }
    node.addEventListener('keydown', onKeydown);

    return {
        destroy() {
            node.removeEventListener('keydown', onKeydown);
            if (previo && previo !== document.body && document.contains(previo) && typeof previo.focus === 'function') previo.focus();
        },
    };
}

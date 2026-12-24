/**
 * Filas y tarjetas con role="button": un botón de verdad responde a Enter y a Espacio. Úsalo en on:keydown:
 *   on:keydown={(e) => activa(e) && abrir(x)}
 * Solo cuenta si la tecla se pulsó sobre el elemento mismo (no sobre un botón o campo de adentro) y evita
 * que el Espacio desplace la página.
 */
export function activa(ev) {
    if (ev.target !== ev.currentTarget) return false;
    if (ev.key === 'Enter') return true;
    if (ev.key === ' ' || ev.key === 'Spacebar') {
        ev.preventDefault();
        return true;
    }
    return false;
}

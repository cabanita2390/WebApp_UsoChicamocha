/**
 * Dónde poner la burbuja de ayuda («?») para que no se salga de la pantalla: debajo del botón y centrada;
 * si abajo no cabe, encima. Coordenadas de viewport (position: fixed).
 * @param {{left:number, top:number, bottom:number, width:number}} boton rectángulo del «?»
 * @param {{ancho:number, alto:number}} burbuja medida de la burbuja
 * @param {{ancho:number, alto:number}} ventana tamaño visible
 */
export function posicionBurbuja(boton, burbuja, ventana, margen = 8, separacion = 6) {
    const centro = boton.left + boton.width / 2;
    const maxLeft = Math.max(margen, ventana.ancho - burbuja.ancho - margen);
    const left = Math.min(Math.max(centro - burbuja.ancho / 2, margen), maxLeft);
    const cabeAbajo = boton.bottom + separacion + burbuja.alto <= ventana.alto - margen;
    const top = cabeAbajo
        ? boton.bottom + separacion
        : Math.max(margen, boton.top - separacion - burbuja.alto);
    return { left, top };
}

<script>
  /**
   * Un «?» pequeño junto a una etiqueta con la explicación de una línea del término (ver utils/glosario.js).
   * Se abre con un clic o toque (también con Enter/Espacio) como una burbuja flotante que no mueve lo que
   * hay alrededor; se cierra con un clic afuera, con Esc o al volver a tocar el «?».
   */
  import { onDestroy } from "svelte";
  import { ayudaDe } from "../../utils/glosario.js";
  import { posicionBurbuja } from "../../utils/ayudaTermino.js";

  /** Clave del glosario: f18, conjunto, disciplina, frecuenciaBase, componenteCritico. */
  export let termino;
  /** Texto propio; si no se manda, el del glosario. */
  export let texto = "";

  $: explicacion = texto || ayudaDe(termino);

  const id = `ayuda-${Math.random().toString(36).slice(2, 9)}`;
  let abierta = false;
  let boton;
  let burbuja;
  let pos = { left: 0, top: 0 };
  let colocada = false;

  // La burbuja vive en <body>: un ancestro con transform (modales, animaciones) rompería su position: fixed.
  function alCuerpo(nodo) {
    document.body.appendChild(nodo);
    return { destroy: () => nodo.remove() };
  }

  function colocar() {
    if (!boton || !burbuja) return;
    const b = boton.getBoundingClientRect();
    pos = posicionBurbuja(
      { left: b.left, top: b.top, bottom: b.bottom, width: b.width },
      { ancho: burbuja.offsetWidth, alto: burbuja.offsetHeight },
      { ancho: window.innerWidth, alto: window.innerHeight },
    );
    colocada = true;
  }

  async function alternar(e) {
    // Dentro de un <label> o de una fila que se puede pulsar, el clic no debe llegar más lejos.
    e.preventDefault();
    e.stopPropagation();
    abierta = !abierta;
    colocada = false;
    if (abierta) {
      await Promise.resolve();
      // Una vez pintada, se mide y se coloca; mientras tanto no se ve.
      requestAnimationFrame(colocar);
    }
  }

  function alTecla(e) {
    if (e.key === "Enter" || e.key === " ") alternar(e);
  }

  function cerrar() { abierta = false; }
  function alTeclado(e) { if (abierta && e.key === "Escape") { e.stopPropagation(); cerrar(); boton?.focus(); } }
  function alClicAfuera(e) {
    if (abierta && !boton?.contains(e.target) && !burbuja?.contains(e.target)) cerrar();
  }
  function alMoverPantalla() { if (abierta) cerrar(); }

  onDestroy(() => { abierta = false; });
</script>

<svelte:window on:pointerdown={alClicAfuera} on:keydown={alTeclado} on:resize={alMoverPantalla} on:scroll|capture={alMoverPantalla} />

{#if explicacion}
  <!-- Un <span role="button">, no un <button>: dentro de un <label> un botón le quitaría el campo a la etiqueta. -->
  <span bind:this={boton} role="button" tabindex="0" class="ayuda-termino" class:abierta aria-label="Qué es: {explicacion}"
    aria-expanded={abierta} aria-controls={abierta ? id : undefined} on:click={alternar} on:keydown={alTecla}>?</span>
  {#if abierta}
    <span bind:this={burbuja} {id} class="ayuda-burbuja" role="tooltip" use:alCuerpo
      style="left:{pos.left}px; top:{pos.top}px" class:oculta={!colocada}>{explicacion}</span>
  {/if}
{/if}

<style>
  .ayuda-termino {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    margin: 0 0 0 5px;
    padding: 0;
    box-sizing: border-box;
    border: 1px solid #8b8a86;
    border-radius: 50%;
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
    color: #52514e;
    background: #fff;
    cursor: pointer;
    vertical-align: middle;
  }
  .ayuda-termino:hover, .ayuda-termino.abierta { background: #eef4fc; border-color: #2a78d6; color: #1c5cab; }
  .ayuda-termino:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .ayuda-burbuja.oculta { visibility: hidden; }
  .ayuda-burbuja {
    position: fixed;
    z-index: 10000;
    box-sizing: border-box;
    max-width: min(280px, calc(100vw - 16px));
    padding: 9px 11px;
    border-radius: 8px;
    background: #1f2937;
    color: #fff;
    font: 400 12.5px/1.4 system-ui, sans-serif;
    text-align: left;
    white-space: normal;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
    pointer-events: none;
  }
</style>

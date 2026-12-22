<script>
  import AyudaTermino from "../../../shared/AyudaTermino.svelte";
  import { activa } from "../../../../utils/teclado.js";
  import { createEventDispatcher } from "svelte";
  import { textoConjuntos, AVISO_SIN_CONJUNTOS } from "../../../../utils/configuracion.js";

  /** filasDisciplinas(): las disciplinas con cuántos conjuntos y actividades activos tienen. */
  export let filas = [];

  const dispatch = createEventDispatcher();
  const cols = "minmax(0,1.2fr) 200px 170px 130px 130px";
</script>

<div class="sub-card scroll-x">
  <div class="sub-table-bar">
    <span class="sub-table-bar-text"><strong>{filas.length}</strong> disciplinas · clic en una fila para ver sus conjuntos y sus actividades</span>
  </div>
  <div class="sub-th" style="grid-template-columns:{cols}">
    <span>Disciplina<AyudaTermino termino="disciplina" /></span>
    <span>¿Se registra desde el celular?</span>
    <span>¿Se elige conjunto?</span>
    <span>Conjuntos<AyudaTermino termino="conjunto" /></span>
    <span>Actividades</span>
  </div>
  {#each filas as d (d.codigo)}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
    <div class="sub-tr clickable" style="grid-template-columns:{cols}" role="button" tabindex="0"
      on:click={() => dispatch("abrir", d)} on:keydown={(e) => activa(e) && dispatch("abrir", d)}>
      <span class="nombre">{d.nombre}</span>
      <span>{#if d.capturaMovil}<span class="sub-badge ok">✓ Sí</span>{:else}<span class="sub-badge neu">○ Solo web</span>{/if}</span>
      <span class="gris">{textoConjuntos(d.conjuntos)}</span>
      <span class="num">
        {#if d.conjuntos === "NO"}—{:else}{d.nConjuntos}{/if}
        {#if d.sinConjuntos}<span class="sub-badge warn" title={AVISO_SIN_CONJUNTOS}>Sin conjuntos</span>{/if}
      </span>
      <span class="num">{d.nActividades}</span>
    </div>
  {:else}
    <div class="sub-empty">Sin disciplinas.</div>
  {/each}
</div>

<style>
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 760px;
  }
  .nombre {
    font-weight: 600;
  }
  .gris {
    color: #52514e;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
</style>

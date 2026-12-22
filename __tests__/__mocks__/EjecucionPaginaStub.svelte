<script>
  // Stub de la página de la visita para SubestacionesEjecuciones.test.js — ese
  // archivo ya cubre la orquestación (qué fila la abre, qué pasa si falla la
  // carga), y la página real tiene su propia cobertura en
  // __tests__/views/EjecucionPagina.test.js.
  import { createEventDispatcher } from "svelte";
  export let ejecucion = null;
  export let isLoading = false;
  export let volverTexto = "";
  const dispatch = createEventDispatcher();
</script>

<div data-testid="detalle-modal-stub">
  {#if isLoading}<span data-testid="detalle-loading">cargando</span>{/if}
  {#if ejecucion}<span data-testid="detalle-id">{ejecucion.id}</span>{/if}
  <button type="button" data-testid="detalle-cerrar" on:click={() => dispatch("close")}>cerrar</button>
</div>

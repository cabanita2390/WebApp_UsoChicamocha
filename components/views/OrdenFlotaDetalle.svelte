<script>
  /** Todo lo que se sabe de una orden de flota: lo que no cabe en la lista (quién la creó, especialidad, tiempo…). */
  import { createEventDispatcher } from "svelte";

  export let orden;
  /** Las columnas de la lista: el detalle dice lo mismo, con los mismos textos. */
  export let columns = [];
  export let extra = [];

  const dispatch = createEventDispatcher();
  $: datos = [...columns, ...extra].filter((c) => c.header && c.accessorFn).slice(1).map((c) => ({ l: c.header, v: c.accessorFn(orden) }));
  $: completada = ["completada", "done"].includes(String(orden.order?.status ?? "").toLowerCase());
</script>

<svelte:window on:keydown={(e) => e.key === "Escape" && dispatch("close")} />

<!-- svelte-ignore a11y-no-static-element-interactions a11y-click-events-have-key-events -->
<div class="modal-overlay ventana-orden" on:click|self={() => dispatch("close")}>
  <div class="modal-content" role="dialog" aria-modal="true" aria-label="Detalle de la orden">
    <div class="modal-header">
      <h2>Orden {orden.order?.consecutive ?? ""}</h2>
      <button class="close-btn" aria-label="Cerrar" on:click={() => dispatch("close")}>×</button>
    </div>
    <div class="modal-body">
      <dl>
        {#each datos as d}<div><dt>{d.l}</dt><dd>{d.v}</dd></div>{/each}
      </dl>
    </div>
    <div class="modal-footer">
      <button class="btn-cancel" on:click={() => dispatch("close")}>Cerrar</button>
      {#if !completada}<button class="btn-create" on:click={() => dispatch("ejecutar")}>Ejecutar esta orden</button>{/if}
    </div>
  </div>
</div>

<style>
  dl { margin: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 16px 20px; }
  dt { font-size: 12px; color: #5f5e5a; }
  dd { margin: 3px 0 0; font-size: 13.5px; font-weight: 600; overflow-wrap: anywhere; }
</style>

<script>
  /**
   * «Se cambia cada…»: los plazos de siempre más «Otro…» para escribir uno propio (ej. 3.000 horas).
   * El valor es «m6» (meses) / «h2000» (horas) / «» (sin fecha), igual que OPCIONES_VIDA_UTIL.
   */
  import { opcionesVidaUtil, VIDA_OTRO, valorDeVidaPersonalizada, vidaPersonalizadaDeValor } from "../../../../utils/hojaVida.js";

  export let value = "";
  export let ariaLabel = "Se cambia cada";
  /** Texto de la opción vacía (por defecto «Sin fecha»). */
  export let sinLabel = "";

  let otro = false;
  let cantidad = "";
  let unidad = "horas";

  $: opciones = opcionesVidaUtil(value, sinLabel);

  function elegir(e) {
    const v = e.currentTarget.value;
    if (v === VIDA_OTRO) {
      const actual = vidaPersonalizadaDeValor(value);
      cantidad = actual.cantidad;
      unidad = actual.unidad;
      otro = true;
    } else {
      otro = false;
      value = v;
    }
  }

  function escribir() {
    const v = valorDeVidaPersonalizada(cantidad, unidad);
    if (v) value = v;
  }
</script>

<span class="vida-util">
  <select class="sub-select" value={otro ? VIDA_OTRO : value} aria-label={ariaLabel} on:change={elegir}>
    {#each opciones as o}<option value={o.value}>{o.label}</option>{/each}
    <option value={VIDA_OTRO}>Otro…</option>
  </select>
  {#if otro}
    <span class="otro">
      <input class="sub-input" type="number" min="1" step="1" bind:value={cantidad} on:input={escribir}
        placeholder="Cantidad" aria-label="{ariaLabel}: cantidad" />
      <select class="sub-select" bind:value={unidad} on:change={escribir} aria-label="{ariaLabel}: unidad">
        <option value="horas">horas</option><option value="meses">meses</option>
      </select>
    </span>
  {/if}
</span>

<style>
  .vida-util { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .otro { display: flex; gap: 4px; }
  .otro .sub-input { width: 90px; min-width: 0; }
</style>

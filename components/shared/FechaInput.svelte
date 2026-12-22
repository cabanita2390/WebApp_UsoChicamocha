<script>
  /**
   * Fecha en la casilla como dd/mm/aaaa (se escribe con las barras puestas solas) y un botón de calendario.
   * El valor sigue siendo aaaa-mm-dd, igual que `<input type="date">`: los stores y el API no cambian.
   */
  import { createEventDispatcher } from "svelte";
  import { isoAMostrar, mascaraFecha, mostrarAIso, errorDeFecha } from "../../utils/fecha.js";

  export let value = "";
  export let id = undefined;
  export let name = undefined;
  export let min = "";
  export let max = "";
  export let disabled = false;
  export let required = false;
  export let placeholder = "dd/mm/aaaa";
  let clase = "";
  export { clase as class };

  const dispatch = createEventDispatcher();
  let texto = isoAMostrar(value);
  let ultimo = value ?? "";
  let caja;
  let selector;

  // Un cambio desde afuera (el formulario se limpia, se carga otro registro) se refleja en la casilla.
  $: if ((value ?? "") !== ultimo) {
    ultimo = value ?? "";
    if (mostrarAIso(texto) !== ultimo) texto = isoAMostrar(ultimo);
  }
  $: if (caja) caja.setCustomValidity(errorDeFecha(texto, { min, max, required }));

  function poner(iso) {
    ultimo = iso;
    value = iso;
    dispatch("input", iso);
    dispatch("change", iso);
  }

  function alEscribir(e) {
    // Pegar «2026-06-01» (aaaa-mm-dd) también vale.
    const bruto = e.target.value;
    texto = /^\d{4}-\d{2}-\d{2}$/.test(bruto) ? isoAMostrar(bruto) : mascaraFecha(bruto);
    e.target.value = texto;
    poner(mostrarAIso(texto) ?? "");
  }

  function alElegir(e) {
    const iso = e.target.value;
    texto = isoAMostrar(iso);
    poner(iso);
  }

  function abrirCalendario() {
    if (disabled || !selector) return;
    try { selector.showPicker(); } catch { selector.focus(); selector.click(); }
  }
</script>

<span class="fecha-input">
  <input bind:this={caja} type="text" inputmode="numeric" autocomplete="off" maxlength="10"
    {id} {name} {placeholder} {disabled} {required} class={clase} value={texto} on:input={alEscribir} />
  <button type="button" class="fecha-cal" {disabled} aria-label="Abrir calendario" title="Abrir calendario" on:click={abrirCalendario}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" />
    </svg>
  </button>
  <input bind:this={selector} class="fecha-nativo" type="date" tabindex="-1" aria-hidden="true" {min} {max} {disabled}
    value={mostrarAIso(texto) ?? ""} on:change={alElegir} />
</span>

<style>
  .fecha-input { position: relative; display: block; width: 100%; }
  /* El estilo de cada pantalla no llega aquí (Svelte lo acota a su componente): base neutra parecida a los campos del sistema. */
  .fecha-input > input[type="text"] {
    width: 100%; box-sizing: border-box; padding: 8px 36px 8px 10px; margin: 0;
    font: inherit; color: inherit; background: #fff;
    border: 1px solid #cbd5e1; border-radius: 6px;
  }
  .fecha-input > input[type="text"]:focus { outline: 2px solid #93c5fd; outline-offset: 0; border-color: #60a5fa; }
  .fecha-input > input[type="text"]:disabled { background: #f1f5f9; color: #94a3b8; cursor: not-allowed; }
  .fecha-input > input[type="text"]:invalid:not(:placeholder-shown) { border-color: #f87171; }
  .fecha-cal {
    position: absolute; right: 4px; top: 50%; transform: translateY(-50%);
    display: inline-flex; align-items: center; justify-content: center;
    width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px;
    background: transparent; color: #64748b; cursor: pointer;
  }
  .fecha-cal:hover:not(:disabled) { background: rgba(100, 116, 139, 0.15); color: #1e293b; }
  .fecha-cal:disabled { opacity: 0.5; cursor: not-allowed; }
  .fecha-nativo { position: absolute; right: 0; bottom: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; border: 0; padding: 0; }
</style>

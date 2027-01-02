<script>
  /**
   * «Buscar en Configuración»: una caja que encuentra estaciones, equipos (por nombre o serie), conjuntos, elementos
   * y referencias entre lo que la pantalla ya cargó, y lleva a su página. Flechas para moverse, Enter para abrir.
   */
  import { push } from "svelte-spa-router";
  import { disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { buscarEnConfiguracion, TIPOS_RESULTADO } from "../../../../utils/configuracion.js";

  export let estaciones = [];
  export let equipos = [];
  export let conjuntos = [];
  export let tipos = [];
  /** Listas de repuestos compartidas (de todas las disciplinas). */
  export let listas = [];

  let q = "";
  let abierto = false;
  let activo = 0;
  $: resultados = buscarEnConfiguracion({ estaciones, equipos, conjuntos, tipos, listas, disciplinaLabel }, q);
  $: (q, (activo = 0));

  function ir(r) {
    if (!r) return;
    abierto = false;
    q = "";
    if (r.pestana) configuracionTab.set(r.pestana);
    push(r.ruta);
  }

  function tecla(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      abierto = true;
      activo = Math.min(activo + 1, resultados.length - 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activo = Math.max(activo - 1, 0);
    } else if (e.key === "Enter") {
      e.preventDefault();
      ir(resultados[activo]);
    } else if (e.key === "Escape") {
      abierto = false;
    }
  }
</script>

<!-- svelte-ignore a11y-no-static-element-interactions -->
<div class="buscador" on:focusout={(e) => !e.currentTarget.contains(e.relatedTarget) && (abierto = false)}>
  <input class="sub-buscar-tabla" type="search" bind:value={q} placeholder="Buscar en Configuración: estación, equipo, serie, tipo, elemento, referencia…"
    aria-label="Buscar en Configuración" role="combobox" aria-expanded={abierto && q.trim().length >= 2} aria-controls="resultados-config"
    autocomplete="off" on:input={() => (abierto = true)} on:focus={() => (abierto = true)} on:keydown={tecla} />
  {#if abierto && q.trim().length >= 2}
    <ul class="resultados" id="resultados-config" role="listbox" aria-label="Resultados">
      {#each resultados as r, i (r.key)}
        <li>
          <button type="button" role="option" aria-selected={i === activo} class:activo={i === activo}
            on:mouseenter={() => (activo = i)} on:click={() => ir(r)}>
            <span class="tipo">{TIPOS_RESULTADO[r.tipo]}</span>
            <span class="texto">{r.texto}</span>
            {#if r.detalle}<span class="detalle">{r.detalle}</span>{/if}
          </button>
        </li>
      {:else}
        <li class="nada">Nada coincide con «{q.trim()}».</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .buscador {
    position: relative;
    width: min(460px, 100%);
  }
  .buscador .sub-buscar-tabla {
    width: 100%;
  }
  .resultados {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 4px);
    z-index: 20;
    margin: 0;
    padding: 4px;
    list-style: none;
    background: #fff;
    border: 1px solid #e3e1dc;
    border-radius: 10px;
    box-shadow: 0 8px 24px rgba(11, 11, 11, 0.12);
    max-height: 360px;
    overflow-y: auto;
  }
  .resultados button {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    display: grid;
    grid-template-columns: 90px minmax(0, 1fr);
    column-gap: 8px;
    padding: 8px 10px;
    border-radius: 6px;
    cursor: pointer;
    font-size: 14px;
  }
  .resultados button.activo {
    background: #eef4fc;
  }
  .tipo {
    grid-row: span 2;
    font-size: 12px;
    color: #52514e;
    padding-top: 2px;
  }
  .texto {
    font-weight: 600;
  }
  .detalle {
    font-size: 12.5px;
    color: #52514e;
  }
  .nada {
    padding: 10px;
    font-size: 13px;
    color: #52514e;
  }
</style>

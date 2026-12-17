<script>
  import { createEventDispatcher } from "svelte";
  import { disciplinas, disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { disciplinaFiltro } from "../../../../stores/subestacionesFilters.js";

  /** ElementoIntervenidoResponse[]: { elementoId, nombre, intervenciones, estaciones, disciplina }, de más a menos. */
  export let filas = [];
  /** Texto gris junto al título, p. ej. "2026 · todas las estaciones". */
  export let alcance = "";
  /** Cuántos mostrar; el resto se resume en una línea. */
  export let tope = 8;
  /** Mostrar "en N estaciones" (no tiene sentido dentro del detalle de una estación). */
  export let conEstaciones = true;

  const dispatch = createEventDispatcher();

  // El nombre sale del catálogo de disciplinas (nunca escrito a mano); sin disciplina elegida, texto genérico.
  $: nombreDisciplina = $disciplinaFiltro ? ($disciplinas, disciplinaLabel($disciplinaFiltro)) : "";
  $: vacio = nombreDisciplina ? `Todavía no hay visitas de ${nombreDisciplina} que marquen elementos.` : "Todavía no hay visitas que marquen elementos.";
  $: visibles = filas.slice(0, tope);
  // Con todas las disciplinas, un nombre que se repite («Rodamientos» de Eléctrico y de Electromecánico) lleva la suya.
  $: repetidos = new Set(filas.map((f) => f.nombre).filter((n, i, todos) => todos.indexOf(n) !== i));
  $: etiqueta = (f) => ($disciplinas, !$disciplinaFiltro && f.disciplina && repetidos.has(f.nombre) ? `${f.nombre} · ${disciplinaLabel(f.disciplina)}` : f.nombre);
  $: resto = filas.length - visibles.length;
  $: max = Math.max(1, ...visibles.map((f) => f.intervenciones));
</script>

<div class="sub-card">
  <div class="card-t">Elementos más intervenidos <span class="normal">· {alcance}</span></div>
  <div class="lista">
    {#each visibles as f (f.elementoId)}
      <div class="item">
        <div class="top">
          <button class="enlace" title="Ver las visitas que marcaron este elemento" on:click={() => dispatch("ver", f)}>{etiqueta(f)}</button>
          <span class="cifra">
            <strong>{f.intervenciones}</strong>
            {f.intervenciones === 1 ? "visita" : "visitas"}{conEstaciones ? ` · ${f.estaciones} ${f.estaciones === 1 ? "estación" : "estaciones"}` : ""}
          </span>
        </div>
        <div class="barra"><div style="width:{(f.intervenciones / max) * 100}%"></div></div>
      </div>
    {:else}
      <div class="sub-empty">{vacio}</div>
    {/each}
    {#if resto > 0}
      <div class="resto">y {resto} {resto === 1 ? "elemento más" : "elementos más"} con menos visitas</div>
    {/if}
  </div>
</div>

<style>
  .card-t {
    padding: 12px 18px;
    font-size: 13px;
    font-weight: 600;
    border-bottom: 1px solid rgba(11, 11, 11, 0.06);
  }
  .normal {
    font-weight: 400;
    color: #898781;
  }
  .lista {
    padding: 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .item {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
  }
  .cifra {
    color: #52514e;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .cifra strong {
    color: #0b0b0b;
  }
  .enlace {
    background: none;
    border: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .enlace:hover {
    color: #2a78d6;
    text-decoration: underline;
  }
  .enlace:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .barra {
    height: 8px;
    background: #f0f0ee;
    border-radius: 999px;
    overflow: hidden;
  }
  .barra div {
    height: 100%;
    border-radius: 999px;
    background: var(--sub-avance);
  }
  .resto {
    font-size: 12px;
    color: #898781;
  }
</style>

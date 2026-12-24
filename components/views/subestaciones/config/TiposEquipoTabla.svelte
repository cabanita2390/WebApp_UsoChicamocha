<script>
  /**
   * Pestaña «Tipos de equipo»: cada clase de máquina con cuántos componentes, cuántas filas de preventivo y cuántos
   * equipos la usan. La fila abre su página.
   */
  import { createEventDispatcher } from "svelte";
  import { activa } from "../../../../utils/teclado.js";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import PasarATipoPanel from "./PasarATipoPanel.svelte";

  /** TipoEquipoResponse[] (activos e inactivos) */
  export let tipos = [];
  /** Todos los conjuntos: el asistente «Pasar a tipo» elige entre los de las disciplinas con equipos. */
  export let conjuntos = [];

  const dispatch = createEventDispatcher();
  const cols = "minmax(0,1.6fr) 130px 130px 150px 110px";
  let q = "";
  let pasando = false;
  $: visibles = [...tipos]
    .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, "es"))
    .filter((t) => coincideTexto([t.nombre], q));
</script>

<div class="sub-card scroll-x">
  <div class="sub-table-bar">
    <span class="sub-table-bar-text"><strong>{tipos.length}</strong> {tipos.length === 1 ? "tipo" : "tipos"} · sus componentes y su preventivo salen en el F18 de cada equipo</span>
    <div class="sub-table-bar-acciones">
      <input class="sub-buscar-tabla" type="search" bind:value={q} placeholder="Buscar tipo…" aria-label="Buscar tipo de equipo" />
      <button class="sub-btn" on:click={() => (pasando = true)}>Pasar a tipo</button>
      <button class="sub-btn-primary" on:click={() => dispatch("nuevo")}>+ Nuevo tipo</button>
    </div>
  </div>
  <div class="sub-th" style="grid-template-columns:{cols}">
    <span>Tipo de equipo</span><span>Componentes</span><span>Preventivo</span><span>Equipos de este tipo</span><span>Estado</span>
  </div>
  {#each visibles as t (t.id)}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
    <div class="sub-tr clickable" class:inactivo={!t.activo} style="grid-template-columns:{cols}" role="button" tabindex="0"
      aria-label={`Abrir ${t.nombre}`} on:click={() => dispatch("abrir", t)} on:keydown={(e) => activa(e) && dispatch("abrir", t)}>
      <span class="nombre">{t.nombre}</span>
      <span>{(t.componentes ?? []).length || "—"}</span>
      <span>{(t.preventivo ?? []).length || "—"}</span>
      <span>{t.equipos || "Ninguno"}</span>
      <span>{#if t.activo}<span class="sub-badge ok">✓ Activo</span>{:else}<span class="sub-badge neu">○ Quitado</span>{/if}</span>
    </div>
  {:else}
    <div class="sub-empty">{q ? `Ningún tipo coincide con «${q}».` : "Todavía no hay tipos de equipo. Sin tipo, el F18 sale con Componentes y Preventivo vacíos, como el papel."}</div>
  {/each}
</div>

{#if pasando}
  <PasarATipoPanel {conjuntos} on:cerrar={() => (pasando = false)}
    on:creado={(e) => { pasando = false; dispatch("abrir", e.detail); }} />
{/if}

<style>
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 700px;
  }
  .nombre {
    font-weight: 600;
  }
  .inactivo {
    color: #898781;
  }
</style>

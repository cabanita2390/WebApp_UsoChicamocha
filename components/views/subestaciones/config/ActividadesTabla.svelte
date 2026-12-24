<script>
  import { activa } from "../../../../utils/teclado.js";
  import { createEventDispatcher } from "svelte";
  import { disciplinaLabel } from "../../../../config/subestaciones.js";
  import { ordenarFilas } from "../../../../utils/ordenTabla.js";
  import ThOrden from "../ThOrden.svelte";
  import PieTabla from "./PieTabla.svelte";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";

  /** ActividadResponse[] (todas las disciplinas, activas e inactivas) */
  export let actividades = [];
  /** Año actual del servidor, para el encabezado "Citas {año}". */
  export let anioActual = null;
  /** false dentro de la página de una disciplina: todas son de ella. */
  export let conDisciplina = true;

  const dispatch = createEventDispatcher();
  // Sin columna Código (P1/D3); con Nombre corto (P2).
  $: cols = conDisciplina ? "minmax(0,1.6fr) 150px 120px 170px 110px 110px" : "minmax(0,1.6fr) 150px 170px 110px 110px";

  // Sin orden elegido se respeta el del servidor.
  let orden = null;
  const VALORES = {
    nombre: (a) => a.nombre,
    corto: (a) => a.nombreCorto || null,
    disciplina: (a) => disciplinaLabel(a.disciplina),
    captura: (a) => (a.capturaMovilHabilitada ? 0 : 1),
    citas: (a) => a.citasPublicadasAnio ?? 0,
    estado: (a) => (a.activa ? 0 : 1),
  };
  $: filas = ordenarFilas(actividades, orden, VALORES, (a) => a.nombre);

  // Buscador y paginación en el navegador: el catálogo llega completo, pero puede crecer mucho.
  let tam = 20;
  let q = "";
  let pagina = 0;
  $: (q, orden, (pagina = 0));
  $: visibles = filas.filter((it) => coincideTexto([it.nombre, it.nombreCorto], q));
  $: if (pagina > 0 && pagina * tam >= visibles.length) pagina = Math.max(0, Math.ceil(visibles.length / tam) - 1);
  $: pag = visibles.slice(pagina * tam, (pagina + 1) * tam);
</script>

<div class="sub-card scroll-x">
  <div class="sub-table-bar">
    <span class="sub-table-bar-text">{#if q}<strong>{visibles.length}</strong> de {actividades.length}{:else}<strong>{actividades.length}</strong>{/if} actividades</span>
    <div class="sub-table-bar-acciones">
      <input class="sub-buscar-tabla" type="search" bind:value={q} placeholder="Buscar actividad…" aria-label="Buscar actividad" />
      <button class="sub-btn-primary" on:click={() => dispatch("nueva")}>+ Nueva actividad</button>
    </div>
  </div>
  <p class="nota">Las actividades escritas a mano en una orden son de un solo uso y no salen aquí.</p>
  <div class="sub-th" style="grid-template-columns:{cols}">
    <ThOrden campo="nombre" {orden} on:orden={(e) => (orden = e.detail)}>Nombre</ThOrden>
    <ThOrden campo="corto" {orden} on:orden={(e) => (orden = e.detail)}>Nombre corto</ThOrden>
    {#if conDisciplina}<ThOrden campo="disciplina" {orden} on:orden={(e) => (orden = e.detail)}>Disciplina</ThOrden>{/if}
    <ThOrden campo="captura" {orden} on:orden={(e) => (orden = e.detail)}>Captura móvil</ThOrden>
    <ThOrden campo="citas" dirInicial="desc" {orden} on:orden={(e) => (orden = e.detail)}>Citas {anioActual ?? ""}</ThOrden>
    <ThOrden campo="estado" {orden} on:orden={(e) => (orden = e.detail)}>Estado</ThOrden>
  </div>
  {#each pag as a (a.id)}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
    <div class="sub-tr clickable" class:inactiva={!a.activa} style="grid-template-columns:{cols}"
      role="button" tabindex="0" on:click={() => dispatch("editar", a)}
      on:keydown={(e) => activa(e) && dispatch("editar", a)}>
      <span class="nombre">{a.nombre}</span>
      <span class="gris">{a.nombreCorto ?? "—"}</span>
      {#if conDisciplina}<span class="gris">{disciplinaLabel(a.disciplina)}</span>{/if}
      <span class="gris">{a.capturaMovilHabilitada ? "Sí, habilitada" : "No — solo web"}</span>
      <span class="num">{a.citasPublicadasAnio ?? 0}</span>
      <span>
        {#if a.activa}
          <span class="sub-badge ok">✓ Activa</span>
        {:else}
          <span class="sub-badge neu">○ Inactiva</span>
        {/if}
      </span>
    </div>
  {:else}
    <div class="sub-empty">{#if q}Ninguna actividad coincide con «{q}».{:else}Sin actividades registradas.{/if}</div>
  {/each}
  <PieTabla bind:pagina bind:tam total={visibles.length} />
</div>

<style>
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 860px;
  }
  .nota {
    margin: 0;
    padding: 8px 16px;
    font-size: 12.5px;
    color: #52514e;
  }
  .nombre {
    padding-right: 12px;
  }
  .gris {
    color: #52514e;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .inactiva,
  .inactiva .gris {
    color: #898781;
  }
</style>

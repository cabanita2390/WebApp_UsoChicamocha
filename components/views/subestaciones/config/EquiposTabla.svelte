<script>
  /**
   * Configuración › Equipos (hoja de vida, V55): los equipos de cada instalación. Los de conjuntos con
   * varios por estación (Motores, Gabinete de potencia) se cargan con un script o aquí; los de uno por
   * estación se crean solos con la primera visita y aquí se ajusta su ficha.
   */
  import { createEventDispatcher } from "svelte";
  import { ordenarFilas } from "../../../../utils/ordenTabla.js";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import { disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { horasTexto } from "../../../../utils/hojaVida.js";
  import ThOrden from "../ThOrden.svelte";
  import PieTabla from "./PieTabla.svelte";

  /** EquipoResponse[] (activos y dados de baja) */
  export let equipos = [];
  /** EstacionResponse[] para el filtro. */
  export let estaciones = [];

  const dispatch = createEventDispatcher();
  const cols = "minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) 170px 120px 110px 110px";
  const ORIGEN = { SCRIPT: "Carga inicial", ADMIN: "Configuración", PRIMERA_VISITA: "Primera visita" };
  const CAMPOS_FICHA = ["codigo", "marca", "modelo", "potencia", "serie", "anioAdquisicion", "cargoResponsable"];
  /** «Completa», «Parcial» o «Sin ficha» según cuántos datos de la ficha técnica tiene. */
  const ficha = (e) => {
    const n = CAMPOS_FICHA.filter((k) => e[k] != null && e[k] !== "").length + (e.tieneManual != null ? 1 : 0);
    return n === 0 ? "Sin ficha" : n >= 5 ? "Completa" : "Parcial";
  };

  let estacionId = "";
  let conjunto = "";
  let q = "";
  $: conjuntos = [...new Set(equipos.map((e) => e.conjuntoNombre))].sort((a, b) => a.localeCompare(b, "es"));

  let orden = null;
  const VALORES = {
    nombre: (e) => e.nombre,
    estacion: (e) => e.estacionNombre,
    conjunto: (e) => e.conjuntoNombre,
    estado: (e) => (e.activo ? 0 : 1),
  };
  $: filas = ordenarFilas(equipos, orden, VALORES, (e) => `${e.estacionNombre} ${e.conjuntoNombre} ${e.nombre}`);

  let tam = 20;
  let pagina = 0;
  $: (q, orden, estacionId, conjunto, (pagina = 0));
  $: visibles = filas.filter(
    (e) =>
      (!estacionId || e.estacionId === Number(estacionId)) &&
      (!conjunto || e.conjuntoNombre === conjunto) &&
      coincideTexto([e.nombre, e.serie, e.marca], q),
  );
  $: if (pagina > 0 && pagina * tam >= visibles.length) pagina = Math.max(0, Math.ceil(visibles.length / tam) - 1);
  $: pag = visibles.slice(pagina * tam, (pagina + 1) * tam);
</script>

<div class="sub-card scroll-x">
  <div class="sub-table-bar">
    <span class="sub-table-bar-text">
      {#if q || estacionId || conjunto}<strong>{visibles.length}</strong> de {equipos.length}{:else}<strong>{equipos.length}</strong>{/if}
      equipos · click en una fila para editar
    </span>
    <div class="sub-table-bar-acciones">
      <select class="sub-select" bind:value={estacionId} aria-label="Estación">
        <option value="">Todas las estaciones</option>
        {#each estaciones as s (s.id)}<option value={String(s.id)}>{s.nombre}</option>{/each}
      </select>
      <select class="sub-select" bind:value={conjunto} aria-label="Conjunto">
        <option value="">Todos los conjuntos</option>
        {#each conjuntos as c}<option value={c}>{c}</option>{/each}
      </select>
      <input class="sub-buscar-tabla" type="search" bind:value={q} placeholder="Buscar equipo o serie…" aria-label="Buscar equipo" />
      <button class="sub-btn-primary" on:click={() => dispatch("nuevo")}>+ Nuevo equipo</button>
    </div>
  </div>
  <div class="sub-th" style="grid-template-columns:{cols}">
    <ThOrden campo="nombre" {orden} on:orden={(e) => (orden = e.detail)}>Equipo</ThOrden>
    <ThOrden campo="estacion" {orden} on:orden={(e) => (orden = e.detail)}>Estación</ThOrden>
    <ThOrden campo="conjunto" {orden} on:orden={(e) => (orden = e.detail)}>Conjunto</ThOrden>
    <span>Disciplinas</span>
    <span>Ficha técnica</span>
    <span>Horas</span>
    <ThOrden campo="estado" {orden} on:orden={(e) => (orden = e.detail)}>Estado</ThOrden>
  </div>
  {#each pag as e (e.id)}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
    <div class="sub-tr clickable" class:inactiva={!e.activo} style="grid-template-columns:{cols}"
      role="button" tabindex="0" on:click={() => dispatch("editar", e)}
      on:keydown={(ev) => ev.key === "Enter" && dispatch("editar", e)}>
      <span class="nombre">
        {e.nombre}
        <span class="gris origen">{ORIGEN[e.origen] ?? e.origen}</span>
      </span>
      <span>{e.estacionNombre}</span>
      <span>{e.conjuntoNombre}</span>
      <span class="gris">{e.disciplinas.map(disciplinaLabel).join(" · ")}</span>
      <span class="gris">{ficha(e)}</span>
      <span class="gris">{e.llevaHoras ? horasTexto(e.ultimaLecturaHoras) : "—"}</span>
      <span>
        {#if e.activo}
          <span class="sub-badge ok">✓ Activo</span>
        {:else}
          <span class="sub-badge neu">○ De baja</span>
        {/if}
      </span>
    </div>
  {:else}
    <div class="sub-empty">
      {#if equipos.length}Ningún equipo coincide con los filtros.{:else}Todavía no hay equipos. Los de uno por estación (Transformador, Subestación…) aparecen solos con la primera visita; los motores y gabinetes se cargan con «+ Nuevo equipo» o con el script de carga.{/if}
    </div>
  {/each}
  <PieTabla bind:pagina bind:tam total={visibles.length} />
</div>

<style>
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 960px;
  }
  .nombre {
    display: flex;
    flex-direction: column;
  }
  .origen {
    font-size: 11.5px;
  }
  .inactiva {
    color: #898781;
  }
</style>

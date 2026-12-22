<script>
  import { activa } from "../../../../utils/teclado.js";
  import { createEventDispatcher } from "svelte";
  import { disciplinaLabel } from "../../../../config/subestaciones.js";
  import { ordenarFilas } from "../../../../utils/ordenTabla.js";
  import ThOrden from "../ThOrden.svelte";
  import PieTabla from "./PieTabla.svelte";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import IconoConjunto from "./IconoConjunto.svelte";
  import { usaEquipos } from "../../../../stores/disciplinas.js";
  import { buscarEquipos, seriesRepetidas, resumenVidaUtil, sinElementosConfirmados, AVISO_SIN_ELEMENTOS, resumenEquiposConjunto, textoEquiposConjunto } from "../../../../utils/conjuntoPagina.js";

  /** ItemCatalogoResponse[]: conjuntos o elementos (todas las disciplinas, activos e inactivos). */
  export let items = [];
  /** { singular: "conjunto", plural: "conjuntos", ayuda: "…" } */
  export let textos;
  /** Conjuntos: el ícono que ve el operario en el móvil, junto al nombre. */
  export let conIcono = false;
  /** Conjuntos: columna con cuántos elementos tiene adentro (y cuántos faltan por revisar). */
  export let conElementos = false;
  /** Conjuntos con hoja de vida: EquipoResponse[] de todas las estaciones (columna «Equipos» y buscador por serie). */
  export let equipos = [];
  /** Alguna disciplina usa equipos: se muestra la columna «Equipos en las estaciones». */
  export let conEquipos = false;
  /** false dentro de la página de una disciplina: todos son de ella. */
  export let conDisciplina = true;

  const dispatch = createEventDispatcher();
  $: colDisc = conDisciplina ? (conElementos && conEquipos ? " 130px" : " 160px") : "";
  $: cols = conElementos
    ? conEquipos
      ? `minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,1.3fr)${colDisc} 110px`
      : `minmax(0,1.6fr) 150px${colDisc} 120px`
    : `minmax(0,1.6fr)${colDisc} 120px`;
  const repuestosDe = (x) => (x.elementos ?? []).filter((e) => (e.repuestos ?? []).length).length;
  /** «Varios por estación · 55 equipos en 12 estaciones» / «Uno por estación · 2 equipos en 2 estaciones». */
  function equiposDe(x) {
    if (!usaEquipos(x.disciplina)) return null;
    const r = resumenEquiposConjunto(equipos, x.id);
    const activos = { length: r.total };
    const estaciones = r.estaciones;
    if (x.variosEquipos) {
      return { tipo: "Varios por estación", det: activos.length ? `${activos.length} ${activos.length === 1 ? "equipo" : "equipos"} en ${estaciones} ${estaciones === 1 ? "estación" : "estaciones"}${x.llevaHoras ? " · con horómetro" : ""}` : "Aún sin equipos cargados" };
    }
    return { tipo: "Uno por estación", det: r.total ? textoEquiposConjunto(r) : "Aún ninguno: nadie lo ha marcado" };
  }
  // Elementos y repuestos que escribió un operario con «Otro» y falta revisar.
  const porRevisar = (x) =>
    (x.elementos ?? []).reduce((n, e) => n + (e.provisional ? 1 : 0) + (e.repuestos ?? []).filter((r) => r.provisional).length, 0);

  let orden = null;
  const VALORES = {
    nombre: (x) => x.nombre,
    disciplina: (x) => disciplinaLabel(x.disciplina),
    elementos: (x) => (x.elementos ?? []).length,
    estado: (x) => (x.activa ? 0 : 1),
  };
  $: filas = ordenarFilas(items, orden, VALORES, (x) => x.nombre);

  // Buscador y paginación en el navegador: el catálogo llega completo, pero puede crecer mucho.
  let tam = 20;
  let q = "";
  let pagina = 0;
  $: (q, orden, (pagina = 0));
  // En conjuntos también se busca por los elementos que tienen adentro ("fusibles" muestra sus conjuntos).
  $: visibles = filas.filter((it) => coincideTexto([it.nombre, ...(it.elementos ?? []).map((e) => e.nombre)], q));
  // También encuentra equipos por nombre o serie (lleva a la página del conjunto con ese equipo abierto).
  $: equiposHallados = conEquipos ? buscarEquipos(equipos, items, q) : [];
  $: repetidas = seriesRepetidas(equiposHallados);
  let buscando = false;
  $: if (pagina > 0 && pagina * tam >= visibles.length) pagina = Math.max(0, Math.ceil(visibles.length / tam) - 1);
  $: pag = visibles.slice(pagina * tam, (pagina + 1) * tam);
</script>

<div class="sub-card">
  <div class="sub-table-bar">
    <span class="sub-table-bar-text">{#if q}<strong>{visibles.length}</strong> de {items.length}{:else}<strong>{items.length}</strong>{/if} {textos.plural} · {textos.ayuda}</span>
    <div class="sub-table-bar-acciones">
      <!-- svelte-ignore a11y-no-static-element-interactions -->
      <div class="buscador" on:focusin={() => (buscando = true)} on:focusout={(e) => !e.currentTarget.contains(e.relatedTarget) && (buscando = false)}>
        <input class="sub-buscar-tabla" class:ancho={conEquipos} type="search" bind:value={q}
          placeholder={conEquipos ? `Buscar ${textos.singular}, elemento, equipo o serie` : `Buscar ${textos.singular}…`}
          aria-label={`Buscar ${textos.singular}`} />
        {#if buscando && equiposHallados.length}
          <div class="hallados" role="listbox" aria-label="Equipos encontrados">
            <span class="hallados-t">Equipos · {equiposHallados.length}</span>
            {#each equiposHallados as e (e.id)}
              <button type="button" role="option" aria-selected="false" class="hallado" on:click={() => dispatch("abrirEquipo", e)}>
                <span class="hallado-txt"><strong>{e.nombre}</strong>{#if !e.activo} <span class="sub-badge neu">Dado de baja</span>{/if}
                  <span class="gris">{e.conjuntoNombre} · {e.estacionNombre}{e.serie ? ` · serie ${e.serie}` : ""}</span></span>
                <span class="abrir">Abrir ›</span>
              </button>
            {/each}
            {#if repetidas.length}
              <span class="repetida">Hay equipos con la misma serie ({repetidas.join(", ")}). Revisa la placa de cada uno.</span>
            {/if}
            <span class="hallados-pie">Abrir lleva a la página del conjunto, con ese equipo abierto.</span>
          </div>
        {/if}
      </div>
      <button class="sub-btn-primary" on:click={() => dispatch("nueva")}>+ Nuevo {textos.singular}</button>
    </div>
  </div>
  <div class="scroll-x">
  <div class="sub-th" style="grid-template-columns:{cols}">
    <ThOrden campo="nombre" {orden} on:orden={(e) => (orden = e.detail)}>Nombre</ThOrden>
    {#if conElementos}<ThOrden campo="elementos" {orden} on:orden={(e) => (orden = e.detail)}>Elementos</ThOrden>{/if}
    {#if conEquipos}<span>Equipos en las estaciones</span>{/if}
    {#if conDisciplina}<ThOrden campo="disciplina" {orden} on:orden={(e) => (orden = e.detail)}>Disciplina</ThOrden>{/if}
    <ThOrden campo="estado" {orden} on:orden={(e) => (orden = e.detail)}>Estado</ThOrden>
  </div>
  {#each pag as x (x.id)}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
    <div class="sub-tr clickable" class:inactiva={!x.activa} style="grid-template-columns:{cols}"
      role="button" tabindex="0" on:click={() => dispatch("editar", x)}
      on:keydown={(e) => activa(e) && dispatch("editar", x)}>
      <span class="nombre">
        {#if conIcono}<span class="icono"><IconoConjunto codigo={x.icono} size={18} /></span>{/if}
        {x.nombre}
      </span>
      {#if conElementos}
        <span class="gris elems">
          {#if conEquipos}
            {(x.elementos ?? []).length ? `${(x.elementos ?? []).length} ${(x.elementos ?? []).length === 1 ? "elemento" : "elementos"}${repuestosDe(x) ? ` · ${repuestosDe(x)} con repuestos` : ""}` : (sinElementosConfirmados(x) ? "" : "Sin elementos")}
          {:else}
            {(x.elementos ?? []).length || (sinElementosConfirmados(x) ? "" : "Sin elementos")}
          {/if}
          {#if sinElementosConfirmados(x)}<span class="sub-badge warn" title={AVISO_SIN_ELEMENTOS}>{AVISO_SIN_ELEMENTOS}</span>{/if}
          {#if porRevisar(x)}<span class="sub-badge warn" title="Agregados por un operario con «Otro»">{porRevisar(x)} por revisar</span>{/if}
          {#if (x.elementos ?? []).length}
            {@const vida = resumenVidaUtil(x.elementos)}
            <span class="vida" class:ninguna={!vida.con} title={vida.detalle || "Ningún elemento tiene definido cada cuánto se cambia completo"}>{vida.texto}</span>
          {/if}
        </span>
      {/if}
      {#if conEquipos}
        {@const eq = equiposDe(x)}
        <span class="equipos">
          {#if eq}<strong>{eq.tipo}</strong><span class="gris">{eq.det}</span>{:else}<span class="gris">—</span>{/if}
        </span>
      {/if}
      {#if conDisciplina}<span class="gris">{disciplinaLabel(x.disciplina)}</span>{/if}
      <span>
        {#if x.activa}
          <span class="sub-badge ok">✓ Activo</span>
        {:else}
          <span class="sub-badge neu">○ Inactivo</span>
        {/if}
      </span>
    </div>
  {:else}
    <div class="sub-empty">{#if q}{`Ningún ${textos.singular} coincide con «${q}».`}{:else}Sin {textos.plural} registrados.{/if}</div>
  {/each}
  </div>
  <PieTabla bind:pagina bind:tam total={visibles.length} />
</div>

<style>
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 520px;
  }
  .nombre {
    padding-right: 12px;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .icono {
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    border-radius: 8px;
    background: #fdf3d8;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .inactiva .icono {
    opacity: 0.5;
  }
  .gris {
    color: #52514e;
  }
  .elems {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .vida {
    flex-basis: 100%;
    font-size: 12px;
    color: #52514e;
  }
  .vida.ninguna {
    color: #898781;
  }
  .inactiva,
  .inactiva .gris {
    color: #898781;
  }
  .buscador {
    position: relative;
  }
  .sub-buscar-tabla.ancho {
    width: 340px;
    max-width: 100%;
  }
  .hallados {
    position: absolute;
    right: 0;
    top: calc(100% + 6px);
    z-index: 6;
    width: 440px;
    max-width: 90vw;
    background: #fff;
    border: 1px solid #e6e1ee;
    border-radius: 12px;
    box-shadow: 0 10px 28px rgba(11, 11, 11, 0.14);
    padding: 6px;
    display: flex;
    flex-direction: column;
  }
  .hallados-t {
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 700;
    color: #6b6a66;
    text-transform: uppercase;
  }
  .hallado {
    all: unset;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border-radius: 8px;
  }
  .hallado:hover,
  .hallado:focus-visible {
    background: #f7f3fc;
  }
  .hallado-txt {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 1px;
    font-size: 13.5px;
  }
  .abrir {
    font-size: 12.5px;
    font-weight: 700;
    color: #1f5fae;
  }
  .repetida {
    margin: 4px 6px;
    padding: 8px 10px;
    border-radius: 8px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
    font-size: 12.5px;
    color: #7a5000;
  }
  .hallados-pie {
    padding: 6px 10px;
    font-size: 12px;
    color: #6b6a66;
    border-top: 1px solid #f1efeb;
  }
  .equipos {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding-right: 10px;
  }
</style>

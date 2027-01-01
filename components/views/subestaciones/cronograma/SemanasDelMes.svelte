<script>
  /**
   * Las citas de un mes repartidas en sus 4 semanas (y «Sin semana»). Se acomodan arrastrando la tarjeta o
   * marcando varias y eligiendo la semana. Todo queda en el borrador, como los demás cambios del cronograma.
   */
  import { createEventDispatcher } from "svelte";
  import { MESES_LARGOS, disciplinaLabel } from "../../../../config/subestaciones.js";
  import { SEMANAS, rangoSemana, citasPorSemana, chip, esNueva, seQuita, mesCerrado } from "../../../../utils/cronograma.js";

  export let anio;
  export let mes;
  export let hoy;
  /** Citas visibles del año (ya filtradas). */
  export let citas = [];
  export let actividadesPorId;
  export let estacionesPorId;
  export let editable = false;
  export let ocupado = false;
  /** true = hay filtros puestos (para el texto de vacío). */
  export let conFiltros = false;

  const dispatch = createEventDispatcher();
  let marcadas = [];
  let arrastrando = null;
  let sobre = undefined;

  $: columnas = citasPorSemana(citas, mes);
  $: total = columnas.reduce((n, c) => n + c.citas.length, 0);
  $: cerrado = mesCerrado(anio, mes, hoy);
  // Al cambiar de mes o de filtros, lo que ya no se ve deja de estar marcado.
  $: idsMes = new Set(columnas.flatMap((c) => c.citas.map((x) => x.id)));
  $: if (marcadas.some((id) => !idsMes.has(id))) marcadas = marcadas.filter((id) => idsMes.has(id));

  const seMueve = (c) => editable && !cerrado && !c.tieneEjecucion && !seQuita(c);
  function mover(ids, semana) {
    const lista = ids.filter((id) => (citas.find((c) => c.id === id)?.semana ?? null) !== semana);
    if (lista.length && !ocupado) dispatch("mover", { citaIds: lista, semana });
    marcadas = [];
  }
  function marcar(id) {
    marcadas = marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id];
  }
  function marcarColumna(col) {
    const ids = col.citas.filter(seMueve).map((c) => c.id);
    const todas = ids.length && ids.every((id) => marcadas.includes(id));
    marcadas = todas ? marcadas.filter((id) => !ids.includes(id)) : [...new Set([...marcadas, ...ids])];
  }
  function empezar(e, c) {
    if (!seMueve(c)) return e.preventDefault();
    // Si la tarjeta está entre las marcadas, se mueven todas las marcadas.
    arrastrando = marcadas.includes(c.id) ? marcadas : [c.id];
    e.dataTransfer?.setData("text/plain", String(c.id));
  }
  function soltar(semana) {
    if (arrastrando) mover(arrastrando, semana);
    arrastrando = null;
    sobre = undefined;
  }
  const claveCol = (s) => s ?? 0;
</script>

<div class="barra">
  <button class="sub-btn paso" disabled={mes <= 1} aria-label="Mes anterior" on:click={() => dispatch("mes", mes - 1)}>‹</button>
  <select value={String(mes)} aria-label="Mes" on:change={(e) => dispatch("mes", Number(e.target.value))}>
    {#each MESES_LARGOS as m, i}<option value={String(i + 1)}>{m}</option>{/each}
  </select>
  <button class="sub-btn paso" disabled={mes >= 12} aria-label="Mes siguiente" on:click={() => dispatch("mes", mes + 1)}>›</button>
  <span class="cuantas">{total} {total === 1 ? "cita" : "citas"}{cerrado ? " · mes cerrado, solo consulta" : ""}</span>
  {#if editable && !cerrado}
    {#if marcadas.length}
      <span class="mover" role="group" aria-label="Pasar las marcadas a una semana">
        <strong>{marcadas.length} {marcadas.length === 1 ? "marcada" : "marcadas"}</strong> · pasar a
        {#each SEMANAS as s}
          <button class="sub-btn chico" disabled={ocupado} on:click={() => mover(marcadas, s)}>{s == null ? "Sin semana" : `Semana ${s}`}</button>
        {/each}
        <button class="lnk" on:click={() => (marcadas = [])}>Desmarcar</button>
      </span>
    {:else if total}
      <span class="ayuda">Arrastre una cita a su semana, o marque varias para moverlas juntas.</span>
    {/if}
  {/if}
</div>

{#if !total}
  <div class="sub-card vacio">{conFiltros ? `Ninguna cita de ${MESES_LARGOS[mes - 1].toLowerCase()} coincide con los filtros.` : `No hay citas en ${MESES_LARGOS[mes - 1].toLowerCase()}. Asígnelas en «Por estación» o con «Asignación masiva».`}</div>
{:else}
  <div class="columnas">
    {#each columnas as col (claveCol(col.semana))}
      <!-- svelte-ignore a11y-no-static-element-interactions -->
      <section class="col" class:sin={col.semana == null} class:sobre={sobre === claveCol(col.semana)} aria-label={col.semana == null ? "Sin semana" : `Semana ${col.semana}`}
        on:dragover|preventDefault={() => (sobre = claveCol(col.semana))} on:dragleave={() => (sobre = undefined)} on:drop|preventDefault={() => soltar(col.semana)}>
        <header>
          <span class="t">{col.semana == null ? "Sin semana" : `Semana ${col.semana}`}</span>
          <span class="r">{col.semana == null ? "En cualquier momento del mes" : rangoSemana(anio, mes, col.semana)}</span>
          <span class="n">{col.citas.length}</span>
          {#if col.citas.some(seMueve)}<button class="lnk todas" on:click={() => marcarColumna(col)}>Marcar todas</button>{/if}
        </header>
        <div class="lista">
          {#each col.citas as c (c.id)}
            {@const ch = chip(c, { anio, hoy, actividad: actividadesPorId.get(c.actividadId), disciplinaFiltrada: true })}
            {@const mueve = seMueve(c)}
            <div class="cita" class:mueve class:marcada={marcadas.includes(c.id)} class:tachada={ch.tachada} draggable={mueve} role="group"
              on:dragstart={(e) => empezar(e, c)} on:dragend={() => ((arrastrando = null), (sobre = undefined))}>
              {#if mueve}<input type="checkbox" checked={marcadas.includes(c.id)} on:change={() => marcar(c.id)}
                aria-label="Marcar {ch.short} en {estacionesPorId.get(c.estacionId)?.nombre}" />{/if}
              <div class="txt">
                <strong>{estacionesPorId.get(c.estacionId)?.nombre ?? "—"}</strong>
                <span>{actividadesPorId.get(c.actividadId)?.nombre ?? ""}</span>
                <small>{disciplinaLabel(c.disciplina)}</small>
                {#if esNueva(c)}<small class="azul">Nueva · borrador</small>
                {:else if seQuita(c)}<small class="azul">Se quitará al publicar</small>
                {:else if c.cambioSemana}<small class="azul">Antes: {c.semanaPublicada ? `semana ${c.semanaPublicada}` : "sin semana"} · borrador</small>{/if}
              </div>
              {#if ch.g && !esNueva(c)}<span class="est" style="background:{ch.bg};color:{ch.c}" title={ch.title}>{ch.g}</span>{/if}
            </div>
          {:else}<p class="nada">Sin citas</p>{/each}
        </div>
      </section>
    {/each}
  </div>
{/if}

<style>
  .barra { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
  .barra select { height: 34px; padding: 0 10px; border: 1px solid rgba(11, 11, 11, 0.12); border-radius: 8px; background: #fff; font: inherit; font-weight: 600; }
  .paso { padding: 6px 13px; }
  .cuantas, .ayuda { color: #52514e; }
  .ayuda { margin-left: auto; }
  .mover { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
  .chico { padding: 5px 12px; font-size: 12.5px; }
  .lnk { all: unset; cursor: pointer; color: #1f5fae; font-size: 12px; font-weight: 600; }
  .lnk:focus-visible { outline: 2px solid #2a78d6; outline-offset: 2px; }
  .vacio { padding: 28px; text-align: center; color: #52514e; font-size: 13px; }
  .columnas { display: grid; grid-template-columns: repeat(5, minmax(190px, 1fr)); gap: 10px; overflow: auto; flex: 1; min-height: 320px; align-items: stretch; }
  .col { background: #f7f7f5; border: 1px solid rgba(11, 11, 11, 0.08); border-radius: 10px; display: flex; flex-direction: column; min-height: 0; }
  .col.sin { background: #fff; border-style: dashed; }
  .col.sobre { border-color: #2a78d6; background: #e8f1fb; }
  header { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px 8px; padding: 10px 12px 8px; border-bottom: 1px solid rgba(11, 11, 11, 0.06); }
  .t { font-size: 13.5px; font-weight: 650; }
  .r { grid-row: 2; font-size: 12px; color: #52514e; }
  .n { font-size: 13px; font-weight: 650; text-align: right; }
  .todas { grid-row: 2; }
  .lista { padding: 8px; display: flex; flex-direction: column; gap: 6px; overflow: auto; flex: 1; }
  .cita { display: flex; gap: 8px; align-items: flex-start; background: #fff; border: 1px solid rgba(11, 11, 11, 0.12); border-radius: 8px; padding: 8px 10px; }
  .cita.mueve { cursor: grab; }
  .cita.marcada { border-color: #2a78d6; background: #f1f6fd; }
  .cita input { margin: 2px 0 0; }
  .txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; font-size: 12.5px; overflow-wrap: anywhere; }
  .tachada strong, .tachada .txt > span { text-decoration: line-through; }
  .txt small { font-size: 11.5px; color: #52514e; }
  .txt small.azul { color: #1f5fae; }
  .est { width: 18px; height: 18px; border-radius: 4px; display: grid; place-items: center; font-size: 11px; font-weight: 700; flex: none; }
  .nada { margin: 6px; font-size: 12px; color: #6b6a66; }
</style>

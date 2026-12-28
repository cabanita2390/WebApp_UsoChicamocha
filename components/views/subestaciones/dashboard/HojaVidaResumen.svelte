<script>
  import { activa } from "../../../../utils/teclado.js";
  /**
   * Dashboard de Estaciones › vista «Hoja de vida»: las cifras de la hoja de vida de cada estación
   * (las mismas del detalle: equipos, visitas, hallazgos abiertos, repuestos por cambiar) en una
   * sola tabla, con lo que necesita atención primero. Clic en una estación abre su hoja de vida.
   */
  import { createEventDispatcher } from "svelte";
  import { tipoLabel } from "../../../../config/subestaciones.js";
  import { fechaCorta } from "../../../../utils/cronograma.js";
  import { ordenarFilas } from "../../../../utils/ordenTabla.js";
  import { filasResumenHojaVida, totalesResumenHojaVida } from "../../../../utils/hojaVida.js";
  import ThOrden from "../ThOrden.svelte";

  /** Filas del Dashboard (todas las estaciones que se muestran ahí). */
  export let estaciones = [];
  /** HojaVidaResumenEstacion[] del back: solo las estaciones con equipos de la disciplina. */
  export let resumen = [];
  export let anio;
  /** Nombre visible de la disciplina (del back). */
  export let disciplinaNombre = "";

  const dispatch = createEventDispatcher();

  $: filas = filasResumenHojaVida(estaciones, resumen);
  $: total = totalesResumenHojaVida(filas);

  let rapido = "todas";
  $: RAPIDOS = [
    ["todas", `Todas (${filas.length})`],
    ["atencion", `Necesitan atención (${total.estacionesConAtencion})`],
    ["sin", `Sin equipos (${filas.filter((f) => !f.cifras).length})`],
  ];
  $: visibles = filas.filter((f) =>
    rapido === "atencion" ? f.necesitanAtencion > 0 : rapido === "sin" ? !f.cifras : true);

  // Sin orden elegido: lo que necesita atención primero (lo arma filasResumenHojaVida).
  let orden = null;
  const VALORES = {
    nombre: (f) => f.estacionNombre,
    equipos: (f) => f.cifras?.equipos ?? null,
    atencion: (f) => (f.cifras ? f.necesitanAtencion : null),
    hallazgos: (f) => f.cifras?.hallazgosAbiertos ?? null,
    repuestos: (f) => (f.cifras ? f.cifras.repuestosVencidos * 1000 + f.cifras.repuestosEsteMes : null),
    sin: (f) => (f.cifras ? f.sinVisitas : null),
    ultima: (f) => f.cifras?.ultimaVisita ?? null,
  };
  $: ordenadas = orden ? ordenarFilas(visibles, orden, VALORES, (f) => f.estacionNombre) : visibles;
  const ordenar = (e) => (orden = e.detail);

  const cols = "minmax(150px,1.3fr) 80px minmax(130px,1fr) 96px minmax(150px,1.1fr) 96px minmax(130px,1fr) 20px";
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
</script>

<div class="resumen">
  <div class="sub-card tarjeta">
    <div class="t-l">Equipos</div>
    <div class="t-v" class:tenue={!total.equipos}>{total.equipos}</div>
    <div class="t-s">{total.equipos ? `en ${plural(total.estacionesConEquipos, "estación", "estaciones")}` : "ninguno cargado todavía"}</div>
  </div>
  <div class="sub-card tarjeta">
    <div class="t-l">Visitas {anio}</div>
    <div class="t-v" class:tenue={!total.visitas}>{total.visitas}</div>
    <div class="t-s">{total.ultimaVisita ? `última ${fechaCorta(total.ultimaVisita)}` : "ninguna todavía"}</div>
  </div>
  <div class="sub-card tarjeta">
    <div class="t-l">Hallazgos abiertos</div>
    <div class="t-v" class:rojo={total.hallazgos > 0} class:tenue={!total.hallazgos}>{total.hallazgos}</div>
    <div class="t-s">equipos con un problema sin cerrar</div>
  </div>
  <div class="sub-card tarjeta">
    <div class="t-l">Repuestos por cambiar</div>
    <div class="t-v" class:ambar={total.vencidos + total.esteMes > 0} class:tenue={!(total.vencidos + total.esteMes)}>{total.vencidos + total.esteMes}</div>
    <div class="t-s">{plural(total.vencidos, "vencido", "vencidos")} · {total.esteMes} este mes</div>
  </div>
  <div class="sub-card tarjeta">
    <div class="t-l">Sin visitas {anio}</div>
    <div class="t-v" class:tenue={!total.sinVisitas}>{total.sinVisitas}</div>
    <div class="t-s">equipos que nadie ha revisado este año</div>
  </div>
</div>

<div class="sub-card tabla">
  <div class="sub-table-bar">
    <span class="sub-table-bar-text"><strong>Equipos por estación</strong>{disciplinaNombre ? ` · ${disciplinaNombre}` : ""}</span>
    <div class="rapidos" role="group" aria-label="Filtrar estaciones">
      {#each RAPIDOS as [id, label]}
        <button type="button" class="rapido" class:on={rapido === id} aria-pressed={rapido === id} on:click={() => (rapido = id)}>{label}</button>
      {/each}
    </div>
  </div>
  <div class="scroll-x">
    <div class="sub-th" style="grid-template-columns:{cols}">
      <ThOrden campo="nombre" {orden} on:orden={ordenar}>Estación</ThOrden>
      <ThOrden campo="equipos" dirInicial="desc" der {orden} on:orden={ordenar}>Equipos</ThOrden>
      <ThOrden campo="atencion" dirInicial="desc" {orden} on:orden={ordenar} title="Equipos con un hallazgo abierto, un repuesto vencido o la alineación fuera de tolerancia">Necesitan atención</ThOrden>
      <ThOrden campo="hallazgos" dirInicial="desc" der {orden} on:orden={ordenar}>Hallazgos</ThOrden>
      <ThOrden campo="repuestos" dirInicial="desc" {orden} on:orden={ordenar}>Repuestos por cambiar</ThOrden>
      <ThOrden campo="sin" dirInicial="desc" der {orden} on:orden={ordenar} title="Equipos sin ninguna visita en el año">Sin visitas</ThOrden>
      <ThOrden campo="ultima" dirInicial="desc" {orden} on:orden={ordenar}>Última visita</ThOrden>
      <span></span>
    </div>
    {#each ordenadas as f (f.estacionId)}
      <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
      <div class="sub-tr clickable" class:vacia={!f.cifras} style="grid-template-columns:{cols}" role="button" tabindex="0"
        title="Ver la hoja de vida de {f.estacionNombre}"
        on:click={() => dispatch("abrir", f.estacionId)} on:keydown={(e) => activa(e) && dispatch("abrir", f.estacionId)}>
        <span class="estacion">
          <span class="nombre">{f.estacionNombre}</span>
          {#if f.estacionTipo}<span class="tipo">{tipoLabel(f.estacionTipo)}</span>{/if}
        </span>
        {#if f.cifras}
          <span class="der num">{f.cifras.equipos}</span>
          <span>
            {#if f.necesitanAtencion}
              <span class="sub-badge bad">{plural(f.necesitanAtencion, "equipo", "equipos")}</span>
            {:else if f.sinVisitas >= f.cifras.equipos}
              <span class="sub-badge neu" title="Nadie ha revisado sus equipos este año">Sin visitas</span>
            {:else}<span class="sub-badge ok">Sin novedad</span>{/if}
          </span>
          <span class="der">
            {#if f.cifras.hallazgosAbiertos}<span class="sub-badge bad">{f.cifras.hallazgosAbiertos}</span>{:else}<span class="tenue">—</span>{/if}
          </span>
          <span class="repuestos">
            {#if f.cifras.repuestosVencidos}<span class="sub-badge bad">{plural(f.cifras.repuestosVencidos, "vencido", "vencidos")}</span>{/if}
            {#if f.cifras.repuestosEsteMes}<span class="sub-badge warn">{f.cifras.repuestosEsteMes} este mes</span>{/if}
            {#if !f.cifras.repuestosVencidos && !f.cifras.repuestosEsteMes}<span class="tenue">—</span>{/if}
          </span>
          <span class="der num" class:tenue={!f.sinVisitas}>{f.sinVisitas ? `${f.sinVisitas} de ${f.cifras.equipos}` : "—"}</span>
          <span class="num" class:tenue={!f.cifras.ultimaVisita}>{f.cifras.ultimaVisita ? fechaCorta(f.cifras.ultimaVisita) : "Ninguna"}</span>
        {:else}
          <span class="tenue sin-equipos">Sin equipos cargados</span>
        {/if}
        <span class="flecha" aria-hidden="true">›</span>
      </div>
    {:else}
      <div class="sub-empty">
        {#if rapido === "atencion"}Ninguna estación tiene equipos que necesiten atención.{:else if rapido === "sin"}Todas las estaciones tienen equipos cargados.{:else}Sin estaciones.{/if}
      </div>
    {/each}
  </div>
  <div class="leyenda">
    <span>Lo que necesita atención va primero. Clic en una estación para ver su hoja de vida, equipo por equipo.</span>
    <span><strong>Necesitan atención:</strong> equipos con un hallazgo abierto, un repuesto que ya pasó su fecha de cambio o la última alineación fuera de tolerancia. <strong>Sin visitas:</strong> nadie ha revisado sus equipos este año.</span>
    <span><strong>Sin equipos cargados:</strong> los de uno por estación (Transformador, Subestación…) aparecen con la primera visita; los motores y gabinetes se cargan en Configuración › Disciplinas.</span>
  </div>
</div>

<style>
  .resumen {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 12px;
  }
  .tarjeta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 16px 20px;
  }
  .t-l {
    font-size: 12px;
    color: #898781;
  }
  .t-v {
    font-size: 26px;
    font-weight: 650;
    letter-spacing: -0.02em;
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }
  .t-s {
    font-size: 12px;
    color: #52514e;
  }
  .rojo {
    color: #b42f2f;
  }
  .ambar {
    color: #7a5000;
  }
  .tenue {
    color: #898781;
  }
  .tabla {
    margin-top: 16px;
  }
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 860px;
    column-gap: 16px;
    align-items: center;
  }
  .estacion {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .nombre {
    font-weight: 600;
  }
  .tipo {
    font-size: 12px;
    color: #898781;
  }
  .der {
    text-align: right;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .repuestos {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .sin-equipos {
    grid-column: 2 / -2;
  }
  .vacia .nombre {
    font-weight: 500;
    color: #52514e;
  }
  .flecha {
    color: #898781;
    font-size: 18px;
  }
  .rapidos {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .rapido {
    all: unset;
    cursor: pointer;
    padding: 6px 12px;
    border: 1px solid #d8d6d1;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }
  .rapido.on {
    border-color: #2a78d6;
    background: #e8f1fb;
    color: #1f5fae;
  }
  .rapido:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .leyenda {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 20px 16px;
    font-size: 13px;
    color: #52514e;
    border-top: 1px solid #f1efeb;
  }
</style>

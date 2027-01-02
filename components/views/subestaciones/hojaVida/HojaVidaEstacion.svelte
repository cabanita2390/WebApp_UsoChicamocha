<script>
  import { activa } from "../../../../utils/teclado.js";
  /**
   * Hoja de vida de una estación en una disciplina (V55): cifras, tabla de equipos con lo que necesita
   * atención primero y, al hacer clic en uno, su hoja de vida en un modal grande. Todo sale de las
   * visitas del móvil.
   */
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { disciplinas, disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { fechaCorta } from "../../../../utils/cronograma.js";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import { ordenarFilas } from "../../../../utils/ordenTabla.js";
  import {
    ESTADO_EQUIPO, ORDEN_ESTADOS, estadoEquipo, necesitaAtencion, proximoCambioTexto, proximoCambioClase, horasTexto, avisoHallazgosEnOtras,
  } from "../../../../utils/hojaVida.js";
  import ThOrden from "../ThOrden.svelte";
  import Loader from "../../../shared/Loader.svelte";
  import ErrorCarga from "../ErrorCarga.svelte";
  import BotonExcel from "../../../shared/BotonExcel.svelte";
  import HojaVidaEquipoModal from "./HojaVidaEquipoModal.svelte";

  export let estacionId;
  /** Disciplina con la que arranca (la del filtro); null = la primera que tiene equipos. */
  export let disciplina = null;
  export let anio = null;

  // D23: la hoja de vida va por disciplina, con su propio selector (solo las que tienen equipos).
  // Cambiarla aquí no toca el filtro de arriba.
  $: conEquipos = $disciplinas.filter((d) => d.usaEquipos);
  let elegida = null;
  // Con una disciplina elegida arriba (y con equipos) la hoja de vida es de esa; el selector propio solo sirve con «Todas».
  $: aplicaFiltro = !!disciplina && conEquipos.some((d) => d.codigo === disciplina);
  // Sin la lista de disciplinas todavía, la del filtro.
  $: inicial = conEquipos.some((d) => d.codigo === disciplina) ? disciplina : conEquipos[0]?.codigo ?? disciplina ?? null;
  $: if (!elegida || (conEquipos.length && !conEquipos.some((d) => d.codigo === elegida))) elegida = inicial;
  // Si cambia el filtro de arriba, la hoja de vida lo sigue.
  let filtroPrevio = disciplina;
  $: if (disciplina !== filtroPrevio) {
    filtroPrevio = disciplina;
    if (disciplina && (!conEquipos.length || conEquipos.some((d) => d.codigo === disciplina))) elegida = disciplina;
  }

  let datos = null;
  let cargando = true;
  let errorCarga = "";
  let secuencia = 0;

  async function cargar() {
    const mia = ++secuencia;
    if (!elegida) {
      cargando = false;
      return;
    }
    cargando = true;
    errorCarga = "";
    try {
      const r = await substationAdmin.hojaVidaEstacion(estacionId, elegida, anio);
      if (mia === secuencia) datos = r;
    } catch (e) {
      if (mia === secuencia) errorCarga = e.message;
    } finally {
      if (mia === secuencia) cargando = false;
    }
  }

  $: (estacionId, elegida, anio, cargar());

  // Filtros
  let q = "";
  let conjunto = "";
  let rapido = "todos";
  $: equipos = datos?.equipos ?? [];
  $: conjuntos = [...new Set(equipos.map((f) => f.conjuntoNombre))].sort((a, b) => a.localeCompare(b, "es"));
  $: nAtencion = equipos.filter((f) => necesitaAtencion(f.estado)).length;
  $: nSinVisitas = equipos.filter((f) => f.estado === "SIN_VISITAS").length;
  $: RAPIDOS = [
    ["todos", `Todos (${equipos.length})`],
    ["atencion", `Necesitan atención (${nAtencion})`],
    ["sin", `Sin visitas (${nSinVisitas})`],
  ];

  // Sin orden elegido: el del servidor (lo que necesita atención primero).
  let orden = null;
  const VALORES = {
    nombre: (f) => f.nombre,
    // Con subsistemas (D12) ordena por línea y después por conjunto, como el F18.
    conjunto: (f) => `${f.subsistemaNombre ?? "~"} ${f.conjuntoNombre}`,
    estado: (f) => ORDEN_ESTADOS.indexOf(f.estado),
    ultima: (f) => f.ultimaVisita ?? "",
    proximo: (f) => f.proximoCambio?.fecha ?? (f.proximoCambio ? "9999" : "99999"),
  };
  $: ordenadas = ordenarFilas(equipos, orden, VALORES, (f) => f.nombre);
  $: filas = ordenadas.filter(
    (f) =>
      (!conjunto || f.conjuntoNombre === conjunto) &&
      (rapido === "todos" || (rapido === "atencion" ? necesitaAtencion(f.estado) : f.estado === "SIN_VISITAS")) &&
      coincideTexto([f.nombre, f.conjuntoNombre, f.subsistemaNombre], q),
  );

  // Modal del equipo: anterior / siguiente recorre las filas que se ven.
  let abiertoId = null;
  $: ids = filas.map((f) => f.equipoId);

  const cols = "minmax(0,1.5fr) minmax(0,1fr) 240px 120px 90px minmax(0,1.4fr) 28px";
</script>

{#if elegida}
  <p class="viendo">Viendo: <strong>{conEquipos.find((d) => d.codigo === elegida)?.nombre ?? disciplinaLabel(elegida)}</strong>{aplicaFiltro ? " (la disciplina elegida arriba)" : ""}</p>
{/if}
{#if conEquipos.length > 1 && !aplicaFiltro}
  <div class="disciplinas" role="tablist" aria-label="Disciplina de la hoja de vida">
    {#each conEquipos as d (d.codigo)}
      <button type="button" role="tab" class="rapido" class:on={elegida === d.codigo} aria-selected={elegida === d.codigo}
        on:click={() => { elegida = d.codigo; abiertoId = null; }}>{d.nombre}</button>
    {/each}
  </div>
{/if}

{#if !elegida}
  <div class="sub-card sub-empty">Ninguna disciplina lleva hoja de vida de equipos.</div>
{:else if cargando && !datos}
  <div class="cargando"><Loader /></div>
{:else if errorCarga}
  <ErrorCarga que="la hoja de vida" mensaje={errorCarga} on:reintentar={cargar} />
{:else if datos}
  <div class="contenido" class:actualizando={cargando}>
    <div class="sub-card cifras">
      <div class="cifra">
        <span class="gris">Equipos</span>
        <span class="valor">{datos.cifras.equipos}</span>
        <span class="gris2">{datos.cifras.compartidos ? `${datos.cifras.compartidos} compartidos con otra disciplina` : "en esta disciplina"}</span>
      </div>
      <div class="cifra">
        <span class="gris">Visitas {datos.anio}</span>
        <span class="valor">{datos.cifras.visitas}</span>
        <span class="gris2">{datos.cifras.ultimaVisita ? `última ${fechaCorta(datos.cifras.ultimaVisita)}` : "ninguna todavía"}</span>
      </div>
      <div class="cifra">
        <span class="gris">Hallazgos abiertos</span>
        <span class="valor" class:rojo={datos.cifras.hallazgosAbiertos > 0}>{datos.cifras.hallazgosAbiertos}</span>
        <span class="gris2">equipos con un problema sin cerrar</span>
      </div>
      <div class="cifra">
        <span class="gris">Repuestos por cambiar</span>
        <span class="valor" class:ambar={datos.cifras.repuestosVencidos + datos.cifras.repuestosEsteMes > 0}>
          {datos.cifras.repuestosVencidos + datos.cifras.repuestosEsteMes}
        </span>
        <span class="gris2">{datos.cifras.repuestosVencidos} vencido{datos.cifras.repuestosVencidos === 1 ? "" : "s"} · {datos.cifras.repuestosEsteMes} este mes</span>
      </div>
    </div>

    <div class="sub-card scroll-x">
      <div class="sub-table-bar">
        <span class="sub-table-bar-text"><strong>Equipos de la estación</strong></span>
        <div class="sub-table-bar-acciones">
          <input class="sub-buscar-tabla" type="search" bind:value={q} placeholder="Buscar equipo…" aria-label="Buscar equipo" />
          <select class="sub-select" bind:value={conjunto} aria-label="Conjunto">
            <option value="">Todos los conjuntos</option>
            {#each conjuntos as c}<option value={c}>{c}</option>{/each}
          </select>
          <div class="rapidos" role="group" aria-label="Filtrar por estado">
            {#each RAPIDOS as [id, label]}
              <button type="button" class="rapido" class:on={rapido === id} aria-pressed={rapido === id} on:click={() => (rapido = id)}>{label}</button>
            {/each}
          </div>
          <BotonExcel claves={["hoja-vida-estacion", "hoja-vida-estacion-f18"]} etiqueta="Descargar Excel" clase="sub-btn"
            filtros={{ estacionId, disciplina: elegida, anio: datos.anio }} />
        </div>
      </div>
      <div class="sub-th" style="grid-template-columns:{cols}">
        <ThOrden campo="nombre" {orden} on:orden={(e) => (orden = e.detail)}>Equipo</ThOrden>
        <ThOrden campo="conjunto" {orden} on:orden={(e) => (orden = e.detail)}>Conjunto</ThOrden>
        <ThOrden campo="estado" {orden} on:orden={(e) => (orden = e.detail)}>Estado</ThOrden>
        <ThOrden campo="ultima" {orden} on:orden={(e) => (orden = e.detail)}>Última visita</ThOrden>
        <span>Visitas {datos.anio}</span>
        <ThOrden campo="proximo" {orden} on:orden={(e) => (orden = e.detail)}>Próximo cambio de repuesto</ThOrden>
        <span></span>
      </div>
      {#each filas as f (f.equipoId)}
        <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
        <div class="sub-tr clickable" style="grid-template-columns:{cols}" role="button" tabindex="0"
          on:click={() => (abiertoId = f.equipoId)} on:keydown={(e) => activa(e) && (abiertoId = f.equipoId)}>
          <span class="nombre">
            {f.nombre}
            {#if f.compartido}<span class="compartido" title="El mismo equipo aparece en otra disciplina">compartido</span>{/if}
          </span>
          <span class="gris2">{f.conjuntoNombre}{#if f.subsistemaNombre}<span class="subsis">{` · ${f.subsistemaNombre}`}</span>{/if}</span>
          <span class="estado-col">
            <span><span class="sub-badge {estadoEquipo(f.estado).clase}">{estadoEquipo(f.estado).label}</span></span>
            {#if avisoHallazgosEnOtras(f.hallazgosEnOtras)}<span class="aviso-otras">{avisoHallazgosEnOtras(f.hallazgosEnOtras)}</span>{/if}
          </span>
          <span class="num">{f.ultimaVisita ? fechaCorta(f.ultimaVisita) : "—"}</span>
          <span class="num">{f.visitasAnio}</span>
          <span class="proximo {proximoCambioClase(f.proximoCambio)}">{proximoCambioTexto(f.proximoCambio) ?? "—"}</span>
          <span class="flecha" aria-hidden="true">›</span>
        </div>
      {:else}
        <div class="sub-empty">
          {#if equipos.length}Ningún equipo coincide con los filtros.{:else}Esta estación todavía no tiene equipos en esta disciplina. Los de uno por estación aparecen con la primera visita; los motores y gabinetes se cargan en Configuración › Disciplinas.{/if}
        </div>
      {/each}
      <div class="leyenda">
        <span class="leyenda-intro">Lo que necesita atención va primero. Clic en un equipo para ver su hoja de vida.</span>
        <span class="leyenda-titulo">Qué quiere decir el estado:</span>
        {#each ORDEN_ESTADOS as e}
          <span><span class="sub-badge {ESTADO_EQUIPO[e].clase}">{ESTADO_EQUIPO[e].label}</span> {ESTADO_EQUIPO[e].ayuda}</span>
        {/each}
      </div>
    </div>
  </div>

  {#if abiertoId}
    <HojaVidaEquipoModal equipoId={abiertoId} {ids} disciplina={elegida} anio={datos.anio}
      on:navegar={(e) => (abiertoId = e.detail)} on:close={() => (abiertoId = null)} />
  {/if}
{/if}

<style>
  .viendo {
    margin: 0 0 8px;
    font-size: 13.5px;
    color: #3f3e3b;
  }
  .disciplinas {
    display: flex;
    gap: 6px;
    margin-bottom: 12px;
  }
  .contenido {
    display: flex;
    flex-direction: column;
    gap: 16px;
    transition: opacity 0.15s;
  }
  .contenido.actualizando {
    opacity: 0.6;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .cifras {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  }
  .cifra {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 16px 22px;
    border-right: 1px solid #ebe9e4;
  }
  .cifra:last-child {
    border-right: none;
  }
  .valor {
    font-size: 24px;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .valor.rojo {
    color: #b42f2f;
  }
  .valor.ambar {
    color: #7a5000;
  }
  .gris {
    font-size: 13px;
    color: #52514e;
  }
  .gris2 {
    font-size: 12.5px;
    color: #52514e;
  }
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 1020px;
  }
  .rapidos {
    display: inline-flex;
    gap: 6px;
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
  .nombre {
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .estado-col {
    display: flex;
    flex-direction: column;
    gap: 3px;
    align-items: flex-start;
  }
  .aviso-otras {
    font-size: 12px;
    font-weight: 600;
    color: #7a5000;
    background: #fff4dc;
    padding: 2px 8px;
    border-radius: 6px;
  }
  .compartido {
    font-size: 11.5px;
    font-weight: 700;
    color: #5b3fa0;
    background: #efe9f6;
    padding: 1px 7px;
    border-radius: 999px;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .proximo {
    color: #3f3e3b;
  }
  .proximo.bad {
    color: #b42f2f;
    font-weight: 600;
  }
  .proximo.warn {
    color: #7a5000;
    font-weight: 600;
  }
  .flecha {
    color: #8b8a86;
    font-size: 18px;
    text-align: right;
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    align-items: center;
    padding: 12px 18px;
    border-top: 1px solid #ebe9e4;
    font-size: 13px;
    color: #52514e;
  }
  .leyenda-intro {
    width: 100%;
    color: #3f3e3b;
  }
  .leyenda-titulo {
    font-weight: 700;
    color: #3f3e3b;
  }
</style>

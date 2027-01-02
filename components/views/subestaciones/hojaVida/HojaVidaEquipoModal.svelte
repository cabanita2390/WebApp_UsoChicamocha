<script>
  import { atraparFoco } from "../../../../lib/atraparFoco.js";
  /**
   * Hoja de vida de un equipo en un modal grande (decisión 13). No se cierra al hacer clic afuera, solo
   * con × o Esc, para no perder lo que se estaba mirando. «‹ Anterior / Siguiente ›» recorre los equipos
   * de la tabla sin cerrar.
   */
  import { createEventDispatcher, onMount } from "svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { fechaCorta } from "../../../../utils/cronograma.js";
  import { RESULTADO } from "../../../../utils/cronograma.js";
  import {
    estadoEquipo, estadoRepuesto, proximoCambioTexto, proximoCambioClase, horasTexto, tipoVisitaTexto, parDe, horasDe, estadoElemento, avisoHallazgosEnOtras,
  } from "../../../../utils/hojaVida.js";
  import { disciplinaLabel } from "../../../../stores/disciplinas.js";
  import Loader from "../../../shared/Loader.svelte";
  import BotonExcel from "../../../shared/BotonExcel.svelte";
  import PieTabla from "../config/PieTabla.svelte";
  import EjecucionPagina from "../ejecucion/EjecucionPagina.svelte";

  export let equipoId;
  /** Los equipos de la tabla, en su orden (para anterior / siguiente). */
  export let ids = [];
  export let disciplina;
  export let anio;

  const dispatch = createEventDispatcher();
  const TAMANO = 10;

  let hv = null;
  let cargando = true;
  let error = "";
  let pestana = "visitas";

  // Visitas (paginadas en el servidor)
  let visitas = null;
  let pagina = 0;
  let soloHallazgo = false;
  let incluirOtras = false;
  let cargandoVisitas = false;

  // Elementos: el abierto muestra su historia.
  let elementoAbierto = null;

  // Elementos, historia del elemento abierto y repuestos llegan completos: se paginan aquí.
  let pagElementos = 0;
  let tamElementos = TAMANO;
  let pagHistoria = 0;
  let tamHistoria = TAMANO;
  let pagRepuestos = 0;
  let tamRepuestos = TAMANO;
  const parte = (lista, p, tam) => lista.slice(p * tam, (p + 1) * tam);
  $: (pagElementos, tamElementos), (elementoAbierto = null);
  $: elementoAbierto, (pagHistoria = 0);

  // Detalle de una visita («Ver registro»): el modal de ejecución que ya existe, encima.
  let ejecucion = null;
  let ejecucionCargando = false;
  let verEjecucion = false;

  let secuencia = 0;
  async function cargar() {
    const mia = ++secuencia;
    cargando = true;
    error = "";
    elementoAbierto = null;
    pagina = 0;
    pagElementos = 0;
    pagRepuestos = 0;
    try {
      const [h, v] = await Promise.all([
        substationAdmin.hojaVidaEquipo(equipoId, disciplina, anio),
        substationAdmin.visitasDeEquipo(equipoId, { disciplina, anio, soloHallazgo, incluirOtras }, 0, TAMANO),
      ]);
      if (mia !== secuencia) return;
      hv = h;
      visitas = v;
      cargarPar(h.equipo, mia);
    } catch (e) {
      if (mia === secuencia) error = e.message;
    } finally {
      if (mia === secuencia) cargando = false;
    }
  }

  // Par motor-bomba (V61): el otro de la línea, para «Va en par con…» y las horas de la bomba (D25).
  let par = null;
  async function cargarPar(equipo, mia) {
    par = null;
    if (!equipo?.rolPar || !equipo.subsistemaId) return;
    try {
      const deLaEstacion = await substationAdmin.listarEquipos(equipo.estacionId);
      if (mia === secuencia) par = parDe(equipo, deLaEstacion);
    } catch {
      // Sin el par la hoja de vida se ve igual; solo falta el chip.
    }
  }

  async function cargarVisitas(p = 0) {
    cargandoVisitas = true;
    try {
      visitas = await substationAdmin.visitasDeEquipo(equipoId, { disciplina, anio, soloHallazgo, incluirOtras }, p, TAMANO);
      pagina = p;
    } catch (e) {
      error = e.message;
    } finally {
      cargandoVisitas = false;
    }
  }

  $: (equipoId, cargar());

  $: posicion = ids.indexOf(equipoId);
  function mover(paso) {
    if (!ids.length) return;
    const i = (posicion + paso + ids.length) % ids.length;
    dispatch("navegar", ids[i]);
  }

  async function abrirVisita(id) {
    verEjecucion = true;
    ejecucionCargando = true;
    ejecucion = null;
    try {
      ejecucion = await substationAdmin.obtenerEjecucion(id);
    } catch (e) {
      verEjecucion = false;
      error = e.message;
    } finally {
      ejecucionCargando = false;
    }
  }

  function onKeydown(e) {
    // Esc cierra solo lo de encima: si está abierto el detalle de la visita, ese se cierra solo.
    if (e.key === "Escape" && !verEjecucion) dispatch("close");
  }

  let caja;
  onMount(() => caja?.focus());

  $: eq = hv?.equipo;
  $: compartido = (eq?.disciplinas ?? []).length > 1;
  $: otras = (eq?.disciplinas ?? []).filter((d) => d !== disciplina).map(disciplinaLabel).join(" y ");
  $: horas = horasDe(eq, par);
  $: avisoOtras = avisoHallazgosEnOtras(hv?.hallazgosEnOtras);
  // Columna Estado (V61) solo si alguna vez se reportó cómo quedó un elemento de este equipo.
  $: conEstado = (hv?.elementos ?? []).some((el) => el.estado || (el.historia ?? []).some((x) => x.estado));
  $: cifras = hv
    ? [
        { k: "Última visita", v: hv.ultimaVisita ? fechaCorta(hv.ultimaVisita) : "—" },
        { k: `Visitas ${anio}`, v: hv.visitasAnio },
        { k: "Hallazgos abiertos", v: hv.hallazgosAbiertos, clase: hv.hallazgosAbiertos ? "bad" : "" },
        { k: "Próximo cambio de repuesto", v: proximoCambioTexto(hv.proximoCambio) ?? "—", clase: proximoCambioClase(hv.proximoCambio) },
        ...(horas ? [{ k: "Horas de motor", v: horasTexto(horas.equipo.ultimaLecturaHoras),
          // La bomba de un par usa las horas de su motor (D25).
          ...(!horas.propias ? { nota: `Las de ${horas.equipo.nombre}` } : {}),
          // La última lectura no cuadra (p. ej. menor que la anterior): se muestra, pero se avisa.
          ...(horas.equipo.ultimaLecturaSospechosa ? { clase: "warn", nota: "No cuadra con la lectura anterior: revisar" } : {}) }] : []),
      ]
    : [];
  $: PESTANAS = hv
    ? [
        ["visitas", `Visitas (${visitas?.totalElements ?? 0})`],
        ["elementos", `Elementos (${hv.elementos.length})`],
        ["repuestos", `Repuestos (${hv.repuestos.length})`],
        ["datos", "Datos y ficha"],
      ]
    : [];
  $: ficha = eq
    ? [
        ["Marca", eq.marca],
        ["Modelo", eq.modelo],
        ["Potencia o capacidad", eq.potencia],
        ["No. de serie", eq.serie],
        ["Año de adquisición", eq.anioAdquisicion],
        ["¿Tiene manual?", eq.tieneManual == null ? null : eq.tieneManual ? "Sí" : "No"],
        ["Cargo responsable", eq.cargoResponsable],
        ["Código", eq.codigo],
        ["Observaciones", eq.observaciones],
      ]
    : [];
  $: tieneFicha = ficha.some(([, v]) => v != null && v !== "");
  $: uso = hv
    ? [
        ...(par ? [["Par motor-bomba", `Va en par con ${par.nombre}${eq.subsistemaNombre ? ` en ${eq.subsistemaNombre}` : ""}`]] : []),
        ...(horas ? [["Horas de funcionamiento", (horas.propias ? "" : `Usa las horas de su motor, ${horas.equipo.nombre}: `)
          + (horas.equipo.ultimaLecturaHoras != null ? `${horasTexto(horas.equipo.ultimaLecturaHoras)} · leídas el ${fechaCorta(horas.equipo.ultimaLecturaFecha)}` : "nunca se han leído")]] : []),
        ...(horas?.equipo.ultimaLecturaSospechosa ? [["Aviso de horas", "La última lectura no cuadra con la anterior: revisar el horómetro."]] : []),
        [`Visitas de ${disciplinaLabel(disciplina)} en ${anio}`, hv.visitasAnio],
        ["Última visita", hv.ultimaVisita ? fechaCorta(hv.ultimaVisita) : "—"],
        ["Hallazgos abiertos", hv.hallazgosAbiertos || "Ninguno"],
        ["Próximo cambio de repuesto", proximoCambioTexto(hv.proximoCambio) ?? "—"],
        ["Cómo se creó", { SCRIPT: "Carga inicial", ADMIN: "Configuración", PRIMERA_VISITA: "Con la primera visita que lo marcó" }[eq?.origen] ?? "—"],
      ]
    : [];
</script>

<svelte:window on:keydown={onKeydown} />

<!-- Sin cierre al hacer clic afuera, a propósito. Mientras se ve una visita (página encima), se oculta sin cerrarse. -->
<div class="fondo" class:oculto-por-visita={verEjecucion}>
  <div class="caja" role="dialog" aria-modal="true" aria-label={eq ? `Hoja de vida · ${eq.nombre}` : "Hoja de vida"} tabindex="-1" bind:this={caja} use:atraparFoco>
    <div class="cabecera">
      <div class="linea1">
        <span class="ruta">{eq ? [eq.estacionNombre, disciplinaLabel(disciplina), eq.subsistemaNombre, eq.conjuntoNombre].filter(Boolean).join(" · ") : ""}</span>
        <span class="espacio"></span>
        {#if ids.length > 1}
          <button class="sub-btn chico" on:click={() => mover(-1)}>‹ Anterior</button>
          <span class="posicion">{posicion + 1} de {ids.length}</span>
          <button class="sub-btn chico" on:click={() => mover(1)}>Siguiente ›</button>
        {/if}
        <button class="cerrar" aria-label="Cerrar" on:click={() => dispatch("close")}>×</button>
      </div>
      {#if hv}
        <div class="linea2">
          <h2>{eq.nombre}</h2>
          <span class="sub-badge {estadoEquipo(hv.estado).clase}">{estadoEquipo(hv.estado).label}</span>
          {#if compartido}<span class="compartido">Mismo equipo en {otras}</span>{/if}
          {#if par}<span class="compartido par">Va en par con {par.nombre}</span>{/if}
          <span class="espacio"></span>
          <BotonExcel claves={["hoja-vida-estacion", "hoja-vida-estacion-f18"]} etiqueta="Descargar hoja de vida" clase="sub-btn"
            filtros={{ estacionId: eq.estacionId, disciplina, anio }} contexto={{ equipoId }} />
        </div>
        {#if avisoOtras}
          <div class="atencion otras" role="note"><strong>{avisoOtras}</strong></div>
        {/if}
        {#if hv.atencion.length}
          <div class="atencion" role="note">
            <strong>Necesita atención</strong>
            {#each hv.atencion as a}<span>• {a}</span>{/each}
          </div>
        {/if}
        <div class="cifras" style="grid-template-columns:repeat({cifras.length}, minmax(0, 1fr))">
          {#each cifras as c}
            <div class="cifra"><span class="k">{c.k}</span><span class="v {c.clase ?? ''}">{c.v}</span>{#if c.nota}<span class="nota">{c.nota}</span>{/if}</div>
          {/each}
        </div>
        <div class="pestanas" role="tablist" aria-label="Secciones de la hoja de vida">
          {#each PESTANAS as [id, label]}
            <button role="tab" aria-selected={pestana === id} class:on={pestana === id} on:click={() => (pestana = id)}>{label}</button>
          {/each}
        </div>
      {/if}
    </div>

    <div class="cuerpo">
      {#if cargando && !hv}
        <div class="centro"><Loader /></div>
      {:else if error && !hv}
        <div class="sub-field-error" role="alert">{error}</div>
      {:else if hv}
        {#if pestana === "visitas"}
          <div class="filtros">
            <button type="button" class="chip" class:on={soloHallazgo} aria-pressed={soloHallazgo}
              on:click={() => { soloHallazgo = !soloHallazgo; cargarVisitas(0); }}>Solo con hallazgo</button>
            {#if compartido}
              <button type="button" class="chip" class:on={incluirOtras} aria-pressed={incluirOtras}
                on:click={() => { incluirOtras = !incluirOtras; cargarVisitas(0); }}>Incluir {otras}</button>
            {/if}
          </div>
          <table class="tabla" class:atenuada={cargandoVisitas}>
            <colgroup><col style="width:120px" /><col style="width:130px" /><col style="width:19%" /><col style="width:17%" /><col style="width:22%" /><col /></colgroup>
            <thead><tr><th>Fecha</th><th>Origen</th><th>Actividad · tipo</th><th>Elementos revisados</th><th>Resultado · observaciones</th><th>Repuestos</th></tr></thead>
            <tbody>
              {#each visitas?.content ?? [] as v (v.ejecucionId)}
                {@const rb = RESULTADO[v.resultado] ?? RESULTADO.CONFORME}
                <tr>
                  <td>
                    <div class="fuerte">{fechaCorta(v.fecha)}</div>
                    <div class="sub">{v.responsable}</div>
                    <button class="enlace" on:click={() => abrirVisita(v.ejecucionId)}>Ver registro</button>
                  </td>
                  <td>{v.origen}{#if v.disciplina !== disciplina}<div class="otra">{disciplinaLabel(v.disciplina)}</div>{/if}</td>
                  <td>{v.actividad ?? "—"}<div class="sub">{tipoVisitaTexto(v.tipoActividad, v.tipoMantenimiento)}</div></td>
                  <td class="gris">{v.elementos ?? "—"}</td>
                  <td>
                    <span class="sub-badge" style="color:{rb.c};background:{rb.bg}">{rb.g} {rb.l}</span>
                    {#if v.observaciones}<div class="obs">{v.observaciones}</div>{/if}
                    {#if v.criticoOtro}<div class="obs">Otro componente crítico: {v.criticoOtro}</div>{/if}
                    {#if v.seguimiento}<div class="seg" class:otro={v.hallazgoEnOtroEquipo}>{v.seguimiento}</div>{/if}
                  </td>
                  <td>{v.repuestos ?? "—"}{#if v.horas != null}<div class="sub">Horas: {horasTexto(v.horas)}{#if v.horasSospechosas}<span class="sospechosa">&nbsp;· no cuadra con la lectura anterior</span>{/if}</div>{/if}</td>
                </tr>
              {:else}
                <tr><td colspan="6" class="vacio">Ninguna visita en {anio}{soloHallazgo ? " con hallazgo" : ""}.</td></tr>
              {/each}
            </tbody>
          </table>
          {#if (visitas?.totalPages ?? 0) > 1}
            <div class="pie">
              <span>Mostrando {pagina * TAMANO + 1}–{Math.min((pagina + 1) * TAMANO, visitas.totalElements)} de {visitas.totalElements} visitas</span>
              <span class="espacio"></span>
              <button class="sub-btn chico" disabled={pagina === 0} on:click={() => cargarVisitas(pagina - 1)}>‹ Anterior</button>
              <button class="sub-btn chico" disabled={pagina >= visitas.totalPages - 1} on:click={() => cargarVisitas(pagina + 1)}>Siguiente ›</button>
            </div>
          {/if}
        {:else if pestana === "elementos"}
          <p class="intro">Los elementos de {eq.nombre} que el operario puede marcar. Clic en uno para ver su historia.</p>
          <table class="tabla">
            <colgroup><col style="width:24%" />{#if conEstado}<col style="width:100px" />{/if}<col style="width:110px" /><col style="width:110px" /><col /><col style="width:20%" /></colgroup>
            <thead><tr><th>Elemento</th>{#if conEstado}<th>Estado</th>{/if}<th>Veces en {anio}</th><th>Última vez</th><th>Lo último que anotaron</th><th>Repuestos</th></tr></thead>
            <tbody>
              {#each parte(hv.elementos, pagElementos, tamElementos) as el (el.elementoId)}
                <tr class:abierta={elementoAbierto === el.elementoId}>
                  <td>
                    {#if el.historia.length}
                      <button class="fila-btn" aria-expanded={elementoAbierto === el.elementoId}
                        on:click={() => (elementoAbierto = elementoAbierto === el.elementoId ? null : el.elementoId)}>
                        <span class="tri" aria-hidden="true">{elementoAbierto === el.elementoId ? "▾" : "▸"}</span>{el.nombre}
                      </button>
                    {:else}
                      <span class="sin-historia">{el.nombre}</span>
                    {/if}
                    {#if el.hallazgoAbierto}<span class="sub-badge bad hallazgo-el">Hallazgo abierto</span>{/if}
                  </td>
                  {#if conEstado}
                    <td>{#if estadoElemento(el.estado)}<span class="sub-badge {estadoElemento(el.estado).clase}">{estadoElemento(el.estado).label}</span>{:else}<span class="gris">—</span>{/if}</td>
                  {/if}
                  <td class="num">{el.vecesAnio}</td>
                  <td>{el.ultimaVez ? fechaCorta(el.ultimaVez) : "Nunca"}</td>
                  <td class="gris">{el.ultimaNota ?? "—"}</td>
                  <td class="gris">{el.repuestos ?? "—"}</td>
                </tr>
                {#if elementoAbierto === el.elementoId}
                  <tr class="historia">
                    <td colspan={conEstado ? 6 : 5}>
                      <table class="tabla interna">
                        <thead><tr><th>Fecha</th><th>Visita</th>{#if conEstado}<th>Estado</th>{/if}<th>Lo que anotó</th><th>Repuesto</th><th>Quién</th></tr></thead>
                        <tbody>
                          {#each parte(el.historia, pagHistoria, tamHistoria) as x}
                            <tr>
                              <td class="fuerte">{fechaCorta(x.fecha)}</td>
                              <td><button class="enlace" on:click={() => abrirVisita(x.ejecucionId)}>{x.origen}</button></td>
                              {#if conEstado}<td>{#if estadoElemento(x.estado)}<span class="sub-badge {estadoElemento(x.estado).clase}">{estadoElemento(x.estado).label}</span>{:else}<span class="gris">—</span>{/if}{#if x.intervenido === false}<div class="sub">solo revisado</div>{/if}</td>{/if}
                              <td>{x.nota ?? (x.conHallazgo ? "" : "—")}{#if x.conHallazgo}<span class="sospechosa">{x.nota ? " · " : ""}Problema{x.hallazgoDetalle ? `: ${x.hallazgoDetalle}` : ""}</span>{/if}</td>
                              <td>{x.repuesto ?? "—"}</td>
                              <td>{x.responsable}</td>
                            </tr>
                          {/each}
                        </tbody>
                      </table>
                      <PieTabla bind:pagina={pagHistoria} bind:tam={tamHistoria} total={el.historia.length} />
                    </td>
                  </tr>
                {/if}
              {/each}
            </tbody>
          </table>
          <PieTabla bind:pagina={pagElementos} bind:tam={tamElementos} total={hv.elementos.length} />
        {:else if pestana === "repuestos"}
          <p class="intro">Lo que se cambió en cada visita. El próximo cambio sale de la vida útil configurada para ese repuesto.</p>
          <table class="tabla repuestos">
            <colgroup><col style="width:104px" /><col /><col style="width:17%" /><col style="width:84px" /><col style="width:112px" /><col style="width:122px" /><col style="width:178px" /><col style="width:124px" /></colgroup>
            <thead><tr><th>Fecha</th><th>Repuesto</th><th>Elemento</th><th>Cantidad</th><th>Cambiar cada</th><th>Próximo cambio</th><th>Estado</th><th>Visita</th></tr></thead>
            <tbody>
              {#each parte(hv.repuestos, pagRepuestos, tamRepuestos) as r}
                <tr>
                  <td class="fuerte">{fechaCorta(r.fecha)}</td>
                  <td class="fuerte">{r.repuesto}{#if r.porRevisar}<span class="sub-badge warn por-revisar" title="Lo escribió un operario con «Otro»; falta revisarlo en Configuración">Por revisar</span>{/if}</td>
                  <td>{r.elemento}</td>
                  <td>{r.cantidad}</td>
                  <td>{r.vidaUtil ?? "—"}</td>
                  <td>{r.proximoCambioFecha ? fechaCorta(r.proximoCambioFecha) : r.proximoCambioHoras ? horasTexto(r.proximoCambioHoras) : "—"}</td>
                  <td><span class="sub-badge {estadoRepuesto(r.estado).clase}">{estadoRepuesto(r.estado).label}</span></td>
                  <td><button class="enlace" on:click={() => abrirVisita(r.ejecucionId)}>{r.origen}</button></td>
                </tr>
              {:else}
                <tr><td colspan="8" class="vacio">Todavía no se le ha cambiado ningún repuesto.</td></tr>
              {/each}
            </tbody>
          </table>
          <PieTabla bind:pagina={pagRepuestos} bind:tam={tamRepuestos} total={hv.repuestos.length} />
        {:else}
          <div class="datos">
            <div class="bloque">
              <h3>Ficha técnica <span class="gris">· opcional, se llena en la página del equipo (Configuración › Disciplinas)</span></h3>
              {#if tieneFicha}
                <table class="pares"><tbody>
                  {#each ficha as [k, v]}<tr><td>{k}</td><td>{v ?? "—"}</td></tr>{/each}
                </tbody></table>
              {:else}
                <p class="sin-ficha">Sin ficha técnica. Si hace falta (marca, potencia, serie…), se agrega en la página del equipo (Configuración › Disciplinas).</p>
              {/if}
            </div>
            <div class="bloque">
              <h3>Resumen de uso</h3>
              <table class="pares"><tbody>
                {#each uso as [k, v]}<tr><td>{k}</td><td>{v}</td></tr>{/each}
              </tbody></table>
            </div>
          </div>
        {/if}
      {/if}
    </div>
  </div>
</div>

{#if verEjecucion}
  <EjecucionPagina volverTexto="Volver a la hoja de vida" {ejecucion} isLoading={ejecucionCargando} on:close={() => (verEjecucion = false)} />
{/if}

<style>
  .fondo.oculto-por-visita {
    visibility: hidden;
  }
  .fondo {
    position: fixed;
    inset: 0;
    z-index: 900;
    background: rgba(11, 11, 11, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    box-sizing: border-box;
  }
  .caja {
    width: min(1240px, 100%);
    height: 100%;
    max-height: 940px;
    background: #fff;
    border-radius: 16px;
    box-shadow: 0 20px 60px rgba(11, 11, 11, 0.3);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    outline: none;
  }
  .cabecera {
    padding: 14px 22px 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    border-bottom: 1px solid #ebe9e4;
  }
  .linea1,
  .linea2,
  .pie,
  .filtros {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .ruta,
  .posicion {
    font-size: 13px;
    color: #52514e;
  }
  .espacio {
    flex: 1 1 auto;
  }
  .cerrar {
    all: unset;
    cursor: pointer;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    font-size: 24px;
    line-height: 36px;
    text-align: center;
    color: #3f3e3b;
  }
  .cerrar:hover {
    background: #f3f2ef;
  }
  .cerrar:focus-visible,
  .enlace:focus-visible,
  .fila-btn:focus-visible,
  .chip:focus-visible,
  .pestanas button:focus-visible,
  .caja input:focus-visible,
  .caja select:focus-visible,
  .caja button:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 800;
  }
  .atencion.otras {
    background: #fff4dc;
    color: #7a5000;
  }
  .compartido {
    font-size: 12.5px;
    font-weight: 700;
    color: #5b3fa0;
    background: #efe9f6;
    padding: 4px 10px;
    border-radius: 999px;
  }
  .compartido.par {
    color: #1f5fae;
    background: #e8f1fb;
  }
  .atencion {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 14px;
    border-radius: 12px;
    background: #fdf6f4;
    border: 1px solid #f1d5cf;
    font-size: 14px;
    color: #3f3e3b;
  }
  .atencion strong {
    font-size: 13px;
    color: #8a2a1f;
  }
  .cifras {
    display: grid;
    border: 1px solid #ebe9e4;
    border-radius: 12px;
  }
  .cifra {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 14px;
    border-right: 1px solid #ebe9e4;
  }
  .cifra:last-child {
    border-right: none;
  }
  .k {
    font-size: 12.5px;
    color: #52514e;
  }
  .v {
    font-size: 17px;
    font-weight: 800;
  }
  .v.bad {
    color: #b42f2f;
  }
  .v.warn {
    color: #7a5000;
  }
  .pestanas {
    display: flex;
    gap: 4px;
  }
  .pestanas button {
    all: unset;
    cursor: pointer;
    padding: 10px 16px;
    margin-bottom: -1px;
    font-size: 14px;
    font-weight: 600;
    color: #52514e;
    border-bottom: 2.5px solid transparent;
  }
  .pestanas button.on {
    font-weight: 700;
    color: #0b0b0b;
    border-bottom-color: #2a78d6;
  }
  .cuerpo {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 16px 22px 22px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .centro {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .chip {
    all: unset;
    cursor: pointer;
    padding: 7px 14px;
    border: 1px solid #d8d6d1;
    border-radius: 999px;
    font-size: 13.5px;
    font-weight: 600;
  }
  .chip.on {
    border-color: #2a78d6;
    background: #e8f1fb;
    color: #1f5fae;
  }
  .tabla {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    font-size: 14px;
  }
  .tabla.atenuada {
    opacity: 0.6;
  }
  .tabla th {
    text-align: left;
    font-size: 13px;
    font-weight: 700;
    color: #3f3e3b;
    background: #fafaf9;
    padding: 10px 12px;
    border-bottom: 1px solid #ebe9e4;
  }
  .tabla td {
    padding: 10px 12px;
    border-bottom: 1px solid #f3f2ef;
    vertical-align: top;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  /* La etiqueta de estado parte en dos líneas antes que montarse sobre «Visita». */
  .repuestos .sub-badge {
    white-space: normal;
  }
  .tabla.interna {
    table-layout: auto;
    font-size: 13.5px;
  }
  .tabla.interna th {
    background: none;
    font-weight: 600;
    color: #52514e;
    padding: 6px 10px 6px 0;
  }
  .tabla.interna td {
    padding: 6px 10px 6px 0;
    border-bottom: none;
    border-top: 1px solid #f0efec;
  }
  tr.abierta td {
    background: #e8f1fb;
  }
  tr.historia > td {
    background: #fcfcfb;
    padding: 4px 12px 14px 40px;
  }
  .fuerte {
    font-weight: 700;
  }
  .sub,
  .otra {
    font-size: 12.5px;
    color: #52514e;
  }
  .otra {
    color: #5b3fa0;
    font-weight: 700;
  }
  .obs {
    margin-top: 4px;
    font-size: 12.5px;
    color: #3f3e3b;
  }
  .seg {
    margin-top: 2px;
    font-size: 12.5px;
    font-weight: 600;
    color: #7a5000;
  }
  /* El hallazgo de la visita fue en otro equipo: solo informa. */
  .seg.otro {
    font-weight: 500;
    color: #52514e;
  }
  .gris {
    color: #3f3e3b;
  }
  .num {
    font-variant-numeric: tabular-nums;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-size: 12.5px;
    text-decoration: underline;
  }
  td > .enlace {
    font-size: 14px;
  }
  .fila-btn {
    all: unset;
    cursor: pointer;
    font-weight: 600;
  }
  .tri {
    display: inline-block;
    width: 16px;
    color: #52514e;
  }
  .sin-historia {
    font-weight: 600;
    padding-left: 16px;
  }
  .por-revisar {
    margin-left: 6px;
  }
  .vacio {
    color: #898781;
    text-align: center;
    padding: 24px;
  }
  .intro {
    margin: 0;
    font-size: 13.5px;
    color: #3f3e3b;
  }
  .pie {
    font-size: 13px;
    color: #52514e;
  }
  .datos {
    display: flex;
    flex-wrap: wrap;
    gap: 24px;
  }
  .bloque {
    flex: 1 1 380px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
  }
  h3 .gris {
    font-weight: 400;
    color: #52514e;
  }
  .pares {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  .pares td {
    padding: 8px 12px 8px 0;
    border-bottom: 1px solid #f3f2ef;
  }
  .pares td:first-child {
    width: 45%;
    color: #52514e;
  }
  .pares td:last-child {
    font-weight: 600;
  }
  .sin-ficha {
    margin: 0;
    font-size: 14px;
    color: #52514e;
    padding: 12px 14px;
    border-radius: 10px;
    background: #fafaf9;
    border: 1px dashed #d8d6d1;
  }
  @media (max-width: 760px) {
    .fondo {
      padding: 0;
    }
    .caja {
      border-radius: 0;
      max-height: none;
    }
    .cifras {
      grid-template-columns: 1fr 1fr !important;
    }
  }
  .cifra .nota {
    display: block;
    font-size: 12px;
    color: #7a5000;
  }
  .sospechosa {
    color: #7a5000;
    font-weight: 600;
  }
  .hallazgo-el {
    margin-left: 6px;
  }
</style>

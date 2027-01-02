<script>
  import AyudaTermino from "../../../shared/AyudaTermino.svelte";
  /**
   * Detalle de una visita de estaciones como página propia (reemplaza el popup de 760 px). Se abre encima del
   * área de contenido, sin desmontar la pantalla de donde se abrió: al volver, la lista sigue con sus filtros, su
   * página y su scroll. Entra deslizándose desde la derecha y sale igual, para que se lea como «la misma información,
   * más de cerca». El botón «atrás» del navegador también vuelve.
   *
   * Lo de cada equipo va junto en una tarjeta (utils/visitaDetalle.js): una fila por elemento con lo que se hizo, su
   * estado, el problema, lo medido y el repuesto cambiado; las horas en el encabezado y los «solo revisados» plegados.
   * Las columnas que la visita no usa no salen, así sirve igual para Civil, Eléctrico y Electromecánico.
   */
  import { createEventDispatcher, onDestroy, onMount } from "svelte";
  import { get } from "svelte/store";
  import { fly } from "svelte/transition";
  import { cubicOut } from "svelte/easing";
  import { activa } from "../../../../utils/teclado.js";
  import { disciplinaLabel, usaConjuntos, usaElementos, usaEquipos } from "../../../../stores/disciplinas.js";
  import Loader from "../../../shared/Loader.svelte";
  import { getFileUrl } from "../../../../stores/api.js";
  import { ui } from "../../../../stores/ui.js";
  import { resultadoBadge, tipoMantenimientoLabel, tipoActividadLabel } from "../../../../config/table-definitions/substation.js";
  import { origenEjecucion } from "../../../../utils/ordenes.js";
  import { tarjetasDeVisita, columnasDeVisita, resumenRevisados, marcasSinEquipo, avisoSinEquipo, totalRevisadosDistintos, conteoDeGrupo, notaCompartidosRevisados } from "../../../../utils/visitaDetalle.js";
  import SeguimientoHallazgo from "../ordenes/SeguimientoHallazgo.svelte";

  /** EjecucionResponse completo (con evidencias[] y ediciones[]), o null mientras carga. */
  export let ejecucion = null;
  export let isLoading = false;
  /** Texto del enlace de regreso, según de dónde se abrió. */
  export let volverTexto = "Volver";

  const dispatch = createEventDispatcher();

  $: badge = ejecucion ? resultadoBadge(ejecucion.resultado) : null;
  $: origen = ejecucion ? origenEjecucion(ejecucion) : null;
  $: tarjetas = tarjetasDeVisita(ejecucion);
  $: sinEquipo = avisoSinEquipo(marcasSinEquipo(ejecucion, usaEquipos(ejecucion?.disciplina)));
  $: cols = columnasDeVisita(tarjetas);
  $: muestraQueSeHizo = ejecucion
    && (usaConjuntos(ejecucion.disciplina) || usaElementos(ejecucion.disciplina) || tarjetas.length > 0);
  $: nFotos = ejecucion?.evidencias?.length ?? 0;

  const ORIGEN_AYUDA = {
    cronograma: "Cronograma",
    orden: "corrige un hallazgo; no suma al avance",
    imprevisto: "Imprevisto (sin cita del cronograma, no suma al avance)",
  };
  const MESES = ["", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

  function formatFecha(iso) {
    if (!iso) return "—";
    const d = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" });
  }

  function formatFechaHora(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  /**
   * Desde V40 rutaArchivo trae el prefijo "/uploads/"; la evidencia vieja sin migrar no, y se acepta igual
   * (mismo patrón que urlEvidencia() en DetalleScreen.kt del móvil).
   */
  function urlEvidencia(rutaArchivo) {
    const ruta = rutaArchivo.startsWith("/uploads/") ? rutaArchivo : `/uploads/${rutaArchivo}`;
    return getFileUrl(ruta);
  }

  function abrirGaleria() {
    ui.openImageModal();
    ui.setImageModalLoading(false);
    ui.setImageModalUrls((ejecucion?.evidencias ?? []).map((ev) => ({ url: urlEvidencia(ev.rutaArchivo), name: ev.nombreOriginal })));
  }

  // ---- Transición: entra y sale deslizándose (sin movimiento si el sistema pide reducirlo) ----
  const reducido = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const dur = (ms) => (reducido ? 0 : ms);
  const entra = { x: 56, duration: dur(260), easing: cubicOut, opacity: 0 };
  const sale = { x: 56, duration: dur(190), easing: cubicOut, opacity: 0 };
  /** Las secciones llegan una tras otra, de arriba abajo. */
  const llega = (i) => ({ y: 10, duration: dur(240), delay: dur(70 + i * 45), easing: cubicOut, opacity: 0 });

  // ---- Encima del área de contenido (no tapa el menú ni el encabezado de la app) ----
  let estilo = "inset: 0;";
  let observador;
  function ubicar(nodo) {
    // Se mueve al final del body para quedar encima de la pantalla de origen (aunque se abra desde un popup).
    document.body.appendChild(nodo);
    const area = document.querySelector(".main-content > .content");
    const medir = () => {
      if (!area) return;
      const r = area.getBoundingClientRect();
      estilo = `top:${r.top}px;left:${r.left}px;width:${r.width}px;height:${r.height}px;`;
    };
    medir();
    if (area && typeof ResizeObserver !== "undefined") {
      observador = new ResizeObserver(medir);
      observador.observe(area);
    }
    window.addEventListener("resize", medir);
    return {
      destroy() {
        observador?.disconnect();
        window.removeEventListener("resize", medir);
        nodo.parentNode?.removeChild(nodo);
      },
    };
  }

  // ---- «Atrás» del navegador: una entrada en el historial con la misma URL (el router no cambia de pantalla) ----
  let enHistorial = false;
  function alVolverNavegador() {
    if (!enHistorial) return;
    enHistorial = false;
    dispatch("close");
  }
  onMount(() => {
    history.pushState({ ...(history.state ?? {}), visitaAbierta: true }, "");
    enHistorial = true;
    window.addEventListener("popstate", alVolverNavegador);
    // El foco entra a la página (teclado y lectores de pantalla), en «Volver».
    capa?.querySelector(".volver")?.focus({ preventScroll: true });
  });
  onDestroy(() => {
    window.removeEventListener("popstate", alVolverNavegador);
    // Se cerró por otro lado (ver orden, Escape): se quita la entrada para que «atrás» no quede «vacío».
    if (enHistorial) {
      enHistorial = false;
      history.back();
    }
  });

  function volver() {
    if (enHistorial) history.back();
    else dispatch("close");
  }

  /** Escape vuelve, salvo que haya un popup abierto encima (fotos, crear orden). */
  function alTeclado(e) {
    if (e.key !== "Escape" || (typeof ui.subscribe === "function" && get(ui).showImageModal)) return;
    const encima = [...document.querySelectorAll('[aria-modal="true"]')]
      .some((m) => !capa?.contains(m) && getComputedStyle(m).visibility !== "hidden");
    if (!encima) volver();
  }
  let capa;
</script>

<svelte:window on:keydown={alTeclado} />

<div class="capa sub-mod" style={estilo} use:ubicar bind:this={capa} in:fly|global={entra} out:fly|global={sale}
  role="region" aria-label="Detalle de la visita">
  {#if isLoading || !ejecucion}
    <button type="button" class="volver" on:click={volver}>← {volverTexto}</button>
    <div class="cargando"><Loader /></div>
  {:else}
    <div class="cab" in:fly|global={llega(0)}>
      <button type="button" class="volver" on:click={volver}>← {volverTexto}</button>
      <h1 class="sub-title titulo">
        {ejecucion.estacionNombre} · {formatFecha(ejecucion.fecha)}
        <span class="badge-cell badge-{badge.color}">{badge.label}</span>
      </h1>
      <p class="sub-subtitle">{disciplinaLabel(ejecucion.disciplina)} · {ejecucion.actividadNombre ?? ejecucion.descripcionLibre ?? "Sin actividad"}</p>
    </div>

    {#if ejecucion.evidenciaPendiente}
      <div class="aviso" in:fly|global={llega(1)}>Este resultado no es Conforme y todavía no tiene fotos de evidencia.</div>
    {/if}

    {#if sinEquipo}
      <div class="aviso" role="status" in:fly|global={llega(1)}>{sinEquipo}</div>
    {/if}

    <section class="sub-card resumen" in:fly|global={llega(1)} aria-label="Resumen de la visita">
      <div class="dl"><span class="dl-lab">Origen</span><span class="dl-val">{origen.tipo === "orden" ? `${origen.l} (${ORIGEN_AYUDA.orden})` : ORIGEN_AYUDA[origen.tipo]}</span></div>
      <div class="dl"><span class="dl-lab">Mes / semana</span><span class="dl-val">{MESES[ejecucion.mesEjecucion] ?? "—"} · Semana {ejecucion.semanaEjecucion ?? "—"}</span></div>
      <div class="dl"><span class="dl-lab">Tipo de mantenimiento</span><span class="dl-val">{tipoMantenimientoLabel(ejecucion.tipoMantenimiento)}</span></div>
      <div class="dl"><span class="dl-lab">Tipo de actividad</span><span class="dl-val">{tipoActividadLabel(ejecucion.tipoActividad)}</span></div>
      <div class="dl"><span class="dl-lab">Responsable</span><span class="dl-val">{ejecucion.responsable ?? "—"}</span></div>
      {#if ejecucion.motivoRetraso || ejecucion.motivoRetrasoDetalle}
        <div class="dl"><span class="dl-lab">Motivo del retraso</span><span class="dl-val">{ejecucion.motivoRetraso ?? `Otro: ${ejecucion.motivoRetrasoDetalle}`}</span></div>
      {/if}
      <div class="dl full"><span class="dl-lab">Observaciones</span><span class="dl-val">{ejecucion.observaciones || "—"}</span></div>
    </section>

    {#if muestraQueSeHizo}
      <div class="sec-titulo" in:fly|global={llega(2)}>
        Qué se hizo
        {#if tarjetas.length}<small>{tarjetas.length} {tarjetas.length === 1 ? "grupo" : "grupos"}{#if totalRevisadosDistintos(tarjetas)} · {totalRevisadosDistintos(tarjetas)} {totalRevisadosDistintos(tarjetas) === 1 ? "elemento solo revisado" : "elementos solo revisados"} en total{notaCompartidosRevisados(tarjetas)}{/if}</small>{/if}
      </div>
      {#each tarjetas as t, i (t.clave)}
        <section class="sub-card equipo" in:fly|global={llega(3 + i)} aria-label={t.titulo}>
          <div class="equipo-cab">
            <div><span class="equipo-nombre">{t.titulo}</span>{#if t.subtitulo}<span class="equipo-donde">{t.subtitulo}</span>{/if}</div>
            <div class="equipo-meta">
              {#if conteoDeGrupo(t)}<span class="conteo">{conteoDeGrupo(t)}</span>{/if}
              {#if t.soloCalificado}<span class="sub-badge neu">No se trabajó: solo se calificó</span>{/if}
              {#if t.horas}
                <span class="horas" class:malas={t.horas.sospechosa}>Horas: {t.horas.texto}{#if t.horas.sospechosa} · ⚠ no cuadra con la lectura anterior, revisar{/if}</span>
              {/if}
            </div>
          </div>
          {#if t.trabajados.length}
            <table>
              <colgroup>
                <col class="c-el" /><col class="c-que" />
                {#if cols.estado}<col class="c-est" />{/if}{#if cols.problema}<col class="c-prob" />{/if}
                {#if cols.medidas}<col class="c-med" />{/if}{#if cols.repuesto}<col class="c-rep" />{/if}
              </colgroup>
              <thead>
                <tr>
                  <th>Elemento</th><th>Qué se hizo</th>
                  {#if cols.estado}<th>Estado</th>{/if}{#if cols.problema}<th>Problema</th>{/if}
                  {#if cols.medidas}<th>Medidas</th>{/if}{#if cols.repuesto}<th>Repuesto cambiado</th>{/if}
                </tr>
              </thead>
              <tbody>
                {#each t.trabajados as f (f.clave)}
                  <tr class:con-problema={f.problema}>
                    <td class="el">{f.nombre}{#if f.critico}<span class="crit">crítico</span>{/if}{#if f.detalle}<span class="det">{f.detalle}</span>{/if}</td>
                    <td><span class="que trab">Trabajado</span></td>
                    {#if cols.estado}<td>{#if f.estado}<span class="est {f.estado.clase}">{f.estado.label}</span>{:else}<span class="nada">—</span>{/if}</td>{/if}
                    {#if cols.problema}<td>{#if f.problema}<span class="prob"><b>Problema</b>{f.que ?? "Aquí está el problema"}</span>{:else}<span class="nada">—</span>{/if}</td>{/if}
                    {#if cols.medidas}<td>{#if f.medidas}<span class="med" class:fuera={f.fueraDeRango}>{#if f.fueraDeRango}⚠ {/if}{f.medidas}</span>{:else}<span class="nada">—</span>{/if}</td>{/if}
                    {#if cols.repuesto}<td>
                      {#each f.repuestos as r (r.clave)}
                        <span class="rep">{r.texto}{#if r.porRevisar}<span class="sub-badge warn" title="Lo escribió el operario con «Otro»; falta revisarlo en Configuración">Por revisar</span>{/if}{#if r.proximo}<small>{r.proximo}</small>{/if}</span>
                      {:else}<span class="nada">—</span>{/each}
                    </td>{/if}
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else if t.soloHoras}
            <p class="vacio">Solo se leyeron las horas de funcionamiento.</p>
          {:else if t.vacia}
            <p class="vacio">Sin elementos marcados.</p>
          {/if}
          {#if t.revisados.length}
            <details class="revisados" open={t.revisados.some((f) => f.problema)}>
              <summary><b>{resumenRevisados(t.revisados)}</b></summary>
              <table>
                <colgroup>
                  <col class="c-el" /><col class="c-que" />
                  {#if cols.estado}<col class="c-est" />{/if}{#if cols.problema}<col class="c-prob" />{/if}
                  {#if cols.medidas}<col class="c-med" />{/if}{#if cols.repuesto}<col class="c-rep" />{/if}
                </colgroup>
                <tbody>
                  {#each t.revisados as f (f.clave)}
                    <tr>
                      <td class="el">{f.nombre}{#if f.critico}<span class="crit">crítico</span>{/if}{#if f.detalle}<span class="det">{f.detalle}</span>{/if}</td>
                      <td><span class="que rev">Solo revisado</span></td>
                      {#if cols.estado}<td>{#if f.estado}<span class="est {f.estado.clase}">{f.estado.label}</span>{:else}<span class="nada">—</span>{/if}</td>{/if}
                      {#if cols.problema}<td>{#if f.problema}<span class="prob"><b>Problema</b>{f.que ?? "Aquí está el problema"}</span>{:else}<span class="nada">—</span>{/if}</td>{/if}
                      {#if cols.medidas}<td>{#if f.medidas}<span class="med" class:fuera={f.fueraDeRango}>{#if f.fueraDeRango}⚠ {/if}{f.medidas}</span>{:else}<span class="nada">—</span>{/if}</td>{/if}
                      {#if cols.repuesto}<td><span class="nada">—</span></td>{/if}
                    </tr>
                  {/each}
                </tbody>
              </table>
            </details>
          {/if}
        </section>
      {:else}
        <section class="sub-card" in:fly|global={llega(3)}><p class="vacio">No aplica: no se marcó ningún conjunto ni elemento.</p></section>
      {/each}
    {/if}

    {#if ejecucion.criticoOtro}
      <section class="sub-card otro-crit" in:fly|global={llega(4)}>
        <strong>Otro componente crítico:</strong><AyudaTermino termino="componenteCritico" /> {ejecucion.criticoOtro}
        {#if !ejecucion.criticoOtroVisto}<span class="sub-badge warn">Por revisar</span>{/if}
      </section>
    {/if}

    <div class="fila2" in:fly|global={llega(5)}>
      <section class="sub-card caja hallazgo" aria-label="Hallazgo y seguimiento">
        {#if ejecucion.seguimiento}
          <SeguimientoHallazgo {ejecucion} on:cambio={(e) => ((ejecucion = e.detail), dispatch("cambio", e.detail))}
            on:verOrden={(e) => (dispatch("verOrden", e.detail), dispatch("close"))} />
        {:else}
          <h2>Hallazgo y seguimiento
            {#if ejecucion.resultado === "CONFORME"}<span class="sub-badge ok">Sin hallazgo</span>{/if}</h2>
          <p class="texto">{ejecucion.resultado === "CONFORME" ? "La visita quedó conforme: no hay nada que seguir." : "Esta visita no tiene seguimiento de hallazgo."}</p>
        {/if}
      </section>
      <section class="sub-card caja" aria-label="Fotos">
        <h2>Fotos <span class="cuenta">{nFotos}</span></h2>
        {#if nFotos}
          <div class="fotos">
            {#each ejecucion.evidencias as ev}
              <div class="foto" role="button" tabindex="0" on:click={abrirGaleria} on:keydown={(e) => activa(e) && abrirGaleria()} title={ev.nombreOriginal}>
                <img src={urlEvidencia(ev.rutaArchivo)} alt={ev.nombreOriginal} loading="lazy" />
              </div>
            {/each}
          </div>
        {:else}
          <p class="texto">Sin fotos de evidencia.</p>
        {/if}
      </section>
    </div>

    <section class="sub-card" in:fly|global={llega(6)}>
      <details class="hist">
        <summary>Historial de ediciones ({ejecucion.ediciones?.length ?? 0})</summary>
        {#if ejecucion.ediciones?.length}
          <div class="history">
            {#each ejecucion.ediciones as ed}
              <div class="history-item">
                <div class="history-dot"></div>
                <div>
                  <div class="history-text">{ed.usuario} corrigió el registro</div>
                  <div class="history-meta">"{ed.motivo}" · {formatFechaHora(ed.editadoEn)}</div>
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <p class="texto pad">Sin ediciones registradas.</p>
        {/if}
      </details>
    </section>
  {/if}
</div>

<style>
  .capa {
    position: fixed;
    z-index: 950; /* encima de la hoja de vida (900); debajo de las fotos (1000) y de crear orden (1100) */
    overflow-y: auto;
    box-shadow: -8px 0 24px rgba(11, 11, 11, 0.06);
  }
  .volver {
    align-self: flex-start;
    background: none;
    border: 0;
    padding: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--sub-blue);
    cursor: pointer;
  }
  .volver:hover { text-decoration: underline; }
  .cargando { display: flex; justify-content: center; padding: 64px 0; }
  .cab { display: flex; flex-direction: column; gap: 6px; }
  .titulo { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
  .badge-cell { display: inline-flex; align-items: center; padding: 3px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; }
  .badge-green { background: var(--sub-ok-bg); color: var(--sub-ok); }
  .badge-yellow { background: var(--sub-warn-bg); color: var(--sub-warn); }
  .badge-red { background: var(--sub-bad-bg); color: #b42f2f; }
  .badge-gray { background: var(--sub-neu-bg); color: var(--sub-neu); }
  .aviso { padding: 10px 14px; border-radius: 8px; background: var(--sub-warn-bg); color: var(--sub-warn); font-size: 13px; font-weight: 600; }

  .resumen { padding: 16px 20px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px 24px; }
  .dl { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .dl-lab { font-size: 11.5px; color: var(--sub-muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em; }
  .dl-val { font-size: 13.5px; color: var(--sub-ink); overflow-wrap: anywhere; }
  .dl.full { grid-column: 1 / -1; }

  .sec-titulo { font-size: 15px; font-weight: 650; margin: 6px 0 -4px; display: flex; align-items: baseline; gap: 8px; }
  .sec-titulo small { font-size: 12.5px; font-weight: 400; color: var(--sub-ink-2); }

  .equipo { overflow: hidden; }
  .equipo-cab { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 20px;
    border-bottom: 1px solid var(--sub-row-border); flex-wrap: wrap; }
  .equipo-nombre { font-size: 14.5px; font-weight: 650; }
  .equipo-donde { font-size: 12.5px; color: var(--sub-ink-2); margin-left: 8px; }
  .equipo-meta { display: flex; gap: 8px; align-items: center; font-size: 12.5px; color: var(--sub-ink-2); flex-wrap: wrap; }
  .horas { font-weight: 600; color: var(--sub-ink); }
  .horas.malas { color: var(--sub-warn); }
  table { width: 100%; border-collapse: collapse; font-size: 13px; table-layout: fixed; }
  .c-el { width: 22%; }
  .c-que { width: 13%; }
  .c-est { width: 9%; }
  .c-prob { width: 20%; }
  .c-med { width: 16%; }
  .c-rep { width: 22%; }
  th { text-align: left; font-size: 11.5px; color: var(--sub-muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.03em;
    padding: 9px 20px 7px; border-bottom: 1px solid var(--sub-row-border); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  td { padding: 10px 20px; border-bottom: 1px solid var(--sub-row-border); vertical-align: top; overflow-wrap: anywhere; }
  tr:last-child td { border-bottom: 0; }
  tr.con-problema td { background: #fffafa; }
  td.el { font-weight: 600; }
  .det { display: block; font-weight: 400; color: var(--sub-ink-2); font-size: 12.5px; margin-top: 2px; }
  .que { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .que.trab { background: var(--sub-blue-soft); color: var(--sub-blue-dark); }
  .que.rev { background: var(--sub-neu-bg); color: var(--sub-neu); }
  .est { font-weight: 700; white-space: nowrap; }
  .est.ok { color: #1f7a3d; }
  .est.warn { color: #7a5000; }
  .est.bad { color: #b42f2f; }
  .prob { color: #8c1d18; }
  .prob b { display: inline-block; padding: 1px 7px; border-radius: 999px; background: #fdecea; font-size: 11.5px; margin-right: 6px; }
  .crit { display: inline-block; padding: 1px 7px; border-radius: 999px; background: #fdecea; color: #8c1d18; font-size: 11.5px; font-weight: 700; margin-left: 6px; }
  .med { color: var(--sub-ink-2); }
  .med.fuera { color: var(--sub-warn); font-weight: 600; }
  .rep { display: block; color: var(--sub-ink); }
  .rep + .rep { margin-top: 6px; }
  .rep small { display: block; color: var(--sub-ink-2); font-size: 12px; }
  .rep .sub-badge { margin-left: 6px; }
  .nada { color: #c3c2bd; }
  .vacio { margin: 0; padding: 12px 20px; font-size: 13px; color: var(--sub-ink-2); }
  .conteo { font-size: 12px; color: var(--sub-muted); }
  details.revisados { border-top: 1px solid var(--sub-row-border); }
  details.revisados > summary { cursor: pointer; padding: 11px 20px; font-size: 13px; color: var(--sub-ink-2); list-style: none; }
  details.revisados > summary::-webkit-details-marker { display: none; }
  details.revisados > summary::before { content: "▸"; display: inline-block; width: 16px; color: var(--sub-muted); }
  details.revisados[open] > summary::before { content: "▾"; }
  details.revisados > summary b { color: var(--sub-ink); }
  details.revisados td { background: #fcfcfb; }

  .otro-crit { padding: 12px 20px; font-size: 13px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .fila2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .caja { padding: 16px 20px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .caja h2 { margin: 0; font-size: 14px; font-weight: 650; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .cuenta { font-weight: 400; color: var(--sub-ink-2); font-size: 13px; }
  /* El seguimiento ya trae su propio título y estado: dentro de la tarjeta no necesita su recuadro. */
  .hallazgo :global(.seg) { margin: 0; padding: 0; border: 0; }
  .texto { font-size: 13px; color: var(--sub-ink-2); line-height: 1.5; margin: 0; }
  .texto.pad { padding: 0 20px 14px; }
  .fotos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  .foto { aspect-ratio: 4 / 3; border-radius: 8px; overflow: hidden; cursor: pointer; background: var(--sub-neu-bg); }
  .foto img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.2s ease; }
  .foto:hover img { transform: scale(1.04); }
  details.hist > summary { cursor: pointer; list-style: none; padding: 14px 20px; font-size: 14px; font-weight: 650; }
  details.hist > summary::-webkit-details-marker { display: none; }
  details.hist > summary::before { content: "▸ "; color: var(--sub-muted); }
  details.hist[open] > summary::before { content: "▾ "; }
  .history { padding: 0 20px 14px; display: flex; flex-direction: column; gap: 10px; }
  .history-item { display: flex; gap: 10px; align-items: flex-start; }
  .history-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--sub-blue); margin-top: 6px; flex-shrink: 0; }
  .history-text { font-size: 13px; font-weight: 600; }
  .history-meta { font-size: 12px; color: var(--sub-ink-2); }

  @media (max-width: 900px) {
    .resumen { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .fila2 { grid-template-columns: 1fr; }
    .fotos { grid-template-columns: repeat(3, 1fr); }
  }
</style>

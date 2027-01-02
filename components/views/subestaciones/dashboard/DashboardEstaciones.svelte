<script>
  import { activa } from "../../../../utils/teclado.js";
  import DescargaExcel from "../DescargaExcel.svelte";
  import { disciplinas, usaElementos, usaEquipos } from "../../../../stores/disciplinas.js";
  import { get } from "svelte/store";
  import { onDestroy } from "svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import {
    detalleEstacionId, disciplinaFiltro, anioDetalle, cronogramaAnioInicial, cronogramaSoloAtrasadas,
    ejecucionesFiltroInicial, subestacionesActiveTab, detalleVistaInicial,
  } from "../../../../stores/subestacionesFilters.js";
  import { alCambiarEjecuciones } from "../../../../stores/subestacionesEventos.js";
  import { tipoLabel, disciplinaLabel, MESES_LARGOS } from "../../../../config/subestaciones.js";
  import { IMPREVISTO, porcentaje, semaforoMes, nivelIntervenciones, AYUDA_INTERVENCIONES, AYUDA_EJECUTADO } from "../../../../utils/cronograma.js";
  import ActividadesMasEjecutadas from "./ActividadesMasEjecutadas.svelte";
  import Loader from "../../../shared/Loader.svelte";
  import SubToast from "../SubToast.svelte";
  import ErrorCarga from "../ErrorCarga.svelte";
  import DetalleEstacion from "./DetalleEstacion.svelte";
  import ElementosIntervenidos from "./ElementosIntervenidos.svelte";
  import { disciplinaConMasEquipos } from "../../../../utils/hojaVida.js";
  import HojaVidaResumen from "./HojaVidaResumen.svelte";
  import SelectorDisciplina from "../SelectorDisciplina.svelte";
  import ThOrden from "../ThOrden.svelte";
  import { ordenarFilas } from "../../../../utils/ordenTabla.js";

  let filas = [];
  /** Eléctrico: elementos más intervenidos del año, todas las estaciones. */
  let elementos = [];
  /** Resumen por actividad del año: las más ejecutadas de todas las estaciones. */
  let actividades = [];
  let actividadesError = false;
  let anio = null;
  let mes = null;
  let transcurrido = null;
  let cargando = true;
  let errorCarga = "";
  /** Hoja de vida de todas las estaciones (vista «Hoja de vida»), solo en disciplinas con equipos. */
  let resumenHv = [];
  /**
   * "anio": avance del año (sin semáforo) · "mes": mes en curso (con semáforo contra el tiempo) ·
   * "hv": estado de los equipos de cada estación (hoja de vida).
   */
  let vista = "anio";

  // Solo se aplica la respuesta de la última carga (cambios de disciplina seguidos).
  let secuencia = 0;
  let recargando = false;

  async function cargar() {
    const mia = ++secuencia;
    if (filas.length) recargando = true;
    else cargando = true;
    errorCarga = "";
    try {
      const [r, elem, act, hv] = await Promise.all([
        substationAdmin.indicadoresPorEstacion(undefined, $disciplinaFiltro),
        // Con "Todas las disciplinas" también: los de todas las que usan elementos.
        conElementos() ? substationAdmin.elementosIntervenidos(undefined, $disciplinaFiltro || undefined) : Promise.resolve([]),
        // null = no se pudo cargar: se dice, en vez de mostrar el top vacío sin aviso (H-28).
        substationAdmin.resumenPorActividad(undefined, $disciplinaFiltro || undefined).catch(() => null),
        // null = no se pudo cargar: se dice, en vez de mostrar todo como «Sin equipos cargados».
        conEquipos() ? substationAdmin.resumenHojaVida($disciplinaFiltro).catch(() => null) : Promise.resolve([]),
      ]);
      if (mia !== secuencia) return;
      elementos = elem ?? [];
      actividades = act ?? [];
      actividadesError = act === null;
      resumenHv = hv;
      anio = r[0]?.anio ?? new Date().getFullYear();
      mes = r[0]?.mes ?? null;
      transcurrido = r[0]?.porcentajeMesTranscurrido != null ? Number(r[0].porcentajeMesTranscurrido) : null;
      filas = r.map(conCalculos);
    } catch (e) {
      if (mia === secuencia) errorCarga = e.message;
    } finally {
      if (mia === secuencia) cargando = recargando = false;
    }
  }
  cargar();

  // Llegó una ejecución del móvil (WebSocket): se recarga sin que el usuario refresque.
  onDestroy(alCambiarEjecuciones(() => $detalleEstacionId == null && cargar()));

  // El Dashboard es del año actual: el detalle abre en ese año (desde «Hoja de vida», en su hoja de vida).
  function abrirEstacion(id) {
    anioDetalle.set(null);
    detalleVistaInicial.set(vista === "hv" ? "hv" : null);
    detalleEstacionId.set(id);
  }

  // Tarjetas con acción: "Atrasadas" abre el Cronograma con "Solo atrasadas"; "Imprevistos", la
  // pestaña Ejecuciones con "Solo imprevistos" del periodo. Solo si hay algo que ver.
  function verAtrasadas() {
    cronogramaAnioInicial.set(anio);
    cronogramaSoloAtrasadas.set(true);
    subestacionesActiveTab.set("cronograma");
  }

  // Las visitas del año que marcaron ese elemento, en la pestaña Ejecuciones.
  function verElemento(f) {
    ejecucionesFiltroInicial.set({ elementoId: f.elementoId, fechaInicio: `${anio}-01-01`, fechaFin: `${anio}-12-31` });
    subestacionesActiveTab.set("ejecuciones");
  }

  function verImprevistos(soloMes) {
    const a = anio;
    const mm = String(mes).padStart(2, "0");
    ejecucionesFiltroInicial.set(soloMes
      ? { esProgramada: false, fechaInicio: `${a}-${mm}-01`, fechaFin: `${a}-${mm}-${new Date(a, mes, 0).getDate()}` }
      : { esProgramada: false, fechaInicio: `${a}-01-01`, fechaFin: `${a}-12-31` });
    subestacionesActiveTab.set("ejecuciones");
  }

  // Las actividades de una fila del top, en Ejecuciones (todo el año).
  function verActividad(f) {
    ejecucionesFiltroInicial.set({ actividadId: f.actividadId, fechaInicio: `${anio}-01-01`, fechaFin: `${anio}-12-31` });
    subestacionesActiveTab.set("ejecuciones");
  }

  // "Elementos más intervenidos": con una disciplina, si esa usa elementos; con todas, si alguna los usa.
  // Función (no $:): cargar() corre al iniciar, antes de que Svelte calcule lo reactivo.
  function conElementos() {
    const filtro = get(disciplinaFiltro);
    return filtro ? usaElementos(filtro) : get(disciplinas).some((d) => d.usaElementos);
  }
  $: hayElementos = ($disciplinaFiltro, $disciplinas, conElementos());

  // Vista «Hoja de vida»: solo con una disciplina que usa equipos (Eléctrico); con otra, vuelve a «Año».
  function conEquipos() {
    const filtro = get(disciplinaFiltro);
    return !!filtro && usaEquipos(filtro);
  }
  $: hayEquipos = ($disciplinaFiltro, $disciplinas, conEquipos());
  $: if (!hayEquipos && vista === "hv") vista = "anio";
  // Con «Todas las disciplinas» también se ofrece: al tocarla pasa a la primera disciplina con equipos.
  $: disciplinaConEquipos = $disciplinas.find((d) => d.usaEquipos)?.codigo ?? null;
  $: ofreceHojaVida = hayEquipos || (!$disciplinaFiltro && !!disciplinaConEquipos);
  // Con «Todas las disciplinas» abre en la que tiene más equipos cargados (el back pide una disciplina).
  async function verHojaVida() {
    if (!hayEquipos) {
      const conEq = $disciplinas.filter((d) => d.usaEquipos);
      let elegida = disciplinaConEquipos;
      try {
        const porDisciplina = await Promise.all(conEq.map(async (d) => ({
          codigo: d.codigo, resumen: await substationAdmin.resumenHojaVida(d.codigo).catch(() => []),
        })));
        elegida = disciplinaConMasEquipos(porDisciplina) ?? elegida;
      } catch { /* se queda con la primera */ }
      disciplinaFiltro.set(elegida);
      cargar();
    }
    vista = "hv";
  }

  function conCalculos(i) {
    return {
      ...i,
      avanceAnio: porcentaje(i.cumple, i.programado),
      avanceMes: porcentaje(i.cumpleMes ?? 0, i.programadoMes ?? 0),
      atrasadas: Math.max(0, (i.vencidas ?? 0) - (i.ejecutadasVencidas ?? 0)),
      impAnio: porcentaje(i.ejecutadoNoProgramado, i.ejecutadoTotal),
      semaforo: semaforoMes(i.cumpleMes ?? 0, i.programadoMes ?? 0, i.porcentajeMesTranscurrido),
      impMes: porcentaje(i.ejecutadoNoProgramadoMes ?? 0, i.ejecutadoTotalMes ?? 0),
    };
  }

  // Resumen de todas las estaciones (tarjetas de arriba): mismas cuentas sobre la suma.
  const CAMPOS_SUMA = [
    "programado", "cumple", "vencidas", "ejecutadasVencidas", "ejecutadoNoProgramado", "ejecutadoTotal",
    "programadoMes", "cumpleMes", "ejecutadoNoProgramadoMes", "ejecutadoTotalMes",
  ];
  $: total = conCalculos({
    ...Object.fromEntries(CAMPOS_SUMA.map((k) => [k, filas.reduce((t, f) => t + (f[k] ?? 0), 0)])),
    porcentajeMesTranscurrido: transcurrido,
  });
  $: hayMes = mes != null;
  $: if (!hayMes && vista === "mes") vista = "anio";
  $: nombreMes = hayMes ? MESES_LARGOS[mes - 1] : "";
  // Día y días restantes del mes, derivados del % que manda el servidor (nunca la fecha del navegador).
  $: diasMes = hayMes ? new Date(anio, mes, 0).getDate() : 0;
  $: diaMes = hayMes ? Math.round(((transcurrido ?? 0) * diasMes) / 100) : 0;
  $: quedan = Math.max(0, diasMes - diaMes);
  $: pendientesMes = Math.max(0, total.programadoMes - total.cumpleMes);
  $: conCitasMes = filas.filter((f) => f.programadoMes);
  $: atrasadasMes = conCitasMes.filter((f) => f.semaforo && f.semaforo.l !== "Al día" && f.semaforo.l !== "Mes completo");
  // Orden por columna (clic en el encabezado). Sin citas en el periodo va siempre al final.
  // "Estado" ordena por cuánto va detrás del tiempo transcurrido del mes.
  let orden = { campo: "nombre", dir: "asc" };
  $: valores = vista === "mes"
    ? {
        nombre: (s) => s.estacionNombre,
        citas: (s) => (s.programadoMes ? s.avanceMes : null),
        estado: (s) => (s.programadoMes ? (transcurrido ?? 0) - s.avanceMes : null),
        pendientes: (s) => (s.programadoMes ? s.programadoMes - s.cumpleMes : null),
        imp: (s) => s.ejecutadoNoProgramadoMes ?? 0,
      }
    : {
        nombre: (s) => s.estacionNombre,
        avance: (s) => (s.programado ? s.avanceAnio : null),
        atrasadas: (s) => s.atrasadas,
        ejecutado: (s) => s.ejecutadoTotal ?? 0,
        criticidad: (s) => (totalIntervenciones ? s.ejecutadoTotal ?? 0 : null),
        imp: (s) => s.ejecutadoNoProgramado ?? 0,
      };
  $: filasOrdenadas = ordenarFilas(filas, orden, valores, (s) => s.estacionNombre);
  // Intervenciones: qué parte de todas las intervenciones del año le tocó a cada estación.
  $: totalIntervenciones = filas.reduce((t, f) => t + (f.ejecutadoTotal ?? 0), 0);
  $: criticidad = Object.fromEntries(filas.map((f) => [f.estacionId,
    nivelIntervenciones(totalIntervenciones ? ((f.ejecutadoTotal ?? 0) * 100) / totalIntervenciones : null, totalIntervenciones)]));
  $: intervenidas = filas.filter((f) => (f.ejecutadoTotal ?? 0) > 0).length;
  const ordenar = (e) => (orden = e.detail);

  // Columnas que se encogen: a 1024 px la tabla cabe completa (Imprevistos incluida).
  $: cols = vista === "mes"
    ? "minmax(140px,1fr) minmax(150px,1.4fr) minmax(150px,auto) 84px minmax(120px,auto)"
    : "minmax(150px,1fr) minmax(190px,1.5fr) 84px minmax(150px,auto) 92px minmax(120px,auto)";
</script>

<div class="sub-mod">
  {#if $detalleEstacionId != null}
    {#key $detalleEstacionId}
      <DetalleEstacion estacionId={$detalleEstacionId} on:volver={() => detalleEstacionId.set(null)} />
    {/key}
  {:else if cargando}
    <div class="cargando"><Loader /></div>
  {:else if errorCarga}
    <ErrorCarga que="el dashboard" mensaje={errorCarga} on:reintentar={cargar} />
  {:else}
    <div class="sub-head">
      <div class="sub-head-text">
        <h1 class="sub-title">{vista === "hv" ? `Hoja de vida por estación ${anio}` : vista === "mes" ? `Avance por estación · ${nombreMes} ${anio}` : `Avance por estación ${anio}`}</h1>
        <p class="sub-subtitle">
          {$disciplinaFiltro ? disciplinaLabel($disciplinaFiltro) : "Todas las disciplinas"} ·
          {#if vista === "hv"}
            cómo están los equipos de cada estación según las visitas; lo que necesita atención va primero
          {:else if vista === "mes"}
            va el {Math.round(transcurrido ?? 0)}% del mes; el semáforo compara lo ejecutado con el tiempo que ha pasado
          {:else}
            cuánto se ha hecho en cada estación de las citas del cronograma, sumando sus actividades
          {/if}
        </p>
      </div>
      <div class="controles">
        {#if hayMes || ofreceHojaVida}
          <div class="sub-seg" role="group" aria-label="Vista">
            <button class:on={vista === "anio"} aria-pressed={vista === "anio"} on:click={() => (vista = "anio")}>Año</button>
            {#if hayMes}<button class:on={vista === "mes"} aria-pressed={vista === "mes"} on:click={() => (vista = "mes")}>Mes en curso</button>{/if}
            {#if ofreceHojaVida}<button class:on={vista === "hv"} aria-pressed={vista === "hv"} on:click={verHojaVida}
              title={hayEquipos ? null : `Estado de los equipos de cada estación (${disciplinaLabel(disciplinaConEquipos)})`}>Hoja de vida</button>{/if}
          </div>
        {/if}
        <SelectorDisciplina on:change={cargar} />
        {#if vista !== "hv"}<DescargaExcel hoja="AVANCE" filtros={{ anio }} />{/if}
      </div>
    </div>

    {#if vista === "hv" && resumenHv === null}
      <ErrorCarga que="la hoja de vida de las estaciones" mensaje="" on:reintentar={cargar} />
    {:else if vista === "hv"}
      <div class:actualizando={recargando}>
        <HojaVidaResumen estaciones={filas} resumen={resumenHv} {anio} disciplinaNombre={disciplinaLabel($disciplinaFiltro)}
          on:abrir={(e) => abrirEstacion(e.detail)} />
      </div>
    {:else}
    <!-- Resumen de todas las estaciones: tarjetas propias de cada vista -->
    <div class="resumen" class:actualizando={recargando} style="--imp-c:{IMPREVISTO.c};--imp-bg:{IMPREVISTO.bg}">
      {#if vista === "mes"}
        <div class="sub-card tarjeta" data-kpi="mes">
          <div class="t-l">Avance de {nombreMes}</div>
          <div class="t-v">{total.cumpleMes} <span class="t-de">de {total.programadoMes} citas</span></div>
          <div class="barra grande" aria-hidden="true">
            <span style="width:{total.avanceMes ?? 0}%;background:{total.semaforo?.color ?? '#3d3c39'}"></span>
            <i class="marca" style="left:{transcurrido ?? 0}%"></i>
          </div>
          {#if total.semaforo}
            <span class="sub-badge" style="color:{total.semaforo.c};background:{total.semaforo.bg}">{total.semaforo.g} {total.semaforo.pct}% · {total.semaforo.l}</span>
          {:else}
            <span class="t-s">Sin citas este mes</span>
          {/if}
        </div>
        <div class="sub-card tarjeta" data-kpi="pendientes">
          <div class="t-l">Por ejecutar</div>
          <div class="t-v" class:tenue={!pendientesMes}>{pendientesMes}</div>
          <div class="t-s">{pendientesMes ? `citas pendientes · quedan ${quedan} días` : "todas las citas del mes hechas"}</div>
        </div>
        <div class="sub-card tarjeta" data-kpi="estaciones">
          <div class="t-l">Estaciones atrasadas</div>
          <div class="t-v" class:tenue={!atrasadasMes.length}>{atrasadasMes.length} <span class="t-de">de {conCitasMes.length}</span></div>
          <div class="t-s">con citas este mes, por detrás del tiempo</div>
        </div>
        <svelte:element this={total.ejecutadoNoProgramadoMes ? "button" : "div"} class="sub-card tarjeta" data-kpi="imprevistos"
          class:accion={total.ejecutadoNoProgramadoMes} title={total.ejecutadoNoProgramadoMes ? "Ver cuáles en Ejecuciones" : null}
          on:click={() => total.ejecutadoNoProgramadoMes && verImprevistos(true)} role={total.ejecutadoNoProgramadoMes ? "button" : null}>
          <div class="t-l">Imprevistos de {nombreMes}</div>
          <div class="t-v imp-v" class:tenue={!total.ejecutadoNoProgramadoMes}>{total.ejecutadoNoProgramadoMes}</div>
          <div class="t-s">
            {total.impMes != null ? `${total.impMes}% de ${total.ejecutadoTotalMes} registros del mes` : "sin registros este mes"}
          </div>
        </svelte:element>
      {:else}
        <div class="sub-card tarjeta" data-kpi="anio">
          <div class="t-l">Avance {anio}</div>
          <div class="t-v">{total.avanceAnio != null ? `${total.avanceAnio}%` : "—"}</div>
          <div class="barra grande" aria-hidden="true"><span style="width:{total.avanceAnio ?? 0}%"></span></div>
          <div class="t-s">{total.cumple} de {total.programado} citas del año</div>
        </div>
        {#if hayMes}
          <div class="sub-card tarjeta" data-kpi="mes">
            <div class="t-l">{nombreMes} · mes en curso</div>
            <div class="t-v">{total.cumpleMes} <span class="t-de">de {total.programadoMes}</span></div>
            {#if total.semaforo}
              <span class="sub-badge" style="color:{total.semaforo.c};background:{total.semaforo.bg}">{total.semaforo.g} {total.semaforo.pct}% · {total.semaforo.l}</span>
            {:else}
              <span class="t-s">Sin citas este mes</span>
            {/if}
            <div class="t-s">va el {Math.round(transcurrido ?? 0)}% del mes</div>
          </div>
        {/if}
        <svelte:element this={total.atrasadas ? "button" : "div"} class="sub-card tarjeta" data-kpi="atrasadas"
          class:accion={total.atrasadas} title={total.atrasadas ? "Ver cuáles en el Cronograma" : null}
          on:click={() => verAtrasadas()} role={total.atrasadas ? "button" : null}>
          <div class="t-l">Atrasadas</div>
          <div class="t-v" class:tenue={!total.atrasadas}>{total.atrasadas}</div>
          <div class="t-s">citas de meses cerrados sin ejecutar{total.atrasadas ? " · ver cuáles →" : ""}</div>
        </svelte:element>
        <div class="sub-card tarjeta" data-kpi="intervenidas">
          <div class="t-l">Estaciones intervenidas</div>
          <div class="t-v" class:tenue={!intervenidas}>{intervenidas} <span class="t-de">de {filas.length}</span></div>
          <div class="t-s">con al menos un registro en {anio}</div>
        </div>
        <svelte:element this={total.ejecutadoNoProgramado ? "button" : "div"} class="sub-card tarjeta" data-kpi="imprevistos"
          class:accion={total.ejecutadoNoProgramado} title={total.ejecutadoNoProgramado ? "Ver cuáles en Ejecuciones" : null}
          on:click={() => total.ejecutadoNoProgramado && verImprevistos(false)} role={total.ejecutadoNoProgramado ? "button" : null}>
          <div class="t-l">Imprevistos</div>
          <div class="t-v imp-v">{total.ejecutadoNoProgramado}</div>
          <div class="t-s">
            {total.impAnio != null ? `${total.impAnio}% de ${total.ejecutadoTotal} registros` : "sin registros todavía"}{hayMes ? ` · ${total.ejecutadoNoProgramadoMes} este mes` : ""}
          </div>
        </svelte:element>
      {/if}
    </div>

    <div class="sub-card tabla" class:actualizando={recargando} style="--imp-c:{IMPREVISTO.c};--imp-bg:{IMPREVISTO.bg}">
      <div class="sub-th" style="grid-template-columns:{cols}">
        <ThOrden campo="nombre" {orden} on:orden={ordenar}>Estación</ThOrden>
        {#if vista === "mes"}
          <ThOrden campo="citas" {orden} on:orden={ordenar} title="La raya marca cuánto del mes ha pasado">Citas de {nombreMes}</ThOrden>
          <ThOrden campo="estado" dirInicial="desc" {orden} on:orden={ordenar} title="Primero las que más van detrás del tiempo del mes">Estado</ThOrden>
          <ThOrden campo="pendientes" dirInicial="desc" der {orden} on:orden={ordenar}>Pendientes</ThOrden>
        {:else}
          <ThOrden campo="avance" {orden} on:orden={ordenar}>Avance del año</ThOrden>
          <ThOrden campo="atrasadas" dirInicial="desc" der {orden} on:orden={ordenar} title="Citas de meses ya cerrados que no se ejecutaron">Atrasadas</ThOrden>
          <ThOrden campo="ejecutado" dirInicial="desc" der {orden} on:orden={ordenar} title={AYUDA_EJECUTADO}>Ejecutado</ThOrden>
          <ThOrden campo="criticidad" dirInicial="desc" {orden} on:orden={ordenar} title={AYUDA_INTERVENCIONES}>Intervenciones</ThOrden>
        {/if}
        <ThOrden campo="imp" dirInicial="desc" der {orden} on:orden={ordenar} title="Registros sin cita del cronograma y qué parte son del total de registros">Imprevistos</ThOrden>
      </div>
      {#each filasOrdenadas as s (s.estacionId)}
        <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
        <div class="sub-tr clickable" style="grid-template-columns:{cols}" role="button" tabindex="0"
          title="Ver detalle de estación" on:click={() => abrirEstacion(s.estacionId)}
          on:keydown={(e) => activa(e) && abrirEstacion(s.estacionId)}>
          <span class="estacion">
            <span class="nombre">
              {s.estacionNombre}
              {#if s.activa === false}<span class="sub-badge neu inactiva" title="Desactivada: se muestra por las citas o registros que tuvo este año">Inactiva</span>{/if}
            </span>
            <span class="tipo">{tipoLabel(s.estacionTipo)}</span>
          </span>

          {#if vista === "mes"}
            {#if s.programadoMes}
              <span class="avance">
                <span class="num cuenta">{s.cumpleMes} <span class="tenue">de {s.programadoMes}</span></span>
                <span class="barra" aria-hidden="true">
                  <span style="width:{s.avanceMes}%;background:{s.semaforo.color}"></span>
                  <i class="marca" style="left:{transcurrido ?? 0}%"></i>
                </span>
              </span>
              <span><span class="sub-badge estado" style="color:{s.semaforo.c};background:{s.semaforo.bg}">{s.semaforo.g} {s.semaforo.pct}% · {s.semaforo.l}</span></span>
              <span class="der num" class:tenue={s.programadoMes === s.cumpleMes}>{s.programadoMes - s.cumpleMes}</span>
            {:else}
              <span class="tenue">Sin citas este mes</span>
              <span></span>
              <span class="der tenue">—</span>
            {/if}
            <span class="der">
              {#if s.ejecutadoNoProgramadoMes}
                <span class="imp">{s.ejecutadoNoProgramadoMes} · {s.impMes}% del total</span>
              {:else}<span class="tenue">—</span>{/if}
            </span>
          {:else}
            <span class="avance">
              {#if s.programado}
                <span class="num cuenta">{s.cumple} <span class="tenue">de {s.programado}</span></span>
                <span class="barra" aria-hidden="true"><span style="width:{s.avanceAnio}%"></span></span>
                <span class="num pct">{s.avanceAnio}%</span>
              {:else}
                <span class="tenue">Sin citas en {anio}</span>
              {/if}
            </span>
            <span class="der num" class:tenue={!s.atrasadas}>{s.atrasadas}</span>
            <span class="der num ejecutado" title={AYUDA_EJECUTADO}>
              {#if s.ejecutadoTotal}
                <span class="tenue">{s.ejecutadoMantenimiento ?? 0} · {s.ejecutadoInspeccion ?? 0} ·</span> <strong>{s.ejecutadoTotal}</strong>
              {:else}<span class="tenue">—</span>{/if}
            </span>
            <span>
              {#if criticidad[s.estacionId]?.l !== "—"}
                <span class="sub-badge" title={AYUDA_INTERVENCIONES} style="color:{criticidad[s.estacionId].c};background:{criticidad[s.estacionId].bg}">{criticidad[s.estacionId].l}{#if criticidad[s.estacionId].pct != null} · {criticidad[s.estacionId].pct} %{/if}</span>
              {:else}<span class="tenue">—</span>{/if}
            </span>
            <span class="der">
              {#if s.ejecutadoNoProgramado}
                <span class="imp">{s.ejecutadoNoProgramado} · {s.impAnio}% del total</span>
              {:else}<span class="tenue">—</span>{/if}
            </span>
          {/if}
        </div>
      {:else}
        <div class="sub-empty">Sin estaciones activas.</div>
      {/each}
    </div>
    {#if vista !== "mes"}
      <p class="pie leyenda">Ejecutado: <span class="tenue">mantenimiento · inspección ·</span> <strong>total</strong> de registros del año. Intervenciones: parte de todos los registros del año que le tocó a la estación (Muchas desde 12 %, Algunas desde 6 %, Pocas por debajo); solo compara estaciones, no indica fallas.</p>
    {/if}
    <p class="pie">Click en una estación para ver su detalle. Los imprevistos son registros sin cita del cronograma: no suman al avance.</p>
    {/if}
    <div class="tops">
      {#if actividadesError}
        <ErrorCarga que="las actividades más ejecutadas" mensaje="" on:reintentar={cargar} />
      {:else}
        <ActividadesMasEjecutadas filas={actividades} alcance="{anio} · todas las estaciones" on:ver={(e) => verActividad(e.detail)} />
      {/if}
      {#if hayElementos}
        <ElementosIntervenidos filas={elementos} alcance="{anio} · todas las estaciones" on:ver={(e) => verElemento(e.detail)} />
      {/if}
    </div>
  {/if}
  <SubToast />
</div>

<style>
  .tops {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
    gap: 16px;
    margin-top: 16px;
  }
  .ejecutado {
    white-space: nowrap;
  }
  .inactiva {
    margin-left: 6px;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .controles {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .actualizando {
    opacity: 0.55;
    pointer-events: none;
  }

  /* Tarjetas resumen */
  .resumen {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 12px;
    transition: opacity 0.15s;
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
  .t-de {
    font-size: 15px;
    font-weight: 500;
    color: #898781;
  }
  .t-s {
    font-size: 12px;
    color: #52514e;
  }
  .imp-v {
    color: var(--imp-c);
  }

  /* Tabla */
  .tabla {
    overflow-x: auto;
    transition: opacity 0.15s;
  }
  .sub-th,
  .sub-tr {
    min-width: 640px;
    column-gap: 16px;
    align-items: center;
  }
  .der {
    text-align: right;
    justify-self: end;
  }
  .estacion {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .nombre {
    font-weight: 600;
  }
  .tipo {
    font-size: 12px;
    color: #898781;
  }
  .avance {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .num {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .cuenta {
    min-width: 58px;
  }
  .pct {
    min-width: 40px;
    text-align: right;
    font-weight: 600;
  }
  .estado {
    white-space: nowrap;
  }
  /* Barra de avance: verde claro en el año (sensación de progreso, no juicio); en el mes toma el
     color del semáforo y una raya marca cuánto del mes ha pasado. */
  .barra {
    position: relative;
    flex: 1;
    min-width: 80px;
    height: 8px;
    border-radius: 999px;
    background: #ececea;
  }
  .barra > span {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--sub-avance);
  }
  .barra.grande {
    align-self: stretch;
    flex: none;
  }
  .marca {
    position: absolute;
    top: -3px;
    bottom: -3px;
    width: 2px;
    margin-left: -1px;
    background: #0b0b0b;
    opacity: 0.45;
    border-radius: 1px;
  }
  .imp {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 999px;
    font-size: 12px;
    color: var(--imp-c);
    background: var(--imp-bg);
    white-space: nowrap;
  }
  .tenue {
    color: #898781;
  }
  .pie {
    margin: 0;
    font-size: 12px;
    color: #898781;
  }
  /* Tarjeta con acción (botón): se ve igual que las demás, con un borde al pasar el mouse */
  .tarjeta.accion {
    font: inherit;
    color: inherit;
    text-align: left;
    cursor: pointer;
  }
  .tarjeta.accion:hover {
    border-color: rgba(11, 11, 11, 0.25);
  }
</style>

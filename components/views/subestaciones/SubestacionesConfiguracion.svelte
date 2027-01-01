<script>
  /**
   * Configuración de Estaciones de Bombeo, ordenada como el mundo real (rediseño del 11/12): cada pestaña
   * responde una pregunta. Las actividades y los conjuntos viven dentro de su disciplina; la programación
   * y los motivos de retraso, en Calendario.
   */
  import { push } from "svelte-spa-router";
  import { auth } from "../../../stores/auth.js";
  import { substationAdmin } from "../../../stores/substationAdmin.js";
  import { flash } from "../../../stores/subestacionesToast.js";
  import {
    configuracionTab,
    cronogramaAnioInicial,
    subestacionesActiveTab,
  } from "../../../stores/subestacionesFilters.js";
  import Loader from "../../shared/Loader.svelte";
  import SubToast from "./SubToast.svelte";
  import ErrorCarga from "./ErrorCarga.svelte";
  import EstacionesTabla from "./config/EstacionesTabla.svelte";
  import DisciplinasTabla from "./config/DisciplinasTabla.svelte";
  import TiposEquipoTabla from "./config/TiposEquipoTabla.svelte";
  import RepuestosConfig from "./config/RepuestosConfig.svelte";
  import BuscadorConfig from "./config/BuscadorConfig.svelte";
  import MotivosRetrasoTabla from "./config/MotivosRetrasoTabla.svelte";
  import ProgramacionPanel from "./config/ProgramacionPanel.svelte";
  import OrganizacionConfig from "./config/OrganizacionConfig.svelte";
  import EsperaDisciplinas from "./EsperaDisciplinas.svelte";
  import { disciplinas, cargarDisciplinas } from "../../../stores/disciplinas.js";
  import { PESTANAS, pestanaVigente, nombresPorLinea, filasDisciplinas, rutaDisciplina, rutaEstacion, rutaTipoEquipo, rutaPorRevisar } from "../../../utils/configuracion.js";
  import { avisoPorRevisar } from "../../../utils/porRevisar.js";
  import { resumenPorEstacion } from "../../../utils/equipoPagina.js";

  const TABS = PESTANAS;
  // Las pestañas que se unieron (Actividades, Conjuntos, Programación…): quien las tenía abiertas llega a la nueva.
  $: if (!TABS.some((t) => t.id === $configuracionTab)) configuracionTab.set(pestanaVigente($configuracionTab));
  $: pestana = TABS.find((t) => t.id === $configuracionTab) ?? TABS[0];

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";

  let cargando = true;
  let errorCarga = "";
  let estaciones = [];
  let actividades = [];
  let conjuntos = [];
  let equipos = [];
  /** { [estacionId]: líneas }: se piden estación por estación; una que falle cae a «las que tienen equipos». */
  let lineasPorEstacion = {};
  let tipos = [];
  let listasRepuestos = [];
  /** «Hay N cosas escritas a mano por revisar» (vacío si no hay o si falla: no estorba el resto). */
  let aviso = "";
  let anioActual = new Date().getFullYear();
  let citasOrigen = 0;
  let citasDestino = 0;

  $: estacionesInactivas = estaciones.filter((e) => !e.activa).length;
  $: filasDisc = filasDisciplinas($disciplinas, conjuntos, actividades);
  $: resumenEstaciones = resumenPorEstacion(equipos, lineasPorEstacion, estaciones);

  async function cargarLineas(lista) {
    const pares = await Promise.all((lista ?? []).filter((s) => s.activa).map(async (s) => {
      try {
        return [s.id, (await substationAdmin.listarSubsistemas(s.id)) ?? []];
      } catch {
        return null;
      }
    }));
    lineasPorEstacion = Object.fromEntries(pares.filter(Boolean));
  }

  async function cargarCronogramas() {
    // "Año actual" lo decide el servidor (hora de Colombia): se pide con el año del
    // navegador y se corrige si difiere (ej. 31-dic por la noche).
    let actual = await substationAdmin.obtenerCronograma(anioActual);
    if (actual.anioActual !== anioActual) {
      anioActual = actual.anioActual;
      actual = await substationAdmin.obtenerCronograma(anioActual);
    }
    citasOrigen = actual.citas.filter((c) => c.estado === "PUBLICADA").length;
    const siguiente = await substationAdmin.obtenerCronograma(anioActual + 1);
    citasDestino = siguiente.citas.length;
  }

  /** Las listas se piden por disciplina: se juntan las de todas las que registran repuestos. */
  async function cargarListasRepuestos() {
    await cargarDisciplinas();
    const codigos = $disciplinas.filter((d) => d.usaRepuestos).map((d) => d.codigo);
    const listas = await Promise.all(codigos.map((d) => substationAdmin.listarListasRepuestos(d).catch(() => [])));
    return listas.flatMap((l) => l ?? []);
  }

  async function cargar() {
    errorCarga = "";
    try {
      let revisar;
      [estaciones, actividades, conjuntos, equipos, tipos, revisar, listasRepuestos] = await Promise.all([
        substationAdmin.listarEstaciones(),
        substationAdmin.listarActividades(),
        substationAdmin.listarConjuntos(),
        // Solo para el resumen de la lista: si falla, la lista se ve igual sin él.
        substationAdmin.listarEquipos().catch(() => []),
        substationAdmin.listarTiposEquipo().catch(() => []),
        substationAdmin.porRevisar().catch(() => null),
        // Solo para el buscador (referencias de listas): si falla, la búsqueda sigue sin ellas.
        cargarListasRepuestos().catch(() => []),
        cargarCronogramas(),
      ]);
      equipos = equipos ?? [];
      cargarLineas(estaciones);
      listasRepuestos = listasRepuestos ?? [];
      aviso = avisoPorRevisar(revisar);
    } catch (e) {
      // Primera carga: pantalla de error con "Reintentar". Recarga tras guardar: se
      // conservan los datos y se avisa.
      if (cargando) errorCarga = e.message;
      else flash(e.message, { error: true });
    } finally {
      cargando = false;
    }
  }

  function reintentar() {
    cargando = true;
    cargar();
  }

  function irAlCronograma(anio) {
    cronogramaAnioInicial.set(anio);
    subestacionesActiveTab.set("cronograma");
    push("/subestaciones");
  }

  // Carga una sola vez, cuando se sabe que el usuario es ADMIN.
  let iniciado = false;
  $: if (esAdmin && !iniciado) {
    iniciado = true;
    cargar();
  }
</script>

<EsperaDisciplinas recargar>
<div class="sub-mod">
  {#if !esAdmin}
    <div class="sub-card denegado">
      <svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="#898781" stroke-width="1.4" aria-hidden="true">
        <rect x="3" y="7" width="10" height="7" rx="1.5"></rect><path d="M5.5 7V5a2.5 2.5 0 015 0v2"></path>
      </svg>
      <strong>Configuración disponible solo para ADMIN</strong>
      <span class="denegado-sub">Su rol actual permite consultar. Solicite acceso a un administrador.</span>
      <button class="sub-btn" on:click={() => push("/subestaciones")}>Volver a Seguimiento</button>
    </div>
  {:else}
    <div class="sub-head">
      <div class="sub-head-text">
        <h1 class="sub-title">Configuración de Estaciones de Bombeo</h1>
        <p class="sub-subtitle">{pestana.pregunta} Los registros no se eliminan: se desactivan.</p>
      </div>
      <div class="sub-seg" role="tablist" aria-label="Configuración">
        {#each TABS as t (t.id)}
          <button role="tab" aria-selected={$configuracionTab === t.id} class:on={$configuracionTab === t.id}
            on:click={() => configuracionTab.set(t.id)}>{t.label}</button>
        {/each}
      </div>
    </div>

    <div class="barra-sup">
      <BuscadorConfig {estaciones} {equipos} {conjuntos} {tipos} listas={listasRepuestos} />
    </div>

    {#if aviso}
      <div class="aviso-revisar" role="status">
        <span>{aviso}</span>
        <button class="sub-btn" on:click={() => push(rutaPorRevisar())}>Revisar</button>
      </div>
    {/if}

    <OrganizacionConfig />

    {#if cargando}
      <div class="cargando"><Loader /></div>
    {:else if errorCarga}
      <ErrorCarga que="la configuración" mensaje={errorCarga} on:reintentar={reintentar} />
    {:else if $configuracionTab === "est"}
      <EstacionesTabla {estaciones} resumen={resumenEstaciones} disciplinasPorLinea={nombresPorLinea($disciplinas, conjuntos)}
        on:nueva={() => push(rutaEstacion("nuevo"))}
        on:editar={(e) => push(rutaEstacion(e.detail.id))} />
    {:else if $configuracionTab === "disc"}
      <DisciplinasTabla filas={filasDisc} on:abrir={(e) => push(rutaDisciplina(e.detail.codigo))} />
    {:else if $configuracionTab === "tipos"}
      <TiposEquipoTabla {tipos} {conjuntos} on:nuevo={() => push(rutaTipoEquipo("nuevo"))} on:abrir={(e) => push(rutaTipoEquipo(e.detail.id))} />
    {:else if $configuracionTab === "rep"}
      <RepuestosConfig />
    {:else}
      <p class="cal-nota">Las actividades de cada disciplina se crean en <strong>Disciplinas</strong>; las citas del año, en el <strong>Cronograma</strong>.</p>
      <ProgramacionPanel {anioActual} {citasOrigen} {citasDestino} {estacionesInactivas}
        on:copiado={(e) => irAlCronograma(e.detail)}
        on:abrirCronograma={(e) => irAlCronograma(e.detail)} />
      <div class="motivos">
        <MotivosRetrasoTabla />
      </div>
    {/if}

  {/if}
  <SubToast />
</div>
</EsperaDisciplinas>

<style>
  .barra-sup {
    display: flex;
    margin-bottom: 12px;
  }
  .aviso-revisar {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
    padding: 10px 14px;
    border-radius: 10px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
    color: #7a5000;
    font-size: 14px;
    font-weight: 600;
  }
  .denegado {
    padding: 48px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    box-shadow: none;
  }
  .denegado strong {
    font-size: 15px;
  }
  .denegado-sub {
    font-size: 13px;
    color: #52514e;
  }
  .denegado .sub-btn {
    margin-top: 8px;
    padding: 8px 18px;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .cal-nota {
    margin: 0 0 12px;
    font-size: 14px;
    color: #3f3e3b;
  }
  .motivos {
    margin-top: 18px;
  }
</style>

<script>
  import TabPanel from "../shared/TabPanel.svelte";
  import DashboardEstaciones from "./subestaciones/dashboard/DashboardEstaciones.svelte";
  import ResumenActividad from "./subestaciones/resumen/ResumenActividad.svelte";
  import SubestacionesEjecuciones from "./SubestacionesEjecuciones.svelte";
  import CronogramaAnual from "./subestaciones/cronograma/CronogramaAnual.svelte";
  import OrdenesTrabajo from "./subestaciones/ordenes/OrdenesTrabajo.svelte";
  import EsperaDisciplinas from "./subestaciones/EsperaDisciplinas.svelte";
  import { subestacionesActiveTab, pantallaAmpliada } from "../../stores/subestacionesFilters.js";

  import { auth } from "../../stores/auth.js";
  import { substationAdmin } from "../../stores/substationAdmin.js";

  // El administrador ve en la pestaña que un supervisor espera su aprobación; se vuelve a mirar al cambiar de pestaña.
  let porAprobar = 0;
  $: if ($auth?.currentUser?.role === "ADMIN" && $subestacionesActiveTab) contarPorAprobar();
  function contarPorAprobar() {
    Promise.resolve(substationAdmin.solicitudesPendientes?.()).then((s) => (porAprobar = s?.length ?? 0)).catch(() => {});
  }

  $: tabs = [
    { id: "dashboard", label: "Dashboard de Estaciones" },
    { id: "resumenActividad", label: "Resumen por Actividad" },
    { id: "ejecuciones", label: "Ejecuciones y Hallazgos" },
    { id: "ordenes", label: "Órdenes de trabajo" },
    { id: "cronograma", label: porAprobar ? `Cronograma Anual · ${porAprobar} por aprobar` : "Cronograma Anual" },
  ];

  function handleTabChange(event) {
    $subestacionesActiveTab = event.detail;
  }
</script>

<div class="tabbed-wrap">
  <TabPanel {tabs} activeTab={$subestacionesActiveTab} hideBar={$pantallaAmpliada} on:tabChange={handleTabChange}>
    <EsperaDisciplinas>
    {#if $subestacionesActiveTab === "dashboard"}
      <DashboardEstaciones />
    {:else if $subestacionesActiveTab === "resumenActividad"}
      <ResumenActividad />
    {:else if $subestacionesActiveTab === "ejecuciones"}
      <SubestacionesEjecuciones />
    {:else if $subestacionesActiveTab === "ordenes"}
      <OrdenesTrabajo />
    {:else if $subestacionesActiveTab === "cronograma"}
      <CronogramaAnual on:solicitudes={contarPorAprobar} />
    {/if}
    </EsperaDisciplinas>
  </TabPanel>
</div>

<style>
  .tabbed-wrap {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
  }
</style>

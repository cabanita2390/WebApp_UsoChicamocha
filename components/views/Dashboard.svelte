<script>
  import BotonExcel from "../shared/BotonExcel.svelte";
  import { onMount } from 'svelte';
  import { createEventDispatcher } from "svelte";
  import DataGrid from "../shared/DataGrid.svelte";
  import Loader from "../shared/Loader.svelte";
  import { dashboardColumns } from "../../config/table-definitions.js";
  import { data } from "../../stores/data.js";
  import { busquedaDe, busquedaTablas, cambiarBusqueda } from "../../stores/busquedaTablas.js";
  import { addNotification, ui } from "../../stores/ui.js";

  const dispatch = createEventDispatcher();

  $: dashboardInfo = $data.dashboard;
  $: isLoading = $data.isLoadingDashboard;
  $: busqueda = busquedaDe($busquedaTablas, "dashboard");
  // El cargador grande solo mientras no hay nada que mostrar: quitar la tabla haría perder el cuadro donde se está escribiendo.
  $: hayTabla = dashboardInfo?.data?.length > 0 || !!busqueda.buscar;

  function consultar(cambio) {
    cambiarBusqueda("dashboard", cambio);
    data.fetchDashboardData(0, dashboardInfo.pageSize);
  }

  onMount(() => {
    if (!$data.dashboard || !$data.dashboard.data || $data.dashboard.data.length === 0) {
      data.fetchDashboardData(0, 20);
    }
  });

  function handlePageChange(event) {
    const newPage = event.detail;
    data.fetchDashboardData(newPage, dashboardInfo.pageSize);
  }

  function handleSizeChange(event) {
    const newSize = event.detail;
    data.fetchDashboardData(0, newSize);
  }

  function handleCellContextMenu(event) {
    const { row, columnDef } = event.detail;
    if (columnDef.meta?.isStatus || columnDef.meta?.isDateStatus) {
      ui.openWorkOrderModal(row, columnDef);
    }
  }

  async function handleGridAction(event) {
    const { type, data: row } = event.detail;

    if (type === "view_images" && row && row.id) {
      ui.openImageModal();
      ui.setImageModalLoading(true);
      try {
        const urls = await data.fetchInspectionImages(row.id);
        ui.setImageModalUrls(urls);
      } catch (e) {
        console.error("Error fetching images:", e);
        addNotification({ id: Date.now(), text: "Error al cargar imágenes" });
        ui.setImageModalUrls([]);
      } finally {
        ui.setImageModalLoading(false);
      }
    } else {
      // Forward other actions if any
      dispatch("gridaction", event.detail);
    }
  }

</script>

<div class="vehicle-module">
  <div class="vehicle-module-inner">
    {#if isLoading && !hayTabla}
      <div class="vehicle-loader">
        <Loader />
        <p>Cargando inspecciones...</p>
      </div>
    {:else}
      <div class="vehicle-toolbar">
        <button type="button" class="vehicle-btn" on:click={() => data.fetchDashboardData()}>
          Refrescar
        </button>
        <BotonExcel claves="inspecciones-maquinaria" />
      </div>
      <div class="vehicle-table-wrap vehicle-table-wrap--inset">
        <DataGrid
          columns={dashboardColumns}
          data={dashboardInfo.data}
          totalElements={dashboardInfo.totalElements}
          totalPages={dashboardInfo.totalPages}
          currentPage={dashboardInfo.currentPage}
          pageSize={dashboardInfo.pageSize}
          recargando={isLoading}
          mensajeVacio={isLoading ? null : busqueda.buscar ? `Ninguna inspección con «${busqueda.buscar}».` : "No hay inspecciones para mostrar."}
          manualFiltering
          busqueda={busqueda.buscar}
          on:searchChange={(e) => consultar({ buscar: e.detail })}
          manualSorting
          sorting={busqueda.sorting}
          on:sortChange={(e) => consultar({ sorting: e.detail })}
          on:action={handleGridAction}
          on:cellContextMenu={handleCellContextMenu}
          on:pageChange={handlePageChange}
          on:sizeChange={handleSizeChange}
        />
      </div>
    {/if}
  </div>
</div>


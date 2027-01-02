<script>
  import BotonExcel from "../shared/BotonExcel.svelte";
  import { vehicleInspectionReportColumns } from '../../config/table-definitions.js';
  import { data } from '../../stores/data.js';
  import { busquedaDe, busquedaTablas, cambiarBusqueda } from '../../stores/busquedaTablas.js';
  import { ui } from '../../stores/ui.js';
  import DataGrid from '../shared/DataGrid.svelte';
  import Loader from '../shared/Loader.svelte';

  $: inspections = $data.vehicleInspections.data;
  $: totalPages = $data.vehicleInspections.totalPages;
  $: currentPage = $data.vehicleInspections.currentPage;
  $: pageSize = $data.vehicleInspections.pageSize;
  $: totalElements = $data.vehicleInspections.totalElements;
  $: isLoading = $data.isLoadingVehicleInspections;
  $: busqueda = busquedaDe($busquedaTablas, "vehicleInspections");
  // El cargador grande solo mientras no hay nada que mostrar: quitar la tabla haría perder el cuadro donde se está escribiendo.
  $: hayTabla = inspections?.length > 0 || !!busqueda.buscar;
  $: errorMessage = $data.errorVehicleInspections;


  function consultar(cambio) {
    cambiarBusqueda("vehicleInspections", cambio);
    data.fetchVehicleInspections(0, pageSize, { reload: false });
  }

  async function handleRefresh() {
    await data.fetchVehicleInspections(currentPage, pageSize, { reload: true });
  }


  async function handlePageChange(event) {
    await data.fetchVehicleInspections(event.detail, pageSize, { reload: false });
  }

  async function handleSizeChange(event) {
    const newSize = event.detail;
    await data.fetchVehicleInspections(0, newSize, { reload: false });
  }

  function handleCellContextMenu(event) {
    const { row, columnDef } = event.detail;
    if (columnDef.meta?.isStatus || columnDef.meta?.isDateStatus) {
      ui.openVehicleWorkOrderModal(row, columnDef);
    }
  }
</script>

<div class="vehicle-module">
  <div class="vehicle-module-inner">
    <div class="vehicle-toolbar">
      <button type="button" class="vehicle-btn" on:click={handleRefresh}>Refrescar</button>
      <BotonExcel claves="inspecciones-vehiculos" />
    </div>

    {#if isLoading && !hayTabla}
      <div class="vehicle-loader">
        <Loader />
        <p>Cargando inspecciones...</p>
      </div>
    {:else if errorMessage}
      <div class="vehicle-error">
        <p><strong>Error:</strong> {errorMessage}</p>
      </div>
    {:else}
      <div class="vehicle-table-wrap vehicle-table-wrap--inset">
        <DataGrid
          columns={vehicleInspectionReportColumns}
          data={inspections}
          fixedLayout={false}
          {totalPages}
          {currentPage}
          {pageSize}
          {totalElements}
          recargando={isLoading}
          mensajeVacio={isLoading ? null : busqueda.buscar ? `Ninguna inspección con «${busqueda.buscar}».` : "No hay inspecciones para mostrar."}
          manualFiltering
          busqueda={busqueda.buscar}
          on:searchChange={(e) => consultar({ buscar: e.detail })}
          manualSorting
          sorting={busqueda.sorting}
          on:sortChange={(e) => consultar({ sorting: e.detail })}
          on:pageChange={handlePageChange}
          on:sizeChange={handleSizeChange}
          on:cellContextMenu={handleCellContextMenu}
        />
      </div>
    {/if}
  </div>
</div>


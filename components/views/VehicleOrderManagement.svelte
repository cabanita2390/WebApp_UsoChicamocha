<script>
  import BotonExcel from "../shared/BotonExcel.svelte";
  import DataGrid from '../shared/DataGrid.svelte';
  import Loader from '../shared/Loader.svelte';
  import ExecuteOrderModal from '../shared/ExecuteOrderModal.svelte';
  import { vehicleWorkOrderColumns } from '../../config/table-definitions.js';
  import { data } from '../../stores/data.js';
  import { addNotification } from '../../stores/ui.js';

  export let overrideData = null;
  export let soloMotos = false;

  $: workOrderInfo = overrideData ?? (soloMotos ? $data.motoWorkOrders : $data.vehicleWorkOrders);
  $: isLoading = $data.isLoading;

  let selectedWorkOrder = null;
  let isExecuting = false;

  function handlePageChange(event) {
    data.fetchVehicleWorkOrders(event.detail, workOrderInfo.pageSize, soloMotos);
  }

  function handleSizeChange(event) {
    data.fetchVehicleWorkOrders(0, event.detail, soloMotos);
  }

  function handleAction(event) {
    const { type, data: rowData } = event.detail;
    if (type === 'execute') {
      selectedWorkOrder = rowData;
    }
  }

  async function handleExecute(event) {
    try {
      await data.executeVehicleWorkOrder(event.detail, soloMotos);
      const orderNumber = selectedWorkOrder?.order?.consecutive || '?????';
      addNotification({ id: Date.now(), text: `Orden ${orderNumber} ejecutada con éxito.` });
      selectedWorkOrder = null;
    } catch (e) {
      addNotification({ id: Date.now(), text: 'Error al ejecutar orden: ' + (e.message || 'Desconocido') });
    } finally {
      isExecuting = false;
    }
  }

  function handleCancelExecute() {
    selectedWorkOrder = null;
  }

</script>

<div class="sub-mod">
  <div class="sub-head">
    <div class="sub-head-text">
      <h1 class="sub-title">Órdenes de {soloMotos ? "motos" : "vehículos"}</h1>
      <p class="sub-subtitle">Se crean desde Pendientes. Al terminar el trabajo, «Ejecutar» guarda el tiempo, la mano de obra y los repuestos.</p>
    </div>
    {#if !isLoading}
      <button type="button" class="sub-btn" on:click={() => data.fetchVehicleWorkOrders(0, 20, soloMotos)}>Refrescar</button>
      <BotonExcel claves={soloMotos ? "ordenes-motos" : "ordenes-vehiculos"} clase="sub-btn boton-excel">
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Descargar Excel
      </BotonExcel>
    {/if}
  </div>
  {#if isLoading}
    <div class="centro"><Loader /></div>
  {:else}
    <div class="sub-card tarjeta">
      <DataGrid mensajeVacio="No hay órdenes de trabajo para mostrar."
        columns={vehicleWorkOrderColumns}
        data={workOrderInfo.data}
        totalElements={workOrderInfo.totalElements}
        totalPages={workOrderInfo.totalPages}
        currentPage={workOrderInfo.currentPage}
        pageSize={workOrderInfo.pageSize}
        fixedLayout={false}
        variant="modern"
        on:pageChange={handlePageChange}
        on:sizeChange={handleSizeChange}
        on:action={handleAction}
      />
    </div>
  {/if}
</div>

{#if selectedWorkOrder}
  <ExecuteOrderModal
    workOrder={selectedWorkOrder}
    bind:isSubmitting={isExecuting}
    on:execute={handleExecute}
    on:cancel={handleCancelExecute}
  />
{/if}

<style>
  .centro { display: flex; justify-content: center; padding: 48px; }
  .tarjeta { padding: 18px 20px; min-width: 0; }
</style>

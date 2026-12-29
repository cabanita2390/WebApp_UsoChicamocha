<script>
  import BotonExcel from "../shared/BotonExcel.svelte";
  import DataGrid from '../shared/DataGrid.svelte';
  import Loader from '../shared/Loader.svelte';
  import ExecuteOrderModal from '../shared/ExecuteOrderModal.svelte';
  import { workOrderColumns } from '../../config/table-definitions.js';
  import { data } from '../../stores/data.js';
  import { addNotification } from '../../stores/ui.js';

  $: workOrderInfo = $data.workOrders;
  $: isLoading = $data.isLoadingWorkOrders;

  let showExecuteModal = false;
  let orderToExecute = null;
  let isExecuting = false;


  function handlePageChange(event) {
    data.fetchWorkOrders(event.detail, workOrderInfo.pageSize);
  }

  function handleSizeChange(event) {
    data.fetchWorkOrders(0, event.detail);
  }

  function handleAction(event) {
    const { type, data: orderData } = event.detail;
    if (type === 'execute') {
      orderToExecute = orderData;
      showExecuteModal = true;
    }
  }

  async function handleExecuteOrder(event) {
    try {
      await data.executeWorkOrder(event.detail);
      const orderNumber = orderToExecute.order.consecutive || '?????';
      addNotification({ id: Date.now(), text: `Orden ${orderNumber} ejecutada con éxito.` });
      showExecuteModal = false;
    } catch (e) {
      addNotification({ id: Date.now(), text: `Error al ejecutar la orden: ${e.message}` });
    } finally {
      isExecuting = false;
    }
  }
</script>

<div class="sub-mod">
  <div class="sub-head">
    <div class="sub-head-text">
      <h1 class="sub-title">Órdenes de maquinaria</h1>
      <p class="sub-subtitle">Se crean desde Pendientes. Al terminar el trabajo, «Ejecutar» guarda el tiempo, la mano de obra y los repuestos.</p>
    </div>
    {#if !isLoading}
      <button type="button" class="sub-btn" on:click={() => data.fetchWorkOrders()}>Refrescar</button>
      <BotonExcel claves="ordenes-maquinaria" clase="sub-btn boton-excel">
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
        columns={workOrderColumns}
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

{#if showExecuteModal}
  <ExecuteOrderModal
    workOrder={orderToExecute}
    bind:isSubmitting={isExecuting}
    on:cancel={() => showExecuteModal = false}
    on:execute={handleExecuteOrder}
  />
{/if}

<style>
  .centro { display: flex; justify-content: center; padding: 48px; }
  .tarjeta { padding: 18px 20px; min-width: 0; }
</style>

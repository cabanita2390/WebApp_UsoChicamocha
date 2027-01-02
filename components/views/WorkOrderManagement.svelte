<script>
  import ListaOrdenesFlota from './ListaOrdenesFlota.svelte';
  import ExecuteOrderModal from '../shared/ExecuteOrderModal.svelte';
  import { workOrderColumns } from '../../config/table-definitions.js';
  import { data } from '../../stores/data.js';
  import { addNotification } from '../../stores/ui.js';

  $: workOrderInfo = $data.workOrders;
  $: isLoading = $data.isLoadingWorkOrders;

  let showExecuteModal = false;
  let orderToExecute = null;
  let isExecuting = false;
  let errorEjecutar = '';


  function pedir({ detail: { pagina, tam, silencioso } }) {
    if (pagina == null) data.fetchWorkOrders();
    else if (silencioso) data.fetchWorkOrders(pagina, tam, true);
    else data.fetchWorkOrders(pagina, tam);
  }

  function handleAction(event) {
    const { type, data: orderData } = event.detail;
    if (type === 'execute') {
      orderToExecute = orderData;
      errorEjecutar = '';
      showExecuteModal = true;
    }
  }

  async function handleExecuteOrder(event) {
    errorEjecutar = '';
    try {
      await data.executeWorkOrder(event.detail);
      const orderNumber = orderToExecute.order.consecutive || '?????';
      addNotification({ id: Date.now(), text: `Orden ${orderNumber} ejecutada con éxito.` });
      showExecuteModal = false;
    } catch (e) {
      errorEjecutar = `No se pudo ejecutar la orden: ${e.message}`;
    } finally {
      isExecuting = false;
    }
  }
</script>

<ListaOrdenesFlota titulo="Órdenes de maquinaria" clave="workOrders" modulo="MAQUINARIA" excel="ordenes-maquinaria"
  columns={workOrderColumns} info={workOrderInfo} cargando={isLoading} on:pedir={pedir} on:action={handleAction} />

{#if showExecuteModal}
  <ExecuteOrderModal
    workOrder={orderToExecute}
    bind:isSubmitting={isExecuting}
    error={errorEjecutar}
    on:cancel={() => showExecuteModal = false}
    on:execute={handleExecuteOrder}
  />
{/if}

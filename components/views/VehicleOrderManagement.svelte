<script>
  import ListaOrdenesFlota from './ListaOrdenesFlota.svelte';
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
  let errorEjecutar = '';

  function pedir({ detail: { pagina = 0, tam = 20, silencioso } }) {
    if (silencioso) data.fetchVehicleWorkOrders(pagina, tam, soloMotos, true);
    else data.fetchVehicleWorkOrders(pagina, tam, soloMotos);
  }

  function handleAction(event) {
    const { type, data: rowData } = event.detail;
    if (type === 'execute') {
      errorEjecutar = '';
      selectedWorkOrder = rowData;
    }
  }

  async function handleExecute(event) {
    errorEjecutar = '';
    try {
      await data.executeVehicleWorkOrder(event.detail, soloMotos);
      const orderNumber = selectedWorkOrder?.order?.consecutive || '?????';
      addNotification({ id: Date.now(), text: `Orden ${orderNumber} ejecutada con éxito.` });
      selectedWorkOrder = null;
    } catch (e) {
      errorEjecutar = `No se pudo ejecutar la orden: ${e.message || 'error desconocido'}`;
    } finally {
      isExecuting = false;
    }
  }

  function handleCancelExecute() {
    selectedWorkOrder = null;
  }

</script>

<ListaOrdenesFlota titulo={soloMotos ? "Órdenes de motos" : "Órdenes de vehículos"} clave={soloMotos ? "motoWorkOrders" : "vehicleWorkOrders"}
  modulo={soloMotos ? "MOTO" : "VEHICULO"} excel={soloMotos ? "ordenes-motos" : "ordenes-vehiculos"}
  columns={vehicleWorkOrderColumns} info={workOrderInfo} cargando={isLoading} on:pedir={pedir} on:action={handleAction} />

{#if selectedWorkOrder}
  <ExecuteOrderModal
    workOrder={selectedWorkOrder}
    bind:isSubmitting={isExecuting}
    error={errorEjecutar}
    on:execute={handleExecute}
    on:cancel={handleCancelExecute}
  />
{/if}

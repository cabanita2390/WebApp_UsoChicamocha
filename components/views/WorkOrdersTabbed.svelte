<script>
  import { onDestroy } from 'svelte';
  import { alCambiarPendientes } from '../../stores/flotaEventos.js';
  import { data } from '../../stores/data.js';
  import { ordenDetalleId } from '../../stores/subestacionesFilters.js';
  import TabPanel from '../shared/TabPanel.svelte';
  import WorkOrderManagement from './WorkOrderManagement.svelte';
  import VehicleOrderManagement from './VehicleOrderManagement.svelte';
  import PendientesOrden from './PendientesOrden.svelte';
  import OrdenesTrabajo from './subestaciones/ordenes/OrdenesTrabajo.svelte';

  let porCrear = 0;
  $: tabs = [
    { id: 'pendientes', label: porCrear ? `Pendientes (${porCrear})` : 'Pendientes' },
    { id: 'maquinaria', label: 'Maquinaria' },
    { id: 'vehiculos',  label: 'Vehículos'  },
    { id: 'motos',      label: 'Motos'       },
    { id: 'estaciones', label: 'Estaciones'  },
  ];
  let activeTab = 'pendientes';
  // Se llegó desde un hallazgo («Ver orden» o al crearla): abre esa orden en Estaciones.
  $: if ($ordenDetalleId) activeTab = 'estaciones';

  // En otra pestaña, el número de «Pendientes» también se pone al día (en la suya lo hace la propia lista).
  onDestroy(alCambiarPendientes(async () => {
    if (activeTab === 'pendientes') return;
    try {
      porCrear = (await data.fetchPendientesOrden()).length;
    } catch { /* queda el número que había */ }
  }));

  function handleTabChange(event) {
    activeTab = event.detail;
    // Siempre se piden: las órdenes recién creadas desde Pendientes tienen que aparecer.
    if (activeTab === 'maquinaria') data.fetchWorkOrders();
    if (activeTab === 'vehiculos') data.fetchVehicleWorkOrders(0, 20, false);
    if (activeTab === 'motos') data.fetchVehicleWorkOrders(0, 20, true);
  }
</script>

<div class="tabbed-wrap">
  <TabPanel {tabs} {activeTab} on:tabChange={handleTabChange}>
    {#if activeTab === 'pendientes'}
      <PendientesOrden on:total={(e) => (porCrear = e.detail)} />
    {:else if activeTab === 'maquinaria'}
      <WorkOrderManagement />
    {:else if activeTab === 'vehiculos'}
      <VehicleOrderManagement soloMotos={false} />
    {:else if activeTab === 'motos'}
      <VehicleOrderManagement soloMotos={true} />
    {:else if activeTab === 'estaciones'}
      <OrdenesTrabajo />
    {/if}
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

<script>
  import { claseEstado } from '../../utils/claseEstado.js';
  import { createEventDispatcher } from 'svelte';

  // --- PROPS ---
  export let rowData = null;
  export let columnDef = null;
  export let currentUser = '';
  /**
   * 'machine' (default — comportamiento original de WorkOrderModal, para órdenes
   * desde inspecciones de maquinaria) | 'vehicle' (comportamiento original de
   * VehicleWorkOrderModal, para órdenes desde inspecciones de vehículo/moto).
   */
  export let assetType = 'machine';

  /** Aviso del servidor: esa área ya tiene una orden sin ejecutar. Con él, se puede «Crear de todas formas». */
  export let avisoDuplicada = '';

  const dispatch = createEventDispatcher();

  // --- LÓGICA DE FECHA PARA EL EXTINTOR (solo aplica a máquinas) ---
  function getExtintorStatus(dateString) {
    if (!dateString || typeof dateString !== "string") return "N/A";
    // "2026-12" vence al final de su mes (leído como fecha sería el día 1); con día, ese día.
    const [anio, mes, dia] = dateString.slice(0, 10).split("-").map(Number);
    const expirationDate = dia ? new Date(anio, mes - 1, dia, 12) : new Date(anio, mes, 0, 12);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const twoMonthsFromNow = new Date();
    twoMonthsFromNow.setMonth(twoMonthsFromNow.getMonth() + 2);

    if (expirationDate < today) return "Malo";
    if (expirationDate <= twoMonthsFromNow) return "Regular";
    return "Óptimo";
  }

  // --- DERIVED STATE ---
  let cleanColumnHeader = '';
  $: if (columnDef && columnDef.header) {
    cleanColumnHeader = String(columnDef.header).replace(/<br>/g, ' ');
  } else {
    cleanColumnHeader = 'N/A';
  }

  /** Etiqueta del activo: nombre de máquina o placa/marca/tipo de vehículo, según assetType. */
  let assetLabel = '';
  $: if (assetType === 'vehicle') {
    assetLabel = rowData
      ? [rowData.placa, rowData.marca, rowData.tipoVehiculo].filter(Boolean).join(' — ')
      : 'No especificado';
  } else if (rowData && rowData.machine) {
    assetLabel = `${rowData.machine.name || ''} ${rowData.machine.brand || ''} ${rowData.machine.numInterIdentification || ''}`.trim();
  } else {
    assetLabel = 'No especificada';
  }

  $: assetLabelPrefix = assetType === 'vehicle' ? 'Vehículo' : 'Máquina';
  $: modalTitle = assetType === 'vehicle' ? 'Crear Orden de Trabajo — Vehículo' : 'Crear Orden de Trabajo';
  $: detallesPlaceholder = assetType === 'vehicle'
    ? 'Describa en detalle el trabajo a realizar...'
    : 'Describa en detalle el trabajo a realizar, los procedimientos y las precauciones necesarias...';

  let currentStatus;
  $: {
    if (!rowData || !columnDef) {
      currentStatus = 'Desconocido';
    } else if (assetType === 'vehicle') {
      if (columnDef.accessorKey) {
        currentStatus = rowData[columnDef.accessorKey] ?? 'Desconocido';
      } else if (typeof columnDef.accessorFn === 'function') {
        try { currentStatus = columnDef.accessorFn(rowData) ?? 'Desconocido'; }
        catch { currentStatus = 'Desconocido'; }
      } else {
        currentStatus = 'Desconocido';
      }
    } else {
      const accessorKey = columnDef.accessorKey;
      if (accessorKey === 'expirationDateFireExtinguisher') {
          currentStatus = getExtintorStatus(rowData.expirationDateFireExtinguisher);
      } else {
          currentStatus = rowData[accessorKey] ?? 'Desconocido';
      }
    }
  }

  // --- LOCAL STATE ---
  let workOrderForm = {
    asignadoA: '',
    detalles: '',
    orderType: '',
    maintenanceType: '',
    maintenanceCategory: '',
  };
  let showConfirmation = false;

  // --- FUNCTIONS ---
  let faltaAsignado = false;
  function handleSubmit(event) {
    event.preventDefault();
    faltaAsignado = !workOrderForm.asignadoA.trim();
    showConfirmation = !faltaAsignado;
  }

  /** La orden guarda sus datos unidos con «|»: si alguien lo escribe, se correrían de campo. */
  const sinBarra = (texto) => texto.replace(/\|/g, '/').trim();

  function confirmCreate(duplicada = false) {
    const confirmar = duplicada === true ? { confirmarDuplicada: true } : {};
    if (assetType === 'vehicle') {
      const description = [
        'Inspección',
        cleanColumnHeader,
        currentStatus,
        sinBarra(workOrderForm.detalles),
        sinBarra(workOrderForm.asignadoA),
      ].join('|');

      dispatch('createVehicleOrder', {
        vehicleInspectionId: rowData.idInspeccion,
        description,
        orderType: workOrderForm.orderType || null,
        maintenanceType: workOrderForm.maintenanceType || null,
        maintenanceCategory: workOrderForm.maintenanceCategory || null,
        ...confirmar,
      });
    } else {
      const inspectionType = rowData.isUnexpected ? 'Imprevisto' : 'Inspección';
      const description = [
        inspectionType,
        cleanColumnHeader,
        currentStatus,
        sinBarra(workOrderForm.detalles),
        sinBarra(workOrderForm.asignadoA)
      ].join('|');

      dispatch('createWorkOrder', {
        inspectionId: rowData.id,
        description: description,
        orderType: workOrderForm.orderType || null,
        maintenanceType: workOrderForm.maintenanceType || null,
        maintenanceCategory: workOrderForm.maintenanceCategory || null,
        ...confirmar,
      });
    }

    showConfirmation = false;
  }

  function crearDeTodasFormas() {
    faltaAsignado = !workOrderForm.asignadoA.trim();
    if (!faltaAsignado) confirmCreate(true);
  }

  function cancelCreate() {
    showConfirmation = false;
  }

  function onCancel() {
      dispatch('cancel');
  }

  // Escape cierra el diálogo de confirmación si está abierto, si no, cancela
  // todo el formulario — mismo orden de prioridad que "click fuera".
  function handleKeydown(event) {
    if (event.key !== 'Escape') return;
    if (showConfirmation) cancelCreate();
    else onCancel();
  }
</script>

<svelte:window on:keydown={handleKeydown} />

<div class="modal-overlay ventana-orden">
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div class="modal-content" on:click|stopPropagation>
    <div class="modal-header">
      <h2>{modalTitle}</h2>
      <button class="close-btn" aria-label="Cerrar" on:click={onCancel}>×</button>
    </div>
    
    <div class="modal-body">
      <div class="info-panel">
        <div class="info-panel-header">Panel Informativo</div>
        <div class="info-panel-body">
          <p><strong>{assetLabelPrefix}:</strong> {assetLabel}</p>
          <p><strong>Área afectada:</strong> {cleanColumnHeader}</p>
          <p><strong>Estado del área afectada:</strong> <span class="status-badge {claseEstado(currentStatus, columnDef)}">{currentStatus}</span></p>
          <p><strong>Asignado por:</strong> {currentUser}</p>
        </div>
      </div>
      
      <form class="work-order-form" on:submit={handleSubmit}>
        <div class="form-row">
          <div class="form-group">
            <label for="maintenanceType">Especialidad Técnica (opcional):</label>
            <select bind:value={workOrderForm.maintenanceType} id="maintenanceType">
              <option value="">— Sin especificar —</option>
              <option value="MECANICO">Mecánico</option>
              <option value="ELECTRICO">Eléctrico</option>
              <option value="ESTRUCTURAL">Estructural</option>
            </select>
          </div>
          <div class="form-group">
            <label for="maintenanceCategory">Tipo de Mantenimiento (opcional):</label>
            <select bind:value={workOrderForm.maintenanceCategory} id="maintenanceCategory">
              <option value="">— Sin especificar —</option>
              <option value="PREVENTIVO">Preventivo</option>
              <option value="CORRECTIVO">Correctivo</option>
            </select>
          </div>
        </div>

        <div class="form-group full-width">
          <label for="detalles">Detalles de la Orden de Trabajo:</label>
          <textarea bind:value={workOrderForm.detalles} id="detalles" rows="6" maxlength="2000"
                    placeholder={detallesPlaceholder}></textarea>
        </div>
        
        <div class="form-row">
          <div class="form-group">
            <label for="asignadoA">Asignar Tarea A:</label>
            <input type="text" bind:value={workOrderForm.asignadoA} id="asignadoA" placeholder="Nombre del técnico o equipo" maxlength="150" required
                   aria-invalid={faltaAsignado} on:input={() => (faltaAsignado = false)} />
            {#if faltaAsignado}<span class="falta" role="alert">Escribe a quién se le asigna.</span>{/if}
          </div>
        </div>
      </form>
    </div>
    
    {#if avisoDuplicada}
      <div class="duplicada" role="alert">
        <span>{avisoDuplicada}</span>
        <button type="button" class="btn-cancel" on:click={crearDeTodasFormas}>Crear de todas formas</button>
      </div>
    {/if}
    <div class="modal-footer">
      <button class="btn-cancel" on:click={onCancel}>Cancelar</button>
      <button class="btn-create" on:click={handleSubmit}>Crear Orden de Trabajo</button>
    </div>
  </div>
</div>

{#if showConfirmation}
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div class="confirmation-overlay ventana-orden" role="presentation" on:click={cancelCreate}>
    <!-- svelte-ignore a11y-no-static-element-interactions -->
    <!-- svelte-ignore a11y-click-events-have-key-events -->
    <div class="confirmation-modal" on:click|stopPropagation>
      <h3>Confirmar Creación</h3>
      <p>¿Está seguro que desea crear esta orden de trabajo?</p>
      <div class="confirmation-details">
        <p><strong>{assetLabelPrefix}:</strong> {assetLabel}</p>
        <p><strong>Componente:</strong> {cleanColumnHeader}</p>
        <p><strong>Estado:</strong> <span class="status-badge {claseEstado(currentStatus, columnDef)}">{currentStatus}</span></p>
        <p><strong>Asignado a:</strong> {workOrderForm.asignadoA}</p>
      </div>
      <div class="confirmation-buttons">
        <button class="btn-cancel" on:click={cancelCreate}>Cancelar</button>
        <button class="btn-confirm" on:click={() => confirmCreate()}>Aceptar</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .duplicada { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 22px 14px; padding: 10px 14px; border-radius: 10px; background: #fff7e6; color: #7a4b00; }
  .duplicada button { flex-shrink: 0; }
  .falta { font-size: 12px; color: #b42318; }
</style>

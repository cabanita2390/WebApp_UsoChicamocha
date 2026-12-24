<script>
  import { createEventDispatcher } from "svelte";
  import { parseWorkOrderDescription } from "../../config/table-definitions.js";

  export let workOrder = null;
  /** Se enlaza (bind): la ventana lo prende al enviar y la página lo apaga al terminar, para poder reintentar si falló. */
  export let isSubmitting = false;

  const dispatch = createEventDispatcher();

  let hoursSpent;
  let minutesSpent;
  let description = "";

  let labor = {
    price:"",
    sameMecanic: true,
    contractor: "",
    observations: "",
  };

  /** Solo al abrir otra orden: si se sincroniza desde `workOrder` en cada re-render, se borra lo que escribe el usuario. */
  let previousWorkOrderId = undefined;

  $: {
    const oid = workOrder?.order?.id;
    if (oid != null && oid !== previousWorkOrderId) {
      previousWorkOrderId = oid;
      labor = {
        price: workOrder.labor?.price?.toString() || "",
        sameMecanic: workOrder.labor?.sameMecanic ?? true,
        contractor: workOrder.labor?.contractor || "",
        observations: workOrder.labor?.observations || "",
      };
      hoursSpent
      minutesSpent
      description = "";
      spareParts = [{ id: 1, ref: "", name: "", quantity: 1, price: "", supplier: "" }];
      nextSparePartId = 2;
      isSubmitting = false;
    }
    if (workOrder == null) {
      previousWorkOrderId = undefined;
    }
  }

  let spareParts = [{ id: 1, ref: "", name: "", quantity: 1, price: "", supplier: "" }];
  let nextSparePartId = 2;

  // Campos vacíos equivalen a 0 (el placeholder "0" así lo sugiere al usuario).
  $: effectiveHours = hoursSpent === "" || hoursSpent == null ? 0 : Number(hoursSpent);
  $: effectiveMinutes = minutesSpent === "" || minutesSpent == null ? 0 : Number(minutesSpent);

  // Un repuesto sin diligenciar (fila por defecto) es válido: los repuestos son opcionales.
  // Si el usuario empieza a llenar una fila, esa fila sí debe quedar completa.
  function isSparePartBlank(p) {
    return (
      p.ref.trim() === "" &&
      p.name.trim() === "" &&
      p.supplier.trim() === "" &&
      (p.price === "" || p.price === null)
    );
  }

  function isSparePartValid(p) {
    return (
      isSparePartBlank(p) ||
      (p.ref.trim() !== "" &&
        p.name.trim() !== "" &&
        p.supplier.trim() !== "" &&
        p.quantity !== "" &&
        Number(p.quantity) > 0 &&
        p.price !== "" &&
        Number(p.price) >= 0)
    );
  }

  $: isFormValid =
    effectiveHours >= 0 &&
    effectiveMinutes >= 0 && effectiveMinutes < 60 &&
    (effectiveHours > 0 || effectiveMinutes > 0) &&
    description.trim() !== "" &&
    (labor.sameMecanic || labor.contractor.trim() !== "") &&
    (labor.price === "" || labor.price === null || Number(labor.price) >= 0) &&
    spareParts.every(isSparePartValid);

  function addSparePart() {
    spareParts = [
      ...spareParts,
      { id: nextSparePartId++, ref: "", name: "", quantity: 1, price: "", supplier: "" },
    ];
  }

  function removeSparePart(id) {
    spareParts = spareParts.filter((part) => part.id !== id);
    if (spareParts.length === 0) {
      addSparePart(); // Siempre debe haber al menos una tarjeta
    }
  }

  function handleSubmit() {
    if (isSubmitting) return;
    if (!isFormValid) return; // Evita envío si es inválido

    isSubmitting = true;

    const usedSpareParts = spareParts.filter((p) => !isSparePartBlank(p));

    const sparePartPayload = {
      ref: usedSpareParts.map((p) => p.ref).join(" - "),
      name: usedSpareParts.map((p) => p.name).join(" - "),
      quantity: usedSpareParts.map((p) => p.quantity).join(" - "),
      price: usedSpareParts.reduce((sum, p) => sum + (Number(p.price) || 0), 0),
      supplier: usedSpareParts.map((p) => p.supplier).join(" - "),
    };

    const laborPayload = {
      ...labor,
      price:
        labor.price === "" || labor.price === null ? 0 : Number(labor.price),
    };

    const finalPayload = {
      orderId: workOrder.order.id,
      hoursSpent: effectiveHours,
      minutesSpent: effectiveMinutes,
      description,
      labor: laborPayload,
      sparePart: sparePartPayload,
    };

    dispatch("execute", finalPayload);
  }

  function onCancel() {
    dispatch("cancel");
  }

  function handleKeydown(event) {
    if (event.key === "Escape") onCancel();
  }

  $: orderParsed = workOrder
    ? parseWorkOrderDescription(workOrder.order?.description)
    : {
        origen: "",
        sector: "",
        condicion: "",
        detalle: "",
        tareaAsignada: "",
        structured: false,
      };
  $: tipo = orderParsed.origen;
  $: sector = orderParsed.sector;
  $: estado = orderParsed.condicion;
  $: descripcionOrden = orderParsed.detalle;
  $: asignadoA = orderParsed.tareaAsignada;
</script>

<svelte:window on:keydown={handleKeydown} />

<div class="modal-overlay">
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div class="modal-content" on:click|stopPropagation>
    <div class="modal-header">
      <h2>Ejecutar Orden de Trabajo</h2>
      <button class="close-btn" on:click={onCancel}>×</button>
    </div>

    <div class="modal-body">
      <!-- Panel de Información de la Orden Original -->
      <div class="info-panel">
        <div class="info-panel-header">Detalles de la Orden Original</div>
        <div class="info-panel-body">
          {#if workOrder.machine}
            <p><strong>Máquina:</strong> {workOrder.machine.name} - {workOrder.machine.model}</p>
          {:else if workOrder.vehicle}
            <p><strong>Vehículo:</strong> {workOrder.vehicle.placa} — {workOrder.vehicle.marca ?? ''}</p>
          {/if}
          {#if orderParsed.structured}
            <p><strong>Tipo:</strong> {tipo}</p>
            <p><strong>Sector:</strong> {sector}</p>
            <p>
              <strong>Estado:</strong>
              <span style="font-weight:bold">{estado}</span>
            </p>
            <p><strong>Descripción orden:</strong> {descripcionOrden}</p>
            <p><strong>Asignado a:</strong> {asignadoA}</p>
          {:else}
            {#if sector && sector !== "N/A"}
              <p><strong>Asunto:</strong> {tipo}</p>
              <p><strong>Contexto:</strong> {sector}</p>
              {#if estado && estado !== "N/A"}
                <p>
                  <strong>Estado / condición:</strong>
                  <span style="font-weight:bold">{estado}</span>
                </p>
              {/if}
              {#if asignadoA && asignadoA !== "N/A"}
                <p><strong>Notas:</strong> {asignadoA}</p>
              {/if}
            {:else if tipo && tipo !== "N/A"}
              <p><strong>Resumen:</strong> {tipo}</p>
            {/if}
            <p><strong>Descripción completa:</strong> {descripcionOrden || "—"}</p>
          {/if}
        </div>
      </div>

      <form on:submit|preventDefault={handleSubmit}>
        <div class="form-section">
          <div class="form-grid">
            <label>Horas empleadas:
              <input
                placeholder="0" 
                type="number"
                min="0"
                step="1"
                bind:value={hoursSpent}
                required
              />
            </label>
            <label>Minutos empleados:
              <input
                placeholder="0"
                type="number"
                min="0"
                max="59"
                step="1"
                bind:value={minutesSpent}
                required
              />
            </label>
          </div>
          <p style="font-size: 0.9em; color: #666;">Ingresa las horas y minutos que tardó la ejecución (ej: 2 horas, 30 minutos)</p>

          <label for="wo-description">Descripción / Detalles del Trabajo Realizado:</label>
          <textarea id="wo-description" bind:value={description} rows="4" required></textarea>
        </div>

        <fieldset class="form-section">
          <legend>Mano de Obra</legend>
          <div class="form-grid">
            <label
              >Contratista: <input
                type="text"
                bind:value={labor.contractor}
                disabled={labor.sameMecanic}
              /></label
            >
            <label
              >Precio: <input
                placeholder="0"
                type="number"
                min="0"
                bind:value={labor.price}
              /></label
            >
          </div>
          <label class="checkbox-label">
            <input
              type="checkbox"
              bind:checked={labor.sameMecanic}
              on:change={() => {
                if (labor.sameMecanic) labor.contractor = "";
              }}
            />
            El arreglo fue realizado por el mismo operario que reportó
          </label>
          <label for="wo-labor-observations">Observaciones de Mano de Obra:</label>
          <textarea id="wo-labor-observations" bind:value={labor.observations} rows="2"></textarea>
        </fieldset>

        <fieldset class="form-section">
          <legend>Partes y Repuestos (opcional)</legend>
          {#each spareParts as part (part.id)}
            <div class="spare-part-card">
              <div class="card-header">
                <span>Repuesto</span>
                {#if spareParts.length > 1}
                  <button
                    type="button"
                    class="btn-remove"
                    on:click={() => removeSparePart(part.id)}>&times;</button
                  >
                {/if}
              </div>
              <div class="form-grid">
                <label
                  >Referencia: <input
                    type="text"
                    bind:value={part.ref}
                  /></label
                >
                <label
                  >Nombre: <input
                    type="text"
                    bind:value={part.name}
                  /></label
                >
                <label
                  >Proveedor: <input
                    type="text"
                    bind:value={part.supplier}
                    placeholder="Ej: Distribuidora XYZ"
                  /></label
                >
                <label
                  >Cantidad: <input
                    type="number"
                    min="1"
                    bind:value={part.quantity}
                  /></label
                >
                <label
                  >Precio total: <input
                    placeholder="0"
                    type="number"
                    min="0"
                    bind:value={part.price}
                  /></label
                >
              </div>
            </div>
          {/each}
          <button type="button" class="btn-add" on:click={addSparePart}
            >+ Agregar Repuesto</button
          >
        </fieldset>
      </form>
    </div>

    <div class="modal-footer">
      <button class="btn-cancel" on:click={onCancel}>Cancelar</button>
      <button
        class="btn-create"
        on:click={handleSubmit}
        disabled={!isFormValid || isSubmitting}
      >
        {isSubmitting ? "Procesando..." : "Ejecutar y Completar Orden"}
      </button>
    </div>
  </div>
</div>

<style>
  .modal-overlay {
    /* Estilos del modal base */
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.6);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 2000;
  }
  .modal-content {
    background: #e0e0e0;
    border: 2px outset #ffffff;
    box-shadow: 4px 4px 10px rgba(0,0,0,0.3);
    width: 90%;
    max-width: 800px;
    max-height: 90vh;
    display: flex;
    flex-direction: column;
  }
  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 12px;
    background: #c0c0c0;
    border-bottom: 1px solid #808080;
  }
  .modal-header h2 {
    margin: 0;
    font-size: 12px;
  }
  .close-btn {
    background: none;
    border: 1px outset #c0c0c0;
    font-size: 14px;
    cursor: pointer;
  }
  .modal-body {
    padding: 16px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
    font-family: "MS Sans Serif", "Tahoma", sans-serif;
    font-size: 11px;
  }
  .info-panel {
    border: 1px inset #c0c0c0;
  }
  .info-panel-header {
    padding: 6px 10px;
    font-weight: bold;
    font-size: 11px;
    background: #d4d0c8;
    border-bottom: 1px solid #808080;
  }
  .info-panel-body {
    padding: 10px;
    background: #f8f8f8;
  }
  .info-panel p {
    margin: 0 0 4px;
  }
  .form-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .form-section legend {
    font-weight: bold;
    margin-bottom: 8px;
  }
  .form-section fieldset {
    border: 1px inset #c0c0c0;
    padding: 12px;
  }
  .form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  input,
  textarea,
  select {
    padding: 4px 6px;
    border: 1px inset #c0c0c0;
    background-color: #ffffff;
    font-family: inherit;
    font-size: 11px;
  }
  .checkbox-label {
    flex-direction: row;
    align-items: center;
  }
  .spare-part-card {
    border: 1px solid #a0a0a0;
    padding: 10px;
    margin-bottom: 10px;
    background: #f0f0f0;
  }
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 8px;
    font-weight: bold;
  }
  .btn-remove,
  .btn-add {
    padding: 2px 8px;
    border: 1px outset #c0c0c0;
    cursor: pointer;
    font-size: 11px;
    background-color: #f0f0f0;
  }
  .btn-add {
    width: 100%;
  }
  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px;
    border-top: 1px solid #808080;
    background: #e0e0e0;
  }
  .btn-cancel {
    padding: 4px 12px;
    background: #d0d0d0;
    border: 1px outset #fff;
    cursor: pointer;
    font-size: 11px;
    font-family: inherit;
  }
  .btn-create {
    padding: 4px 12px;
    background: #90ee90;
    border: 1px outset #fff;
    cursor: pointer;
    font-size: 11px;
    font-weight: bold;
    font-family: inherit;
  }
  .btn-create:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
</style>

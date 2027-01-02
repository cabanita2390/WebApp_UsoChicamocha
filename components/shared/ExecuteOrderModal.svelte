<script>
  import { createEventDispatcher } from "svelte";
  import { parseWorkOrderDescription } from "../../config/table-definitions.js";

  export let workOrder = null;
  /** Se enlaza (bind): la ventana lo prende al enviar y la página lo apaga al terminar, para poder reintentar si falló. */
  export let isSubmitting = false;
  /** Por qué no se pudo guardar: se lee aquí, porque la campana queda tapada por la ventana. */
  export let error = "";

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
      hoursSpent = undefined;
      minutesSpent = undefined;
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
    // Media hora son 30 minutos: el servidor guarda enteros y «1.5» quedaba en 1 hora.
    Number.isInteger(effectiveHours) && Number.isInteger(effectiveMinutes) &&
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

<div class="modal-overlay ventana-orden">
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <div class="modal-content" on:click|stopPropagation>
    <div class="modal-header">
      <h2>Ejecutar Orden de Trabajo</h2>
      <button class="close-btn" aria-label="Cerrar" on:click={onCancel}>×</button>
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
          <p class="nota">Ingresa las horas y minutos que tardó la ejecución (ej: 2 horas, 30 minutos)</p>

          <label for="wo-description">Descripción / Detalles del Trabajo Realizado:</label>
          <textarea id="wo-description" bind:value={description} rows="4" maxlength="2000" required></textarea>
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
          <textarea id="wo-labor-observations" bind:value={labor.observations} rows="2" maxlength="2000"></textarea>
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

    {#if error}<div class="duplicada" role="alert"><span>{error}</span></div>{/if}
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

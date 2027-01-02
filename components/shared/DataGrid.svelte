<script>
  import { claseEstado } from "../../utils/claseEstado.js";
  import { createEventDispatcher, onDestroy } from "svelte";
  import { writable } from "svelte/store";
  import {
    createSvelteTable,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getSortedRowModel,
  } from "@tanstack/svelte-table";
  import { getStatusTailwindClass } from "../../config/table-definitions.js";
  import EditDeleteActionCell from "./data-grid-cells/EditDeleteActionCell.svelte";
  import ExecuteActionCell from "./data-grid-cells/ExecuteActionCell.svelte";
  import CvActionCell from "./data-grid-cells/CvActionCell.svelte";
  import DocHistoryActionCell from "./data-grid-cells/DocHistoryActionCell.svelte";
  import ViewHistoryActionCell from "./data-grid-cells/ViewHistoryActionCell.svelte";
  import ViewMotorOilHistoryActionCell from "./data-grid-cells/ViewMotorOilHistoryActionCell.svelte";
  import ViewHydraulicOilHistoryActionCell from "./data-grid-cells/ViewHydraulicOilHistoryActionCell.svelte";
  import LicenseDocActionCell from "./data-grid-cells/LicenseDocActionCell.svelte";
  import FacturaActionCell from "./data-grid-cells/FacturaActionCell.svelte";
  import ReintegroActionCell from "./data-grid-cells/ReintegroActionCell.svelte";
  import ImageActionCell from "./data-grid-cells/ImageActionCell.svelte";
  import ConsolidadoAssetActionsCell from "./data-grid-cells/ConsolidadoAssetActionsCell.svelte";
  import UpdateDocsActionCell from "./data-grid-cells/UpdateDocsActionCell.svelte";
  import ConsolidadoMaqActionsCell from "./data-grid-cells/ConsolidadoMaqActionsCell.svelte";
  import MonitoringDocsActionCell from "./data-grid-cells/MonitoringDocsActionCell.svelte";
  import MonitoringOilActionCell from "./data-grid-cells/MonitoringOilActionCell.svelte";
  import VerDetalleActionCell from "./data-grid-cells/VerDetalleActionCell.svelte";
  import TirePressureDetailModal from "./TirePressureDetailModal.svelte";
  import { resumenCeldaPresion } from "../../lib/presionLlantas.js";
  import { fechaDeCelda } from "../../utils/fechaDeCelda.js";

  export let columns = [];
  export let data = [];

  export let totalPages = 0;
  export let currentPage = 0;
  export let pageSize = 20;
  export let totalElements = 0;
  // Las tablas sin paginar en el servidor no mandan el total: se cuenta lo que hay (nunca «2 de 0»).
  $: totalMostrado = Math.max(Number(totalElements) || 0, data?.length ?? 0);
  export let fixedLayout = false;
  /** Opcional: (fila) => clase CSS extra para el <tr> (la vista que lo usa define el estilo con :global). */
  export let rowClass = null;
  /** Si es false, se oculta el pie de paginación (listas cargadas de una vez). */
  export let showPagination = true;
  /** Lista cargada de una vez (sin totalPages): ya se ven todas las filas, el paginador diría «Página 0 de 0». */
  $: sinPaginar = !totalPages && data?.length > 0;
  /** Controla si se muestran los botones de eliminación en las acciones */
  export let showDeleteButton = true;
  /**
   * "retro" (default) mantiene el look Windows-98 del resto de la app — no cambiar
   * sin pedirlo explícitamente, DataGrid es compartido por toda la app. "modern"
   * es opt-in por vista, solo para reportes ya rediseñados (Combustibles).
   */
  export let variant = "retro";

  /**
   * Orden en el servidor (opt-in, para listas paginadas): el grid no reordena la página,
   * solo emite "sortChange" con el SortingState de TanStack y el padre vuelve a pedir los datos.
   * `sorting` es el orden que muestran las flechas (el padre lo conserva entre recargas).
   */
  export let manualSorting = false;
  export let sorting = [];
  /**
   * Búsqueda en el servidor (opt-in, para listas paginadas): el grid no filtra la página, solo emite
   * "searchChange" con el texto cuando se deja de escribir. `busqueda` es lo que ya está buscado.
   */
  export let manualFiltering = false;
  export let busqueda = "";
  /** Se está pidiendo otra página, búsqueda u orden: la tabla sigue a la vista, atenuada. */
  export let recargando = false;
  /**
   * Opcional: tipo de acción que dispara un clic en la fila (p. ej. "verDetalle"), igual que su botón.
   * Así nadie depende de un botón que puede quedar fuera de la vista en tablas anchas. Los clics en
   * botones, enlaces o campos de la fila siguen haciendo lo suyo.
   */
  export let filaAccion = null;
  /** Texto de la tabla vacía (H-30). null = la página ya muestra su propio aviso. */
  export let mensajeVacio = null;

  const dispatch = createEventDispatcher();

  const globalFilter = writable(manualFiltering ? busqueda : "");

  // Si la búsqueda cambia desde afuera (p. ej. «Limpiar»), el cuadro la sigue; lo que se está escribiendo no se toca.
  let espera;
  let buscada = busqueda;
  $: if (manualFiltering && busqueda !== buscada) {
    buscada = busqueda;
    globalFilter.set(busqueda);
  }
  function buscar(ahora = false) {
    if (!manualFiltering) return;
    clearTimeout(espera);
    const emitir = () => {
      if ($globalFilter.trim() === buscada.trim()) return;
      buscada = $globalFilter;
      dispatch("searchChange", buscada);
    };
    if (ahora) emitir();
    else espera = setTimeout(emitir, 400);
  }
  onDestroy(() => clearTimeout(espera));

  /** Evita fallos de TanStack / Svelte si el padre pasa un objeto o undefined. */
  $: tableData = Array.isArray(data) ? data : [];

  $: table = createSvelteTable({
    data: tableData,
    columns,
    state: {
      get globalFilter() {
        return manualFiltering ? "" : $globalFilter;
      },
      sorting,
    },
    onGlobalFilterChange: globalFilter.set,
    manualSorting,
    manualFiltering,
    onSortingChange: (updater) => {
      sorting = typeof updater === "function" ? updater(sorting) : updater;
      if (manualSorting) dispatch("sortChange", sorting);
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  function handleAction(type, rowData) {
    dispatch("action", { type, data: rowData });
  }

  function clicFila(e, rowData) {
    if (!filaAccion || e.target.closest("button, a, input, select, textarea, label")) return;
    handleAction(filaAccion, rowData);
  }

  // Presión de llantas: el detalle se abre aquí mismo (no pasa por cellContextMenu,
  // que en las inspecciones abre "crear orden de trabajo" y la presión no genera órdenes).
  let tirePressureRow = null;
  let tirePressureTitle = "";
  function openTirePressure(row, columnDef) {
    tirePressureTitle = columnDef.meta?.getTirePressureTitle?.(row) ?? "Presión de llantas";
    tirePressureRow = row;
  }

  function handleStatusClick(row, columnDef) {
    dispatch("cellContextMenu", { row, columnDef });
  }

  function handlePageChange(newPage) {
    if (newPage >= 0 && newPage < totalPages) {
      dispatch("pageChange", newPage);
    }
  }

  function handleSizeChange(event) {
    dispatch("sizeChange", Number(event.target.value));
  }

  /** Semáforo textual: Bueno/Vigente/SÍ, Regular/Próximo a vencer, Malo/Vencido/NO, mixtos (advertencia). */
  /** LocalDate / ISO desde API → "yyyy-mm-dd" para clases de fecha. */
  function normalizeDateForClass(v) {
    if (v == null || v === "") return null;
    if (typeof v === "string") return v;
    if (Array.isArray(v) && v.length >= 3) {
      const y = v[0];
      const mo = v[1];
      const d = v[2];
      return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return String(v);
  }

  function formatMonitoringDateCell(v) {
    return fechaDeCelda(normalizeDateForClass(v));
  }

  /** Misma regla que el backend de documentos: >30 verde, 0–30 amarillo, <0 rojo. */
  function getDocDaysRemainingClass(days) {
    if (days == null || days === "") return "status-unknown";
    const n = Number(days);
    if (Number.isNaN(n)) return "status-unknown";
    if (n > 30) return "status-optimo";
    if (n >= 0) return "status-regular";
    return "status-malo";
  }

  /** Misma lógica que aceite vehículo en backend: &gt;500 verde, 0–500 amarillo, &lt;0 rojo. */
  function getOilKmParaCambioClass(km) {
    if (km == null || km === "") return "status-unknown";
    const n = Number(km);
    if (Number.isNaN(n)) return "status-unknown";
    if (n > 500) return "status-optimo";
    if (n >= 0) return "status-regular";
    return "status-malo";
  }

  /** Motos: alineado con MotoMonitoringService — “OK” si km restantes &gt; max(100, intervalo/5). */
  function getMotoOilKmParaCambioClass(kmRemaining, row) {
    if (kmRemaining == null || kmRemaining === "") return "status-unknown";
    const n = Number(kmRemaining);
    if (Number.isNaN(n)) return "status-unknown";
    const oil = row?.oil;
    let interval = 3000;
    if (oil?.kmProximoCambio != null && oil?.kmCambio != null) {
      interval = Math.max(1, Number(oil.kmProximoCambio) - Number(oil.kmCambio));
    }
    const umbralProximo = Math.max(100, Math.floor(interval / 5));
    if (n > umbralProximo) return "status-optimo";
    if (n >= 0) return "status-regular";
    return "status-malo";
  }

  /** Días sin reporte: ≤7 verde, ≤14 amarillo, &gt;14 rojo. */
  function getReportLagClass(d) {
    if (d == null || d === "") return "status-unknown";
    const n = Number(d);
    if (Number.isNaN(n)) return "status-unknown";
    if (n <= 7) return "status-optimo";
    if (n <= 14) return "status-regular";
    return "status-malo";
  }

  /**
   * Semáforo para fechas de vencimiento (p. ej. SOAT):
   * Verde: > 60 días | Amarillo: 2-60 días | Rojo: ≤ 2 días (incluyendo vencido)
   * Soporta formatos: yyyy-mm-dd, dd/mm/yyyy
   */
  function getDateStatusClass(dateString) {
    if (!dateString || typeof dateString !== 'string') return 'status-unknown';

    let expirationDate;

    // Intenta parsear formato dd/mm/yyyy (colombiano)
    if (dateString.includes('/')) {
      const parts = dateString.split('/');
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        const year = parseInt(parts[2], 10);
        expirationDate = new Date(year, month - 1, day);
      } else {
        return 'status-unknown';
      }
    } else {
      // Intenta parsear formato yyyy-mm-dd (ISO)
      const parts = dateString.split('-');
      if (parts.length === 2) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10);
        expirationDate = new Date(year, month, 0);
      } else if (parts.length === 3) {
        // Solo la fecha, en hora local: new Date("2027-03-05") es medianoche UTC (el día anterior aquí).
        expirationDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      } else {
        return 'status-unknown';
      }
    }

    if (isNaN(expirationDate.getTime())) return 'status-unknown';

    expirationDate.setHours(23, 59, 59, 999);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const daysRemaining = Math.floor((expirationDate - today) / (1000 * 60 * 60 * 24));

    if (daysRemaining > 60) return 'status-optimo';
    if (daysRemaining >= 2) return 'status-regular';
    return 'status-malo';
  }

  function getConditionalCellClass(cell) {
    const value = String(cell.getContext().getValue() || "").toLowerCase();
    const meta = cell.column.columnDef.meta;

    if (meta?.isOrigin) {
      if (value.includes("inspección")) return "origin-inspeccion";
      if (value.includes("imprevisto")) return "origin-imprevisto";
    }

    if (meta?.isCondition) {
      if (value.includes("malo")) return "condition-malo";
      if (value.includes("regular")) return "condition-regular";
      if (value.includes("óptimo") || value.includes("optimo"))
        return "condition-optimo";
    }
    return "";
  }

  // Los accessorFn devuelven 'N/A' cuando no hay dato (ej. máquina sin cambio
  // hidráulico); formatearlo como número mostraba "NaN".
  function formatStatusValue(v) {
    if (v == null || v === "" || !Number.isFinite(Number(v))) return "N/A";
    return new Intl.NumberFormat("es-CO").format(Number(v));
  }

  function getStatusCellClass(color) {
    const classes = {
      'red': 'status-cell-red',
      'yellow': 'status-cell-yellow',
      'blue': 'status-cell-blue',
      'green': 'status-cell-green',
      'gray': 'status-cell-gray'
    };
    return classes[color] || classes['gray'];
  }
</script>

<div class="data-grid-wrapper" class:modern={variant === "modern"}>
  <div class="controls-container">
    <div class="filter-group">
      <label for="search-input">Filtrar:</label>
      <input
        id="search-input"
        type="text"
        bind:value={$globalFilter}
        on:input={() => buscar()}
        on:keydown={(e) => e.key === "Enter" && buscar(true)}
        placeholder="Buscar en toda la tabla..."
        class="search-input"
      />
    </div>
  </div>

  <div class="table-container" class:recargando aria-busy={recargando}>
    <table class="data-grid" class:fixed={fixedLayout}>
      <thead>
        {#each $table.getHeaderGroups() as headerGroup}
          <tr key={headerGroup.id}>
            {#each headerGroup.headers as header}
              <th
                key={header.id}
                colspan={header.colSpan}
                style:width={fixedLayout
                  ? `${header.column.getSize()}px`
                  : "auto"}
                class:sortable={header.column.getCanSort()}
                class:multiline-hdr={header.column.columnDef.meta?.isMultilineHeader}
                on:click={header.column.getToggleSortingHandler()}
                class={header.column.columnDef.meta?.cellClass || ""}
              >
                {#if !header.isPlaceholder}
                  {@const content = flexRender(
                    header.column.columnDef.header,
                    header.getContext(),
                  )}
                  <div
                    class="header-content"
                    class:multiline-header={header.column.columnDef.meta?.isMultilineHeader}
                  >
                    {#if typeof content === "string"}
                      {#if header.column.columnDef.meta?.isMultilineHeader}
                        <span class="header-text-pre">{content}</span>
                      {:else}
                        {content}
                      {/if}
                    {:else}
                      <svelte:component this={content} />
                    {/if}
                    <span class="sort-indicator">
                      {{
                        asc: " ▲",
                        desc: " ▼",
                      }[header.column.getIsSorted()] ?? ""}
                    </span>
                  </div>
                {/if}
              </th>
            {/each}
          </tr>
        {/each}
      </thead>
      <tbody>
        {#each $table.getRowModel().rows as row}
          <!-- svelte-ignore a11y-no-noninteractive-tabindex a11y-no-noninteractive-element-interactions -->
          <tr
            key={row.id}
            class={rowClass?.(row.original) ?? ""}
            class:fila-accion={!!filaAccion}
            tabindex={filaAccion ? 0 : undefined}
            on:click={(e) => clicFila(e, row.original)}
            on:keydown={(e) => filaAccion && e.key === "Enter" && e.target === e.currentTarget && handleAction(filaAccion, row.original)}
            class:unexpected-row={row.original.isUnexpected}
            class:anomaly-row={row.original.isAnomaly}
            class:pending-row={row.original.order?.status?.toLowerCase() ===
              "pending"}
          >
            {#each row.getVisibleCells() as cell}
              <td
                key={cell.id}
                class:multiline={cell.column.columnDef.meta?.isMultiline}
                class:status-cell={cell.column.columnDef.meta?.isStatus ||
                  cell.column.columnDef.meta?.isTirePressure ||
                  cell.column.columnDef.meta?.isDateStatus ||
                  cell.column.columnDef.meta?.isPlainMonitoringDate}
                class:td-actions={cell.column.columnDef.meta?.isAction ||
                  cell.column.columnDef.meta?.isExecuteAction ||
                  cell.column.columnDef.meta?.isCvAction ||
                  cell.column.columnDef.meta?.isImageAction ||
                  cell.column.columnDef.meta?.isMonitoringDocsAction ||
                  cell.column.columnDef.meta?.isMonitoringOilAction ||
                  cell.column.columnDef.meta?.isConsolidadoVehicleActions ||
                  cell.column.columnDef.meta?.isConsolidadoMotoActions ||
                  cell.column.columnDef.meta?.isConsolidadoMaqActions ||
                  cell.column.columnDef.meta?.isDocHistoryAction ||
                  cell.column.columnDef.meta?.isLicenseDocAction ||
                  cell.column.columnDef.meta?.isFacturaAction ||
                  cell.column.columnDef.meta?.isReintegroAction ||
                  cell.column.columnDef.meta?.isViewHistoryAction ||
                  cell.column.columnDef.meta?.isViewMotorOilHistoryAction ||
                  cell.column.columnDef.meta?.isViewHydraulicOilHistoryAction ||
                  cell.column.columnDef.meta?.isVerDetalleAction}
                class={cell.column.columnDef.meta?.cellClass || ""}
              >
                {#if cell.column.columnDef.meta?.isAction}
                  <EditDeleteActionCell row={row.original} {showDeleteButton} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isExecuteAction}
                  <ExecuteActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isCvAction}
                  <CvActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isDocHistoryAction}
                  <DocHistoryActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isViewHistoryAction}
                  <ViewHistoryActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isViewMotorOilHistoryAction}
                  <ViewMotorOilHistoryActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isViewHydraulicOilHistoryAction}
                  <ViewHydraulicOilHistoryActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isLicenseDocAction}
                  <LicenseDocActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isFacturaAction}
                  <FacturaActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isReintegroAction}
                  <ReintegroActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isImageAction}
                  <ImageActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isVerDetalleAction}
                  <VerDetalleActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isConsolidadoVehicleActions}
                  <ConsolidadoAssetActionsCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isUpdateDocsAction}
                  <UpdateDocsActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isConsolidadoMotoActions}
                  <ConsolidadoAssetActionsCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isConsolidadoMaqActions}
                  <ConsolidadoMaqActionsCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isMonitoringDocsAction}
                  <MonitoringDocsActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isMonitoringOilAction}
                  <MonitoringOilActionCell row={row.original} on:action={(e) => handleAction(e.detail.type, e.detail.data)} />
                {:else if cell.column.columnDef.meta?.isPlainMonitoringDate}
                  {@const raw = cell.getContext().getValue()}
                  <span class="mon-plain-date">{formatMonitoringDateCell(raw)}</span>
                {:else if cell.column.columnDef.meta?.isDateStatus}
                  {@const raw = cell.getContext().getValue()}
                  {@const norm = normalizeDateForClass(raw)}
                  {@const colorClass = getDateStatusClass(norm)}
                  <button
                    type="button"
                    class="status-btn {colorClass}"
                    on:click={() =>
                      handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {formatMonitoringDateCell(raw)}
                  </button>
                {:else if cell.column.columnDef.meta?.isDocDaysRemaining}
                  {@const v = cell.getContext().getValue()}
                  <button
                    type="button"
                    class="status-btn {getDocDaysRemainingClass(v)}"
                    on:click={() =>
                      handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {formatStatusValue(v)}
                  </button>
                {:else if cell.column.columnDef.meta?.isMotoOilKmSemaforo}
                  {@const v = cell.getContext().getValue()}
                  <button
                    type="button"
                    class="status-btn {getMotoOilKmParaCambioClass(v, row.original)}"
                    on:click={() =>
                      handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {formatStatusValue(v)}
                  </button>
                {:else if cell.column.columnDef.meta?.isOilKmSemaforo}
                  {@const v = cell.getContext().getValue()}
                  <button
                    type="button"
                    class="status-btn {getOilKmParaCambioClass(v)}"
                    on:click={() =>
                      handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {formatStatusValue(v)}
                  </button>
                {:else if cell.column.columnDef.meta?.isReportLagSemaforo}
                  {@const v = cell.getContext().getValue()}
                  <button
                    type="button"
                    class="status-btn {getReportLagClass(v)}"
                    on:click={() =>
                      handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {v ?? "N/A"}
                  </button>
                {:else if cell.column.columnDef.meta?.isTirePressure}
                  {@const estado = resumenCeldaPresion(row.original)}
                  {#if estado}
                    <button
                      type="button"
                      class="status-btn {estado.statusClass}"
                      title="Ver presión por llanta"
                      on:click={() => openTirePressure(row.original, cell.column.columnDef)}
                    >
                      {estado.label}
                    </button>
                  {:else}
                    <span class="tire-none">—</span>
                  {/if}
                {:else if cell.column.columnDef.meta?.isStatusCell}
                  {@const status = cell.column.columnDef.meta.getStatus(row.original)}
                  {@const v = cell.getContext().getValue()}
                  {@const colorClass = getStatusCellClass(status?.color)}
                  <button
                    type="button"
                    class="status-btn status-cell-btn {colorClass}"
                    on:click={() => handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {formatStatusValue(v)}
                  </button>
                {:else if cell.column.columnDef.meta?.isOrigin || cell.column.columnDef.meta?.isCondition}
                  {@const cellValue = cell.getContext().getValue()}
                  <span class={getConditionalCellClass(cell)}>{cellValue}</span>
                {:else if cell.column.columnDef.meta?.isOrderStatus}
                  {@const raw = String(cell.getContext().getValue() ?? '')}
                  {@const lower = raw.toLowerCase()}
                  <span class="order-status {(lower === 'done' || lower === 'completada') ? 'order-status--done' : lower === 'pending' ? 'order-status--pending' : ''}">
                    {(lower === 'done' || lower === 'completada') ? 'Completada' : lower === 'pending' ? 'Pendiente' : raw}
                  </span>
                {:else if cell.column.columnDef.meta?.isStatus || cell.column.columnDef.meta?.isBadge}
                  {@const cellValue = cell.getContext().getValue()}
                  {@const colorClass = claseEstado(cellValue, cell.column.columnDef)}
                  <button
                    type="button"
                    class="status-btn {colorClass}"
                    on:click={() =>
                      handleStatusClick(row.original, cell.column.columnDef)}
                  >
                    {cellValue ?? "—"}
                  </button>
                {:else if cell.column.columnDef.meta?.isTextBadge}
                  {@const badge = cell.column.columnDef.meta.getBadge(row.original)}
                  {#if badge}
                    <span class="badge-cell {getStatusCellClass(badge.color)}">{badge.label}</span>
                  {:else}
                    {cell.getContext().getValue()}
                  {/if}
                {:else}
                  <svelte:component
                    this={flexRender(
                      cell.column.columnDef.cell,
                      cell.getContext(),
                    )}
                  />
                {/if}
              </td>
            {/each}
          </tr>
        {:else}
          {#if mensajeVacio}
            <tr class="fila-vacia">
              <td colspan="999">{mensajeVacio}</td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>

  <div class="footer-controls">
    <span class="record-count">
      Mostrando {$table.getRowModel().rows.length} de {totalMostrado} registros
    </span>
    {#if showPagination && !sinPaginar}
    <div class="pagination-controls">
      <select on:change={handleSizeChange} value={pageSize}>
        {#each [10, 20, 30, 50, 100, 250] as size}
          <option value={size}>Mostrar {size}</option>
        {/each}
      </select>
      <button on:click={() => handlePageChange(0)} disabled={currentPage === 0}>
        « Primero
      </button>
      <button
        on:click={() => handlePageChange(currentPage - 1)}
        disabled={currentPage === 0}
      >
        ‹ Anterior
      </button>
      <span>
        Página
        <strong>{totalPages > 0 ? currentPage + 1 : 0} de {totalPages}</strong>
      </span>
      <button
        on:click={() => handlePageChange(currentPage + 1)}
        disabled={currentPage >= totalPages - 1}
      >
        Siguiente ›
      </button>
      <button
        on:click={() => handlePageChange(totalPages - 1)}
        disabled={currentPage >= totalPages - 1}
      >
        Último »
      </button>
    </div>
    {/if}
  </div>
</div>

<TirePressureDetailModal
  inspection={tirePressureRow}
  title={tirePressureTitle}
  on:close={() => (tirePressureRow = null)}
/>

<style>
  /* Estas reglas son :global porque el markup que las usa se movió a
     components/shared/data-grid-cells/*.svelte (caso 6 de la auditoría) —
     sin :global, el CSS scoping de Svelte las descartaría por no encontrar
     ningún elemento con esa clase dentro de DataGrid.svelte mismo. */
  :global(.btn-cv) {
    background-color: #c8e6c9;
    font-weight: bold;
  }

  :global(.btn-view-images) {
    background-color: #d1c4e9;
  }
  :global(.license-doc-cell) {
    display: flex;
    justify-content: center;
    padding: 0 2px;
  }
  :global(.license-doc-cell__empty) {
    font-size: 10px;
    color: #888;
  }

  /** Varias acciones de monitoreo/consolidado en una sola fila (lateral), para no alargar la altura de la fila. */
  :global(.actions-cell-stack) {
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  :global(.actions-cell-stack .mon-action-text) {
    flex: 0 0 auto;
  }

  .td-actions {
    width: 1px;
    white-space: nowrap;
  }
  /**
   * Acciones de monitoreo: texto neutro (sin colores de semáforo) para no confundir con celdas de estado.
   */
  :global(.mon-action-text) {
    display: inline-block;
    width: auto;
    max-width: 100%;
    padding: 2px 8px;
    margin: 0;
    box-sizing: border-box;
    font-family: inherit;
    font-size: 10px;
    font-weight: normal;
    line-height: 1.2;
    text-align: center;
    color: #101010;
    background: linear-gradient(to bottom, #f4f4f4 0%, #d8d8d8 100%);
    border: 1px solid #808080;
    border-radius: 0;
    cursor: pointer;
  }
  :global(.mon-action-text--compact) {
    padding: 1px 6px;
    font-size: 10px;
    white-space: nowrap;
  }
  :global(.mon-action-text--hist) {
    background: linear-gradient(to bottom, #d8eaff 0%, #b8d4f8 100%);
    color: #1a3a6e;
    border-color: #6a90c0;
  }
  :global(.mon-action-text--hist:hover) {
    background: linear-gradient(to bottom, #e8f2ff 0%, #c8deff 100%);
  }
  :global(.mon-action-text:hover) {
    background: linear-gradient(to bottom, #fafafa 0%, #e4e4e4 100%);
    border-color: #606060;
  }
  :global(.mon-action-text:active) {
    border-style: inset;
  }

  /** Fecha informativa (p. ej. último cambio aceite): sin semáforo rojo/amarillo de vencimiento. */
  .mon-plain-date {
    display: block;
    padding: 6px 6px;
    text-align: center;
    font-size: 10px;
    font-weight: normal;
    color: #101010;
    background: #f5f5f5;
    border: 1px solid #d0d0d0;
    box-sizing: border-box;
  }

  .data-grid-wrapper {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
  }

  .controls-container {
    padding: 12px;
    background: #e0e0e0;
    border: 1px solid #808080;
    border-bottom: none;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    flex-shrink: 0;
  }
  .filter-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .table-container.recargando {
    opacity: 0.55;
    transition: opacity 0.15s 0.15s;
  }

  .search-input {
    padding: 4px 6px;
    border: 1px inset #c0c0c0;
    font-size: 11px;
    font-family: inherit;
    background-color: #ffffff;
  }
  .table-container {
    flex: 1 1 auto;
    overflow: auto;
    border: 2px inset #c0c0c0;
    border-top: none;
    border-top-color: #808080;
    border-left-color: #808080;
    border-right-color: #dfdfdf;
    border-bottom-color: #dfdfdf;
  }
  .data-grid {
    width: 100%;
    border-collapse: collapse;
    font-family: "MS Sans Serif", "Tahoma", sans-serif;
    font-size: 11px;
    table-layout: auto;
  }
  .data-grid.fixed {
    table-layout: fixed;
  }

  .data-grid.fixed th,
  .data-grid.fixed td {
    white-space: normal;
    word-break: break-word;
  }

  .data-grid th,
  .data-grid td {
    border: 1px solid #c0c0c0;
    border-left: none;
    padding: 6px 8px;
    text-align: left;
    background-color: #ffffff;
    white-space: nowrap;
  }

  .data-grid td.multiline {
    white-space: normal;
    word-break: break-word;
  }

  .data-grid td.status-cell {
    padding: 0;
  }

  .data-grid th {
    background: #c0c0c0;
    font-weight: bold;
    border: 1px outset #303030;
    border-left: none;
    text-align: center;
    vertical-align: middle;
  }
  .data-grid tr:nth-child(even) td {
    background-color: #f4f4f4;
  }
  .unexpected-row td {
    background-color: #ffdddd !important;
  }
  .anomaly-row td {
    background-color: #f2bcbc77 !important;
  }
  .pending-row td {
    background-color: #fffacd !important;
  }

  th.sortable:hover {
    background: #a8a8a8;
  }
  th.sortable .header-content {
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  th.sortable .header-content.multiline-header {
    display: block;
    text-align: center;
  }
  .header-text-pre {
    white-space: pre-line;
    display: block;
    text-align: center;
    font-weight: bold;
    line-height: 1.25;
  }
  .data-grid th.multiline-hdr {
    white-space: normal;
    vertical-align: middle;
    min-width: 8rem;
  }
  .sort-indicator {
    font-size: 8px;
    margin-left: 4px;
  }
  :global(.actions-cell) {
    display: flex;
    gap: 4px;
    justify-content: center;
  }
  :global(.btn-action) {
    padding: 2px 8px;
    border: 1px outset #c0c0c0;
    cursor: pointer;
    font-size: 10px;
    margin: 0;
    flex: 0 0 auto;
    white-space: nowrap;
    font-family: inherit;
  }
  .status-btn {
    padding: 2px 8px;
    border: 1px outset #c0c0c0;
    cursor: pointer;
    font-size: 10px;
    margin: 0;
    flex: 0 0 auto;
    white-space: nowrap;
    font-family: inherit;
  }
  :global(.btn-edit) {
    background-color: #f0f0f0;
  }
  :global(.btn-delete) {
    background-color: #ffbaba;
  }
  .dismiss-btn {
    background: linear-gradient(to bottom, #f0f0f0, #d0d0d0);
  }
  .dismiss-btn:hover {
    background: linear-gradient(to bottom, #fff, #e0e0e0);
  }
  .badge-warn {
    display: inline-block; padding: 1px 6px; background: #ffcc00;
    border: 1px solid #cc9900; font-weight: bold; font-size: 10px; color: #5c3d00;
  }
  .inv-photo-link { color: #0050a0; text-decoration: underline; font-size: 10px; cursor: pointer; }

  :global(.btn-execute) {
    background-color: #add8e6;
    font-weight: bold;
  }
  :global(.btn-doc-history) {
    background-color: #d1c4e9;
    font-weight: bold;
  }
  :global(.btn-view-history) {
    background-color: #b3e5fc;
    font-weight: bold;
  }
  .status-btn {
    font-weight: bold;
    color: #000;
    width: 100%;
    height: 100%;
    padding: 6px 8px;
    box-sizing: border-box;
    text-align: center;
  }

  :global(.status-text) {
    font-weight: bold;
  }

  :global(.executed) {
    color: #2e7d32;
    font-size: 10px;
    text-align: center;
    display: block;
    width: 100%;
  }

  .origin-inspeccion,
  .condition-regular {
    color: #e65100;
  }
  .origin-imprevisto,
  .condition-malo {
    color: #b71c1c;
  }
  .condition-optimo {
    color: #2e7d32;
  }

  .order-status {
    display: inline-block;
    padding: 2px 8px;
    font-size: 10px;
    font-weight: bold;
    border: 1px solid #c0c0c0;
    background: #e8e8e8;
    color: #404040;
  }
  .order-status--done {
    background: #c8f0c8;
    color: #1b5e20;
    border-color: #7bc97b;
  }
  .order-status--pending {
    background: #fff3cd;
    color: #7c5600;
    border-color: #e0b000;
  }

  .tire-none {
    display: block;
    text-align: center;
    color: #808080;
  }
  .status-optimo {
    background-color: #91c483;
  }
  .status-regular {
    background-color: #ffe162;
  }
  .status-malo {
    background-color: #ff6464;
  }
  .status-unknown {
    background-color: #e0e0e0;
  }

  .footer-controls {
    padding: 8px 12px;
    background: #e0e0e0;
    border: 1px solid #808080;
    border-top: 1px solid #c0c0c0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-shrink: 0;
  }
  .record-count,
  .pagination-controls {
    font-size: 11px;
  }
  .pagination-controls {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .pagination-controls button,
  .pagination-controls select {
    padding: 2px 8px;
    border: 1px outset #c0c0c0;
    cursor: pointer;
    font-size: 10px;
    background-color: #f0f0f0;
    font-family: inherit;
  }
  .pagination-controls button:disabled {
    cursor: not-allowed;
    color: #808080;
  }

  /* ── Variante "modern" — opt-in por vista (prop variant="modern"), solo para
     reportes de Combustibles ya rediseñados. El resto de la app sigue retro. ── */
  .data-grid-wrapper.modern .controls-container {
    padding: 12px 14px;
    background: #ffffff;
    border: 1px solid rgba(11, 11, 11, 0.08);
    border-bottom: none;
    border-radius: 10px 10px 0 0;
  }
  .data-grid-wrapper.modern .filter-group label {
    font-size: 12px;
    color: #52514e;
  }
  .data-grid-wrapper.modern .search-input {
    font-family: inherit;
    padding: 7px 14px;
    border: 1px solid rgba(11, 11, 11, 0.12);
    border-radius: 999px;
    font-size: 12px;
    background-color: #ffffff;
    width: 240px;
  }
  .data-grid-wrapper.modern .table-container {
    border: 1px solid rgba(11, 11, 11, 0.08);
    border-top: none;
    /* Scrollbar delgada y redondeada (Firefox) — el resto del bloque cubre
       Chrome/Edge/Safari. Sin esto, una tabla ancha (muchas columnas, ej.
       Historial de Rendimiento) muestra la barra nativa del SO gruesa y con
       flechas cuadradas, que desentona con el resto del diseño "moderno". */
    scrollbar-width: thin;
    scrollbar-color: rgba(11, 11, 11, 0.18) transparent;
  }
  .data-grid-wrapper.modern .table-container::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }
  .data-grid-wrapper.modern .table-container::-webkit-scrollbar-track {
    background: transparent;
  }
  .data-grid-wrapper.modern .table-container::-webkit-scrollbar-thumb {
    background: rgba(11, 11, 11, 0.18);
    border-radius: 999px;
  }
  .data-grid-wrapper.modern .table-container::-webkit-scrollbar-thumb:hover {
    background: rgba(11, 11, 11, 0.32);
  }
  .data-grid-wrapper.modern .data-grid {
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 12px;
  }
  .data-grid-wrapper.modern .data-grid th,
  .data-grid-wrapper.modern .data-grid td {
    border: none;
    border-bottom: 1px solid #f0f0ef;
    padding: 10px 8px;
  }
  .data-grid-wrapper.modern .data-grid th {
    background: #ffffff;
    font-weight: 600;
    border-bottom: 1px solid #eee;
    color: #52514e;
    text-align: left;
  }
  .data-grid-wrapper.modern .data-grid tr:nth-child(even) td {
    background-color: #f9fafb;
  }
  .data-grid-wrapper.modern th.sortable:hover {
    background: #f5f6f8;
  }
  .data-grid-wrapper.modern .footer-controls {
    padding: 10px 14px;
    background: #ffffff;
    border: 1px solid rgba(11, 11, 11, 0.08);
    border-top: 1px solid #eee;
    border-radius: 0 0 10px 10px;
  }
  .data-grid-wrapper.modern .record-count,
  .data-grid-wrapper.modern .pagination-controls {
    font-size: 12px;
    color: #52514e;
  }
  .data-grid-wrapper.modern .pagination-controls button,
  .data-grid-wrapper.modern .pagination-controls select {
    font-family: inherit;
    padding: 5px 10px;
    border: 1px solid rgba(11, 11, 11, 0.12);
    border-radius: 6px;
    font-size: 11px;
    background-color: #ffffff;
    color: #52514e;
  }
  .data-grid-wrapper.modern .pagination-controls button:hover:not(:disabled) {
    background-color: #f5f6f8;
  }
  .data-grid-wrapper.modern .pagination-controls button:disabled {
    color: #c7c6c2;
  }

  /* Órdenes de trabajo de flota: las mismas etiquetas y botones redondeados de Estaciones. */
  .data-grid-wrapper.modern .pending-row td {
    background-color: #ffffff !important;
  }
  .data-grid-wrapper.modern .data-grid td.multiline {
    min-width: 180px;
  }
  /* La tabla es ancha: la columna del botón se queda a la vista al desplazarla. */
  .data-grid-wrapper.modern :global(.col-fija) {
    position: sticky;
    right: 0;
    box-shadow: -1px 0 0 #eee;
  }
  .data-grid-wrapper.modern :global(.btn-execute) {
    padding: 6px 14px;
    border: 1px solid rgba(42, 120, 214, 0.3);
    border-radius: 999px;
    background: #eef4fc;
    color: #2a78d6;
    font-size: 11px;
    font-weight: 700;
  }
  .data-grid-wrapper.modern :global(.btn-execute:hover) {
    background: #e0edfb;
  }
  /* La columna Estado ya dice «Completada». */
  .data-grid-wrapper.modern :global(.executed) {
    display: none;
  }

  :global(th.motor-oil-cell),
  :global(td.motor-oil-cell) {
    background-color: #e0f7fa !important;
  }
  :global(th.hydraulic-oil-cell),
  :global(td.hydraulic-oil-cell) {
    background-color: #e8f5e9 !important;
  }
  :global(th.soat-cell),
  :global(td.soat-cell) {
    background-color: #fff8e1 !important;
  }
  :global(th.tecno-cell),
  :global(td.tecno-cell) {
    background-color: #f3e5f5 !important;
  }

  /* Status cell badges (semáforo) */
  .status-cell-btn {
    border: none;
    font-weight: bold;
    cursor: pointer;
    border-radius: 2px;
    transition: all 0.2s ease;
  }

  .status-cell-btn:hover {
    opacity: 0.9;
    transform: scale(0.98);
  }

  .status-cell-red {
    background-color: #ffebee;
    color: #c62828;
    border-left: 3px solid #d32f2f;
  }

  .status-cell-yellow {
    background-color: #fff8e1;
    color: #e65100;
    border-left: 3px solid #f57f17;
  }

  .status-cell-blue {
    background-color: #e1f5fe;
    color: #01579b;
    border-left: 3px solid #0277bd;
  }

  .status-cell-green {
    background-color: #e8f5e9;
    color: #1b5e20;
    border-left: 3px solid #388e3c;
  }

  .status-cell-gray {
    background-color: #f5f5f5;
    color: #424242;
    border-left: 3px solid #616161;
  }

  /* Badge de texto genérico (no clicable, a diferencia de .status-cell-btn) —
     reusa los mismos 4 colores de arriba para cualquier columna cuyo valor no
     sea numérico (ej. "Conforme"/"Con hallazgos"/"Requiere intervención" en
     Subestaciones), en vez de forzarlo dentro de isStatusCell (que siempre
     formatea el valor como número). */
  .badge-cell {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 6px;
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
  }
  tr.fila-accion {
    cursor: pointer;
  }
  tr.fila-accion:focus-visible {
    outline: 2px solid #1f5fae;
    outline-offset: -2px;
  }
  .fila-vacia td {
    padding: 28px 12px;
    text-align: center;
    color: #6b6a66;
    font-size: 13px;
  }
</style>

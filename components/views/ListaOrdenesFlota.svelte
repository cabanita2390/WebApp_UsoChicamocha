<script>
  /** Lista de órdenes de maquinaria, vehículos o motos: misma estructura que la de Estaciones (OrdenesTrabajo.svelte). */
  import { createEventDispatcher, onDestroy } from "svelte";
  import BotonExcel from "../shared/BotonExcel.svelte";
  import OrdenFlotaDetalle from "./OrdenFlotaDetalle.svelte";
  import { datosExtraOrden } from "../../config/table-definitions/work-orders.js";
  import DataGrid from "../shared/DataGrid.svelte";
  import Loader from "../shared/Loader.svelte";
  import { data } from "../../stores/data.js";
  import { alCambiarOrdenesFlota } from "../../stores/flotaEventos.js";
  import { busquedaDe, busquedaTablas, cambiarBusqueda } from "../../stores/busquedaTablas.js";
  import { ordenesVista } from "../../stores/ordenesVista.js";

  export let titulo;
  /** Lista en `data`: workOrders, vehicleWorkOrders o motoWorkOrders. */
  export let clave;
  /** Módulo de los conteos: MAQUINARIA, VEHICULO o MOTO. */
  export let modulo;
  export let excel;
  export let columns;
  export let info;
  export let cargando = false;

  /** pedir: { pagina, tam, silencioso } vacío = volver a pedir la primera página · action: la del DataGrid */
  const dispatch = createEventDispatcher();

  const VISTAS = [
    { id: "false", l: "Por ejecutar", n: "porEjecutar" },
    { id: "true", l: "Completadas", n: "completadas" },
    { id: "", l: "Todas" },
  ];
  const VACIO = {
    false: "No hay órdenes por ejecutar. Lo que todavía no tiene orden está en Pendientes.",
    true: "Todavía no hay órdenes completadas.",
    "": "No hay órdenes de trabajo para mostrar.",
  };

  $: vista = $ordenesVista[clave] ?? "";
  $: busqueda = busquedaDe($busquedaTablas, clave);
  // El cargador grande solo mientras no hay nada que mostrar: quitar la tabla haría perder el cuadro donde se está escribiendo.
  $: hayTabla = info?.data?.length > 0 || !!busqueda.buscar;
  let detalle = null;
  let conteo = {};
  // Cada vez que llega la lista (también después de ejecutar una orden) se vuelven a contar.
  $: contar(info);
  function contar() {
    // Un servidor sin este dato no tumba la lista: las vistas quedan sin número.
    Promise.resolve(data.fetchConteosOrdenes?.())
      .then((r) => (conteo = r?.find((c) => c.modulo === modulo) ?? {}))
      .catch(() => {});
  }

  // Se creó o se ejecutó una orden (aquí, en otra pestaña o en otro computador): la misma página, sin spinner.
  onDestroy(alCambiarOrdenesFlota(() =>
    dispatch("pedir", { pagina: info?.currentPage ?? 0, tam: info?.pageSize ?? 20, silencioso: true })));

  // Al ejecutar la única orden de la última página, esa página ya no existe: se pasa a la que quedó de última.
  $: if (info && !info.data?.length && info.totalPages > 0 && info.currentPage >= info.totalPages) {
    dispatch("pedir", { pagina: info.totalPages - 1, tam: info.pageSize, silencioso: true });
  }

  function elegir(id) {
    ordenesVista.update((v) => ({ ...v, [clave]: id }));
    dispatch("pedir", {});
  }

  function consultar(cambio) {
    cambiarBusqueda(clave, cambio);
    dispatch("pedir", { pagina: 0, tam: info?.pageSize ?? 20 });
  }
</script>

<div class="sub-mod">
  <div class="sub-head">
    <div class="sub-head-text">
      <h1 class="sub-title">{titulo}</h1>
      <p class="sub-subtitle">Correcciones de lo que salió mal en las inspecciones. Se crean desde Pendientes; «Ejecutar» guarda el tiempo, la mano de obra y los repuestos.</p>
    </div>
    <BotonExcel claves={excel} clase="sub-btn boton-excel">
      <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13h10" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      Descargar Excel
    </BotonExcel>
  </div>

  <div class="barra">
    <div class="sub-seg" role="group" aria-label="Vista">
      {#each VISTAS as v (v.id)}
        <button class:on={vista === v.id} aria-pressed={vista === v.id} disabled={cargando} on:click={() => elegir(v.id)}>
          {v.l}{#if conteo[v.n] != null}{" "}<span class="n">{conteo[v.n]}</span>{/if}
        </button>
      {/each}
    </div>
    {#if !cargando}<button type="button" class="sub-btn" on:click={() => dispatch("pedir", {})}>Refrescar</button>{/if}
  </div>

  {#if cargando && !hayTabla}
    <div class="centro"><Loader /></div>
  {:else}
    <div class="sub-card tarjeta">
      {#if hayTabla}
        <DataGrid
          {columns}
          data={info?.data ?? []}
          totalElements={info.totalElements}
          totalPages={info.totalPages}
          currentPage={info.currentPage}
          pageSize={info.pageSize}
          variant="modern"
          recargando={cargando}
          mensajeVacio={cargando ? null : `Ninguna orden con «${busqueda.buscar}» en esta vista.`}
          manualFiltering
          busqueda={busqueda.buscar}
          on:searchChange={(e) => consultar({ buscar: e.detail })}
          manualSorting
          sorting={busqueda.sorting}
          on:sortChange={(e) => consultar({ sorting: e.detail })}
          on:pageChange={(e) => dispatch("pedir", { pagina: e.detail, tam: info.pageSize })}
          on:sizeChange={(e) => dispatch("pedir", { pagina: 0, tam: e.detail })}
          on:action={(e) => (e.detail.type === "verDetalle" ? (detalle = e.detail.data) : dispatch("action", e.detail))}
          filaAccion="verDetalle"
        />
      {:else}
        <p class="no-data">{VACIO[vista]}</p>
      {/if}
    </div>
  {/if}
</div>

{#if detalle}
  <OrdenFlotaDetalle orden={detalle} {columns} extra={datosExtraOrden} on:close={() => (detalle = null)}
    on:ejecutar={() => { const data = detalle; detalle = null; dispatch("action", { type: "execute", data }); }} />
{/if}

<style>
  .barra { display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; }
  .n { font-size: 11.5px; font-weight: 700; opacity: 0.75; font-variant-numeric: tabular-nums; }
  .centro { display: flex; justify-content: center; padding: 48px; }
  .tarjeta { padding: 18px 20px; min-width: 0; }
  .no-data { margin: 0; font-size: 12px; color: #6b6964; }
</style>

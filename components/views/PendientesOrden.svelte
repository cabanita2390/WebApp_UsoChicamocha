<script>
  /**
   * «Pendientes» de Órdenes de trabajo: lo que está mal en máquinas, vehículos, motos y estaciones y todavía no tiene
   * orden, en una sola lista. La orden se crea desde aquí con el mismo formulario de cada módulo.
   */
  import { onDestroy, createEventDispatcher } from "svelte";
  import { data } from "../../stores/data.js";
  import { ui } from "../../stores/ui.js";
  import { alCambiarPendientes } from "../../stores/flotaEventos.js";
  import { substationAdmin } from "../../stores/substationAdmin.js";
  import { MODULOS, filtrarPendientes, contarPorModulo, filaParaOrden } from "../../utils/pendientesOrden.js";
  import { fechaHora } from "../../utils/cronograma.js";
  import Loader from "../shared/Loader.svelte";
  import ErrorCarga from "./subestaciones/ErrorCarga.svelte";
  import PieTabla from "./subestaciones/config/PieTabla.svelte";
  import CrearOrdenModal from "./subestaciones/ordenes/CrearOrdenModal.svelte";

  const dispatch = createEventDispatcher();
  let pendientes = null;
  let error = "";
  let aviso = "";
  let modulo = "";
  let soloMalo = false;
  let buscar = "";
  let pagina = 0;
  let tam = 20;
  let hallazgo = null;
  let abriendo = "";

  let pedido = 0;
  async function cargar() {
    const mio = ++pedido;
    error = "";
    try {
      const lista = await data.fetchPendientesOrden();
      if (mio !== pedido) return;
      pendientes = lista;
      dispatch("total", pendientes.length);
    } catch (e) {
      if (mio === pedido) error = e.message;
    }
  }
  cargar();
  // Una inspección, un hallazgo o una orden nuevos (de cualquier usuario o del móvil): la lista se pone al día sola.
  onDestroy(alCambiarPendientes(cargar));

  $: base = filtrarPendientes(pendientes ?? [], { soloMalo, buscar });
  $: conteos = contarPorModulo(base);
  $: filas = filtrarPendientes(base, { modulo });
  $: (modulo, soloMalo, buscar), (pagina = 0);
  // Al crear una orden la lista se acorta: no quedarse en una página que ya no existe.
  $: if (pagina > 0 && pagina * tam >= filas.length) pagina = Math.max(0, Math.ceil(filas.length / tam) - 1);
  $: visibles = filas.slice(pagina * tam, (pagina + 1) * tam);

  async function crear(p) {
    aviso = "";
    if (p.modulo === "ESTACION") {
      abriendo = p.clave;
      try {
        hallazgo = await substationAdmin.obtenerEjecucion(p.ejecucionId);
      } catch (e) {
        aviso = e.message;
      } finally {
        abriendo = "";
      }
      return;
    }
    const { fila, columna } = filaParaOrden(p);
    if (p.modulo === "MAQUINARIA") ui.openWorkOrderModal(fila, columna);
    else ui.openVehicleWorkOrderModal(fila, columna);
  }

  // El formulario de flota vive en App.svelte: al cerrarse (creada o cancelada) se vuelve a pedir la lista.
  let abierto = false;
  onDestroy(ui.subscribe((s) => {
    const ahora = !!(s.showWorkOrderModal || s.showVehicleWorkOrderModal);
    if (abierto && !ahora) cargar();
    abierto = ahora;
  }));

  function ordenCreada() {
    hallazgo = null;
    cargar();
  }
</script>

<div class="sub-mod">
  <div class="sub-head">
    <div class="sub-head-text">
      <h1 class="sub-title">Pendientes por orden de trabajo</h1>
      <p class="sub-subtitle">Lo que salió Malo o Regular en la última inspección de cada máquina, vehículo y moto, y los hallazgos de estaciones sin atender. Al crear la orden sale de esta lista.</p>
    </div>
  </div>

  <div class="barra">
    <div class="sub-seg" role="group" aria-label="Módulo">
      {#each MODULOS as m (m.id)}
        <button class:on={modulo === m.id} aria-pressed={modulo === m.id} on:click={() => (modulo = m.id)}>{m.varios} <strong>{conteos[m.id] ?? 0}</strong></button>
      {/each}
    </div>
    <label class="malo"><input type="checkbox" bind:checked={soloMalo} /> Solo lo malo</label>
    <input class="sub-buscar-tabla" type="search" placeholder="Buscar activo o área…" aria-label="Buscar" bind:value={buscar} />
  </div>

  {#if aviso}<p class="aviso" role="alert">{aviso}</p>{/if}

  {#if error && !pendientes}
    <ErrorCarga que="los pendientes" mensaje={error} on:reintentar={cargar} />
  {:else if !pendientes}
    <div class="centro"><Loader /></div>
  {:else}
    <div class="sub-card tabla">
      {#if !filas.length}
        <div class="sub-empty">{pendientes.length ? "Nada coincide con los filtros." : "No hay nada pendiente: todo lo reportado ya tiene orden."}</div>
      {:else}
        <div class="rueda">
          <table>
            <thead><tr><th>Módulo</th><th>Activo</th><th>Qué revisar</th><th>Estado</th><th>Reportado</th><th>Observaciones</th><th><span class="oculto">Acción</span></th></tr></thead>
            <tbody>
              {#each visibles as p (p.clave)}
                <tr>
                  <td>{MODULOS.find((m) => m.id === p.modulo)?.uno ?? p.modulo}</td>
                  <td><strong>{p.activo}</strong>{#if p.detalle}<span class="det">{p.detalle}</span>{/if}</td>
                  <td>{p.area ?? "—"}</td>
                  <td><span class="sub-badge {p.nivel === 'MALO' ? 'bad' : 'warn'}">{p.estado}</span></td>
                  <td>{p.modulo === "ESTACION" ? fechaHora(p.fecha).slice(0, 10) : fechaHora(p.fecha)}{#if p.reportadoPor}<span class="det">{p.reportadoPor}</span>{/if}</td>
                  <td class="obs" title={p.observaciones ?? ""}>{p.observaciones || "—"}</td>
                  <td class="accion"><button class="sub-btn chico" disabled={!!abriendo} on:click={() => crear(p)}>{abriendo === p.clave ? "Abriendo…" : "Crear orden"}</button></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <PieTabla bind:pagina bind:tam total={filas.length} />
      {/if}
    </div>
  {/if}

  {#if hallazgo}
    <CrearOrdenModal {hallazgo} on:close={() => (hallazgo = null)} on:creada={ordenCreada} />
  {/if}
</div>

<style>
  .barra { display: flex; align-items: center; gap: 10px 16px; flex-wrap: wrap; }
  .barra .sub-buscar-tabla { margin-left: auto; }
  .malo { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
  .centro { display: flex; justify-content: center; padding: 40px; }
  .aviso { margin: 0; color: #a12b2b; font-size: 13px; }
  .tabla { padding: 0; overflow: hidden; }
  .rueda { overflow-x: auto; }
  table { width: 100%; min-width: 920px; border-collapse: collapse; font-size: 13px; }
  th { padding: 10px 14px; text-align: left; font-size: 12px; font-weight: 600; color: #6b6964; border-bottom: 1px solid rgba(11, 11, 11, 0.08); }
  td { padding: 9px 14px; vertical-align: top; border-bottom: 1px solid rgba(11, 11, 11, 0.06); }
  .det { display: block; font-size: 12px; color: #6b6964; }
  .obs { max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .accion { text-align: right; white-space: nowrap; }
  .chico { padding: 6px 14px; font-size: 12.5px; }
  .oculto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
</style>

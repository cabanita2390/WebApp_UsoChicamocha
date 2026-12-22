<script>
  /**
   * Página «Por revisar» (Configuración › Por revisar): lo que los operarios escribieron a mano en el celular, en
   * una tabla con filtros por chip. Las referencias y los elementos se revisan donde viven (la lista o el conjunto:
   * es la misma acción que allí); los críticos escritos se marcan «Visto» aquí. Al terminar, la fila dice qué pasó.
   */
  import { push, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { RUTA_CONFIGURACION } from "../../../../utils/configuracion.js";
  import { rutaConjunto } from "../../../../utils/conjuntoPagina.js";
  import { FILTROS, filasPorRevisar, cuentas, parecidaDe, otrasOpcionesDe, confirmacionUnir, SIN_VIDA_UTIL, vidaInicialDe, cuerpoConfirmarRepuesto, notaPorRevisar } from "../../../../utils/porRevisar.js";
  import SelectVidaUtil from "./SelectVidaUtil.svelte";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";

  let cargando = true;
  let errorCarga = "";
  let datos = null;
  let filtro = "todo";
  /** Lo que ya se hizo en esta visita a la página: { [key]: «✓ Visto» }. */
  let hechos = {};

  $: filas = filasPorRevisar(datos);
  $: n = cuentas(datos);
  $: visibles = filas.filter((f) => filtro === "todo" || f.tipo === filtro);

  async function cargar() {
    errorCarga = "";
    try {
      datos = await substationAdmin.porRevisar();
      const pedido = new URLSearchParams($querystring ?? "").get("que");
      if (FILTROS.some((f) => f.id === pedido)) filtro = pedido;
    } catch (e) {
      errorCarga = e.message;
    } finally {
      cargando = false;
    }
  }

  let iniciado = false;
  $: if (esAdmin && !iniciado) {
    iniciado = true;
    cargar();
  }

  async function visto(f) {
    try {
      await substationAdmin.marcarCriticoVisto(f.item.ejecucionId);
      hechos = { ...hechos, [f.key]: "✓ Visto: ya no sale en esta lista" };
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  /** Fila que está pidiendo la vida útil antes de confirmar: { key, vida }. */
  let confirmando = null;

  /** «Confirmar»: el elemento queda tal como lo escribió el operario; el repuesto antes pide su vida útil. */
  function pedirConfirmar(f) {
    if (f.tipo === "ref") confirmando = { key: f.key, vida: vidaInicialDe(f) };
    else confirmar(f);
  }

  async function confirmar(f) {
    try {
      if (f.tipo === "ref") {
        await substationAdmin.confirmarRepuesto(f.item.id, cuerpoConfirmarRepuesto(f.escrito, confirmando?.vida ?? ""));
        confirmando = null;
      } else await substationAdmin.confirmarElemento(f.item.conjuntoElementoId);
      hechos = { ...hechos, [f.key]: f.tipo === "ref" ? "✓ Confirmada" : "✓ Confirmado" };
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  /** «Es «X»»: se une con la que ya existe; las visitas viejas quedan con esa. */
  async function unir(f, destino) {
    if (!destino) return;
    if (!confirm(confirmacionUnir(f.escrito, destino.nombre))) return;
    try {
      await substationAdmin.unirRepuesto(f.item.id, Number(destino.id));
      hechos = { ...hechos, [f.key]: `✓ Unida con «${destino.nombre}»` };
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  /** La referencia de una lista se revisa en la pestaña Repuestos; la pieza propia y el elemento, en su conjunto. */
  function revisar(f) {
    if (f.tipo === "ref" && f.item.listaId) {
      configuracionTab.set("rep");
      push(`${RUTA_CONFIGURACION}?lista=${f.item.listaId}&disciplina=${f.item.disciplina}`);
    } else {
      push(rutaConjunto(f.item.conjuntoId, { seccion: "partes" }));
    }
  }

  function irA(ruta) {
    push(ruta);
  }
  const migas = [{ label: "Configuración", ruta: RUTA_CONFIGURACION }, { label: "Por revisar" }];
  const cols = "minmax(0,1.2fr) 160px minmax(0,1.3fr) 160px 360px";
</script>

<EsperaDisciplinas recargar>
<PaginaConfig {migas} volverTexto="← Configuración" titulo="Por revisar"
  subtitulo="Lo que los operarios escribieron a mano en el celular. Revísalo para que la próxima vez lo elijan de la lista."
  {cargando} {errorCarga} que="lo que hay por revisar"
  on:volver={() => irA(RUTA_CONFIGURACION)} on:ir={(e) => irA(e.detail)} on:reintentar={() => { cargando = true; cargar(); }}>
  <div class="chips" role="group" aria-label="Qué ver">
    {#each FILTROS as f (f.id)}
      <button type="button" class="chip" class:on={filtro === f.id} aria-pressed={filtro === f.id} on:click={() => (filtro = f.id)}>
        {f.label} <span class="n">{n[f.id]}</span>
      </button>
    {/each}
  </div>
  <div class="sub-card scroll-x">
    <div class="sub-th" style="grid-template-columns:{cols}">
      <span>Lo escrito</span><span>Qué es</span><span>Dónde</span><span>Quién y cuándo</span><span>Qué hacer</span>
    </div>
    {#each visibles as f (f.key)}
      <div class="sub-tr" class:hecho={hechos[f.key]} style="grid-template-columns:{cols}" role="row" aria-label={f.escrito}>
        <span class="escrito">«{f.escrito}»</span>
        <span>{f.que}</span>
        <span>{f.donde}{#if f.va}<span class="gris"> · {f.va}</span>{/if}</span>
        <span class="gris">{f.quien || "—"}</span>
        <span>
          {#if hechos[f.key]}
            <span class="ok">{hechos[f.key]}</span>
          {:else if f.tipo === "crit"}
            <button type="button" class="sub-btn" on:click={() => visto(f)}>Visto</button>
          {:else if confirmando?.key === f.key}
            <span class="acciones vida">
              <span class="vida-etiqueta">¿Cada cuánto se cambia?</span>
              <SelectVidaUtil bind:value={confirmando.vida} sinLabel={SIN_VIDA_UTIL} ariaLabel="Se cambia cada, {f.escrito}" />
              <button type="button" class="sub-btn chico" on:click={() => confirmar(f)}>Guardar</button>
              <button type="button" class="enlace" on:click={() => (confirmando = null)}>Cancelar</button>
            </span>
          {:else}
            <span class="acciones">
              <button type="button" class="sub-btn chico" on:click={() => pedirConfirmar(f)}>Confirmar</button>
              {#if f.tipo === "ref" && parecidaDe(f)}
                <button type="button" class="sub-btn chico" on:click={() => unir(f, parecidaDe(f))}>Es «{parecidaDe(f).nombre}»</button>
              {/if}
              {#if f.tipo === "ref" && otrasOpcionesDe(f).length}
                <select class="sub-select chico" aria-label="Unir {f.escrito} con"
                  on:change={(e) => { const o = otrasOpcionesDe(f).find((x) => String(x.id) === e.currentTarget.value); e.currentTarget.value = ""; unir(f, o); }}>
                  <option value="">Es…</option>
                  {#each otrasOpcionesDe(f) as o (o.id)}<option value={String(o.id)}>Es «{o.nombre}»</option>{/each}
                </select>
              {/if}
              <button type="button" class="enlace" on:click={() => revisar(f)}>Corregir →</button>
            </span>
          {/if}
        </span>
      </div>
    {:else}
      <div class="sub-empty">{filtro === "todo" ? "✓ No hay nada por revisar." : "Nada de esto por revisar."}</div>
    {/each}
  </div>
  <span class="nota">{notaPorRevisar(filas)}</span>
</PaginaConfig>
</EsperaDisciplinas>

<style>
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-bottom: 12px;
  }
  .chip {
    all: unset;
    cursor: pointer;
    padding: 6px 12px;
    border: 1px solid #d8d6d1;
    border-radius: 999px;
    font-size: 14px;
    background: #fff;
  }
  .chip.on {
    border-color: #2a78d6;
    background: #e8f1fb;
    color: #1f5fae;
    font-weight: 600;
  }
  .chip:focus-visible,
  .enlace:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .n {
    margin-left: 4px;
    font-size: 12px;
    color: #52514e;
  }
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 900px;
  }
  .escrito {
    font-weight: 600;
  }
  .gris {
    color: #52514e;
  }
  .hecho {
    background: #f3faf3;
  }
  .ok {
    color: #1e5a1e;
    font-size: 13px;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-weight: 600;
    font-size: 13px;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .vida {
    flex-direction: column;
    align-items: flex-start;
  }
  .vida-etiqueta {
    font-size: 12.5px;
    color: #52514e;
  }
  .chico {
    max-width: 170px;
  }
  .nota {
    display: block;
    margin-top: 10px;
    font-size: 13px;
    color: #52514e;
  }
</style>

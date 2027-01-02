<script>
  import FechaInput from "../../../shared/FechaInput.svelte";
  import { atraparFoco } from "../../../../lib/atraparFoco.js";
  /**
   * Crear la orden de trabajo (OT-EB) que corrige un hallazgo: prioridad, plazo, operario,
   * «¿Qué actividad?» (una del catálogo o una escrita, de un solo uso) e instrucciones.
   */
  import { createEventDispatcher } from "svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { PRIORIDAD, prioridadSugerida, actividadParecida, fechaLimiteSugerida, isoLocal, faltaParaCrearOrden } from "../../../../utils/ordenes.js";
  import { fechaCorta } from "../../../../utils/cronograma.js";

  /** EjecucionResponse con el hallazgo. */
  export let hallazgo;

  const dispatch = createEventDispatcher();
  const hoy = isoLocal(new Date());
  // El servidor acepta hasta un año: un error de tecleo (2062) nunca saldría como vencida.
  const maximo = isoLocal(new Date(new Date().setDate(new Date().getDate() + 365)));
  const CUALQUIERA = "cualquiera";
  // «Otra (escribirla)»: la orden lleva una actividad de un solo uso (V61), que no queda en el catálogo.
  const OTRA = "otra";
  const LARGO_ACTIVIDAD = 200;

  let prioridad = prioridadSugerida(hallazgo.resultado);
  let fechaLimite = fechaLimiteSugerida(prioridad);
  let plazoTocado = false;
  let asignadoAId = "";
  let actividadId = "";
  let actividadTexto = "";
  let instrucciones = "";
  let operarios = [];
  let actividades = [];
  let cargando = true;
  let guardando = false;
  let error = "";

  // Al abrir (sin onMount: así también corre en los tests).
  cargarDatos();
  async function cargarDatos() {
    try {
      const [ops, acts] = await Promise.all([substationAdmin.operarios(), substationAdmin.listarActividades()]);
      operarios = ops;
      actividades = acts.filter((a) => a.activa && a.disciplina === hallazgo.disciplina);
      // La misma actividad del hallazgo; si fue un registro libre, la única de la disciplina. Si hay
      // varias, el admin elige (no se adivina por el nombre); si no hay ninguna, se escribe.
      const misma = actividades.find((a) => a.id === hallazgo.actividadId);
      const sugerida = misma ?? (actividades.length === 1 ? actividades[0] : null);
      actividadId = sugerida ? String(sugerida.id) : actividades.length ? "" : OTRA;
      if (operarios.length === 1) asignadoAId = String(operarios[0].id);
    } catch (e) {
      error = e.message;
    } finally {
      cargando = false;
    }
  }

  function cambiarPrioridad(p) {
    prioridad = p;
    if (!plazoTocado) fechaLimite = fechaLimiteSugerida(p);
  }

  $: esOtra = actividadId === OTRA;
  $: yaExiste = esOtra ? actividadParecida(actividadTexto, actividades) : null;
  function usarExistente() {
    actividadId = String(yaExiste.id);
    actividadTexto = "";
  }
  $: falta = faltaParaCrearOrden({ asignadoAId, actividadId, esOtra, actividadTexto, fechaLimite, hoy, maximo, instrucciones });
  $: valido = falta.length === 0;

  async function crear() {
    if (!valido || guardando) return;
    guardando = true;
    error = "";
    try {
      const orden = await substationAdmin.crearOrden({
        ejecucionOrigenId: hallazgo.id,
        prioridad,
        fechaLimite,
        // "cualquiera": la ven todos los operarios y queda a nombre del primero que la ejecute.
        asignadoAId: asignadoAId === CUALQUIERA ? null : Number(asignadoAId),
        paraCualquiera: asignadoAId === CUALQUIERA,
        ...(esOtra ? { actividadId: null, actividadTexto: actividadTexto.trim() } : { actividadId: Number(actividadId) }),
        instrucciones: instrucciones.trim(),
      });
      dispatch("creada", orden);
    } catch (e) {
      error = e.message;
    } finally {
      guardando = false;
    }
  }

  function onKeydown(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      cierreAccidental();
    }
  }

  // H-29: Escape o un clic afuera ya no borran lo escrito; con cambios solo cierran «Cancelar» o «×».
  $: sucio = !!instrucciones.trim() || !!actividadTexto.trim() || plazoTocado;
  function cierreAccidental() {
    if (!sucio) dispatch("close");
  }
</script>

<svelte:window on:keydown|capture={onKeydown} />

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="velo" on:click|self={cierreAccidental}>
  <div class="caja" role="dialog" aria-modal="true" aria-label="Crear orden de trabajo" use:atraparFoco>
    <div class="cab">
      <div>
        <div class="t">Crear orden de trabajo</div>
        <div class="s">{hallazgo.estacionNombre} · hallazgo del {fechaCorta(hallazgo.fecha)}</div>
      </div>
      <button class="x" aria-label="Cerrar" on:click={() => dispatch("close")}>✕</button>
    </div>

    <div class="cuerpo">
      <div class="hallazgo">
        <span class="lab">Qué se encontró</span>
        <span>{hallazgo.observaciones}</span>
        {#each (hallazgo.elementos ?? []).filter((m) => m.conHallazgo) as m}
          <span class="donde"><strong>{m.equipoNombre ?? m.conjuntoNombre ?? "Sin conjunto"} › {m.nombre}</strong>{m.hallazgoDetalle ? `: ${m.hallazgoDetalle}` : ""}</span>
        {/each}
        <span class="gris">{hallazgo.actividadNombre ?? hallazgo.descripcionLibre ?? ""} · {hallazgo.responsable} ·
          {hallazgo.evidencias?.length ?? 0} foto(s)</span>
      </div>

      {#if cargando}
        <p class="gris">Cargando operarios y actividades…</p>
      {:else}
        <div class="fila2">
          <div class="campo">
            <span class="lab">Prioridad</span>
            <div class="seg" role="group" aria-label="Prioridad">
              {#each Object.entries(PRIORIDAD) as [k, p]}
                <button type="button" class:on={prioridad === k} style={prioridad === k ? `color:${p.c};background:${p.bg};border-color:${p.c}` : ""}
                  on:click={() => cambiarPrioridad(k)}>{p.l}</button>
              {/each}
            </div>
          </div>
          <label class="campo">
            <span class="lab req">Fecha límite</span>
            <FechaInput min={hoy} max={maximo} bind:value={fechaLimite} on:input={() => (plazoTocado = true)} />
          </label>
        </div>

        <div class="fila2">
          <label class="campo">
            <span class="lab req">Asignar a</span>
            <select bind:value={asignadoAId}>
              <option value="">Elegir operario…</option>
              <option value={CUALQUIERA}>Cualquier operario (el primero que la tome)</option>
              {#each operarios as o (o.id)}<option value={String(o.id)}>{o.nombre}</option>{/each}
            </select>
            {#if asignadoAId === CUALQUIERA}<span class="gris">Le aparece a todos los operarios; queda a nombre de quien la registre.</span>{/if}
            {#if !operarios.length}<span class="aviso">No hay operarios activos para asignar.</span>{/if}
          </label>
          <label class="campo">
            <span class="lab req">¿Qué actividad?</span>
            <select bind:value={actividadId}>
              {#if actividadId === ""}<option value="">Elegir actividad…</option>{/if}
              {#each actividades as a (a.id)}<option value={String(a.id)}>{a.nombre}</option>{/each}
              <option value={OTRA}>Otra (escribirla)…</option>
            </select>
            {#if esOtra}
              <input type="text" maxlength={LARGO_ACTIVIDAD} bind:value={actividadTexto} aria-label="Actividad escrita"
                placeholder="Ej.: Cambio de la válvula de pie" />
              {#if yaExiste}
                <span class="aviso ya-existe" role="status">Ya existe «{yaExiste.nombre}»: elígela de la lista.
                  <button type="button" class="enlace" on:click={usarExistente}>Usar «{yaExiste.nombre}»</button></span>
              {/if}
              <span class="gris">Se usa solo en esta orden: no queda en la lista de actividades.</span>
            {/if}
          </label>
        </div>

        <label class="campo">
          <span class="lab req">Instrucciones para el operario</span>
          <textarea rows="4" maxlength="2000" bind:value={instrucciones}
            placeholder="Qué hay que hacer, materiales, precauciones…"></textarea>
        </label>
        <p class="gris">Los campos con * son obligatorios. La orden aparece en el móvil en "Prioritarias". Cuando la registren, queda por verificar aquí.</p>
      {/if}

      {#if error}<div class="error" role="alert">{error}</div>{/if}
    </div>

    <div class="pie">
      {#if !cargando && falta.length}<span class="falta" role="status">Falta: {falta.join(", ")}</span>{/if}
      <button class="sec" on:click={() => dispatch("close")}>Cancelar</button>
      <button class="prim" disabled={!valido || guardando} on:click={crear}>{guardando ? "Creando…" : "Crear orden"}</button>
    </div>
  </div>
</div>

<style>
  .fecha-ayuda {
    font-size: 12px;
    color: #52514e;
  }
  .velo {
    position: fixed;
    inset: 0;
    z-index: 1100;
    background: rgba(11, 11, 11, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }
  .caja {
    width: 620px;
    max-width: 100%;
    max-height: calc(100vh - 40px);
    display: flex;
    flex-direction: column;
    background: #fff;
    border-radius: 14px;
    box-shadow: 0 12px 40px rgba(11, 11, 11, 0.2);
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    color: #0b0b0b;
  }
  .cab {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 18px 22px;
    border-bottom: 1px solid #f0f0ef;
  }
  .t {
    font-size: 16px;
    font-weight: 650;
  }
  .s,
  .gris {
    font-size: 12.5px;
    /* Antes #898781 (3,5:1 sobre blanco y menos sobre el rosado del hallazgo). */
    color: #5f5e5a;
  }
  .x {
    all: unset;
    cursor: pointer;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: #f5f6f8;
    color: #52514e;
  }
  .cuerpo {
    padding: 18px 22px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .hallazgo {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border-radius: 10px;
    background: #fbeaea;
    font-size: 13px;
  }
  .lab {
    font-size: 11.5px;
    font-weight: 650;
    color: #52514e;
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }
  .req::after {
    content: " *";
    color: #d03b3b;
  }
  .fila2 {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
  }
  @media (max-width: 560px) {
    .fila2 {
      grid-template-columns: 1fr;
    }
  }
  .campo {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }
  select,
  input,
  textarea {
    font: inherit;
    font-size: 13px;
    padding: 8px 10px;
    border: 1px solid rgba(11, 11, 11, 0.16);
    border-radius: 8px;
    background: #fff;
    color: #0b0b0b;
    box-sizing: border-box;
    width: 100%;
  }
  textarea {
    resize: vertical;
  }
  .seg {
    display: flex;
    gap: 6px;
  }
  .seg button {
    flex: 1;
    padding: 8px 0;
    border-radius: 8px;
    border: 1px solid rgba(11, 11, 11, 0.16);
    background: #fff;
    font: inherit;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
  }
  .aviso,
  .error {
    font-size: 12.5px;
    color: #d03b3b;
  }
  .error {
    background: #fbeaea;
    padding: 10px 12px;
    border-radius: 8px;
  }
  .pie {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 14px 22px;
    border-top: 1px solid #f0f0ef;
  }
  .prim,
  .sec {
    font: inherit;
    font-size: 13px;
    font-weight: 650;
    border-radius: 999px;
    padding: 9px 18px;
    cursor: pointer;
  }
  .prim {
    background: #2a78d6;
    color: #fff;
    border: 0;
  }
  .prim:disabled {
    background: #a9c6ea;
    cursor: default;
  }
  .sec {
    background: #fff;
    border: 1px solid rgba(11, 11, 11, 0.14);
    color: #0b0b0b;
  }
  .falta {
    margin-right: auto;
    align-self: center;
    font-size: 12.5px;
    color: #7a5000;
  }
  .ya-existe {
    color: #7a5000;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    color: #2a78d6;
    font-weight: 650;
    text-decoration: underline;
  }
  .donde {
    font-size: 13px;
  }
</style>

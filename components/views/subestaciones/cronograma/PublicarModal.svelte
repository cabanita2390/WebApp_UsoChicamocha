<script>
  import { atraparFoco } from "../../../../lib/atraparFoco.js";
  import { createEventDispatcher } from "svelte";
  import { MESES } from "../../../../config/subestaciones.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";

  export let anio;
  /** Año actual del servidor: los cambios de otro año llevan el año en la línea (mockup). */
  export let anioActual;
  /** publicar · solicitar (el supervisor modifica algo ya publicado) · responder (el administrador revisa la solicitud). */
  export let modo = "publicar";
  /** Ya hubo una publicación este año: esto es una modificación y se pregunta por qué. */
  export let esModificacion = false;
  /** La solicitud que se responde (modo responder). */
  export let solicitud = null;

  const LARGO = 500;
  let comentario = "";
  let rechazando = false;
  $: solicita = modo === "solicitar";
  $: responde = modo === "responder";
  $: titulo = solicita ? "Pedir aprobación de los cambios" : responde ? "Aprobar los cambios del cronograma" : "Publicar cronograma a móvil";
  $: faltaComentario = (solicita || rechazando) && !comentario.trim();

  const dispatch = createEventDispatcher();

  let resumen = null;
  let error = "";
  let publicando = false;

  substationAdmin
    .resumenBorrador(anio)
    .then((r) => (resumen = r))
    .catch((e) => (error = e.message));

  const etiqueta = (c) => `${c.mes == null ? "Sin mes" : MESES[c.mes - 1]}${anio !== anioActual ? ` ${anio}` : ""}${c.tipo === "ALTA" && c.semana ? ` (semana ${c.semana})` : ""} · ${c.actividadNombre}`;
  const nombreSemana = (s) => (s ? `semana ${s}` : "sin semana");

  $: lineas = (resumen?.porEstacion ?? []).map((e) => {
    const altas = e.cambios.filter((c) => c.tipo === "ALTA").map(etiqueta);
    const bajas = e.cambios.filter((c) => c.tipo === "BAJA").map(etiqueta);
    const semanas = e.cambios.filter((c) => c.tipo === "SEMANA")
      .map((c) => `${etiqueta(c)}: ${nombreSemana(c.semanaAntes)} → ${nombreSemana(c.semana)}`);
    return {
      nombre: e.estacionNombre,
      altas: altas.length ? `+${altas.length} · ${altas.join(", ")}` : "",
      bajas: bajas.length ? `−${bajas.length} · ${bajas.join(", ")}` : "",
      semanas: semanas.length ? `Cambian de semana: ${semanas.join(", ")}` : "",
    };
  });

  async function enviar(accion) {
    // Un doble clic llega antes de que el botón se pinte deshabilitado.
    if (publicando || faltaComentario) return;
    publicando = true;
    error = "";
    try {
      const texto = comentario.trim() || null;
      if (accion === "publicar") dispatch("publicado", await substationAdmin.publicar(anio, texto));
      else if (accion === "solicitar") dispatch("solicitado", await substationAdmin.solicitarPublicacion(anio, texto));
      else if (accion === "aprobar") dispatch("publicado", await substationAdmin.responderSolicitud(solicitud.id, "aprobar", texto));
      else dispatch("rechazado", await substationAdmin.responderSolicitud(solicitud.id, "rechazar", texto));
    } catch (e) {
      error = e.message;
    } finally {
      publicando = false;
    }
  }

  function onKeydown(e) {
    if (e.key === "Escape") dispatch("close");
  }
</script>

<svelte:window on:keydown={onKeydown} />

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="sub-overlay" on:click|self={() => dispatch("close")}>
  <div class="modal" role="dialog" aria-modal="true" aria-label={titulo} use:atraparFoco>
    <div class="head">
      <div class="t">{titulo}</div>
      <div class="s">
        {#if solicita}El cronograma ya está publicado: un administrador debe aprobar los cambios para que lleguen a los técnicos.
        {:else if responde}Los pidió {solicitud.solicitadaPor}. Al aprobar llegan a los técnicos.
        {:else}Revise los cambios antes de enviarlos a los técnicos.{/if}
      </div>
      {#if responde}<div class="porque"><strong>Por qué:</strong> {solicitud.comentario}</div>{/if}
    </div>
    <div class="kpis">
      <div class="kpi"><div class="kl">Citas nuevas</div><div class="kv verde">+{resumen?.altas ?? 0}</div></div>
      <div class="kpi"><div class="kl">Citas quitadas</div><div class="kv rojo">−{resumen?.bajas ?? 0}</div></div>
      {#if resumen?.semanas}<div class="kpi"><div class="kl">Cambian de semana</div><div class="kv">{resumen.semanas}</div></div>{/if}
      <div class="kpi"><div class="kl">Estaciones afectadas</div><div class="kv">{resumen?.estacionesAfectadas ?? 0}</div></div>
    </div>
    <div class="lineas">
      {#if !resumen && !error}<div class="cargando">Cargando cambios…</div>{/if}
      {#each lineas as l}
        <div class="linea">
          <strong>{l.nombre}</strong>
          <span class="cambios">
            {#if l.altas}<span class="verde">{l.altas}</span>{/if}
            {#if l.bajas}<span class="rojo">{l.bajas}</span>{/if}
            {#if l.semanas}<span>{l.semanas}</span>{/if}
          </span>
        </div>
      {/each}
      {#if error}<div class="error" role="alert">{error}</div>{/if}
    </div>
    {#if solicita || rechazando || (modo === "publicar" && esModificacion)}
      <label class="motivo">
        <span>{rechazando ? "¿Por qué no se aprueba?" : "¿Por qué se modifica el cronograma?"}{#if !solicita && !rechazando} <em>(opcional)</em>{/if}</span>
        <textarea rows="2" maxlength={LARGO} bind:value={comentario}
          placeholder={rechazando ? "Lo leerá quien pidió los cambios" : "Ej.: la bomba 2 de Ayalas entró en reparación"}></textarea>
      </label>
    {/if}
    <div class="pie">
      <span class="nota">Se registra en el historial con su usuario.</span>
      <div class="botones">
        {#if rechazando}
          <button class="sec-btn" on:click={() => ((rechazando = false), (comentario = ""))}>Volver</button>
          <button class="primario malo" disabled={publicando || faltaComentario} on:click={() => enviar("rechazar")}>No aprobar</button>
        {:else}
          <button class="sec-btn" on:click={() => dispatch("close")}>{responde ? "Cerrar" : "Seguir editando"}</button>
          {#if responde}<button class="sec-btn" disabled={publicando} on:click={() => (rechazando = true)}>No aprobar…</button>{/if}
          <button class="primario" disabled={publicando || faltaComentario || !resumen || resumen.altas + resumen.bajas + (resumen.semanas ?? 0) === 0}
            on:click={() => enviar(solicita ? "solicitar" : responde ? "aprobar" : "publicar")}>{solicita ? "Pedir aprobación" : responde ? "Aprobar y publicar" : "Publicar a móvil"}</button>
        {/if}
      </div>
    </div>
  </div>
</div>

<style>
  .sub-overlay {
    z-index: 1060;
  }
  .modal {
    width: 560px;
    max-width: 100%;
    max-height: 86vh;
    display: flex;
    flex-direction: column;
    background: #fff;
    border-radius: 12px;
    box-shadow: 0 12px 40px rgba(11, 11, 11, 0.2);
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    color: #0b0b0b;
  }
  .head {
    padding: 18px 22px 12px;
    border-bottom: 1px solid rgba(11, 11, 11, 0.08);
  }
  .t {
    font-size: 17px;
    font-weight: 650;
  }
  .s {
    font-size: 13px;
    color: #52514e;
    margin-top: 3px;
  }
  .kpis {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    border-bottom: 1px solid rgba(11, 11, 11, 0.08);
  }
  .kpi {
    padding: 14px 22px;
  }
  .kpi + .kpi {
    border-left: 1px solid rgba(11, 11, 11, 0.06);
  }
  .kl {
    font-size: 12px;
    color: #898781;
  }
  .kv {
    font-size: 22px;
    font-weight: 650;
  }
  .verde {
    color: #006300;
  }
  .rojo {
    color: #d03b3b;
  }
  .lineas {
    flex: 1;
    overflow: auto;
    padding: 6px 0;
  }
  .cargando {
    padding: 12px 22px;
    font-size: 13px;
    color: #898781;
  }
  .linea {
    display: grid;
    grid-template-columns: 150px minmax(0, 1fr);
    gap: 12px;
    padding: 8px 22px;
    font-size: 13px;
    border-bottom: 1px solid rgba(11, 11, 11, 0.04);
  }
  .linea strong {
    font-weight: 600;
  }
  .cambios {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .error {
    padding: 8px 22px;
    font-size: 12.5px;
    color: #d03b3b;
  }
  .pie {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 14px 22px;
    border-top: 1px solid rgba(11, 11, 11, 0.08);
  }
  .nota {
    font-size: 12px;
    color: #898781;
    flex: 1;
    min-width: 0;
  }
  .porque {
    margin-top: 8px;
    padding: 8px 12px;
    border-radius: 8px;
    background: #f1f6fd;
    font-size: 13px;
    overflow-wrap: anywhere;
  }
  .motivo {
    display: flex;
    flex-direction: column;
    gap: 5px;
    flex-shrink: 0;
    padding: 12px 22px 14px;
    font-size: 13px;
    font-weight: 600;
  }
  .motivo em {
    font-style: normal;
    font-weight: 400;
    color: #52514e;
  }
  .motivo textarea {
    border: 1px solid rgba(11, 11, 11, 0.2);
    border-radius: 8px;
    padding: 8px 10px;
    font: inherit;
    font-weight: 400;
    resize: vertical;
  }
  .primario.malo:not(:disabled) {
    background: #d03b3b;
  }
  .botones {
    display: flex;
    gap: 8px;
  }
  .sec-btn {
    background: #fff;
    color: #0b0b0b;
    border: 1px solid rgba(11, 11, 11, 0.12);
    border-radius: 999px;
    padding: 9px 20px;
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
    font-family: inherit;
  }
  .primario {
    background: #2a78d6;
    color: #fff;
    border: 0;
    border-radius: 999px;
    padding: 9px 20px;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
    font-family: inherit;
  }
  .primario:disabled {
    background: #a9c6ea;
    cursor: not-allowed;
  }
</style>

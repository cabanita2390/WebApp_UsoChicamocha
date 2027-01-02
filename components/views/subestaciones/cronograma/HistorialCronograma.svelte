<script>
  /** Qué se ha publicado en el año, quién, y por qué; y las solicitudes del supervisor con su respuesta. */
  import { createEventDispatcher } from "svelte";
  import { atraparFoco } from "../../../../lib/atraparFoco.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { fechaHora, textoCambios, historialDelAnio } from "../../../../utils/cronograma.js";

  export let anio;
  const dispatch = createEventDispatcher();
  let filas = null;
  let error = "";
  /** Con más cambios que estos, la entrada arranca cerrada (la primera publicación del año trae cientos). */
  const ABIERTOS = 12;

  Promise.all([substationAdmin.publicaciones(anio), substationAdmin.solicitudesCronograma(anio), substationAdmin.cambiosCronograma(anio)])
    .then(([p, s, c]) => (filas = historialDelAnio(p, s, c)))
    .catch((e) => (error = e.message));
</script>

<svelte:window on:keydown={(e) => e.key === "Escape" && dispatch("close")} />

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="sub-overlay" on:click|self={() => dispatch("close")}>
  <div class="modal" role="dialog" aria-modal="true" aria-label="Historial del cronograma {anio}" use:atraparFoco>
    <div class="head"><strong>Historial del cronograma {anio}</strong><button class="x" aria-label="Cerrar" on:click={() => dispatch("close")}>×</button></div>
    <div class="cuerpo">
      {#if error}<p class="error" role="alert">{error}</p>
      {:else if !filas}<p class="gris">Cargando…</p>
      {:else}
        {#each filas as f (f.clave)}
          <article>
            <div class="l1"><span class="sub-badge {f.clase}">{f.titulo}</span><span class="gris">{fechaHora(f.fecha)} · {f.quien}</span></div>
            {#if f.detalle.length}
              <details open={f.detalle.length <= ABIERTOS}>
                <summary>{textoCambios(f)}</summary>
                <ul>
                  {#each f.detalle as d}<li class={d.tipo}><strong>{d.estacion}</strong> · {d.actividad}: {d.texto}</li>{/each}
                </ul>
              </details>
            {:else}<div>{textoCambios(f)}{#if f.altas || f.bajas || f.semanas}{" "}<span class="gris">· no quedó guardado cuáles</span>{/if}</div>{/if}
            {#if f.aprobacion}<div><strong>{f.aprobacion}</strong></div>{/if}
            {#if f.comentario}<div class="porque">Por qué: {f.comentario}</div>{:else if f.sinMotivo}<div class="gris">Por qué: no se escribió el motivo</div>{/if}
            {#if f.respuesta}<div class="porque">Respuesta: {f.respuesta}</div>{/if}
          </article>
        {:else}<p class="gris">Todavía no se ha publicado nada de {anio}.</p>{/each}
      {/if}
    </div>
  </div>
</div>

<style>
  .sub-overlay { z-index: 1060; }
  .modal { width: 600px; max-width: 100%; max-height: 86vh; display: flex; flex-direction: column; background: #fff; border-radius: 12px; box-shadow: 0 12px 40px rgba(11, 11, 11, 0.2); color: #0b0b0b; font-size: 13px; }
  .head { display: flex; justify-content: space-between; padding: 16px 22px; border-bottom: 1px solid rgba(11, 11, 11, 0.08); font-size: 16px; }
  .x { all: unset; cursor: pointer; font-size: 20px; color: #52514e; }
  .cuerpo { overflow: auto; padding: 4px 22px 16px; }
  article { padding: 12px 0; border-bottom: 1px solid rgba(11, 11, 11, 0.06); display: flex; flex-direction: column; gap: 4px; overflow-wrap: anywhere; }
  .l1 { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  summary { cursor: pointer; }
  ul { margin: 6px 0 2px; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; }
  li { padding-left: 10px; border-left: 3px solid #2a78d6; }
  li.ALTA { border-left-color: #0a7a2f; }
  li.BAJA { border-left-color: #d03b3b; }
  .gris { color: #52514e; }
  .porque { background: #f7f7f5; border-radius: 6px; padding: 6px 10px; }
  .error { color: #d03b3b; }
</style>

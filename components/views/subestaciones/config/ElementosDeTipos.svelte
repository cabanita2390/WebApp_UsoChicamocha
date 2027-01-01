<script>
  /**
   * Los elementos de un conjunto que vienen de los tipos de equipo, en el mismo listado que los propios (28/12): una
   * tabla por tipo, con lo que se mide, sus piezas y si pregunta cómo está. Solo lectura: se editan en el tipo.
   */
  import { createEventDispatcher } from "svelte";
  import { textoVidaUtil, destinoTexto } from "../../../../utils/conjuntoPagina.js";

  /** elementosPorTipo(...) con cuántos equipos del conjunto lo tienen: [{ tipoEquipoId, nombre, equipos, elementos }]. */
  export let grupos = [];
  export let conRepuestos = false;
  export let esPar = false;

  const dispatch = createEventDispatcher();
  const nombres = (lista) => (lista ?? []).map((x) => x.nombre).join(", ");
</script>

<div class="de-tipos" role="group" aria-label="Vienen de tipos de equipo">
  <span class="titulo">Elementos de los tipos de equipo</span>
  <span class="sub-field-hint">Es lo que se les pregunta a los equipos que ya tienen tipo. Se cambian en el tipo, no aquí, y el cambio llega a todos sus equipos.</span>
  {#each grupos as g (g.tipoEquipoId)}
    <div class="grupo">
      <div class="grupo-cab">
        <strong>{g.nombre}</strong>
        <span class="gris">{g.equipos} {g.equipos === 1 ? "equipo" : "equipos"} · {g.elementos.length} {g.elementos.length === 1 ? "elemento" : "elementos"}</span>
        <span class="espacio"></span>
        <button type="button" class="sub-btn chico" aria-label="Editar el tipo {g.nombre}" on:click={() => dispatch("abrir", g.tipoEquipoId)}>Editar en el tipo →</button>
      </div>
      <div class="scroll-x">
        <table class="tabla" aria-label="Elementos de {g.nombre}">
          <thead><tr>
            <th>Elemento</th>
            {#if esPar}<th class="c-de">¿De quién es?</th>{/if}
            <th class="c-lista">Se mide</th>
            {#if conRepuestos}<th class="c-lista">Piezas</th>{/if}
            <th class="c-det">Pregunta cómo está</th>
          </tr></thead>
          <tbody>
            {#each g.elementos as e (`${e.id}-${e.tipoComponenteId}`)}
              <tr>
                <td><span class="nombre">{e.nombre}</span>
                  {#if e.pasoPropio}<span class="sub-badge neu" title="El celular lo pregunta en su propio paso">Paso propio</span>{/if}
                  {#if conRepuestos && textoVidaUtil(e)}<span class="vida">Cambio total: {textoVidaUtil(e)}</span>{/if}</td>
                {#if esPar}<td>{e.destino ? destinoTexto(e.destino) : "—"}</td>{/if}
                <td>{nombres(e.medidas) || "—"}</td>
                {#if conRepuestos}<td>{nombres(e.repuestos) || "—"}</td>{/if}
                <td class="c-det">{e.pideDetalle && !e.pasoPropio ? "Sí" : "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
  {/each}
</div>

<style>
  .de-tipos { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; padding-top: 16px; border-top: 1px solid #ebe9e4; }
  .titulo { font-size: 14px; font-weight: 700; }
  .grupo { border: 1px solid #ece9e4; border-radius: 10px; overflow: hidden; }
  .grupo-cab { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 12px; background: #f6f5f2; font-size: 14px; }
  .espacio { flex: 1; }
  .gris { color: #6b6a66; font-size: 13px; }
  .chico { padding: 4px 12px; }
  .scroll-x { overflow-x: auto; }
  .tabla { width: 100%; min-width: 640px; border-collapse: collapse; font-size: 13px; }
  .tabla th { text-align: left; font-size: 11.5px; font-weight: 600; color: #6b6a66; background: #faf9f7; padding: 7px 12px; white-space: nowrap; }
  .tabla td { padding: 9px 12px; border-top: 1px solid #f1efeb; vertical-align: top; }
  .nombre { font-weight: 600; }
  .vida { display: block; font-size: 12px; color: #52514e; margin-top: 2px; }
  .c-de { width: 130px; }
  .c-lista { width: 24%; }
  .tabla .c-det { width: 130px; text-align: center; }
</style>

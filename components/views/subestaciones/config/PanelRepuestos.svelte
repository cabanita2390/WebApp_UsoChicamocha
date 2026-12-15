<script>
  /**
   * Los repuestos de un elemento del conjunto (y cada cuánto se cambia completo), abiertos debajo de su fila en
   * ElementosDelConjunto. Lo escrito por un operario con «Otro» sale «Por revisar»: se deja como nuevo o se une
   * con uno que ya existe (eso lo hace el padre, porque se guarda ya en el servidor).
   */
  import { opcionesVidaUtil, UNIDADES } from "../../../../utils/hojaVida.js";
  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher();

  /** { nombre, vida, repuestos: [{ id, nombre, unidad, vida, provisional }] } */
  export let elemento;

  export function agregar() {
    elemento = { ...elemento, repuestos: [...(elemento.repuestos ?? []), { id: null, nombre: "", unidad: "unidad", vida: "", provisional: false }] };
  }

  function quitar(j) {
    elemento = { ...elemento, repuestos: elemento.repuestos.filter((_, k) => k !== j) };
  }

  /** «Dejarlo como nuevo»: al guardar queda revisado (el back lo marca así al recibirlo en la lista). */
  function aceptar(j) {
    elemento.repuestos[j].provisional = false;
    elemento = elemento;
  }

  const otrosConfirmados = (r) => elemento.repuestos.filter((o) => o.id && !o.provisional && o.id !== r.id);
</script>

<div class="reps">
  <span class="reps-titulo">Repuestos de «{elemento.nombre}»</span>
  <span class="sub-field-hint">
    Piezas que se cambian en este elemento. En la visita el operario las ve como botones en el paso «Repuestos»,
    junto con «Se cambió completo» y «Otro». Los repuestos son opcionales.
  </span>
  <div class="rep-cab" aria-hidden="true">
    <span>Nombre del repuesto</span><span>Se cambia cada</span><span>Unidad</span><span></span>
  </div>
  <div class="rep rep-completo">
    <div class="rep-fila">
      <span class="completo-txt">
        Se cambió completo («{elemento.nombre}»)
        <span class="sub-field-hint">Cuando el operario cambia el elemento entero.</span>
      </span>
      <select class="sub-select" bind:value={elemento.vida} aria-label="Se cambia cada, elemento completo {elemento.nombre}">
        {#each opcionesVidaUtil(elemento.vida) as o}<option value={o.value}>{o.label}</option>{/each}
      </select>
      <span></span><span></span>
    </div>
  </div>
  {#each elemento.repuestos ?? [] as r, j (r.id ?? `n${j}`)}
    <div class="rep" class:revisar={r.provisional}>
      {#if r.provisional}
        <span class="rep-aviso"><strong>Por revisar:</strong> lo escribió un operario con «Otro». ¿Es uno de los que ya existen?</span>
      {/if}
      <div class="rep-fila">
        <!-- svelte-ignore a11y-autofocus -->
        <input class="sub-input" bind:value={r.nombre} maxlength="200" placeholder="Ej. Terminal de ojo 4/0"
          aria-label="Nombre del repuesto" autofocus={!r.id && !r.nombre} />
        {#if r.provisional}
          <span class="rep-acciones">
            {#if otrosConfirmados(r).length}
              <select class="sub-select" aria-label="Unir con" on:change={(e) => dispatch("unir", { j, destinoId: e.currentTarget.value })}>
                <option value="">Es…</option>
                {#each otrosConfirmados(r) as o (o.id)}
                  <option value={o.id}>Es «{o.nombre}»</option>
                {/each}
              </select>
            {/if}
            <button type="button" class="sub-btn" on:click={() => aceptar(j)}>Dejarlo como nuevo</button>
          </span>
        {:else}
          <select class="sub-select" bind:value={r.vida} aria-label="Se cambia cada">
            {#each opcionesVidaUtil(r.vida) as o}<option value={o.value}>{o.label}</option>{/each}
          </select>
          <select class="sub-select" bind:value={r.unidad} aria-label="Unidad">
            {#each UNIDADES.includes(r.unidad) ? UNIDADES : [...UNIDADES, r.unidad] as u}<option value={u}>{u}</option>{/each}
          </select>
        {/if}
        <button type="button" class="quitar" aria-label="Quitar repuesto {r.nombre}" title="Quitar repuesto"
          on:click={() => quitar(j)}>Quitar</button>
      </div>
    </div>
  {/each}
  <button type="button" class="sub-btn agregar-rep" on:click={agregar}>+ Agregar otro repuesto</button>
</div>

<style>
  .reps {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px 14px 74px;
  }
  .reps-titulo {
    font-size: 13px;
    font-weight: 600;
  }
  .rep-cab,
  .rep-fila {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 150px 110px 56px;
    gap: 8px;
    align-items: center;
  }
  .rep-cab {
    font-size: 11.5px;
    color: #6b6a66;
  }
  .rep {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .rep-completo {
    padding-bottom: 6px;
    border-bottom: 1px solid #e3e8f0;
  }
  .completo-txt {
    display: flex;
    flex-direction: column;
    font-size: 13px;
  }
  .rep.revisar {
    padding: 8px 10px;
    border-radius: 8px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
  }
  .rep-acciones {
    grid-column: 2 / 4;
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .rep-aviso {
    font-size: 12px;
    color: #7a5000;
  }
  .agregar-rep {
    align-self: flex-start;
  }
  .quitar {
    all: unset;
    cursor: pointer;
    color: #6b6a66;
    font-size: 12.5px;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .quitar:hover {
    color: #b42318;
    text-decoration: underline;
  }
  .quitar:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
</style>

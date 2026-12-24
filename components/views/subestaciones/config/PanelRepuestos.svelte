<script>
  /**
   * Los repuestos de un elemento del conjunto (y cada cuánto se cambia completo), abiertos debajo de su fila en
   * ElementosDelConjunto. Lo escrito por un operario con «Otro» sale «Por revisar»: se deja como nuevo o se une
   * con uno que ya existe (eso lo hace el padre, porque se guarda ya en el servidor).
   */
  import { UNIDADES } from "../../../../utils/hojaVida.js";
  import SelectVidaUtil from "./SelectVidaUtil.svelte";
  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher();

  /** { nombre, vida, repuestos: [{ id, nombre, unidad, vida, provisional }] } */
  export let elemento;
  /** El nombre que sale en «Cambio total de …»; por defecto el del elemento (un componente de tipo lo trae en `descripcion`). */
  export let nombre = undefined;
  $: nombreMostrado = nombre ?? elemento.nombre;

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
  <span class="sub-field-hint">
    Piezas que se cambian en este elemento. En la visita el operario las ve como botones en el paso «Repuestos»,
    junto con «Cambio total» y «Otro». Los repuestos son opcionales.
  </span>
  <div class="rep-cab" aria-hidden="true">
    <span>Nombre del repuesto</span><span>Se cambia cada</span><span>Unidad</span><span></span>
  </div>
  <div class="rep rep-completo">
    <div class="rep-fila">
      <span class="completo-txt">
        Cambio total de «{nombreMostrado}»
        <span class="sub-field-hint">Cuando el operario cambia el elemento entero, no solo una pieza. Lo que se le había cambiado antes queda reemplazado.</span>
      </span>
      <SelectVidaUtil bind:value={elemento.vida} ariaLabel="Se cambia cada, cambio total de {nombreMostrado}" />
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
              <select class="sub-select" aria-label="Unir con" on:change={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ""; dispatch("unir", { j, destinoId: v }); }}>
                <option value="">Es…</option>
                {#each otrosConfirmados(r) as o (o.id)}
                  <option value={o.id}>Es «{o.nombre}»</option>
                {/each}
              </select>
            {/if}
            <button type="button" class="sub-btn" on:click={() => aceptar(j)}>Dejarlo como nuevo</button>
          </span>
        {:else}
          <SelectVidaUtil bind:value={r.vida} />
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
    padding: 4px 0 0;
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

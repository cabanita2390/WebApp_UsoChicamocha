<script>
  /**
   * Lo que el operario mide al marcar un elemento (D13), abierto debajo de su fila en ElementosDelConjunto:
   * nombre, tipo (número / sí-no / opción), unidad y rango u opciones, en el orden en que se piden.
   */
  import { medidaDe, problemaMedida } from "../../../../utils/conjuntoPagina.js";

  /** { nombre, medidas: [ver medidaDe en utils/conjuntoPagina.js] } */
  export let elemento;
  /** Grupos («¿Antes o después?») ya usados en el conjunto, para elegir en vez de escribir otra vez. */
  export let grupos = [];

  // Una lista de sugerencias por panel (los id deben ser únicos en la página).
  const idGrupos = `grupos-medida-${Math.random().toString(36).slice(2, 8)}`;

  const TIPOS_MEDIDA = [
    { value: "NUMERO", label: "Número" },
    { value: "SI_NO", label: "Sí o No" },
    { value: "OPCION", label: "Una opción" },
  ];

  export function agregar() {
    elemento = { ...elemento, medidas: [...(elemento.medidas ?? []), medidaDe()] };
  }

  function quitar(j) {
    elemento = { ...elemento, medidas: elemento.medidas.filter((_, k) => k !== j) };
  }

  function mover(j, paso) {
    const k = j + paso;
    const medidas = [...(elemento.medidas ?? [])];
    if (k < 0 || k >= medidas.length) return;
    [medidas[j], medidas[k]] = [medidas[k], medidas[j]];
    elemento = { ...elemento, medidas };
  }
</script>

<div class="reps">
  <span class="sub-field-hint">
    Lo que el operario mide al marcar este elemento en la visita (ej. la desalineación en mm o si quedó dentro de
    tolerancia). Se guardan por equipo y salen en la hoja de vida. Todas son opcionales para el operario.
  </span>
  {#each elemento.medidas ?? [] as m, j (m.id ?? `n${j}`)}
    <div class="med" class:revisar={String(m.nombre ?? "").trim() && problemaMedida(m)}>
      <div class="med-fila">
        <span class="flechas">
          <button type="button" aria-label="Subir {m.nombre}" title="Subir" disabled={j === 0} on:click={() => mover(j, -1)}>↑</button>
          <button type="button" aria-label="Bajar {m.nombre}" title="Bajar" disabled={j === elemento.medidas.length - 1} on:click={() => mover(j, 1)}>↓</button>
        </span>
        <!-- svelte-ignore a11y-autofocus -->
        <input class="sub-input" bind:value={m.nombre} maxlength="120" placeholder="Ej. Desalineación horizontal inicial"
          aria-label="Nombre de la medida" autofocus={!m.id && !m.nombre} />
        <select class="sub-select" bind:value={m.tipo} aria-label="Tipo de medida">
          {#each TIPOS_MEDIDA as t}<option value={t.value}>{t.label}</option>{/each}
        </select>
        <button type="button" class="quitar" aria-label="Quitar medida {m.nombre}" title="Quitar medida. Las visitas que ya la midieron la conservan."
          on:click={() => quitar(j)}>Quitar</button>
      </div>
      {#if m.tipo === "NUMERO"}
        <div class="med-num">
          <label>Unidad<input class="sub-input" bind:value={m.unidad} maxlength="30" placeholder="mm, cm…" /></label>
          <label>Mínimo<input class="sub-input" bind:value={m.minimo} inputmode="decimal" placeholder="Sin tope" /></label>
          <label>Máximo<input class="sub-input" bind:value={m.maximo} inputmode="decimal" placeholder="Sin tope" /></label>
          <label class="med-entero"><input type="checkbox" bind:checked={m.entero} /> Solo enteros</label>
        </div>
      {:else if m.tipo === "OPCION"}
        <label class="med-opc">Opciones, una por línea
          <textarea class="sub-input" rows="3" bind:value={m.opciones}
            placeholder={"Dentro de tolerancia\nAceptable con observación\nFuera de tolerancia"}></textarea>
        </label>
      {/if}
      <label class="med-grupo">¿Antes o después?
        <input class="sub-input" bind:value={m.grupo} maxlength="60" list={idGrupos} placeholder="— (ej. Antes de alinear)"
          aria-label="¿Antes o después? {m.nombre}" />
      </label>
      {#if String(m.nombre ?? "").trim() && problemaMedida(m)}
        <span class="rep-aviso">{problemaMedida(m)}</span>
      {/if}
    </div>
  {/each}
  <button type="button" class="sub-btn agregar-rep" on:click={agregar}>+ Agregar otra medida</button>
  <datalist id={idGrupos}>{#each grupos as g}<option value={g}></option>{/each}</datalist>
</div>

<style>
  .reps {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 4px 0 0;
  }
  .rep-aviso {
    font-size: 12px;
    color: #7a5000;
  }
  .agregar-rep {
    align-self: flex-start;
  }
  .med {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-bottom: 8px;
    border-bottom: 1px solid #e3e8f0;
  }
  .med.revisar {
    padding: 8px 10px;
    border-radius: 8px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
  }
  .med-fila {
    display: grid;
    grid-template-columns: 56px minmax(0, 1fr) 150px 56px;
    gap: 8px;
    align-items: center;
  }
  .med-num {
    display: grid;
    grid-template-columns: repeat(3, 120px) auto;
    gap: 8px;
    align-items: end;
    padding-left: 64px;
  }
  .med-grupo {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-left: 64px;
    font-size: 11.5px;
    color: #6b6a66;
  }
  .med-grupo .sub-input {
    max-width: 260px;
  }
  .med-num label,
  .med-opc {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: 11.5px;
    color: #6b6a66;
  }
  .med-opc {
    padding-left: 64px;
  }
  /* La caja de opciones crece con sus líneas (el .sub-input trae una altura fija de campo). */
  .med-opc textarea {
    height: auto;
    min-height: 76px;
    padding-top: 8px;
    line-height: 1.4;
    resize: vertical;
  }
  .med-entero {
    flex-direction: row !important;
    align-items: center;
    gap: 6px !important;
    font-size: 12.5px !important;
    color: #3f3e3b !important;
    padding-bottom: 8px;
  }
  .flechas {
    display: inline-flex;
    gap: 4px;
  }
  .flechas button {
    all: unset;
    cursor: pointer;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #e0dcd5;
    border-radius: 6px;
    font-size: 13px;
    color: #52514e;
    background: #fff;
  }
  .flechas button:hover:not(:disabled) {
    border-color: #2a78d6;
    color: #1f5fae;
  }
  .flechas button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .flechas button:focus-visible,
  .quitar:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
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
</style>

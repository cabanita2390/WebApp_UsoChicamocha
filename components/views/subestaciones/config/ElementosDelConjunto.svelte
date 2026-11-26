<script>
  /**
   * Lo que tiene adentro un conjunto (el conjunto es la caja; esto es su contenido). Se agrega un
   * elemento escogiéndolo de los nombres que ya existen en la disciplina (se reutilizan entre
   * conjuntos: "Fusibles" se escribe una vez) o escribiendo uno nuevo. Quitarlo no lo borra: las
   * visitas que ya lo marcaron lo conservan.
   */
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import { opcionesVidaUtil, UNIDADES } from "../../../../utils/hojaVida.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";

  /**
   * [{ elementoId, nombre, pideDetalle, provisional, repuestos }] en el orden en que los ve el operario.
   * repuestos: [{ id, nombre, unidad, vida («m6» / «h2000» / «»), provisional }].
   */
  export let lista = [];
  /** Nombres de elemento de la disciplina (ItemCatalogoResponse[]), para reutilizarlos. */
  export let catalogo = [];
  /** La disciplina pregunta por repuestos (hoja de vida): cada elemento muestra los suyos. */
  export let conRepuestos = false;

  /** Elemento con los repuestos abiertos (su clave). */
  let abiertoRep = null;
  const claveFila = (x) => x.elementoId ?? `nuevo-${x.nombre}`;
  const porRevisarDe = (x) => (x.repuestos ?? []).filter((r) => r.provisional).length;

  function agregarRepuesto(i) {
    const copia = [...lista];
    copia[i] = { ...copia[i], repuestos: [...(copia[i].repuestos ?? []), { id: null, nombre: "", unidad: "unidad", vida: "", provisional: false }] };
    lista = copia;
  }

  function quitarRepuesto(i, j) {
    const copia = [...lista];
    copia[i] = { ...copia[i], repuestos: copia[i].repuestos.filter((_, k) => k !== j) };
    lista = copia;
  }

  /** «Dejarlo como nuevo»: al guardar queda revisado (el back lo marca así al recibirlo en la lista). */
  function aceptarRepuesto(i, j) {
    lista[i].repuestos[j].provisional = false;
    lista = lista;
  }

  /** «Es "Terminal de ojo 4/0"»: se une ya (no espera a Guardar) y las visitas pasan al que queda. */
  async function unirRepuesto(i, j, destinoId) {
    const origen = lista[i].repuestos[j];
    if (!origen.id || !destinoId) return;
    try {
      const destino = await substationAdmin.unirRepuesto(origen.id, Number(destinoId));
      quitarRepuesto(i, j);
      flash(`«${origen.nombre}» unido con «${destino.nombre}»: las visitas quedaron con ese nombre`);
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  let q = "";
  let abierto = false;

  // Misma comparación que el back: sin mayúsculas, tildes ni espacios de más.
  const clave = (t) =>
    String(t ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();

  $: yaEstan = new Set(lista.map((x) => clave(x.nombre)));
  $: sugerencias = catalogo
    .filter((e) => e.activa !== false && !yaEstan.has(clave(e.nombre)) && coincideTexto([e.nombre], q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, 8);
  $: escrito = q.trim().replace(/\s+/g, " ");
  // "Crear" solo si el texto no es ya un nombre existente (eso se escoge de la lista, no se duplica).
  $: existente = catalogo.find((e) => clave(e.nombre) === clave(escrito));
  $: puedeCrear = escrito && !existente && !yaEstan.has(clave(escrito));

  function agregar(item) {
    lista = [...lista, { pideDetalle: false, provisional: false, ...item }];
    q = "";
    abierto = false;
  }

  function agregarEscrito() {
    if (existente && !yaEstan.has(clave(existente.nombre))) {
      agregar({ elementoId: existente.id, nombre: existente.nombre });
    } else if (puedeCrear) {
      agregar({ elementoId: null, nombre: escrito.charAt(0).toUpperCase() + escrito.slice(1) });
    }
  }

  function quitar(i) {
    lista = lista.filter((_, j) => j !== i);
  }

  function mover(i, paso) {
    const j = i + paso;
    if (j < 0 || j >= lista.length) return;
    const copia = [...lista];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    lista = copia;
  }

  function onKeydown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      agregarEscrito();
    } else if (e.key === "Escape" && abierto) {
      e.stopPropagation();
      abierto = false;
    }
  }
</script>

<div class="sub-field">
  <span>Elementos de este conjunto <span class="n">{lista.length}</span></span>
  <span class="sub-field-hint">Lo que el operario verá dentro de este conjunto en «¿Qué elementos revisaste?».</span>

  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div class="buscador" on:focusout={(e) => !e.currentTarget.contains(e.relatedTarget) && (abierto = false)}>
    <input class="sub-input" type="text" bind:value={q} placeholder="Buscar o escribir un elemento…"
      aria-label="Agregar elemento" maxlength="200" autocomplete="off"
      on:focus={() => (abierto = true)} on:input={() => (abierto = true)} on:keydown={onKeydown} />
    {#if abierto && (sugerencias.length || puedeCrear)}
      <ul class="sugerencias" role="listbox">
        {#each sugerencias as e (e.id)}
          <li>
            <button type="button" role="option" aria-selected="false"
              on:click={() => agregar({ elementoId: e.id, nombre: e.nombre })}>{e.nombre}</button>
          </li>
        {/each}
        {#if puedeCrear}
          <li>
            <button type="button" role="option" aria-selected="false" class="crear" on:click={agregarEscrito}>
              + Crear «{escrito}»
            </button>
          </li>
        {/if}
      </ul>
    {/if}
  </div>

  {#if lista.length}
    <ol class="lista">
      {#each lista as x, i (x.elementoId ?? `nuevo-${x.nombre}`)}
        <li class="fila">
          <span class="flechas">
            <button type="button" aria-label="Subir {x.nombre}" disabled={i === 0} on:click={() => mover(i, -1)}>▲</button>
            <button type="button" aria-label="Bajar {x.nombre}" disabled={i === lista.length - 1} on:click={() => mover(i, 1)}>▼</button>
          </span>
          <span class="nombre">
            {x.nombre}
            {#if x.provisional}<span class="sub-badge warn" title="Lo agregó un operario con «Otro». Al guardar queda revisado.">Por revisar</span>{/if}
            {#if !x.elementoId}<span class="sub-badge neu">Nuevo</span>{/if}
          </span>
          {#if conRepuestos}
            <button type="button" class="rep-btn" class:on={abiertoRep === claveFila(x)} aria-expanded={abiertoRep === claveFila(x)}
              on:click={() => (abiertoRep = abiertoRep === claveFila(x) ? null : claveFila(x))}>
              {(x.repuestos ?? []).length ? `Repuestos (${x.repuestos.length})` : "Sin repuestos"}
              {#if porRevisarDe(x)}<span class="sub-badge warn">{porRevisarDe(x)} por revisar</span>{/if}
              <span aria-hidden="true">{abiertoRep === claveFila(x) ? "▾" : "▸"}</span>
            </button>
          {/if}
          <label class="detalle" title="Al marcarlo, el operario escribe cómo se encuentra">
            <input type="checkbox" bind:checked={x.pideDetalle} />Pide texto
          </label>
          <button type="button" class="quitar" aria-label="Quitar {x.nombre}" on:click={() => quitar(i)}>×</button>
        </li>
        {#if conRepuestos && abiertoRep === claveFila(x)}
          <li class="reps">
            <span class="reps-titulo">Repuestos de «{x.nombre}»</span>
            <span class="sub-field-hint">Son los botones que el operario ve al tocar esta parte en el paso «Repuestos». Además siempre tiene «Se cambió completo» y «Otro».</span>
            {#each x.repuestos ?? [] as r, j (r.id ?? `n${j}`)}
              <div class="rep" class:revisar={r.provisional}>
                {#if r.provisional}
                  <span class="rep-aviso"><strong>Por revisar:</strong> lo escribió un operario con «Otro». ¿Es uno de los que ya existen?</span>
                {/if}
                <div class="rep-fila">
                  <input class="sub-input rep-nombre" bind:value={r.nombre} maxlength="200" placeholder="Ej. Terminal de ojo 4/0"
                    aria-label="Nombre del repuesto" />
                  {#if r.provisional}
                    {#if x.repuestos.some((o) => o.id && !o.provisional && o.id !== r.id)}
                      <select class="sub-select" aria-label="Unir con" on:change={(e) => unirRepuesto(i, j, e.currentTarget.value)}>
                        <option value="">Es…</option>
                        {#each x.repuestos.filter((o) => o.id && !o.provisional && o.id !== r.id) as o (o.id)}
                          <option value={o.id}>Es «{o.nombre}»</option>
                        {/each}
                      </select>
                    {/if}
                    <button type="button" class="sub-btn" on:click={() => aceptarRepuesto(i, j)}>Dejarlo como nuevo</button>
                  {:else}
                    <label class="rep-campo">Cambiar cada
                      <select class="sub-select" bind:value={r.vida}>
                        {#each opcionesVidaUtil(r.vida) as o}<option value={o.value}>{o.label}</option>{/each}
                      </select>
                    </label>
                    <label class="rep-campo">Unidad
                      <select class="sub-select" bind:value={r.unidad}>
                        {#each UNIDADES.includes(r.unidad) ? UNIDADES : [...UNIDADES, r.unidad] as u}<option value={u}>{u}</option>{/each}
                      </select>
                    </label>
                  {/if}
                  <button type="button" class="quitar" aria-label="Quitar repuesto {r.nombre}" on:click={() => quitarRepuesto(i, j)}>×</button>
                </div>
              </div>
            {:else}
              <span class="vacio-rep">Sin repuestos todavía. No hace falta llenarlos para empezar: el catálogo crece con lo que escriben los operarios en «Otro».</span>
            {/each}
            <button type="button" class="agregar-rep" on:click={() => agregarRepuesto(i)}>+ Agregar repuesto</button>
          </li>
        {/if}
      {/each}
    </ol>
  {:else}
    <div class="vacio">Este conjunto todavía no tiene elementos.</div>
  {/if}
</div>

<style>
  .n {
    margin-left: 4px;
    font-size: 11.5px;
    color: #6b6a66;
    background: #f1efeb;
    border-radius: 999px;
    padding: 1px 8px;
  }
  .buscador {
    position: relative;
  }
  .buscador .sub-input {
    width: 100%;
    box-sizing: border-box;
  }
  .sugerencias {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 4px);
    z-index: 5;
    margin: 0;
    padding: 4px;
    list-style: none;
    background: #fff;
    border: 1px solid #e6e1ee;
    border-radius: 10px;
    box-shadow: 0 8px 24px rgba(11, 11, 11, 0.12);
    max-height: 240px;
    overflow-y: auto;
  }
  .sugerencias button {
    all: unset;
    box-sizing: border-box;
    display: block;
    width: 100%;
    padding: 8px 10px;
    border-radius: 6px;
    font-size: 13px;
    cursor: pointer;
  }
  .sugerencias button:hover,
  .sugerencias button:focus-visible {
    background: #f7f3fc;
  }
  .sugerencias .crear {
    color: #5b3fa0;
    font-weight: 600;
  }
  .lista {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid #ece9e4;
    border-radius: 10px;
  }
  .fila {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border-bottom: 1px solid #f1efeb;
    font-size: 13px;
  }
  .fila:last-child {
    border-bottom: none;
  }
  .flechas {
    display: flex;
    flex-direction: column;
  }
  .flechas button {
    all: unset;
    cursor: pointer;
    font-size: 8px;
    line-height: 10px;
    color: #898781;
    padding: 0 2px;
  }
  .flechas button:disabled {
    opacity: 0.25;
    cursor: default;
  }
  .nombre {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .detalle {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: #52514e;
    white-space: nowrap;
  }
  .quitar {
    all: unset;
    cursor: pointer;
    color: #898781;
    font-size: 17px;
    padding: 0 4px;
  }
  .quitar:hover {
    color: #d03b3b;
  }
  .rep-btn {
    all: unset;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border: 1px solid #d8d6d1;
    border-radius: 999px;
    font-size: 12px;
    color: #3f3e3b;
    white-space: nowrap;
  }
  .rep-btn.on {
    border-color: #2a78d6;
    background: #e8f1fb;
    color: #1f5fae;
  }
  .rep-btn:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .reps {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px 12px 34px;
    background: #fafaf9;
    border-bottom: 1px solid #f1efeb;
  }
  .reps-titulo {
    font-size: 12.5px;
    font-weight: 600;
  }
  .rep {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .rep.revisar {
    padding: 8px 10px;
    border-radius: 8px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
  }
  .rep-aviso {
    font-size: 12px;
    color: #7a5000;
  }
  .rep-fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .rep-nombre {
    flex: 1 1 100%;
    min-width: 0;
  }
  .rep-campo {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: #52514e;
  }
  .agregar-rep {
    all: unset;
    cursor: pointer;
    align-self: flex-start;
    font-size: 12.5px;
    font-weight: 600;
    color: #1f5fae;
  }
  .vacio-rep {
    font-size: 12px;
    color: #898781;
  }
  .vacio {
    font-size: 12.5px;
    color: #898781;
    padding: 10px 12px;
    border: 1px dashed #e0dcd5;
    border-radius: 10px;
  }
</style>

<script>
  /**
   * Lo que tiene adentro un conjunto (el conjunto es la caja; esto es su contenido). Se agrega un
   * elemento escogiéndolo de los nombres que ya existen en la disciplina (se reutilizan entre
   * conjuntos: "Fusibles" se escribe una vez) o escribiendo uno nuevo. Quitarlo no lo borra: las
   * visitas que ya lo marcaron lo conservan.
   */
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import { medidaDe, problemaMedida, textoVidaUtilDeValor } from "../../../../utils/conjuntoPagina.js";
  import PanelRepuestos from "./PanelRepuestos.svelte";
  import PanelMedidas from "./PanelMedidas.svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher();

  /**
   * [{ elementoId, nombre, pideDetalle, provisional, vida, repuestos }] en el orden en que los ve el operario.
   * vida: cada cuánto se cambia el elemento completo («m6» / «h2000» / «»).
   * repuestos: [{ id, nombre, unidad, vida («m6» / «h2000» / «»), provisional }].
   * medidas: lo que se mide al marcarlo (D13), ver medidaDe en utils/conjuntoPagina.js.
   */
  export let lista = [];
  /** Nombres de elemento de la disciplina (ItemCatalogoResponse[]), para reutilizarlos. */
  export let catalogo = [];
  /** La disciplina pregunta por repuestos (hoja de vida): cada elemento muestra los suyos. */
  export let conRepuestos = false;
  /** Nombre del conjunto, para que las explicaciones digan «dentro de Motores». */
  export let conjunto = "";

  // Lo que había al abrir: si cambia, se avisa que falta Guardar (antes no llegaba al teléfono y no se sabía).
  let inicial = JSON.stringify(lista);
  $: sinGuardar = JSON.stringify(lista) !== inicial;
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  /** Elemento con los repuestos abiertos (su clave). */
  let abiertoRep = null;
  const claveFila = (x) => x.elementoId ?? `nuevo-${x.nombre}`;
  const porRevisarDe = (x) => (x.repuestos ?? []).filter((r) => r.provisional).length;
  /** Repuestos con nombre: una fila vacía recién abierta todavía no cuenta. */
  const nRep = (x) => (x.repuestos ?? []).filter((r) => String(r.nombre ?? "").trim()).length;

  function agregarRepuesto(i) {
    const copia = [...lista];
    copia[i] = { ...copia[i], repuestos: [...(copia[i].repuestos ?? []), { id: null, nombre: "", unidad: "unidad", vida: "", provisional: false }] };
    lista = copia;
    abiertoRep = claveFila(copia[i]);
  }

  /** Abre los repuestos de un elemento; si no tiene ninguno, deja lista la primera fila para escribir. */
  function abrirRepuestos(i) {
    const k = claveFila(lista[i]);
    if (abiertoRep === k) {
      abiertoRep = null;
      return;
    }
    abiertoRep = k;
    abiertoMed = null;
    if (!(lista[i].repuestos ?? []).length) agregarRepuesto(i);
  }

  /** Elemento con las medidas abiertas (su clave). Abrir uno cierra los repuestos, y al revés: un panel a la vez. */
  let abiertoMed = null;
  const nMed = (x) => (x.medidas ?? []).filter((m) => String(m.nombre ?? "").trim()).length;

  function agregarMedida(i) {
    const copia = [...lista];
    copia[i] = { ...copia[i], medidas: [...(copia[i].medidas ?? []), medidaDe()] };
    lista = copia;
    abiertoMed = claveFila(copia[i]);
  }

  function abrirMedidas(i) {
    const k = claveFila(lista[i]);
    abiertoRep = null;
    if (abiertoMed === k) {
      abiertoMed = null;
      return;
    }
    abiertoMed = k;
    if (!(lista[i].medidas ?? []).length) agregarMedida(i);
  }

  /** Resumen del botón: «3 medidas» o «+ Agregar». */
  const textoMedidas = (x) => (nMed(x) ? plural(nMed(x), "medida", "medidas") : "+ Agregar");
  /** Las medidas con algún problema, para avisar antes de Guardar. */
  $: conProblemas = lista.filter((x) => (x.medidas ?? []).some((m) => String(m.nombre ?? "").trim() && problemaMedida(m)));

  function quitarRepuesto(i, j) {
    const copia = [...lista];
    copia[i] = { ...copia[i], repuestos: copia[i].repuestos.filter((_, k) => k !== j) };
    lista = copia;
  }

  /** La lista sin ese repuesto (ya unido con otro en el servidor). */
  const sinRepuesto = (partes, repuestoId) =>
    partes.map((e) => ({ ...e, repuestos: (e.repuestos ?? []).filter((r) => r.id !== repuestoId) }));

  /** «Es "Terminal de ojo 4/0"»: se une ya (no espera a Guardar) y las visitas pasan al que queda. */
  async function unirRepuesto(i, j, destinoId) {
    const origen = lista[i].repuestos[j];
    if (!origen.id || !destinoId) return;
    try {
      const destino = await substationAdmin.unirRepuesto(origen.id, Number(destinoId));
      quitarRepuesto(i, j);
      // Ya quedó guardado en el servidor: sale también de «lo guardado», para que no aparezca como cambio pendiente.
      inicial = JSON.stringify(sinRepuesto(JSON.parse(inicial), origen.id));
      dispatch("unido", { repuestoId: origen.id });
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
  $: repetido = escrito && yaEstan.has(clave(escrito));
  $: puedeAgregar = !!escrito && !repetido;
  /** Lo que dice el botón: qué va a pasar al pulsarlo. */
  $: textoAgregar = !escrito ? "+ Agregar" : repetido ? "Ya está" : `+ Agregar «${existente ? existente.nombre : escrito}»`;
  /** La ayuda bajo el campo cambia con lo escrito, para que se sepa qué pasa antes de pulsar. */
  $: ayudaCampo = !escrito
    ? "Escribe el nombre y pulsa «Agregar» (o Enter). Si el nombre ya existe en otro conjunto, se reutiliza el mismo."
    : repetido
      ? `«${escrito}» ya está en la lista de abajo.`
      : existente
        ? `«${existente.nombre}» ya existe en otro conjunto: se usará ese mismo nombre (no se crea otro).`
        : `«${escrito}» es nuevo: se creará al pulsar «Agregar».`;

  function agregar(item) {
    lista = [...lista, { pideDetalle: false, provisional: false, ...item }];
    q = "";
    abierto = false;
  }

  function agregarEscrito() {
    if (!puedeAgregar) return;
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
      if (puedeAgregar) agregarEscrito();
    } else if (e.key === "Escape" && abierto) {
      e.stopPropagation();
      abierto = false;
    }
  }
</script>

<div class="sub-field">
  <span class="titulo">Elementos <span class="n">{lista.length}</span></span>
  <span class="sub-field-hint">
    Son las piezas {conjunto ? `de «${conjunto}»` : "del conjunto"} que el operario puede marcar en «¿Qué elementos revisaste?»
    (ej. Borneras de potencia, Cableado y conexiones).
  </span>

  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div class="agregar" on:focusout={(e) => !e.currentTarget.contains(e.relatedTarget) && (abierto = false)}>
    <div class="agregar-fila">
      <input class="sub-input" type="text" bind:value={q} placeholder="Nombre del elemento, ej. Borneras de potencia"
        aria-label="Agregar elemento" maxlength="200" autocomplete="off"
        on:focus={() => (abierto = true)} on:input={() => (abierto = true)} on:keydown={onKeydown} />
      <button type="button" class="sub-btn-primary btn-agregar" disabled={!puedeAgregar} on:click={agregarEscrito}>
        {textoAgregar}
      </button>
    </div>
    {#if abierto && sugerencias.length}
      <ul class="sugerencias" role="listbox" aria-label="Elementos que ya existen">
        <li class="sug-titulo" aria-hidden="true">Ya existen en otros conjuntos · clic para usarlo</li>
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
    <span class="sub-field-hint" class:aviso={repetido}>{ayudaCampo}</span>
  </div>

  {#if lista.length}
    <table class="tabla">
      <thead>
        <tr>
          <th class="c-orden">Orden</th>
          <th>Elemento</th>
          {#if conRepuestos}<th class="c-rep">Repuestos</th>{/if}
          <th class="c-rep" title="Lo que el operario mide al marcarlo (ej. la alineación en mm)">Medidas</th>
          <th class="c-det" title="Al marcarlo en la visita, el operario escribe cómo lo encontró">Pedir cómo está</th>
          <th class="c-quitar"><span class="sr">Quitar</span></th>
        </tr>
      </thead>
      <tbody>
        {#each lista as x, i (x.elementoId ?? `nuevo-${x.nombre}`)}
          <tr class="fila" class:abierta={(conRepuestos && abiertoRep === claveFila(x)) || abiertoMed === claveFila(x)}>
            <td class="c-orden">
              <span class="flechas">
                <button type="button" aria-label="Subir {x.nombre}" title="Subir" disabled={i === 0} on:click={() => mover(i, -1)}>↑</button>
                <button type="button" aria-label="Bajar {x.nombre}" title="Bajar" disabled={i === lista.length - 1} on:click={() => mover(i, 1)}>↓</button>
              </span>
            </td>
            <td>
              <span class="nombre">
                {x.nombre}
                {#if x.provisional}<span class="sub-badge warn" title="Lo agregó un operario con «Otro». Al guardar queda revisado.">Por revisar</span>{/if}
                {#if !x.elementoId}<span class="sub-badge neu" title="Se crea al pulsar «Guardar»">Nuevo</span>{/if}
              </span>
              {#if conRepuestos && textoVidaUtilDeValor(x.vida)}<span class="vida-completo">Completo: {textoVidaUtilDeValor(x.vida)}</span>{/if}
            </td>
            {#if conRepuestos}
              <td class="c-rep">
                <button type="button" class="rep-btn" class:on={abiertoRep === claveFila(x)} class:vacio={!nRep(x)}
                  aria-expanded={abiertoRep === claveFila(x)} on:click={() => abrirRepuestos(i)}
                  aria-label={nRep(x)
                    ? `${plural(nRep(x), "repuesto", "repuestos")} de ${x.nombre}${porRevisarDe(x) ? `, ${porRevisarDe(x)} por revisar` : ""}`
                    : `Agregar repuestos a ${x.nombre}`}>
                  {nRep(x) ? plural(nRep(x), "repuesto", "repuestos") : "+ Agregar"}
                  {#if porRevisarDe(x)}<span class="sub-badge warn">{porRevisarDe(x)} por revisar</span>{/if}
                  {#if nRep(x) || abiertoRep === claveFila(x)}<span aria-hidden="true">{abiertoRep === claveFila(x) ? "▴" : "▾"}</span>{/if}
                </button>
              </td>
            {/if}
            <td class="c-rep">
              <button type="button" class="rep-btn" class:on={abiertoMed === claveFila(x)} class:vacio={!nMed(x)}
                class:con-problema={conProblemas.includes(x)}
                aria-expanded={abiertoMed === claveFila(x)} on:click={() => abrirMedidas(i)}
                aria-label={nMed(x) ? `${plural(nMed(x), "medida", "medidas")} de ${x.nombre}` : `Agregar medidas a ${x.nombre}`}>
                {textoMedidas(x)}
                {#if nMed(x) || abiertoMed === claveFila(x)}<span aria-hidden="true">{abiertoMed === claveFila(x) ? "▴" : "▾"}</span>{/if}
              </button>
            </td>
            <td class="c-det">
              <input type="checkbox" bind:checked={x.pideDetalle} aria-label="Pedir cómo está {x.nombre}" />
            </td>
            <td class="c-quitar">
              <button type="button" class="quitar" aria-label="Quitar {x.nombre}" title="Quitar de este conjunto. Las visitas que ya lo marcaron lo conservan."
                on:click={() => quitar(i)}>Quitar</button>
            </td>
          </tr>
          {#if conRepuestos && abiertoRep === claveFila(x)}
            <tr class="reps-tr">
              <td colspan="6">
                <PanelRepuestos bind:elemento={x} on:unir={(e) => unirRepuesto(i, e.detail.j, e.detail.destinoId)} />
              </td>
            </tr>
          {/if}
          {#if abiertoMed === claveFila(x)}
            <tr class="reps-tr">
              <td colspan={conRepuestos ? 6 : 5}>
                <PanelMedidas bind:elemento={x} />
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
    <ul class="leyenda">
      <li><strong>Pedir cómo está:</strong> al marcarlo en la visita, el operario escribe cómo lo encontró (ej. «Con óxido en la tapa»).</li>
      {#if conRepuestos}<li><strong>Repuestos:</strong> piezas que se cambian en ese elemento. Opcionales.</li>{/if}
      <li><strong>Medidas:</strong> lo que se mide al marcarlo (ej. la alineación). Opcionales.</li>
      <li><strong>Quitar</strong> lo saca de este conjunto; las visitas que ya lo marcaron lo conservan.</li>
    </ul>
  {:else}
    <div class="vacio">Todavía no tiene elementos. Escribe el primero arriba y pulsa «Agregar».</div>
  {/if}

  {#if conProblemas.length}
    <div class="sin-guardar" role="status">Revisa las medidas de {conProblemas.map((x) => `«${x.nombre}»`).join(", ")}: hay algo incompleto que no se puede guardar.</div>
  {/if}
  {#if sinGuardar}
    <div class="sin-guardar" role="status">Hay cambios sin guardar en los elementos. Llegan al teléfono cuando pulses «Guardar».</div>
  {/if}
</div>

<style>
  .titulo {
    font-weight: 600;
  }
  .n {
    margin-left: 4px;
    font-size: 11.5px;
    color: #6b6a66;
    background: #f1efeb;
    border-radius: 999px;
    padding: 1px 8px;
  }
  .agregar {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .agregar-fila {
    display: flex;
    gap: 8px;
  }
  .agregar-fila .sub-input {
    flex: 1;
    min-width: 0;
  }
  .btn-agregar {
    white-space: nowrap;
    max-width: 50%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .aviso {
    color: #7a5000;
  }
  .sugerencias {
    position: absolute;
    left: 0;
    right: 0;
    top: 42px;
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
  .sug-titulo {
    padding: 6px 10px 4px;
    font-size: 11.5px;
    color: #898781;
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
  .tabla {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
    border: 1px solid #ece9e4;
    border-radius: 10px;
    overflow: hidden;
    font-size: 13px;
  }
  .tabla th {
    text-align: left;
    font-size: 11.5px;
    font-weight: 600;
    color: #6b6a66;
    background: #faf9f7;
    padding: 7px 10px;
    border-bottom: 1px solid #ece9e4;
    white-space: nowrap;
  }
  .tabla td {
    padding: 7px 10px;
    border-bottom: 1px solid #f1efeb;
    vertical-align: middle;
  }
  .tabla tbody tr:last-child td {
    border-bottom: none;
  }
  .fila.abierta td {
    background: #f7f9fd;
  }
  .c-orden {
    width: 64px;
  }
  .c-rep {
    width: 150px;
  }
  .c-det {
    width: 110px;
    text-align: center !important;
  }
  .c-quitar {
    width: 60px;
    text-align: right !important;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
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
  .nombre {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .vida-completo {
    display: block;
    font-size: 12px;
    color: #52514e;
    margin-top: 2px;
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
  .rep-btn {
    all: unset;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px !important;
    line-height: 18px;
    border: 1px solid #d8d6d1;
    border-radius: 999px;
    font-size: 12.5px;
    color: #3f3e3b;
    white-space: nowrap;
  }
  .rep-btn.vacio {
    color: #1f5fae;
    border-style: dashed;
    border-color: #9cbde6;
  }
  .rep-btn.on {
    border-color: #2a78d6;
    border-style: solid;
    background: #e8f1fb;
    color: #1f5fae;
  }
  .rep-btn:focus-visible,
  .flechas button:focus-visible,
  .quitar:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .reps-tr td {
    padding: 0;
    background: #f7f9fd;
  }
  .rep-btn.con-problema {
    border-color: #e0b54d;
    background: #fdf8ec;
  }
  .leyenda {
    margin: 2px 0 0;
    padding: 0 0 0 16px;
    font-size: 12px;
    color: #6b6a66;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .vacio {
    font-size: 12.5px;
    color: #898781;
    padding: 10px 12px;
    border: 1px dashed #e0dcd5;
    border-radius: 10px;
  }
  .sin-guardar {
    font-size: 12.5px;
    color: #7a5000;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
    border-radius: 8px;
    padding: 8px 10px;
  }
</style>

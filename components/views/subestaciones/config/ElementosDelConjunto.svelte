<script>
  /**
   * Lo que tiene adentro un conjunto (el conjunto es la caja; esto es su contenido). Se agrega un
   * elemento escogiéndolo de los nombres que ya existen en la disciplina (se reutilizan entre
   * conjuntos: "Fusibles" se escribe una vez) o escribiendo uno nuevo. Quitarlo no lo borra: las
   * visitas que ya lo marcaron lo conservan.
   * Tabla maestra con el detalle debajo de la fila: al abrir un elemento salen sus cuatro preguntas
   * (¿De quién es? · ¿Qué se mide? · ¿Qué piezas se cambian? · ¿Se pregunta cómo está?) y la frase
   * de lo que hará el operario.
   */
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import {
    conjuntosConElemento, medidaDe, problemaMedida, textoVidaUtilDeValor, DESTINOS, destinoTexto, admitePiezaUnica, gruposUsados, resumenElemento,
  } from "../../../../utils/conjuntoPagina.js";
  import { confirmacionUnir } from "../../../../utils/porRevisar.js";
  import SelectVidaUtil from "./SelectVidaUtil.svelte";
  import PanelRepuestos from "./PanelRepuestos.svelte";
  import PanelMedidas from "./PanelMedidas.svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { createEventDispatcher } from "svelte";
  import { push } from "svelte-spa-router";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { RUTA_CONFIGURACION } from "../../../../utils/configuracion.js";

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
  /** Conjunto por par motor-bomba: cada elemento dice de quién es. */
  export let esPar = false;
  /** Listas de repuestos compartidas de la disciplina (ListaRepuestosResponse[]). */
  export let listas = [];
  /** Todos los conjuntos y el que se edita: para avisar que el nombre de un elemento también está en otros. */
  export let todos = [];
  export let conjuntoId = null;
  /** Con equipos que tienen tipo: (elemento) => "todos" | "algunos" | "sinTipo". null = no hay tipos en el conjunto. */
  export let alcance = null;
  const TEXTO_ALCANCE = {
    todos: "También a equipos con tipo",
    algunos: "A equipos sin tipo y a los que su tipo no lo trae",
    sinTipo: "Solo a equipos sin tipo",
  };

  // Lo que había al abrir: si cambia, se avisa que falta Guardar (antes no llegaba al teléfono y no se sabía).
  let inicial = JSON.stringify(lista);
  $: sinGuardar = JSON.stringify(lista) !== inicial;
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  /** Elemento con el detalle abierto (su clave): uno a la vez. */
  let abierto = null;
  const claveFila = (x) => x.elementoId ?? `nuevo-${x.nombre}`;
  $: grupos = gruposUsados(lista);
  $: listasVisibles = (x) => listas.filter((l) => l.activa || String(l.id) === x.listaRepuestosId);
  // Reactivo: las listas llegan después del primer dibujo; con const la columna Piezas se quedaba en
  // «Falta elegir la lista» hasta tocar otra cosa (QA 2026-12-17).
  $: nombreLista = (x) => listas.find((l) => String(l.id) === x.listaRepuestosId)?.nombre ?? "";
  const porRevisarDe = (x) => (x.repuestos ?? []).filter((r) => r.provisional).length;
  /** Repuestos con nombre: una fila vacía recién abierta todavía no cuenta. */
  const nRep = (x) => (x.repuestos ?? []).filter((r) => String(r.nombre ?? "").trim()).length;

  const nMed = (x) => (x.medidas ?? []).filter((m) => String(m.nombre ?? "").trim()).length;

  /**
   * Abre (o cierra) el detalle de un elemento. Desde «+ Agregar» de medidas o de piezas, deja lista la primera fila
   * para escribir.
   */
  function abrir(i, que = null) {
    const k = claveFila(lista[i]);
    if (abierto === k && !que) {
      abierto = null;
      return;
    }
    abierto = k;
    const copia = [...lista];
    if (que === "med" && !(copia[i].medidas ?? []).length) copia[i] = { ...copia[i], medidas: [medidaDe()] };
    if (que === "rep" && !copia[i].usaLista && !(copia[i].repuestos ?? []).length) {
      copia[i] = { ...copia[i], repuestos: [{ id: null, nombre: "", unidad: "unidad", vida: "", provisional: false }] };
    }
    lista = copia;
  }

  /** «Ver la lista →»: abre la lista elegida en la pestaña Repuestos. */
  function verLista(x) {
    const l = listas.find((y) => String(y.id) === x.listaRepuestosId);
    if (!l) return;
    if (sinGuardar && !confirm("Hay cambios sin guardar en los elementos. ¿Salir sin guardarlos?")) return;
    configuracionTab.set("rep");
    push(`${RUTA_CONFIGURACION}?lista=${l.id}&disciplina=${l.disciplina}`);
  }

  /** «Usar una lista compartida» o «Piezas propias». */
  function usarLista(i, si) {
    const copia = [...lista];
    copia[i] = { ...copia[i], usaLista: si, listaRepuestosId: si ? (copia[i].listaRepuestosId || String(listas.find((l) => l.activa)?.id ?? "")) : "" };
    lista = copia;
  }

  /** Resumen del botón: «3 medidas» o «+ Agregar». */
  const textoMedidas = (x) => (nMed(x) ? plural(nMed(x), "medida", "medidas") : "+ Agregar");
  /** Lo de la columna Piezas: la lista, las propias o «+ Agregar». */
  $: textoPiezas = (x) => (x.usaLista ? (nombreLista(x) ? `Lista: ${nombreLista(x)}` : "Falta elegir la lista") : nRep(x) ? plural(nRep(x), "repuesto", "repuestos") : "+ Agregar");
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
    const nombreDestino = lista[i].repuestos.find((x) => String(x.id) === String(destinoId))?.nombre ?? "";
    if (!confirm(confirmacionUnir(origen.nombre, nombreDestino))) return;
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
  let sugerenciasAbiertas = false;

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
    sugerenciasAbiertas = false;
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
    } else if (e.key === "Escape" && sugerenciasAbiertas) {
      e.stopPropagation();
      sugerenciasAbiertas = false;
    }
  }
</script>

<div class="sub-field">
  <span class="titulo">{alcance ? "Elementos del conjunto" : "Elementos"} <span class="n">{lista.length}</span></span>
  <span class="sub-field-hint">
    Son las piezas {conjunto ? `de «${conjunto}»` : "del conjunto"} que el operario puede marcar en «¿Qué elementos revisaste?»
    (ej. Borneras de potencia, Cableado y conexiones).
  </span>

  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div class="agregar" on:focusout={(e) => !e.currentTarget.contains(e.relatedTarget) && (sugerenciasAbiertas = false)}>
    <div class="agregar-fila">
      <input class="sub-input" type="text" bind:value={q} placeholder="Nombre del elemento, ej. Borneras de potencia"
        aria-label="Agregar elemento" maxlength="200" autocomplete="off"
        on:focus={() => (sugerenciasAbiertas = true)} on:input={() => (sugerenciasAbiertas = true)} on:keydown={onKeydown} />
      <button type="button" class="sub-btn-primary btn-agregar" disabled={!puedeAgregar} on:click={agregarEscrito}>
        {textoAgregar}
      </button>
    </div>
    {#if sugerenciasAbiertas && sugerencias.length}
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
          {#if esPar}<th class="c-de">¿De quién es?</th>{/if}
          <th class="c-rep" title="Lo que el operario mide al marcarlo (ej. la alineación en mm)">Se mide</th>
          {#if conRepuestos}<th class="c-rep">Piezas</th>{/if}
          <th class="c-det" title="Al marcarlo en la visita, el operario escribe cómo lo encontró">Pregunta cómo está</th>
          <th class="c-quitar"><span class="sr">Quitar</span></th>
        </tr>
      </thead>
      <tbody>
        {#each lista as x, i (x.elementoId ?? `nuevo-${x.nombre}`)}
          <tr class="fila" class:abierta={abierto === claveFila(x)}>
            <td class="c-orden">
              <span class="flechas">
                <button type="button" aria-label="Subir {x.nombre}" title="Subir" disabled={i === 0} on:click={() => mover(i, -1)}>↑</button>
                <button type="button" aria-label="Bajar {x.nombre}" title="Bajar" disabled={i === lista.length - 1} on:click={() => mover(i, 1)}>↓</button>
              </span>
            </td>
            <td>
              <span class="nombre">
                <button type="button" class="nombre-btn" aria-expanded={abierto === claveFila(x)} aria-label="Detalle de {x.nombre}"
                  on:click={() => abrir(i)}><span aria-hidden="true">{abierto === claveFila(x) ? "▾" : "▸"}</span> {x.nombre}</button>
                {#if x.provisional}<span class="sub-badge warn" title="Lo agregó un operario con «Otro». Al guardar queda revisado.">Por revisar</span>{/if}
                {#if !x.elementoId}<span class="sub-badge neu" title="Se crea al pulsar «Guardar»">Nuevo</span>{/if}
                {#if x.pasoPropio}<span class="sub-badge neu" title="El celular lo pregunta en su propio paso">Paso propio</span>{/if}
              </span>
              {#if alcance}<span class="alcance" class:todos={alcance(x) === "todos"}>{TEXTO_ALCANCE[alcance(x)]}</span>{/if}
              {#if conRepuestos && !x.pasoPropio && textoVidaUtilDeValor(x.vida)}<span class="vida-completo">Cambio total: {textoVidaUtilDeValor(x.vida)}</span>{/if}
            </td>
            {#if esPar}
              <td class="c-de" class:falta={!x.destino}>{destinoTexto(x.destino)}</td>
            {/if}
            <td class="c-rep">
              <button type="button" class="rep-btn" class:vacio={!nMed(x)} class:con-problema={conProblemas.includes(x)}
                on:click={() => abrir(i, "med")}
                aria-label={nMed(x) ? `${plural(nMed(x), "medida", "medidas")} de ${x.nombre}` : `Agregar medidas a ${x.nombre}`}>
                {textoMedidas(x)}
              </button>
            </td>
            {#if conRepuestos}
              <td class="c-rep">
                {#if x.pasoPropio}
                  <span class="gris" title="En su propio paso el celular no ofrece repuestos">—</span>
                {:else}
                <button type="button" class="rep-btn" class:vacio={!x.usaLista && !nRep(x)} on:click={() => abrir(i, "rep")}
                  aria-label={x.usaLista ? `Piezas de ${x.nombre}: ${textoPiezas(x)}`
                    : nRep(x)
                      ? `${plural(nRep(x), "repuesto", "repuestos")} de ${x.nombre}${porRevisarDe(x) ? `, ${porRevisarDe(x)} por revisar` : ""}`
                      : `Agregar repuestos a ${x.nombre}`}>
                  {textoPiezas(x)}
                  {#if !x.usaLista && porRevisarDe(x)}<span class="sub-badge warn">{porRevisarDe(x)} por revisar</span>{/if}
                </button>
                {/if}
              </td>
            {/if}
            <td class="c-det">
              {#if x.pasoPropio}
                <span class="gris" title="En su propio paso el celular no pide cómo está">—</span>
              {:else}
                <input type="checkbox" bind:checked={x.pideDetalle} aria-label="Pedir cómo está {x.nombre}" />
              {/if}
            </td>
            <td class="c-quitar">
              <button type="button" class="quitar" aria-label="Quitar {x.nombre}" title="Quitar de este conjunto. Las visitas que ya lo marcaron lo conservan."
                on:click={() => quitar(i)}>Quitar</button>
            </td>
          </tr>
          {#if abierto === claveFila(x)}
            <tr class="reps-tr">
              <td colspan={4 + (esPar ? 1 : 0) + (conRepuestos ? 1 : 0) + 1}>
                <div class="detalle" role="region" aria-label="Detalle de {x.nombre}">
                  <div class="pregunta">
                    <span class="preg-t">{esPar ? "1 · ¿De quién es?" : "1 · ¿Cómo aparece en el celular?"}</span>
                    {#if esPar}
                      <select class="sub-select corto" bind:value={x.destino} aria-label="¿De quién es? {x.nombre}">
                        <option value="">— Falta decirlo</option>
                        {#each DESTINOS as d}<option value={d.value}>{d.label}</option>{/each}
                      </select>
                      <span class="sub-field-hint">En la visita el operario elige la línea (Motor 1 + Bomba 1); lo de la bomba queda en la hoja de vida de la bomba.</span>
                    {/if}
                    {#if admitePiezaUnica(x, esPar)}
                      <label class="check"><input type="checkbox" bind:checked={x.piezaUnica} />Una sola pieza para motor y bomba</label>
                      <span class="sub-field-hint">Ejemplo: el acoplamiento. Al elegir sus repuestos el celular no pregunta «¿En cuál?».</span>
                    {/if}
                    <label class="check"><input type="checkbox" bind:checked={x.pasoPropio} />¿Tiene su propio paso en el celular?</label>
                    <span class="sub-field-hint">Ejemplo: la alineación pregunta «¿Se hizo alineación láser?» y luego pide sus medidas.
                      {#if x.pasoPropio}En su propio paso el celular solo pide sus medidas: no pregunta cómo está ni ofrece repuestos.{/if}</span>
                  </div>
                  <div class="pregunta">
                    <span class="preg-t">2 · ¿Qué se mide?</span>
                    <PanelMedidas bind:elemento={x} {grupos} />
                  </div>
                  {#if conRepuestos && x.pasoPropio}
                    {#if x.usaLista || nRep(x) || textoVidaUtilDeValor(x.vida)}
                      <p class="sub-field-hint">Tiene piezas o cambio total guardados; el celular no los ofrece mientras tenga su propio paso.</p>
                    {/if}
                  {:else if conRepuestos}
                    <div class="pregunta">
                      <span class="preg-t">3 · ¿Qué piezas se cambian?</span>
                      <span class="modos" role="radiogroup" aria-label="Piezas de {x.nombre}">
                        <label class="check"><input type="radio" name="modo-{i}" checked={x.usaLista} on:change={() => usarLista(i, true)} disabled={!listas.length && !x.usaLista} />Usar una lista compartida</label>
                        <label class="check"><input type="radio" name="modo-{i}" checked={!x.usaLista} on:change={() => usarLista(i, false)} />Piezas propias</label>
                      </span>
                      {#if x.usaLista}
                        <select class="sub-select" bind:value={x.listaRepuestosId} aria-label="Lista de repuestos de {x.nombre}">
                          <option value="">Elegir lista…</option>
                          {#each listasVisibles(x) as l (l.id)}
                            <option value={String(l.id)}>{l.nombre} · la usan {(l.usadaEn ?? []).length} {(l.usadaEn ?? []).length === 1 ? "elemento" : "elementos"}{l.activa ? "" : " (inactiva)"}</option>
                          {/each}
                        </select>
                        {#if nombreLista(x)}<button type="button" class="enlace-lista" on:click={() => verLista(x)}>Ver la lista →</button>{/if}
                        <label class="sub-field corto">Cambio total, cada…
                          <SelectVidaUtil bind:value={x.vida} ariaLabel="Se cambia cada, cambio total de {x.nombre}" />
                        </label>
                        {#if nRep(x)}<span class="sub-field-hint">Sus {plural(nRep(x), "pieza propia", "piezas propias")} se conservan, pero el celular ofrece las de la lista.</span>{/if}
                      {:else}
                        <PanelRepuestos bind:elemento={x} on:unir={(e) => unirRepuesto(i, e.detail.j, e.detail.destinoId)} />
                        {#if !listas.length}<span class="sub-field-hint">Las listas compartidas se crean en la pestaña Repuestos.</span>{/if}
                      {/if}
                    </div>
                  {/if}
                  {#if !x.pasoPropio}
                    <div class="pregunta">
                      <span class="preg-t">{conRepuestos ? 4 : 3} · ¿Se pregunta cómo está?</span>
                      <label class="check"><input type="checkbox" bind:checked={x.pideDetalle} />Sí: al marcarlo, el operario escribe cómo lo encontró (ej. «Con óxido en la tapa»)</label>
                    </div>
                  {/if}
                  <p class="resumen-elem">{resumenElemento(x, { esPar, conRepuestos, listas })}</p>
                  {#if conjuntosConElemento(x.elementoId, todos, conjuntoId).length}
                    <p class="compartido">Este nombre también está en: {conjuntosConElemento(x.elementoId, todos, conjuntoId).join(", ")}. Cambiar el nombre lo cambia allá también.</p>
                  {/if}
                </div>
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
    <ul class="leyenda">
      <li>Clic en un elemento para ver y cambiar sus preguntas.</li>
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
  .enlace-lista {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-size: 13px;
    font-weight: 600;
  }
  .enlace-lista:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .compartido {
    margin: 0;
    font-size: 12.5px;
    color: #7a5000;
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
  .c-de {
    width: 130px;
  }
  .c-de.falta {
    color: #9a6200;
  }
  .nombre-btn {
    all: unset;
    cursor: pointer;
    font-weight: 600;
  }
  .nombre-btn:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .detalle {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px 14px 74px;
  }
  .pregunta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    background: #fff;
    border: 1px solid #e3e8f0;
    border-radius: 10px;
  }
  .preg-t {
    font-size: 13px;
    font-weight: 700;
  }
  .modos {
    display: flex;
    gap: 16px;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
  }
  .corto {
    max-width: 280px;
  }
  .resumen-elem {
    margin: 0;
    font-size: 13px;
    color: #3f3e3b;
    font-style: italic;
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
  .gris { color: var(--sub-muted, #94a3b8); }
  .alcance {
    display: block;
    margin-top: 2px;
    font-size: 12px;
    color: #9a6200;
  }
  .alcance.todos {
    color: #006300;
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

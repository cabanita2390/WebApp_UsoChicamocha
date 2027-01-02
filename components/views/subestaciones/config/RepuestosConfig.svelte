<script>
  /**
   * Pestaña «Repuestos»: las listas compartidas de cada disciplina («Rodamientos», «Empaques») con el detalle de la
   * elegida debajo. Las referencias por revisar (escritas por un operario con «Otro») van primero, con «Confirmar»
   * y «Es …» (unir, que se guarda al momento y deja las visitas viejas con la buena). Las piezas propias de un
   * elemento no se listan aquí: se editan en el elemento.
   */
  import { onMount } from "svelte";
  import { querystring } from "svelte-spa-router";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { disciplinas } from "../../../../stores/disciplinas.js";
  import { UNIDADES } from "../../../../utils/hojaVida.js";
  import { confirmacionUnir } from "../../../../utils/porRevisar.js";
  import SelectVidaUtil from "./SelectVidaUtil.svelte";
  import { cambio } from "../../../../utils/conjuntoPagina.js";
  import { activa } from "../../../../utils/teclado.js";
  import { referenciasDe, referenciaVacia, cuerpoLista, porRevisarDe, parecida } from "../../../../utils/listasRepuestos.js";
  import { fechaCorta } from "../../../../utils/porRevisar.js";
  import Loader from "../../../shared/Loader.svelte";

  $: conRepuestos = $disciplinas.filter((d) => d.usaRepuestos);
  let disciplina = "";
  // La pedida en la dirección (desde «Por revisar»), si pregunta por repuestos; si no, la primera.
  $: if (!disciplina && conRepuestos.length) {
    const pedida = new URLSearchParams($querystring ?? "").get("disciplina");
    disciplina = conRepuestos.some((d) => d.codigo === pedida) ? pedida : conRepuestos[0].codigo;
  }

  let listas = [];
  let cargando = false;
  let error = "";
  let elegidaId = null;
  // Detalle de la elegida: lo que se edita y lo guardado.
  let nombre = "";
  let nombreBase = "";
  let referencias = [];
  let referenciasBase = [];
  let guardando = false;
  let errorDetalle = "";
  let confirmarQuitar = false;
  // Nueva lista
  let nueva = null;

  $: elegida = listas.find((l) => l.id === elegidaId) ?? null;
  $: sucio = !!elegida && (nombre !== nombreBase || cambio(referencias, referenciasBase));
  $: confirmadas = referencias.filter((r) => r.id && !r.provisional);
  $: ordenadas = [...listas].sort((a, b) => Number(b.activa) - Number(a.activa) || a.nombre.localeCompare(b.nombre, "es"));

  let cargadaDe = "";
  $: if (disciplina && disciplina !== cargadaDe) cargar(disciplina);
  async function cargar(d) {
    cargadaDe = d;
    cargando = true;
    error = "";
    try {
      const r = (await substationAdmin.listarListasRepuestos(d)) ?? [];
      if (cargadaDe !== d) return;
      listas = r;
      const pedida = Number(new URLSearchParams($querystring ?? "").get("lista"));
      elegir(r.find((l) => l.id === pedida) ?? r.find((l) => l.activa && porRevisarDe(l)) ?? null);
    } catch (e) {
      error = e.message;
    } finally {
      cargando = false;
    }
  }

  function elegir(l) {
    elegidaId = l?.id ?? null;
    nombre = l?.nombre ?? "";
    nombreBase = nombre;
    referencias = referenciasDe(l);
    referenciasBase = referenciasDe(l);
    errorDetalle = "";
    confirmarQuitar = false;
  }

  function abrir(l) {
    if (l.id === elegidaId) return;
    if (sucio && !confirm(`Hay cambios sin guardar en «${nombreBase}». ¿Descartarlos?`)) return;
    elegir(l);
  }

  function reemplazar(l) {
    listas = listas.some((x) => x.id === l.id) ? listas.map((x) => (x.id === l.id ? l : x)) : [...listas, l];
  }

  async function guardar() {
    guardando = true;
    errorDetalle = "";
    try {
      const r = await substationAdmin.actualizarListaRepuestos(elegida.id, cuerpoLista({ disciplina, nombre, referencias }));
      reemplazar(r);
      elegir(r);
      flash(`${r.nombre} guardada: el celular la recibe en la próxima sincronización`);
    } catch (e) {
      errorDetalle = e.message;
    } finally {
      guardando = false;
    }
  }

  async function crear() {
    if (!nueva?.trim()) return;
    guardando = true;
    try {
      const r = await substationAdmin.crearListaRepuestos({ disciplina, nombre: nueva.trim(), repuestos: [] });
      reemplazar(r);
      nueva = null;
      elegir(r);
      referencias = [referenciaVacia()];
      flash(`${r.nombre} creada: agrégale sus referencias`);
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      guardando = false;
    }
  }

  /** «Es …»: se une ya (no espera a Guardar); las visitas que la usaban pasan a la buena. */
  async function unir(r, destinoId) {
    if (!r.id || !destinoId) return;
    const nombreDestino = [...referencias, ...confirmadas].find((x) => String(x.id) === String(destinoId))?.nombre ?? "";
    if (!confirm(confirmacionUnir(r.nombre, nombreDestino))) return;
    try {
      const destino = await substationAdmin.unirRepuesto(r.id, Number(destinoId));
      referencias = referencias.filter((x) => x.id !== r.id);
      referenciasBase = referenciasBase.filter((x) => x.id !== r.id);
      reemplazar({ ...elegida, repuestos: (elegida.repuestos ?? []).filter((x) => x.id !== r.id) });
      flash(`✓ «${r.nombre}» unida con «${destino?.nombre ?? ""}»: las visitas viejas quedan con la buena`);
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  function confirmar(i) {
    referencias[i] = { ...referencias[i], provisional: false };
  }

  async function cambiarEstado() {
    if (elegida.activa && !confirmarQuitar) {
      confirmarQuitar = true;
      return;
    }
    try {
      const queda = !elegida.activa;
      const r = await substationAdmin.cambiarEstadoListaRepuestos(elegida.id, queda);
      reemplazar({ ...elegida, ...(r ?? {}), activa: queda });
      flash(queda ? `${elegida.nombre} reactivada` : `${elegida.nombre} desactivada`);
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      confirmarQuitar = false;
    }
  }

  // Al salir de la pestaña con cambios, el navegador pregunta (como en las páginas).
  onMount(() => {
    const antes = (e) => {
      if (sucio) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", antes);
    return () => window.removeEventListener("beforeunload", antes);
  });

  const cols = "minmax(0,1.3fr) 110px 110px minmax(0,2fr) 110px";
</script>

{#if !conRepuestos.length}
  <div class="sub-card vacio-tab">Ninguna disciplina pregunta por repuestos todavía.</div>
{:else}
  {#if conRepuestos.length > 1}
    <div class="sub-seg disc" role="tablist" aria-label="Disciplina">
      {#each conRepuestos as d (d.codigo)}
        <button role="tab" aria-selected={disciplina === d.codigo} class:on={disciplina === d.codigo}
          on:click={() => (!sucio || confirm("Hay cambios sin guardar. ¿Descartarlos?")) && (disciplina = d.codigo)}>{d.nombre}</button>
      {/each}
    </div>
  {/if}

  <div class="sub-card scroll-x">
    <div class="sub-table-bar">
      <span class="sub-table-bar-text"><strong>{listas.length}</strong> {listas.length === 1 ? "lista" : "listas"} compartidas · las piezas propias de un elemento se editan en el elemento</span>
      <div class="sub-table-bar-acciones">
        {#if nueva != null}
          <!-- svelte-ignore a11y-autofocus -->
          <input class="sub-input" bind:value={nueva} maxlength="120" placeholder="Ej. Rodamientos" aria-label="Nombre de la lista nueva" autofocus
            on:keydown={(e) => (e.key === "Enter" ? crear() : e.key === "Escape" && (nueva = null))} />
          <button class="sub-btn-primary" disabled={!nueva.trim() || guardando} on:click={crear}>Crear</button>
          <button class="sub-btn" on:click={() => (nueva = null)}>Cancelar</button>
        {:else}
          <button class="sub-btn-primary" on:click={() => (nueva = "")}>+ Nueva lista</button>
        {/if}
      </div>
    </div>
    <div class="sub-th" style="grid-template-columns:{cols}">
      <span>Lista</span><span>Referencias</span><span>Por revisar</span><span>Se usa en</span><span>Estado</span>
    </div>
    {#if cargando}
      <div class="cargando"><Loader /></div>
    {:else if error}
      <div class="sub-field-error" role="alert">{error}</div>
    {:else}
      {#each ordenadas as l (l.id)}
        <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
        <div class="sub-tr clickable" class:elegida={l.id === elegidaId} class:inactiva={!l.activa} style="grid-template-columns:{cols}"
          role="button" tabindex="0" aria-label={`Abrir lista ${l.nombre}`} aria-pressed={l.id === elegidaId}
          on:click={() => abrir(l)} on:keydown={(e) => activa(e) && abrir(l)}>
          <span class="nombre">{l.nombre}</span>
          <span>{(l.repuestos ?? []).length}</span>
          <span>{#if porRevisarDe(l)}<span class="sub-badge warn">{porRevisarDe(l)}</span>{:else}—{/if}</span>
          <span class="chips">{#each l.usadaEn ?? [] as u}<span class="chip">{u}</span>{:else}<span class="gris">Ningún elemento todavía</span>{/each}</span>
          <span>{#if l.activa}<span class="sub-badge ok">✓ Activa</span>{:else}<span class="sub-badge neu">○ Inactiva</span>{/if}</span>
        </div>
      {:else}
        <div class="sub-empty">Todavía no hay listas compartidas. Crea una cuando varios elementos usen las mismas referencias (ej. rodamientos del motor y de la bomba).</div>
      {/each}
    {/if}
  </div>

  {#if elegida}
    <section class="sub-card detalle" aria-label="Lista {elegida.nombre}">
      <div class="det-cab">
        <label class="sub-field det-nombre">Nombre de la lista<input class="sub-input" bind:value={nombre} maxlength="120" /></label>
        <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular · paso Repuestos</span><span class="se-ve-chip">Hoja de vida · próximo cambio</span><span class="se-ve-chip">F18 · Repuestos</span></span>
      </div>
      <span class="sub-field-hint">Se reconoce la misma referencia aunque cambien guiones, espacios o mayúsculas. Al guardar, las que sigan por revisar quedan confirmadas. «Desactivar» saca la referencia de la lista al guardar: el celular deja de ofrecerla.</span>
      <table class="tabla">
        <thead><tr><th>Referencia</th><th class="c-vida">Se cambia cada</th><th class="c-uni">Unidad</th><th class="c-vis">Visitas</th><th class="c-est">Estado</th><th class="c-quitar"><span class="sr">Quitar o desactivar</span></th></tr></thead>
        <tbody>
          {#each referencias as r, i (r.id ?? `n${i}`)}
            <tr class:revisar={r.provisional}>
              <td><input class="sub-input" bind:value={r.nombre} maxlength="200" placeholder="Ej. 6313-C3" aria-label="Referencia {i + 1}" /></td>
              <td><SelectVidaUtil bind:value={r.vida} ariaLabel="Se cambia cada, {r.nombre || `referencia ${i + 1}`}" /></td>
              <td><select class="sub-select" bind:value={r.unidad} aria-label="Unidad, {r.nombre || `referencia ${i + 1}`}">
                {#each UNIDADES.includes(r.unidad) ? UNIDADES : [...UNIDADES, r.unidad] as u}<option value={u}>{u}</option>{/each}</select></td>
              <td class="c-vis">{r.visitas ?? "—"}</td>
              <td>
                {#if r.provisional}
                  {#if r.operario || r.fecha}<div class="escrita">Escrita por {[r.operario, fechaCorta(r.fecha)].filter(Boolean).join(" · ")}</div>{/if}
                  {#if parecida(r, referencias)}<div class="escrita">se parece a «{parecida(r, referencias).nombre}»</div>{/if}
                  <span class="acciones-rev">
                    <span class="sub-badge warn">Por revisar</span>
                    {#if parecida(r, referencias)}
                      <button type="button" class="enlace" on:click={() => unir(r, parecida(r, referencias).id)}>Es «{parecida(r, referencias).nombre}»</button>
                    {/if}
                    {#if confirmadas.length}
                      <select class="sub-select chico" aria-label="Unir {r.nombre} con" on:change={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ""; unir(r, v); }}>
                        <option value="">Es…</option>
                        {#each confirmadas as o (o.id)}<option value={o.id}>Es «{o.nombre}»</option>{/each}
                      </select>
                    {/if}
                    <button type="button" class="enlace" on:click={() => confirmar(i)}>Confirmar</button>
                  </span>
                {:else if r.id}
                  <span class="gris">Confirmada</span>
                {:else}
                  <span class="sub-badge neu">Nueva</span>
                {/if}
              </td>
              <td class="c-quitar"><button type="button" class="quitar" aria-label="{r.id ? 'Desactivar' : 'Quitar'} referencia {r.nombre || i + 1}"
                on:click={() => (referencias = referencias.filter((_, k) => k !== i))}>{r.id ? "Desactivar" : "Quitar"}</button></td>
            </tr>
          {:else}
            <tr><td colspan="6" class="gris">Sin referencias.</td></tr>
          {/each}
        </tbody>
      </table>
      <button type="button" class="sub-btn agregar" on:click={() => (referencias = [...referencias, referenciaVacia()])}>+ Agregar referencia</button>
      {#if errorDetalle}<div class="sub-field-error" role="alert">{errorDetalle}</div>{/if}
      <div class="pie-det">
        {#if sucio}<span class="pendiente-det">Cambios sin guardar en «{nombreBase}».</span>{/if}
        <span class="espacio"></span>
        <button class="sub-btn" disabled={!sucio || guardando} on:click={() => elegir(elegida)}>Descartar</button>
        <button class="sub-btn-primary" disabled={!sucio || !nombre.trim() || guardando} on:click={guardar}>{guardando ? "Guardando…" : "Guardar lista"}</button>
      </div>
      <div class="estado">
        <span class="gris">{elegida.activa
          ? (confirmarQuitar ? "¿Confirmar? Los elementos que la usan pasan a sus piezas propias en el celular." : "Desactivarla la deja de ofrecer en el celular; las visitas que ya la usaron la conservan.")
          : "Inactiva: el celular no la ofrece."}</span>
        {#if confirmarQuitar}<button class="sub-btn" on:click={() => (confirmarQuitar = false)}>Cancelar</button>{/if}
        <button class={elegida.activa && confirmarQuitar ? "sub-btn-danger" : "sub-btn-danger-outline"} on:click={cambiarEstado}>
          {elegida.activa ? (confirmarQuitar ? "Sí, desactivar" : "Desactivar lista") : "Reactivar"}</button>
      </div>
    </section>
  {/if}
{/if}

<style>
  .disc {
    margin-bottom: 12px;
  }
  .vacio-tab {
    padding: 32px;
    text-align: center;
    color: #52514e;
  }
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr {
    min-width: 760px;
  }
  .sub-tr.elegida {
    background: #eef4fc;
  }
  .inactiva {
    color: #898781;
  }
  .nombre {
    font-weight: 600;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .chip {
    padding: 1px 8px;
    border-radius: 999px;
    background: #f0f0ee;
    font-size: 12px;
  }
  .gris {
    color: #52514e;
    font-size: 13px;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 24px;
  }
  .detalle {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 14px;
    padding: 18px 20px;
  }
  .det-cab {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    flex-wrap: wrap;
  }
  .det-nombre {
    min-width: 280px;
  }
  .se-ve {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    font-size: 12.5px;
    color: #52514e;
  }
  .se-ve-chip {
    padding: 2px 8px;
    border: 1px solid #d8e3f2;
    background: #f3f8fe;
    border-radius: 999px;
    color: #1f5fae;
  }
  .tabla {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  .tabla th {
    text-align: left;
    font-size: 13px;
    color: #52514e;
    padding: 6px 8px;
    border-bottom: 1px solid #ebe9e4;
  }
  .tabla td {
    padding: 6px 8px;
    border-bottom: 1px solid #f1efeb;
  }
  .revisar td {
    background: #fdf8ec;
  }
  .c-vida {
    width: 170px;
  }
  .c-uni {
    width: 120px;
  }
  .c-vis {
    width: 80px;
    text-align: right;
  }
  .escrita {
    font-size: 12.5px;
    color: #7a5000;
    margin-bottom: 4px;
  }
  .c-est {
    width: 300px;
  }
  .c-quitar {
    width: 90px;
    text-align: right;
  }
  .acciones-rev {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }
  .chico {
    max-width: 170px;
  }
  .enlace,
  .quitar {
    all: unset;
    cursor: pointer;
    font-size: 13px;
  }
  .enlace {
    color: #1f5fae;
    font-weight: 600;
  }
  .quitar {
    color: #6b6a66;
  }
  .enlace:focus-visible,
  .quitar:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .agregar {
    align-self: flex-start;
  }
  .pie-det,
  .estado {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .estado {
    padding-top: 10px;
    border-top: 1px solid #ebe9e4;
  }
  .espacio {
    flex: 1;
  }
  .pendiente-det {
    font-size: 13px;
    color: #7a5000;
  }
</style>

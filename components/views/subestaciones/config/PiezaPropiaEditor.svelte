<script>
  /**
   * «+ Pieza solo de este equipo» (V78): lo que esta máquina tiene y las demás de su tipo no. Es lo mismo que un componente
   * de un tipo (disciplinas, repuestos, medidas, F18) pero de un solo equipo; se guarda ya, aparte del tipo.
   */
  import { createEventDispatcher } from "svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { componentesDe, componenteVacio, cuerpoComponentes, problemaComponentes, conDisciplina, avisoQuitarDisciplina } from "../../../../utils/tipoEquipo.js";
  import { cambio } from "../../../../utils/conjuntoPagina.js";
  import PanelRepuestos from "./PanelRepuestos.svelte";
  import PanelMedidas from "./PanelMedidas.svelte";

  const dispatch = createEventDispatcher();

  /** { id, nombre } del equipo. */
  export let equipo;
  /** La pieza que se edita (como la da el servidor); null = una nueva. */
  export let pieza = null;
  /** Las disciplinas donde lo revisan: solo ahí se le puede preguntar. */
  export let disciplinas = [];
  /** Hay algo escrito sin guardar (para preguntar antes de salir de la página). */
  export let sucia = false;

  const codigos = disciplinas.map((d) => d.codigo);
  // Una nueva empieza marcada donde lo revisan: para eso se agrega.
  let c = pieza ? componentesDe({ componentes: [pieza] }, codigos)[0] : { ...componenteVacio(codigos), disciplinas: [...codigos] };
  let base = cuerpoComponentes([c])[0] ?? null;
  let guardando = false;
  let error = "";

  $: cuerpo = cuerpoComponentes([c])[0] ?? null;
  $: sucia = cambio(cuerpo, base);
  $: problema = !cuerpo?.descripcion ? "Escribe el nombre de la pieza" : problemaComponentes([c]);
  $: nombre = c.descripcion.trim() || "la pieza";

  async function guardar() {
    guardando = true;
    error = "";
    try {
      const r = pieza ? await substationAdmin.actualizarPiezaEquipo(equipo.id, pieza.id, cuerpo)
        : await substationAdmin.crearPiezaEquipo(equipo.id, cuerpo);
      flash(`«${r.descripcion}» guardada solo en ${equipo.nombre}`);
      dispatch("guardada", r);
    } catch (e) {
      error = e.message;
    } finally {
      guardando = false;
    }
  }

  /** «Es …»: une un «Por revisar» con otro de la pieza; se guarda ya en el servidor. */
  async function unirRepuesto(j, destinoId) {
    const origen = c.repuestos[j];
    if (!origen?.id || !destinoId) return;
    try {
      const destino = await substationAdmin.unirRepuesto(origen.id, Number(destinoId));
      c = { ...c, repuestos: c.repuestos.filter((r) => r.id !== origen.id) };
      if (base) base = { ...base, repuestos: base.repuestos.filter((r) => r.id !== origen.id) };
      flash(`«${origen.nombre}» unido con «${destino.nombre}»: las visitas quedaron con ese nombre`);
    } catch (e) {
      flash(e.message, { error: true });
    }
  }
</script>

<div class="editor" role="group" aria-label={pieza ? `Editar ${pieza.descripcion}` : "Pieza solo de este equipo"}>
  <span class="titulo">{pieza ? `Editar «${pieza.descripcion}»` : "Pieza solo de este equipo"}</span>
  <span class="sub-field-hint">Solo la tiene {equipo.nombre}: ningún otro equipo la ve. Lo de su tipo le sigue llegando igual.</span>
  <div class="campos">
    <label class="sub-field">Pieza<input class="sub-input" bind:value={c.descripcion} maxlength="200" placeholder="Ej. Variador de velocidad" /></label>
    <label class="sub-field">Código<input class="sub-input" bind:value={c.codigo} maxlength="40" /></label>
    <label class="sub-field">Cantidad<input class="sub-input" bind:value={c.cantidad} maxlength="40" placeholder="Ej. 1" /></label>
  </div>
  <div class="checks" role="group" aria-label="Dónde se ve">
    <span class="mini">Se ve en</span>
    {#each disciplinas as d (d.codigo)}
      <label class="check"><input type="checkbox" checked={c.disciplinas.includes(d.codigo)} on:change={(e) => {
        const aviso = e.currentTarget.checked ? null : avisoQuitarDisciplina(c, d.codigo, d.nombre);
        if (aviso && !confirm(aviso)) { e.currentTarget.checked = true; return; }
        c.disciplinas = conDisciplina(c.disciplinas, d.codigo, e.currentTarget.checked);
      }} />Celular · {d.nombre}</label>
    {/each}
    {#if c.disciplinas.length}
      <label class="check"><input type="checkbox" bind:checked={c.saleEnF18} />F18 · Componentes</label>
    {:else}
      <span class="sub-field-hint">Sin ninguna disciplina, solo sale en el F18.</span>
    {/if}
  </div>
  {#if c.disciplinas.length}
    <div class="checks">
      {#if !c.pasoPropio}<label class="check"><input type="checkbox" bind:checked={c.pideDetalle} />Al marcarla, el operario escribe cómo la encontró</label>{/if}
      <label class="check"><input type="checkbox" bind:checked={c.pasoPropio} />Se pregunta en su propio paso del celular</label>
    </div>
  {/if}
  <span class="mini">Repuestos y cambio total</span>
  <PanelRepuestos bind:elemento={c} {nombre} on:unir={(e) => unirRepuesto(e.detail.j, e.detail.destinoId)} />
  {#each disciplinas.filter((d) => c.disciplinas.includes(d.codigo)) as d (d.codigo)}
    <span class="mini">Lo que se mide en {d.nombre}</span>
    <PanelMedidas bind:elemento={c.medidasPor[d.codigo]} />
  {/each}
  {#if error}<div class="sub-field-error" role="alert">{error}</div>{/if}
  <div class="acciones">
    {#if problema && sucia}<span class="gris">{problema}</span>{/if}
    <button type="button" class="sub-btn" disabled={guardando} on:click={() => dispatch("cerrar")}>Cancelar</button>
    <button type="button" class="sub-btn-primary" disabled={!!problema || !sucia || guardando} on:click={guardar}>{guardando ? "Guardando…" : "Guardar pieza"}</button>
  </div>
</div>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
    padding: 14px 16px;
    border: 1px solid #dcdad4;
    border-radius: 10px;
    background: #faf9f7;
  }
  .titulo {
    font-size: 15px;
    font-weight: 700;
  }
  .campos {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    align-items: center;
    font-size: 14px;
  }
  .check {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .mini {
    font-size: 14px;
    font-weight: 700;
  }
  .acciones {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
  }
  .gris {
    color: #52514e;
    font-size: 13px;
  }
  @media (max-width: 760px) {
    .campos {
      grid-template-columns: 1fr;
    }
  }
</style>

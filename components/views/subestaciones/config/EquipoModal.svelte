<script>
  /** Crear o editar un equipo (Configuración › Equipos). La ficha técnica es opcional y va plegada. */
  import { createEventDispatcher } from "svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { disciplinas, disciplinaLabel, usaEquipos } from "../../../../stores/disciplinas.js";

  /** EquipoResponse a editar, o null para crear. */
  export let registro = null;
  /** EstacionResponse[] y ItemCatalogoResponse[] (conjuntos). */
  export let estaciones = [];
  export let conjuntos = [];

  const dispatch = createEventDispatcher();
  const editando = !!registro?.id;

  // Solo conjuntos activos de disciplinas con hoja de vida (y el del registro, aunque ya no aplique).
  $: opcionesConjunto = conjuntos.filter(
    (c) => (c.activa && usaEquipos(c.disciplina)) || c.id === registro?.conjuntoId,
  );
  $: opcionesEstacion = estaciones.filter((s) => s.activa || s.id === registro?.estacionId);

  let f = {
    estacionId: registro?.estacionId ?? "",
    conjuntoId: registro?.conjuntoId ?? "",
    nombre: registro?.nombre ?? "",
    disciplinas: registro?.disciplinas ?? [],
    codigo: registro?.codigo ?? "",
    marca: registro?.marca ?? "",
    modelo: registro?.modelo ?? "",
    potencia: registro?.potencia ?? "",
    serie: registro?.serie ?? "",
    anioAdquisicion: registro?.anioAdquisicion ?? "",
    tieneManual: registro?.tieneManual == null ? "" : String(registro.tieneManual),
    cargoResponsable: registro?.cargoResponsable ?? "",
    observaciones: registro?.observaciones ?? "",
  };
  // La ficha abre si ya tiene algo; si no, plegada (es opcional).
  let conFicha = ["codigo", "marca", "modelo", "potencia", "serie", "anioAdquisicion", "cargoResponsable", "observaciones"]
    .some((k) => f[k] !== "" && f[k] != null) || f.tieneManual !== "";

  $: conjuntoElegido = conjuntos.find((c) => c.id === Number(f.conjuntoId));
  // La disciplina del conjunto siempre lo ve; las demás se marcan para compartirlo (un motor en Electromecánico).
  // Solo las que tienen hoja de vida por equipo (lo dice el back), sin nombres escritos aquí.
  $: otrasDisciplinas = $disciplinas.filter((d) => d.codigo !== conjuntoElegido?.disciplina && (d.usaEquipos || f.disciplinas.includes(d.codigo)));
  $: compartido = f.disciplinas.some((d) => d !== conjuntoElegido?.disciplina);
  $: anioInvalido = f.anioAdquisicion !== "" && (Number(f.anioAdquisicion) < 1900 || Number(f.anioAdquisicion) > 2100);
  $: invalido = !f.estacionId || !f.conjuntoId || !f.nombre.trim() || anioInvalido;

  let guardando = false;
  let error = "";

  function alternarDisciplina(codigo) {
    f.disciplinas = f.disciplinas.includes(codigo) ? f.disciplinas.filter((d) => d !== codigo) : [...f.disciplinas, codigo];
  }

  const texto = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());

  async function guardar() {
    if (invalido || guardando) return;
    guardando = true;
    error = "";
    try {
      const body = {
        estacionId: Number(f.estacionId),
        conjuntoId: Number(f.conjuntoId),
        nombre: f.nombre.trim(),
        disciplinas: [...new Set([conjuntoElegido?.disciplina, ...f.disciplinas].filter(Boolean))],
        codigo: texto(f.codigo),
        marca: texto(f.marca),
        modelo: texto(f.modelo),
        potencia: texto(f.potencia),
        serie: texto(f.serie),
        anioAdquisicion: f.anioAdquisicion === "" ? null : Number(f.anioAdquisicion),
        tieneManual: f.tieneManual === "" ? null : f.tieneManual === "true",
        cargoResponsable: texto(f.cargoResponsable),
        observaciones: texto(f.observaciones),
      };
      editando ? await substationAdmin.actualizarEquipo(registro.id, body) : await substationAdmin.crearEquipo(body);
      flash("Guardado");
      dispatch("saved");
    } catch (e) {
      error = e.message;
    } finally {
      guardando = false;
    }
  }

  async function cambiarEstado() {
    guardando = true;
    error = "";
    try {
      await substationAdmin.cambiarEstadoEquipo(registro.id, !registro.activo);
      flash(registro.activo ? "Equipo dado de baja" : "Equipo reactivado");
      dispatch("saved");
    } catch (e) {
      error = e.message;
    } finally {
      guardando = false;
    }
  }

  function cerrar() {
    dispatch("close");
  }

  function enfocar(node) {
    node.focus();
  }

  function onKeydown(e) {
    if (e.key === "Escape") cerrar();
  }
</script>

<svelte:window on:keydown={onKeydown} />

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="sub-overlay" on:click|self={cerrar}>
  <div class="sub-modal ancho" role="dialog" aria-modal="true" aria-label={editando ? "Editar equipo" : "Nuevo equipo"}>
    <div class="sub-modal-head">
      <span class="sub-modal-title">{editando ? `Editar equipo · ${registro.nombre}` : "Nuevo equipo"}</span>
      <button class="sub-modal-x" aria-label="Cerrar" on:click={cerrar}>×</button>
    </div>

    <form class="sub-modal-body" on:submit|preventDefault={guardar}>
      <div class="dos">
        <label class="sub-field">Estación
          <select class="sub-select" bind:value={f.estacionId} use:enfocar>
            <option value="" disabled>Elegir…</option>
            {#each opcionesEstacion as s (s.id)}<option value={s.id}>{s.nombre}</option>{/each}
          </select>
        </label>
        <label class="sub-field">Conjunto
          <select class="sub-select" bind:value={f.conjuntoId}>
            <option value="" disabled>Elegir…</option>
            {#each opcionesConjunto as c (c.id)}<option value={c.id}>{c.nombre} · {disciplinaLabel(c.disciplina)}</option>{/each}
          </select>
        </label>
      </div>
      <label class="sub-field">Nombre
        <input class="sub-input" bind:value={f.nombre} maxlength="200" placeholder="Ej. Motor eléctrico 3" />
        <span class="sub-field-hint">Único en la estación (en otra puede haber uno con el mismo nombre).</span>
      </label>

      {#if conjuntoElegido && otrasDisciplinas.length}
        <div class="sub-field">
          <span>Disciplinas</span>
          <label class="check"><input type="checkbox" checked disabled />{disciplinaLabel(conjuntoElegido.disciplina)} (la de su conjunto)</label>
          {#each otrasDisciplinas as d (d.codigo)}
            <label class="check">
              <input type="checkbox" checked={f.disciplinas.includes(d.codigo)} on:change={() => alternarDisciplina(d.codigo)} />{d.nombre}
            </label>
          {/each}
          {#if compartido}
            <span class="aviso-compartido">Equipo compartido: un solo registro que aparece en la hoja de vida de las disciplinas marcadas.</span>
          {/if}
        </div>
      {/if}

      <div class="ficha">
        <button type="button" class="ficha-titulo" aria-expanded={conFicha} on:click={() => (conFicha = !conFicha)}>
          <span><strong>Ficha técnica</strong> <span class="gris">· opcional (sale en el formato F18)</span></span>
          <span class="sub-link">{conFicha ? "Ocultar" : "Llenar"}</span>
        </button>
        {#if conFicha}
          <div class="tres">
            <label class="sub-field">Marca<input class="sub-input" bind:value={f.marca} maxlength="120" placeholder="Ej. Siemens" /></label>
            <label class="sub-field">Modelo<input class="sub-input" bind:value={f.modelo} maxlength="120" /></label>
            <label class="sub-field">No. de serie<input class="sub-input" bind:value={f.serie} maxlength="120" /></label>
            <label class="sub-field">Potencia o capacidad<input class="sub-input" bind:value={f.potencia} maxlength="120" placeholder="Ej. 200 HP · 460 V · 235 A" /></label>
            <label class="sub-field">Año de adquisición
              <input class="sub-input" type="number" min="1900" max="2100" bind:value={f.anioAdquisicion} />
              {#if anioInvalido}<span class="sub-field-error">Entre 1900 y 2100</span>{/if}
            </label>
            <label class="sub-field">¿Tiene manual?
              <select class="sub-select" bind:value={f.tieneManual}>
                <option value="">No se sabe</option><option value="true">Sí</option><option value="false">No</option>
              </select>
            </label>
            <label class="sub-field">Código<input class="sub-input" bind:value={f.codigo} maxlength="60" /></label>
            <label class="sub-field">Cargo responsable<input class="sub-input" bind:value={f.cargoResponsable} maxlength="120" placeholder="Ej. Administrador de unidad" /></label>
            <label class="sub-field">Observaciones<input class="sub-input" bind:value={f.observaciones} maxlength="500" /></label>
          </div>
        {/if}
      </div>

      {#if conjuntoElegido?.elementos?.length}
        <div class="sub-field">
          <span>Elementos <span class="gris">· los del conjunto {conjuntoElegido.nombre}</span></span>
          <span class="elementos">{conjuntoElegido.elementos.map((e) => e.nombre).join(" · ")}</span>
          <span class="sub-field-hint">Se administran en «Conjuntos y elementos».</span>
        </div>
      {/if}

      {#if editando}
        <div class="off">
          <span class="off-text">
            {registro.activo
              ? "Dar de baja lo quita de la lista del móvil. Su hoja de vida y sus visitas se conservan."
              : "Dado de baja: el móvil no lo ofrece. Su hoja de vida se conserva."}
          </span>
          <button type="button" class="sub-btn-danger-outline" disabled={guardando} on:click={cambiarEstado}>
            {registro.activo ? "Dar de baja" : "Reactivar"}
          </button>
        </div>
      {/if}

      {#if error}<div class="sub-field-error" role="alert">{error}</div>{/if}
      <button type="submit" hidden aria-hidden="true" tabindex="-1"></button>
    </form>

    <div class="sub-modal-foot">
      <button class="sub-btn" on:click={cerrar}>Cancelar</button>
      <button class="sub-btn-primary" disabled={invalido || guardando} on:click={guardar}>Guardar</button>
    </div>
  </div>
</div>

<style>
  .sub-modal.ancho {
    width: 760px;
    max-width: calc(100vw - 32px);
    max-height: calc(100vh - 40px);
    display: flex;
    flex-direction: column;
  }
  .sub-modal.ancho .sub-modal-body {
    overflow-y: auto;
  }
  .dos {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .tres {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px 12px;
    padding-top: 10px;
  }
  @media (max-width: 640px) {
    .dos,
    .tres {
      grid-template-columns: 1fr;
    }
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .aviso-compartido {
    font-size: 12.5px;
    color: #5b3fa0;
    background: #f7f3fc;
    border-radius: 8px;
    padding: 8px 10px;
  }
  .ficha {
    border-top: 1px solid #ebe9e4;
    padding-top: 10px;
  }
  .ficha-titulo {
    all: unset;
    cursor: pointer;
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    font-size: 13.5px;
  }
  .ficha-titulo:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .gris {
    color: #898781;
    font-weight: 400;
  }
  .elementos {
    font-size: 13px;
    color: #3f3e3b;
    line-height: 1.5;
  }
  .off {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border: 1px solid rgba(208, 59, 59, 0.2);
    border-radius: 8px;
    background: #fdf6f6;
  }
  .off-text {
    font-size: 12.5px;
    color: #52514e;
  }
</style>

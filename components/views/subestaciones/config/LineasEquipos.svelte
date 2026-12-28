<script>
  /**
   * Líneas de bombeo (D12) y equipos de una estación para una disciplina: una tabla agrupada por línea, cada equipo con
   * su lugar, su tipo y los conjuntos donde aparece. Vive en la página de la disciplina que revisa por líneas
   * (Electromecánico), entre Conjuntos y Actividades (reunión del 28/12). Los equipos se editan en su propia página.
   */
  import { push } from "svelte-spa-router";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { rutaEquipo } from "../../../../utils/configuracion.js";
  import { gruposPorLinea, proponerLinea, lugarTexto, faltaPorLlenar } from "../../../../utils/equipoPagina.js";
  import { opcionesEstaciones } from "../../../../utils/opcionesFiltro.js";
  import { activa } from "../../../../utils/teclado.js";
  import SelectBuscable from "../../../shared/SelectBuscable.svelte";
  import Loader from "../../../shared/Loader.svelte";

  /** Código de la disciplina: solo salen sus equipos. */
  export let disciplina;
  export let estaciones = [];
  export let conjuntos = [];
  /** Id de la estación que se ve (bind). */
  export let estacionId = "";

  let lineas = [];
  let equipos = [];
  let cargando = true;
  // Líneas: renombrar y quitar en su encabezado.
  let editandoLinea = null;
  let nombreLinea = "";
  let confirmarQuitarLinea = null;
  let ocupadoLinea = false;
  let errorLineas = "";

  $: estacion = estaciones.find((s) => String(s.id) === String(estacionId)) ?? null;
  $: grupos = gruposPorLinea(equipos, lineas);
  $: falta = faltaPorLlenar(equipos, lineas);
  /** El conjunto por par queda propuesto en «+ Equipo». */
  $: conjuntoNuevo = conjuntos.find((c) => c.disciplina === disciplina && c.activa && c.esPar)?.id;

  const nombreConjunto = (id) => conjuntos.find((c) => c.id === id);
  const apareceEn = (e) => (e.conjuntoIds?.length ? e.conjuntoIds : [e.conjuntoId]).map(nombreConjunto).filter(Boolean);

  let pedido = 0;
  async function cargarEquipos() {
    const mio = ++pedido;
    const [l, e] = await Promise.all([substationAdmin.listarSubsistemas(estacion.id), substationAdmin.listarEquipos(estacion.id)]);
    if (mio !== pedido) return; // ya se eligió otra estación
    lineas = l ?? [];
    equipos = (e ?? []).filter((x) => (x.estacionId == null || x.estacionId === estacion.id) && (x.disciplinas ?? []).includes(disciplina));
  }

  let vista = null;
  $: if (estacion && estacion.id !== vista) cambiarEstacion(estacion.id);
  async function cambiarEstacion(id) {
    vista = id;
    cargando = true;
    editandoLinea = null;
    confirmarQuitarLinea = null;
    errorLineas = "";
    lineas = [];
    equipos = [];
    try {
      await cargarEquipos();
    } catch (e) {
      errorLineas = e.message;
    } finally {
      if (vista === id) cargando = false;
    }
  }

  async function hacerLinea(accion, exito) {
    ocupadoLinea = true;
    errorLineas = "";
    try {
      await accion();
      flash(exito);
      editandoLinea = null;
      confirmarQuitarLinea = null;
      await cargarEquipos();
    } catch (e) {
      errorLineas = e.message;
    } finally {
      ocupadoLinea = false;
    }
  }
  const nuevaLinea = () => {
    const nombre = proponerLinea(lineas);
    return hacerLinea(() => substationAdmin.crearSubsistema({ estacionId: estacion.id, nombre }), `${nombre} creada`);
  };
  const renombrarLinea = (l) => hacerLinea(
    () => substationAdmin.actualizarSubsistema(l.id, { estacionId: estacion.id, nombre: nombreLinea.trim(), orden: l.orden }),
    `${nombreLinea.trim()} guardada`);
  function quitarLinea(l) {
    if (l.activo && confirmarQuitarLinea !== l.id) {
      confirmarQuitarLinea = l.id;
      return;
    }
    hacerLinea(() => substationAdmin.cambiarEstadoSubsistema(l.id, !l.activo), l.activo ? `${l.nombre} quitada` : `${l.nombre} reactivada`);
  }

  const cols = "minmax(0,1.3fr) 130px minmax(0,1fr) minmax(0,1.4fr) 110px";
</script>

<div class="cuerpo">
  <div class="sec-cab">
    <span class="sec-titulo">Líneas y equipos</span>
    <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular · «¿Cuál?»</span><span class="se-ve-chip">F18 · columnas por línea</span></span>
  </div>
  <span class="sec-ayuda">Cada línea de bombeo agrupa su motor y su bomba, que se revisan juntos. Un equipo se edita en su página: clic en su nombre.</span>
  <div class="estacion">
    <span>Estación</span>
    <SelectBuscable bind:value={estacionId} opciones={opcionesEstaciones(estaciones)} todas="Elija una estación" ariaLabel="Estación" buscarPlaceholder="Buscar estación…" />
  </div>
  {#if !estacion}
    <div class="vacio gris">Elija una estación para ver sus líneas y equipos.</div>
  {:else if cargando}
    <div class="centro"><Loader /></div>
  {:else}
    {#if falta}<div class="aviso-ambar">Falta por llenar: {falta}.</div>{/if}
    <div class="acciones-lineas">
      <button class="sub-btn" disabled={ocupadoLinea} on:click={nuevaLinea}>+ Línea de bombeo</button>
      <button class="sub-btn-primary" on:click={() => push(rutaEquipo("nuevo", { estacion: estacion.id, conjunto: conjuntoNuevo }))}>+ Equipo</button>
    </div>
    {#if errorLineas}<div class="sub-field-error" role="alert">{errorLineas}</div>{/if}
    <div class="tabla-eq scroll-x">
      <div class="sub-th" style="grid-template-columns:{cols}">
        <span>Equipo</span><span>Lugar en la línea</span><span>Tipo de equipo</span><span>Aparece en</span><span>Estado</span>
      </div>
      {#each grupos as g (g.key)}
        <div class="grupo" class:quitada={g.linea && !g.linea.activo} role="group" aria-label={g.titulo}>
          {#if g.linea && editandoLinea === g.linea.id}
            <input class="sub-input" bind:value={nombreLinea} maxlength="120" aria-label="Nombre de la línea"
              on:keydown={(e) => e.key === "Enter" && nombreLinea.trim() && renombrarLinea(g.linea)} />
            <button class="sub-btn chico" disabled={ocupadoLinea || !nombreLinea.trim()} on:click={() => renombrarLinea(g.linea)}>Guardar</button>
            <button class="enlace" on:click={() => (editandoLinea = null)}>Cancelar</button>
          {:else}
            <strong>{g.titulo}</strong>
            {#if g.linea && !g.linea.activo}<span class="sub-badge neu">Quitada</span>{/if}
            {#if g.par}<span class="gris">{g.par}</span>{/if}
            {#if g.valvulas.length}<span class="gris">{g.par ? "· " : ""}{g.valvulas.length === 1 ? "Válvula" : "Válvulas"}: {g.valvulas.join(", ")}</span>{/if}
            {#if g.par && !g.parCompleto}<span class="sub-badge warn" title="El par motor-bomba se revisa junto: falta uno de los dos">Falta el motor o la bomba</span>{/if}
            <span class="espacio"></span>
            {#if g.linea}
              {#if confirmarQuitarLinea === g.linea.id}
                <span class="gris">¿Quitarla? Sus equipos quedan sin línea.</span>
                <button class="enlace" on:click={() => (confirmarQuitarLinea = null)}>Cancelar</button>
                <button class="enlace peligro" disabled={ocupadoLinea} on:click={() => quitarLinea(g.linea)}>Sí, quitar</button>
              {:else}
                <button class="enlace" on:click={() => ((editandoLinea = g.linea.id), (nombreLinea = g.linea.nombre))}>Renombrar</button>
                <button class="enlace" disabled={ocupadoLinea} on:click={() => quitarLinea(g.linea)}>{g.linea.activo ? "Quitar" : "Reactivar"}</button>
              {/if}
            {/if}
          {/if}
        </div>
        {#each g.equipos as e (e.id)}
          <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
          <div class="sub-tr clickable" class:inactivo={!e.activo} style="grid-template-columns:{cols}" role="button" tabindex="0"
            aria-label={`Abrir ${e.nombre}`} on:click={() => push(rutaEquipo(e.id))} on:keydown={(ev) => activa(ev) && push(rutaEquipo(e.id))}>
            <span class="nombre">{e.nombre}{#if e.serie}<span class="gris"> · {e.serie}</span>{/if}</span>
            <span>{e.rolPar ? lugarTexto(e.rolPar) : "—"}</span>
            <span>{#if e.tipoEquipoNombre}{e.tipoEquipoNombre}{:else}<span class="falta">Sin tipo</span>{/if}</span>
            <span class="chips">
              {#each apareceEn(e) as c (c.id)}<span class="chip">{disciplinaLabel(c.disciplina)} · {c.nombre}</span>{/each}
              {#if (e.disciplinas ?? []).length > 1}<span class="sub-badge warn">Compartido</span>{/if}
            </span>
            <span>{#if e.activo}<span class="sub-badge ok">✓ Activo</span>{:else}<span class="sub-badge neu">○ De baja</span>{/if}</span>
          </div>
        {:else}
          <div class="vacio gris">{g.linea ? "Sin equipos en esta línea." : "Sin equipos registrados."}</div>
        {/each}
      {/each}
    </div>
  {/if}
</div>

<style>
  .acciones-lineas {
    display: flex;
    gap: 8px;
  }
  .scroll-x {
    overflow-x: auto;
  }
  .sub-th,
  .sub-tr,
  .grupo {
    min-width: 760px;
  }
  .grupo {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    background: #f6f5f2;
    border-top: 1px solid #ebe9e4;
    font-size: 14px;
  }
  .grupo .sub-input {
    max-width: 260px;
  }
  .quitada {
    color: #898781;
  }
  .espacio {
    flex: 1;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-weight: 600;
    font-size: 13px;
  }
  .enlace:focus-visible {
    outline: 2px solid #2a78d6;
  }
  .enlace.peligro {
    color: #b3261e;
  }
  .chico {
    padding: 4px 10px;
  }
  .nombre {
    font-weight: 600;
  }
  .falta {
    color: #9a6200;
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
  .inactivo {
    color: #898781;
  }
  .vacio {
    padding: 10px 14px;
    font-size: 13px;
  }
  .estacion {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 420px;
    font-size: 13px;
    font-weight: 600;
  }
  .centro {
    display: flex;
    justify-content: center;
    padding: 32px;
  }
</style>

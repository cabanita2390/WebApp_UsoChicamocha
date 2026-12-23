<script>
  /**
   * Subsistemas (líneas de bombeo, D12) de una estación, dentro de su ficha en Configuración › Estaciones. Cada
   * línea agrupa su bomba, su motor y sus válvulas; la hoja de vida y el F18 se ordenan por ella. Cada cambio se
   * guarda solo. Un subsistema con equipos activos no se quita (el servidor responde 409 y se muestra el motivo).
   */
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";

  /** EstacionResponse */
  export let estacion;

  let lista = [];
  let cargando = true;
  let error = "";
  let editandoId = null;
  let nombre = "";
  let ocupado = false;
  let confirmarQuitarId = null;

  async function cargar() {
    cargando = true;
    try {
      lista = (await substationAdmin.listarSubsistemas(estacion.id)) ?? [];
      error = "";
    } catch (e) {
      error = e.message;
    } finally {
      cargando = false;
    }
  }
  cargar();

  /** «Subsistema 3» si ya hay 1 y 2. */
  $: propuesto = (() => {
    const usados = lista.filter((s) => s.activo).map((s) => Number((s.nombre.match(/(\d+)\s*$/) ?? [])[1])).filter(Boolean);
    let n = 1;
    while (usados.includes(n)) n += 1;
    return `Subsistema ${n}`;
  })();

  async function hacer(accion, exito) {
    ocupado = true;
    error = "";
    try {
      await accion();
      flash(exito);
      editandoId = null;
      confirmarQuitarId = null;
      await cargar();
    } catch (e) {
      error = e.message;
    } finally {
      ocupado = false;
    }
  }

  const agregar = () => hacer(() => substationAdmin.crearSubsistema({ estacionId: estacion.id, nombre: propuesto }), `${propuesto} creado`);
  const renombrar = (s) =>
    hacer(() => substationAdmin.actualizarSubsistema(s.id, { estacionId: estacion.id, nombre, orden: s.orden }), `${nombre.trim()} guardado`);
  const alternar = (s) =>
    hacer(() => substationAdmin.cambiarEstadoSubsistema(s.id, !s.activo), s.activo ? `${s.nombre} quitado` : `${s.nombre} reactivado`);
</script>

<div class="sub-field subsistemas">
  <span class="t">Subsistemas <span class="gris">· líneas de bombeo</span></span>
  <span class="sub-field-hint">Cada línea agrupa su bomba, su motor y sus válvulas. El equipo se asigna a su línea en la ficha del equipo.</span>
  {#if cargando}
    <span class="gris">Cargando…</span>
  {:else}
    {#each lista as s (s.id)}
      <div class="fila" class:quitado={!s.activo}>
        {#if editandoId === s.id}
          <input class="sub-input" bind:value={nombre} maxlength="120" aria-label="Nombre del subsistema"
            on:keydown={(e) => e.key === "Enter" && nombre.trim() && renombrar(s)} />
          <button type="button" class="sub-btn chico" disabled={ocupado || !nombre.trim()} on:click={() => renombrar(s)}>Guardar</button>
          <button type="button" class="enlace" on:click={() => (editandoId = null)}>Cancelar</button>
        {:else}
          <span class="nombre">{s.nombre}{#if !s.activo} <span class="sub-badge neu">Quitado</span>{/if}</span>
          <span class="gris">{s.equipos} {s.equipos === 1 ? "equipo" : "equipos"}</span>
          {#if s.activo}<button type="button" class="enlace" on:click={() => ((editandoId = s.id), (nombre = s.nombre))}>Renombrar</button>{/if}
          {#if s.activo && confirmarQuitarId === s.id}
            <span class="confirmar">¿Quitar {s.nombre}?</span>
            <button type="button" class="enlace" disabled={ocupado} on:click={() => (confirmarQuitarId = null)}>Cancelar</button>
            <button type="button" class="enlace peligro" disabled={ocupado} on:click={() => alternar(s)}>Sí, quitar</button>
          {:else}
            <button type="button" class="enlace" disabled={ocupado} on:click={() => (s.activo ? (confirmarQuitarId = s.id) : alternar(s))}>{s.activo ? "Quitar" : "Reactivar"}</button>
          {/if}
        {/if}
      </div>
    {:else}
      <span class="gris">Sin subsistemas. Agrega el primero si la estación tiene líneas de bombeo.</span>
    {/each}
    <button type="button" class="sub-btn chico agregar" disabled={ocupado} on:click={agregar}>+ Agregar «{propuesto}»</button>
  {/if}
  {#if error}<div class="sub-field-error" role="alert">{error}</div>{/if}
</div>

<style>
  .subsistemas {
    border-top: 1px solid #f0efed;
    padding-top: 12px;
    gap: 6px;
  }
  .t {
    font-weight: 600;
  }
  .gris {
    color: #6b6a66;
    font-size: 12.5px;
    font-weight: 400;
  }
  .fila {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 0;
    font-size: 13px;
  }
  .fila .sub-input {
    flex: 1;
    min-width: 0;
  }
  .nombre {
    flex: 1;
  }
  .quitado .nombre {
    color: #898781;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-size: 12.5px;
  }
  .enlace:hover {
    text-decoration: underline;
  }
  .enlace:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .confirmar {
    color: #d03b3b;
    font-weight: 600;
    font-size: 12.5px;
  }
  .peligro {
    color: #d03b3b;
  }
  .agregar {
    align-self: flex-start;
  }
</style>

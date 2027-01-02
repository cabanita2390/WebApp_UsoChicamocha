<script>
  /**
   * Motivos de retraso: la lista que el operario elige al registrar una cita vencida (también puede escribir
   * «Otro motivo»). Lista editable en línea: cada cambio se guarda solo. Los quitados se ven atenuados y se
   * pueden reactivar. Los errores del servidor (409 por nombre repetido) salen en el aviso de Configuración.
   */
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";

  let lista = [];
  let cargando = true;
  let editandoId = null;
  let nombre = "";
  let nuevo = "";
  let ocupado = false;
  let confirmarQuitarId = null;

  async function cargar() {
    try {
      lista = (await substationAdmin.listarMotivosRetraso()) ?? [];
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      cargando = false;
    }
  }
  cargar();

  async function hacer(accion, exito) {
    ocupado = true;
    try {
      await accion();
      flash(exito);
      editandoId = null;
      confirmarQuitarId = null;
      await cargar();
      return true;
    } catch (e) {
      flash(e.message, { error: true });
      return false;
    } finally {
      ocupado = false;
    }
  }

  const visitasTexto = (n) => (!n ? "Sin visitas" : `${n} ${n === 1 ? "visita" : "visitas"}`);

  async function agregar() {
    const texto = nuevo.trim();
    if (!texto) return;
    if (await hacer(() => substationAdmin.crearMotivoRetraso({ nombre: texto }), `${texto} creado`)) nuevo = "";
  }
  const renombrar = (m) =>
    hacer(() => substationAdmin.actualizarMotivoRetraso(m.id, { nombre: nombre.trim(), orden: m.orden }), `${nombre.trim()} guardado`);
  const alternar = (m) =>
    hacer(() => substationAdmin.cambiarEstadoMotivoRetraso(m.id, !m.activo), m.activo ? `${m.nombre} quitado` : `${m.nombre} reactivado`);
</script>

<div class="sub-card motivos">
  <span class="sub-field-hint">El operario elige uno de estos motivos cuando registra una cita vencida. También puede escribir «Otro motivo».</span>
  <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular · paso Cita</span><span class="se-ve-chip">Detalle de la visita</span><span class="se-ve-chip">Excel · Visitas</span></span>
  {#if cargando}
    <span class="gris">Cargando…</span>
  {:else}
    {#each lista as m (m.id)}
      <div class="fila" class:quitado={!m.activo}>
        {#if editandoId === m.id}
          <input class="sub-input" bind:value={nombre} maxlength="120" aria-label="Nombre del motivo"
            on:keydown={(e) => e.key === "Enter" && nombre.trim() && renombrar(m)} />
          <button type="button" class="sub-btn chico" disabled={ocupado || !nombre.trim()} on:click={() => renombrar(m)}>Guardar</button>
          <button type="button" class="enlace" on:click={() => (editandoId = null)}>Cancelar</button>
        {:else}
          <span class="nombre">{m.nombre}{#if !m.activo} <span class="sub-badge neu">Quitado</span>{/if}</span>
          <span class="gris">{visitasTexto(m.visitas)}</span>
          {#if m.activo}<button type="button" class="enlace" on:click={() => ((editandoId = m.id), (nombre = m.nombre))}>Renombrar</button>{/if}
          {#if m.activo && confirmarQuitarId === m.id}
            <span class="confirmar">¿Quitar {m.nombre}?</span>
            <button type="button" class="enlace" disabled={ocupado} on:click={() => (confirmarQuitarId = null)}>Cancelar</button>
            <button type="button" class="enlace peligro" disabled={ocupado} on:click={() => alternar(m)}>Sí, quitar</button>
          {:else}
            <button type="button" class="enlace" disabled={ocupado} on:click={() => (m.activo ? (confirmarQuitarId = m.id) : alternar(m))}>{m.activo ? "Quitar" : "Reactivar"}</button>
          {/if}
        {/if}
      </div>
    {:else}
      <span class="gris">Sin motivos. Agrega el primero.</span>
    {/each}
    <div class="fila nuevo">
      <input class="sub-input" bind:value={nuevo} maxlength="120" placeholder="Nuevo motivo" aria-label="Nuevo motivo"
        on:keydown={(e) => e.key === "Enter" && agregar()} />
      <button type="button" class="sub-btn chico" disabled={ocupado || !nuevo.trim()} on:click={agregar}>Agregar</button>
    </div>
  {/if}
</div>

<style>
  .motivos {
    padding: 14px 18px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .se-ve {
    display: inline-flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
    font-size: 12.5px;
    color: #52514e;
  }
  .se-ve-chip {
    padding: 2px 8px;
    border-radius: 999px;
    background: #eef3fa;
    color: #174a88;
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
  .nuevo {
    border-top: 1px solid #f0efed;
    padding-top: 10px;
    margin-top: 4px;
  }
  .nombre {
    flex: 1;
  }
  .quitado .nombre {
    color: #898781;
  }
  .quitado {
    opacity: 0.75;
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
</style>

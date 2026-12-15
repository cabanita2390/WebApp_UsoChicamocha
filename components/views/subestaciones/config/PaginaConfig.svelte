<script>
  /**
   * Esqueleto de las páginas de Configuración (estación, equipo, disciplina, tipo de equipo): migas,
   * encabezado y secciones numeradas que se guardan cada una por su lado (el patrón de la página del
   * conjunto). Lo de adentro de cada sección lo pone la página; los estilos comunes de las secciones
   * (.cuerpo, .pie, .sec-titulo…) viven aquí para que todas se vean iguales.
   */
  import { createEventDispatcher } from "svelte";
  import { push } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import Loader from "../../../shared/Loader.svelte";
  import ErrorCarga from "../ErrorCarga.svelte";
  import SubToast from "../SubToast.svelte";

  /** [{ label, ruta? }]: la última es la página actual (sin ruta). */
  export let migas = [];
  /** Texto del botón de volver («← Disciplinas»). */
  export let volverTexto = "← Configuración";
  export let titulo = "";
  export let subtitulo = "";
  /** null | true (Activo) | false (Inactivo) */
  export let activo = null;
  /** [{ id, n, label, cuenta?, sucio?, activa? }] */
  export let secciones = [];
  export let seccion = "";
  export let cargando = false;
  export let errorCarga = "";
  /** «la estación», «el equipo»… para el mensaje de error. */
  export let que = "la página";

  const dispatch = createEventDispatcher();
  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
</script>

<div class="sub-mod pagina-config">
  {#if !esAdmin}
    <div class="sub-card denegado">
      <strong>Configuración disponible solo para ADMIN</strong>
      <button class="sub-btn" on:click={() => push("/subestaciones")}>Volver a Seguimiento</button>
    </div>
  {:else}
    <nav class="ruta" aria-label="Ruta">
      <button type="button" class="sub-btn" on:click={() => dispatch("volver")}>{volverTexto}</button>
      <span class="migas">
        {#each migas as m, i}
          {#if i > 0}<span aria-hidden="true">{" › "}</span>{/if}
          {#if m.ruta}<button type="button" class="miga" on:click={() => dispatch("ir", m.ruta)}>{m.label}</button>{:else}<strong>{m.label}</strong>{/if}
        {/each}
      </span>
    </nav>

    {#if cargando}
      <div class="cargando"><Loader /></div>
    {:else if errorCarga}
      <ErrorCarga {que} mensaje={errorCarga} on:reintentar={() => dispatch("reintentar")} />
    {:else}
      <div class="sub-card encabezado">
        <slot name="icono" />
        <span class="enc-texto">
          <h1 class="enc-titulo">{titulo}</h1>
          {#if subtitulo}<span class="enc-sub">{subtitulo}</span>{/if}
          <slot name="sub" />
        </span>
        <slot name="acciones" />
        {#if activo === true}<span class="sub-badge ok">✓ Activo</span>{:else if activo === false}<span class="sub-badge neu">○ Inactivo</span>{/if}
      </div>

      {#if secciones.length > 1}
        <div class="sub-seg secciones" role="tablist" aria-label="Secciones">
          {#each secciones as s (s.id)}
            <button role="tab" aria-selected={seccion === s.id} class:on={seccion === s.id} disabled={s.activa === false}
              title={s.activa === false ? "Primero guarda los datos" : ""} on:click={() => (seccion = s.id)}>
              <span class="num">{s.n}</span>{s.label}{#if s.cuenta != null}<span class="cuenta">· {s.cuenta}</span>{/if}
              {#if s.sucio}<span class="punto" title="Cambios sin guardar"><span class="sr">(sin guardar)</span></span>{/if}
            </button>
          {/each}
        </div>
      {/if}

      <slot />
    {/if}
  {/if}
  <SubToast />
</div>

<style>
  .ruta {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .migas {
    font-size: 14px;
    color: #6b6a66;
  }
  .migas strong {
    color: #0b0b0b;
  }
  .miga {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
  }
  .miga:hover {
    text-decoration: underline;
  }
  .miga:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .denegado {
    padding: 48px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
  }
  .encabezado {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    padding: 18px 20px;
    margin-bottom: 14px;
  }
  .enc-texto {
    flex: 1 1 320px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .enc-titulo {
    margin: 0;
    font-size: 24px;
    font-weight: 800;
  }
  .enc-sub {
    font-size: 14px;
    color: #3f3e3b;
  }
  .secciones {
    margin-bottom: 14px;
  }
  .secciones button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .secciones button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .num {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #d8d6d1;
    font-size: 11.5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .secciones .on .num {
    background: #1f5fae;
    color: #fff;
  }
  .cuenta {
    color: #6b6a66;
    font-weight: 600;
  }
  .punto {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #e2b33a;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }

  /* Lo de adentro de las secciones, igual en todas las páginas. */
  .pagina-config :global(.seccion) {
    margin-bottom: 14px;
  }
  .pagina-config :global(.seccion[hidden]),
  .pagina-config :global(section[hidden]) {
    display: none;
  }
  .pagina-config :global(.cuerpo) {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 18px 20px;
  }
  .pagina-config :global(.sec-titulo) {
    font-size: 16px;
    font-weight: 800;
  }
  .pagina-config :global(.sec-cab) {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .pagina-config :global(.sec-ayuda) {
    font-size: 14px;
    color: #3f3e3b;
    margin-top: -8px;
  }
  .pagina-config :global(.se-ve) {
    display: inline-flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
    font-size: 12.5px;
    color: #52514e;
  }
  .pagina-config :global(.se-ve-chip) {
    padding: 2px 8px;
    border-radius: 999px;
    background: #eef3fa;
    color: #174a88;
    font-weight: 600;
  }
  .pagina-config :global(.dos) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    max-width: 900px;
  }
  .pagina-config :global(.tres) {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px;
    max-width: 1100px;
  }
  .pagina-config :global(.pie) {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 14px 20px;
    border-top: 1px solid #ebe9e4;
  }
  .pagina-config :global(.pendiente) {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: #7a5000;
  }
  .pagina-config :global(.pendiente .punto) {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #e2b33a;
  }
  .pagina-config :global(.espacio) {
    flex: 1 1 auto;
  }
  .pagina-config :global(.estado-pie) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 18px;
    border: 1px solid rgba(208, 59, 59, 0.2);
    font-size: 14px;
    color: #3f3e3b;
    margin-top: 14px;
  }
  .pagina-config :global(.aviso-info) {
    padding: 10px 12px;
    border-radius: 10px;
    background: #f3f7fd;
    border: 1px solid #d6e4f6;
    color: #174a88;
    font-size: 14px;
  }
  .pagina-config :global(.aviso-ambar) {
    padding: 10px 12px;
    border-radius: 10px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
    color: #7a5000;
    font-size: 14px;
  }
  .pagina-config :global(.check) {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
  }
  .pagina-config :global(.gris) {
    color: #52514e;
  }
  @media (max-width: 760px) {
    .pagina-config :global(.dos),
    .pagina-config :global(.tres) {
      grid-template-columns: 1fr;
    }
  }
</style>

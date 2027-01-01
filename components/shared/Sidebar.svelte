<script>
  import { link, location } from "svelte-spa-router";
  import { auth } from "../../stores/auth.js";
  import { SECCIONES, moduloDeRuta } from "../../config/navegacion.js";
  import { puedeVerRuta } from "../../config/route-access.js";

  $: rol = $auth?.currentUser?.role;
  // Una sección sin nada que este rol pueda abrir no se muestra.
  $: secciones = SECCIONES
    .map((s) => ({ ...s, items: s.items.filter((i) => puedeVerRuta(i.href, rol)) }))
    .filter((s) => s.items.length);
  $: actual = moduloDeRuta($location);
</script>

<nav class="sidebar" aria-label="Módulos">
  {#each secciones as s (s.id)}
    <div class="section-header" class:actual={actual?.seccion.id === s.id}><span>{s.label}</span></div>
    {#each s.items as i (i.href)}
      <a class="nav-item" class:active={actual?.item.href === i.href} aria-current={actual?.item.href === i.href ? "page" : undefined}
        href={i.href} use:link title={i.titulo}>
        {#if i.icono}
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true"><path d={i.icono} /></svg>
        {:else}
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="nav-icon-consolidado" aria-hidden="true">
          <path d="M6 2H14L20 8V20C20 21.1 19.1 22 18 22H6C4.9 22 4 21.1 4 20V4C4 2.9 4.9 2 6 2Z" fill="none" stroke="currentColor" stroke-width="2" />
          <path d="M18 2C18 2 15 6 15 9A3 3 0 0 0 21 9C21 6 18 2 18 2Z" fill="currentColor" />
          <path d="M8 11L12 9L16 11V15L12 17L8 15Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <circle cx="12" cy="13" r="1.5" fill="none" stroke="currentColor" stroke-width="1.4" />
        </svg>
        {/if}
        <span class="nav-text">{i.label}</span>
      </a>
    {/each}
  {/each}
</nav>

<style>
  .sidebar {
    height: 100%;
    width: 60px;
    background: #ffffff;
    border-right: 1px solid #d8d8d6;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 0;
    gap: 0;
    transition: width 0.3s ease;
    overflow-y: auto;
    overflow-x: hidden;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  }
  .sidebar:hover,
  .sidebar:has(:focus-visible) {
    width: 220px;
  }

  /* Contraído no hay texto: queda una línea fina entre secciones, con la misma altura para que los íconos no se muevan. */
  .section-header {
    position: relative;
    width: 100%;
    height: 30px;
    padding: 11px 16px 0;
    font-size: 10.5px;
    line-height: 14px;
    color: #6b6964;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    white-space: nowrap;
    box-sizing: border-box;
    flex-shrink: 0;
  }
  .section-header::before {
    content: "";
    position: absolute;
    top: 5px;
    left: 12px;
    right: 12px;
    border-top: 1px solid #e4e4e2;
  }
  .section-header:first-child::before {
    display: none;
  }
  .section-header.actual {
    color: #1f5fae;
  }
  .section-header span {
    transition: opacity 0.2s ease;
  }
  .sidebar:not(:hover):not(:has(:focus-visible)) .section-header span {
    opacity: 0;
  }

  .nav-item {
    position: relative;
    flex-shrink: 0;
    width: 100%;
    height: 40px;
    background: #ffffff;
    border: none;
    cursor: pointer;
    display: flex;
    justify-content: flex-start;
    align-items: center;
    padding: 0 14px;
    gap: 14px;
    text-decoration: none;
    color: #33322f;
    box-sizing: border-box;
  }
  .nav-item:hover {
    background: #f5f6f8;
  }
  .nav-item:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: -2px;
  }
  /* El módulo en el que se está: fondo azul claro y barra, visible también con el menú contraído. */
  .nav-item:active,
  .nav-item.active {
    background: #e8f1fb;
    color: #1f5fae;
  }
  .nav-item.active::before {
    content: "";
    position: absolute;
    left: 0;
    top: 6px;
    bottom: 6px;
    width: 4px;
    border-radius: 0 4px 4px 0;
    background: #2a78d6;
  }
  .nav-item svg {
    width: 22px;
    height: 22px;
    fill: currentColor;
    flex-shrink: 0;
  }

  /* Consolidado: documento + aceite (trazo + gota rellena); anula fill heredado en trazos */
  .nav-item svg.nav-icon-consolidado {
    fill: none;
    stroke: currentColor;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .nav-item svg.nav-icon-consolidado path:nth-of-type(2) {
    fill: currentColor;
    stroke: none;
  }
  .nav-item svg.nav-icon-consolidado path:nth-of-type(1),
  .nav-item svg.nav-icon-consolidado path:nth-of-type(3) {
    fill: none;
    stroke: currentColor;
  }
  .nav-item svg.nav-icon-consolidado circle {
    fill: none;
    stroke: currentColor;
  }

  .nav-text {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    opacity: 0;
    transition: opacity 0.2s ease;
  }
  .sidebar:hover .nav-text,
  .sidebar:has(:focus-visible) .nav-text {
    opacity: 1;
    transition-delay: 0.15s;
  }
  .nav-item.active .nav-text {
    font-weight: 700;
  }
</style>

<script>
  /**
   * Sección «Equipos» de la página de un conjunto: los equipos físicos de cada estación (Motor eléctrico 3 de
   * Ayalas), agrupados por estación. Solo se ven: cada equipo se edita en su propia página (clic en su nombre) y
   * «+ Equipo en …» abre la de crear con la estación, el conjunto y el nombre propuesto. En los conjuntos de uno
   * por estación se explica que no hay que cargarlos (se crean con la primera visita si nadie los cargó antes) y se ven las estaciones que
   * todavía no lo tienen.
   */
  import { createEventDispatcher } from "svelte";
  import { push } from "svelte-spa-router";
  import { disciplinas } from "../../../../stores/disciplinas.js";
  import { horasTexto } from "../../../../utils/hojaVida.js";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import { rutaEquipo } from "../../../../utils/configuracion.js";
  import { lugarTexto } from "../../../../utils/equipoPagina.js";
  import { gruposPorEstacion, proponerNombre, estadoFicha, faltaEnFicha, ORIGEN_EQUIPO } from "../../../../utils/conjuntoPagina.js";

  /** ItemCatalogoResponse del conjunto. */
  export let conjunto;
  /** EquipoResponse[] de este conjunto (activos y dados de baja). */
  export let equipos = [];
  /** EstacionResponse[] */
  export let estaciones = [];
  /** Todos los conjuntos (ItemCatalogoResponse[]), para decir de dónde viene un equipo compartido (D10). */
  export let conjuntos = [];

  const dispatch = createEventDispatcher();

  $: varios = !!conjunto?.variosEquipos;
  let filtroEstacion = "";
  let q = "";
  let verSin = true;
  /** Estaciones desplegadas. */
  let abiertas = new Set();

  $: activas = estaciones.filter((s) => s.activa);
  // Con varios por estación salen todas las estaciones activas (si no, sin equipos no habría dónde agregar);
  // con uno por estación, las que aún no lo tienen se pueden ocultar.
  $: grupos = gruposPorEstacion(equipos, estaciones, { conTodas: varios || verSin })
    .filter((g) => !filtroEstacion || g.estacionId === Number(filtroEstacion))
    .map((g) => ({ ...g, visibles: g.equipos.filter((e) => coincideTexto([e.nombre, e.serie, e.marca], q)) }))
    .filter((g) => !q || g.visibles.length);
  $: totalActivos = equipos.filter((e) => e.activo).length;
  $: conEquipo = new Set(equipos.filter((e) => e.activo).map((e) => e.estacionId)).size;
  const nombreConjunto = (id) => conjuntos.find((c) => c.id === id)?.nombre ?? `#${id}`;
  const disciplinaDeConjunto = (id) => $disciplinas.find((d) => d.codigo === conjuntos.find((c) => c.id === id)?.disciplina)?.nombre ?? "";
  /** Es de otro conjunto y aquí aparece compartido. */
  $: esCompartidoAqui = (e) => e.conjuntoId !== conjunto?.id;

  // Sin nada elegido, desplegada la primera estación que tiene equipos (o la primera) para que se vea cómo es.
  let abiertoInicial = false;
  $: if (!abiertoInicial && grupos.length) {
    abiertoInicial = true;
    abiertas = new Set([(grupos.find((g) => g.activos) ?? grupos[0]).estacionId]);
  }

  // Reactiva: la plantilla la llama con g y, si fuera una función fija, no se volvería a dibujar al cambiar «abiertas».
  $: desplegada = (g) => !!q || !!filtroEstacion || abiertas.has(g.estacionId);
  function alternar(g) {
    const s = new Set(abiertas);
    s.has(g.estacionId) ? s.delete(g.estacionId) : s.add(g.estacionId);
    abiertas = s;
  }

  /** «+ Equipo en …»: la página de crear, con el nombre que sigue el patrón de los demás de la estación. */
  function nuevoEn(g) {
    const deEstacion = equipos.filter((e) => e.estacionId === g.estacionId && e.activo);
    push(rutaEquipo("nuevo", { estacion: g.estacionId, conjunto: conjunto.id, nombre: proponerNombre(deEstacion, conjunto, equipos) }));
  }
  const lineaTexto = (e) => [e.subsistemaNombre, e.rolPar ? lugarTexto(e.rolPar) : null].filter(Boolean).join(" · ") || "—";
</script>

<div class="sub-card">
  <div class="cab">
    <span class="titulo">Equipos de cada estación</span>
    {#if varios}
      <span class="ayuda">Los equipos <strong>físicos</strong> de «{conjunto.nombre}» en cada estación. Cada uno lleva su propia hoja de vida y en la visita el operario elige en cuál trabajó («¿Cuál?»). Clic en un equipo para ver o editar su ficha.</span>
    {:else}
      <div class="aviso ok" role="note">
        <strong>No hay que cargar nada.</strong> «{conjunto.nombre}» es de uno por estación: se crea solo la primera vez que un operario lo marca en esa estación. Su ficha técnica para el F18 se completa en la página del equipo.
      </div>
    {/if}
  </div>

  <div class="barra">
    <select class="sub-select" bind:value={filtroEstacion} aria-label="Estación">
      <option value="">Todas las estaciones</option>
      {#each activas as s (s.id)}<option value={String(s.id)}>{s.nombre}</option>{/each}
    </select>
    <input class="sub-buscar-tabla" type="search" bind:value={q} placeholder="Buscar por nombre o serie" aria-label="Buscar equipo" />
    {#if !varios}
      <label class="check"><input type="checkbox" bind:checked={verSin} />Mostrar las estaciones que aún no lo tienen</label>
    {/if}
    <span class="espacio"></span>
    <span class="resumen"><strong>{totalActivos}</strong> {totalActivos === 1 ? "equipo" : "equipos"} en {conEquipo} {conEquipo === 1 ? "estación" : "estaciones"}</span>
  </div>

  <div class="tabla-caja">
    <table class="tabla">
      <thead>
        <tr><th>Equipo</th><th>Línea</th><th>Serie</th><th>Ficha técnica</th><th>Horas</th><th>Cómo se creó</th><th>Estado</th></tr>
      </thead>
      <tbody>
        {#each grupos as g (g.estacionId)}
          <tr class="grupo">
            <td colspan="7">
              <span class="grupo-fila">
                <button type="button" class="grupo-btn" aria-expanded={desplegada(g)} on:click={() => alternar(g)}>
                  <span aria-hidden="true">{desplegada(g) ? "▾" : "▸"}</span>
                  <strong>{g.estacionNombre}</strong>
                  <span class="gris">{g.activos ? `${g.activos} ${g.activos === 1 ? "equipo" : "equipos"}` : varios ? "Sin equipos cargados" : "Sin equipo todavía"}</span>
                </button>
                <span class="espacio"></span>
                {#if varios || g.activos === 0}
                  <button type="button" class="enlace" on:click={() => nuevoEn(g)}>+ Equipo en {g.estacionNombre}</button>
                {:else}
                  <!-- Uno por estación y ya lo tiene: se dice por qué no hay «+ Equipo» y cómo tener más. -->
                  <span class="gris">Ya tiene su equipo · uno por estación</span>
                  <button type="button" class="enlace" on:click={() => dispatch("irADatos")}
                    title="Marca «Hay varios por estación» en Datos para poder agregar más">¿Hay más de uno?</button>
                {/if}
              </span>
            </td>
          </tr>
          {#if desplegada(g)}
            {#each g.visibles as e (e.id)}
              <tr id="equipo-{e.id}" class:baja={!e.activo}>
                <td class="nombre"><button type="button" class="enlace nombre-btn" on:click={() => push(rutaEquipo(e.id))}>{e.nombre}</button>
                  {#if esCompartidoAqui(e)}<span class="sub-badge neu" title="Se creó en «{nombreConjunto(e.conjuntoId)}» ({disciplinaDeConjunto(e.conjuntoId)}) y aparece también aquí">De «{nombreConjunto(e.conjuntoId)}»</span>{/if}
                  {#if (e.disciplinas ?? []).length > 1}<span class="sub-badge warn">Compartido</span>{/if}</td>
                <td class="gris">{lineaTexto(e)}</td>
                <td>{e.serie ?? "—"}</td>
                <td>{estadoFicha(e)}
                  {#if estadoFicha(e) !== "Sin ficha" && faltaEnFicha(e).length}<span class="falta">Falta {faltaEnFicha(e).join(", ")}</span>{/if}
                  {#if e.observaciones}<span class="falta obs" title={e.observaciones}>Tiene observaciones</span>{/if}
                </td>
                <td>{horasTexto(e.ultimaLecturaHoras)}</td>
                <td class="gris">{ORIGEN_EQUIPO[e.origen] ?? "—"}</td>
                <td>{#if e.activo}<span class="sub-badge ok">✓ Activo</span>{:else}<span class="sub-badge neu">Dado de baja</span>{/if}</td>
              </tr>
            {/each}
            {#if !g.equipos.length}
              <tr><td colspan="7" class="vacio">{varios ? "Sin equipos cargados en esta estación." : "Aún no se ha marcado en una visita."}</td></tr>
            {/if}
          {/if}
        {:else}
          <tr><td colspan="7" class="vacio">{q ? `Ningún equipo coincide con «${q}».` : varios ? "No hay estaciones activas. Créalas en Configuración › Estaciones." : "Todavía ninguna visita lo ha marcado."}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if varios}<span class="pie">Un equipo se agrega, se completa o se da de baja en su página. Los dados de baja conservan su historia.</span>{/if}
</div>

<style>
  .cab {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 16px 18px 10px;
  }
  .titulo {
    font-size: 16px;
    font-weight: 800;
  }
  .ayuda {
    font-size: 13.5px;
    color: #3f3e3b;
  }
  .aviso {
    font-size: 13.5px;
    padding: 10px 12px;
    border-radius: 10px;
  }
  .aviso.ok {
    background: #eef6ee;
    border: 1px solid #cfe3cf;
    color: #1e5a1e;
  }
  .barra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 0 18px 14px;
    border-bottom: 1px solid #ebe9e4;
  }
  .espacio {
    flex: 1 1 auto;
  }
  .resumen {
    font-size: 13px;
    color: #52514e;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: #3f3e3b;
  }
  .tabla-caja {
    overflow-x: auto;
  }
  .tabla {
    width: 100%;
    min-width: 900px;
    border-collapse: collapse;
    font-size: 13.5px;
  }
  .tabla th {
    text-align: left;
    font-size: 12.5px;
    font-weight: 600;
    color: #52514e;
    background: #fafaf9;
    padding: 9px 14px;
  }
  .tabla td {
    padding: 9px 14px;
    border-top: 1px solid #f1efeb;
    vertical-align: middle;
  }
  .grupo td {
    background: #f7f6f3;
    border-top: 1px solid #ebe9e4;
    padding: 6px 14px;
  }
  .grupo-fila {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .grupo-btn {
    all: unset;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 4px 2px;
  }
  .grupo-btn:focus-visible,
  .enlace:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    font-size: 13px;
    font-weight: 700;
    color: #1f5fae;
  }
  .nombre {
    font-weight: 600;
  }
  .nombre-btn {
    font-size: 13.5px;
    margin-right: 6px;
  }
  .gris {
    color: #52514e;
    font-size: 13px;
  }
  .baja td {
    color: #898781;
  }
  .vacio {
    color: #898781;
    font-size: 13px;
  }
  .pie {
    display: block;
    padding: 12px 18px;
    font-size: 13px;
    color: #52514e;
    border-top: 1px solid #ebe9e4;
  }
  .falta {
    display: block;
    font-size: 12px;
    color: #6b6a66;
  }
  .falta.obs {
    color: #7a5000;
  }
</style>

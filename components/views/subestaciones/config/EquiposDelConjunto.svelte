<script>
  /**
   * Sección «Equipos» de la página de un conjunto: los equipos físicos de cada estación (Motor eléctrico 3
   * de Ayalas), agrupados por estación. Cada equipo se edita en su fila (la ficha se despliega) y se guarda
   * solo, así un error no se lleva lo demás. En los conjuntos de uno por estación se explica que no hay que
   * cargarlos (nacen con la primera visita) y se ven las estaciones que todavía no lo tienen.
   */
  import { createEventDispatcher, tick } from "svelte";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { disciplinas } from "../../../../stores/disciplinas.js";
  import { horasTexto } from "../../../../utils/hojaVida.js";
  import { coincideTexto } from "../../../../utils/opcionesFiltro.js";
  import {
    gruposPorEstacion, proponerNombre, sigueElPatron, borradorEquipo, cuerpoEquipo, anioInvalido, cambio,
    estadoFicha, faltaEnFicha, ORIGEN_EQUIPO,
  } from "../../../../utils/conjuntoPagina.js";

  /** ItemCatalogoResponse del conjunto. */
  export let conjunto;
  /** EquipoResponse[] de este conjunto (activos y dados de baja). */
  export let equipos = [];
  /** EstacionResponse[] */
  export let estaciones = [];
  /** Todos los conjuntos (ItemCatalogoResponse[]), para elegir dónde más aparece un equipo (D10). */
  export let conjuntos = [];
  /** Equipo a abrir al llegar (desde el buscador de la lista). */
  export let abrirEquipoId = null;
  /** Hay una ficha abierta con cambios sin guardar (la página pregunta antes de salir). */
  export let sucio = false;

  const dispatch = createEventDispatcher();

  $: varios = !!conjunto?.variosEquipos;
  let filtroEstacion = "";
  let q = "";
  let verSin = true;
  /** Estaciones desplegadas. */
  let abiertas = new Set();
  /** Equipo con la ficha abierta, su borrador y lo guardado. */
  let editandoId = null;
  let borrador = null;
  let base = null;
  let errorFila = "";
  let guardando = false;
  /** Equipo nuevo: { estacionId, nombre } */
  let nuevo = null;
  let errorNuevo = "";

  $: activas = estaciones.filter((s) => s.activa);
  // Con varios por estación salen todas las estaciones activas (si no, sin equipos no habría dónde agregar);
  // con uno por estación, las que aún no lo tienen se pueden ocultar.
  $: grupos = gruposPorEstacion(equipos, estaciones, { conTodas: varios || verSin })
    .filter((g) => !filtroEstacion || g.estacionId === Number(filtroEstacion))
    .map((g) => ({ ...g, visibles: g.equipos.filter((e) => coincideTexto([e.nombre, e.serie, e.marca], q)) }))
    .filter((g) => !q || g.visibles.length);
  $: totalActivos = equipos.filter((e) => e.activo).length;
  $: conEquipo = new Set(equipos.filter((e) => e.activo).map((e) => e.estacionId)).size;
  // Un equipo nuevo con el nombre propuesto sin tocar no cuenta como cambio.
  $: sucio = (editandoId != null && borrador && base && cambio(borrador, base)) || (nuevo != null && nuevo.nombre.trim() !== "" && nuevo.nombre !== nuevo.propuesto);
  // La disciplina del conjunto siempre lo ve; las demás con hoja de vida por equipo se pueden marcar para compartirlo.
  $: otrasDisciplinas = $disciplinas.filter((d) => d.codigo !== conjunto?.disciplina && d.usaEquipos);
  // D10: el mismo equipo visto desde cada especialidad. Por cada otra disciplina, sus conjuntos activos (o el que ya
  // tiene aunque se haya desactivado) donde también puede aparecer.
  $: compartibles = otrasDisciplinas.map((d) => ({
    ...d,
    conjuntos: conjuntos.filter((c) => c.disciplina === d.codigo && c.id !== conjunto?.id
      && (c.activa || borrador?.otrosConjuntoIds?.includes(c.id) || borrador?.conjuntoId === c.id)),
  }));
  const nombreConjunto = (id) => conjuntos.find((c) => c.id === id)?.nombre ?? `#${id}`;
  const disciplinaDeConjunto = (id) => $disciplinas.find((d) => d.codigo === conjuntos.find((c) => c.id === id)?.disciplina)?.nombre ?? "";
  /** Es de otro conjunto y aquí aparece compartido: se edita igual, pero su origen no cambia. */
  $: esCompartidoAqui = (e) => e.conjuntoId !== conjunto?.id;

  /** Subsistemas (D12) por estación, cargados al abrir una ficha de esa estación. */
  let subsistemas = {};
  async function cargarSubsistemas(estacionId) {
    if (subsistemas[estacionId]) return;
    try {
      subsistemas = { ...subsistemas, [estacionId]: (await substationAdmin.listarSubsistemas(estacionId)) ?? [] };
    } catch (err) {
      subsistemas = { ...subsistemas, [estacionId]: [] };
      flash(err.message, { error: true });
    }
  }
  $: subsistemasDe = (e) => (subsistemas[e.estacionId] ?? []).filter((s) => s.activo || String(s.id) === String(borrador?.subsistemaId));
  /** «Subsistema 3» si ya hay 1 y 2: el siguiente número libre. Reactiva: se recalcula cuando llegan los subsistemas. */
  $: proponerSubsistema = (estacionId) => {
    const usados = (subsistemas[estacionId] ?? []).filter((s) => s.activo).map((s) => Number((s.nombre.match(/(\d+)\s*$/) ?? [])[1])).filter(Boolean);
    let n = 1;
    while (usados.includes(n)) n += 1;
    return `Subsistema ${n}`;
  };
  let creandoSubsistema = false;
  async function crearSubsistema(e) {
    creandoSubsistema = true;
    try {
      const s = await substationAdmin.crearSubsistema({ estacionId: e.estacionId, nombre: proponerSubsistema(e.estacionId) });
      subsistemas = { ...subsistemas, [e.estacionId]: [...(subsistemas[e.estacionId] ?? []), s] };
      borrador.subsistemaId = String(s.id);
      flash(`${s.nombre} creado en ${s.estacionNombre}`);
    } catch (err) {
      errorFila = err.message;
    } finally {
      creandoSubsistema = false;
    }
  }

  function alternarConjunto(id) {
    borrador.otrosConjuntoIds = borrador.otrosConjuntoIds.includes(id)
      ? borrador.otrosConjuntoIds.filter((x) => x !== id)
      : [...borrador.otrosConjuntoIds, id];
  }

  // Al llegar desde el buscador: su estación desplegada y su ficha abierta.
  let abiertoInicial = false;
  $: if (!abiertoInicial && abrirEquipoId && equipos.length) {
    abiertoInicial = true;
    const e = equipos.find((x) => x.id === Number(abrirEquipoId));
    if (e) {
      abiertas = new Set([e.estacionId]);
      abrirFicha(e);
      tick().then(() => document.getElementById(`equipo-${e.id}`)?.scrollIntoView?.({ block: "center" }));
    }
  }
  // Sin nada elegido, desplegada la primera estación que tiene equipos (o la primera) para que se vea cómo es.
  $: if (!abiertoInicial && !abrirEquipoId && grupos.length && !abiertas.size)
    abiertas = new Set([(grupos.find((g) => g.activos) ?? grupos[0]).estacionId]);

  // Reactiva: la plantilla la llama con g y, si fuera una función fija, no se volvería a dibujar al cambiar «abiertas».
  $: desplegada = (g) => !!q || !!filtroEstacion || abiertas.has(g.estacionId);
  function alternar(g) {
    const s = new Set(abiertas);
    s.has(g.estacionId) ? s.delete(g.estacionId) : s.add(g.estacionId);
    abiertas = s;
  }

  function abrirFicha(e) {
    editandoId = e.id;
    borrador = borradorEquipo(e);
    base = borradorEquipo(e);
    errorFila = "";
    cargarSubsistemas(e.estacionId);
  }
  // Dar de baja se confirma en dos pasos (saca el equipo del móvil en todas sus especialidades); reactivar no.
  let confirmarBajaId = null;

  function cerrarFicha() {
    confirmarBajaId = null;
    editandoId = null;
    borrador = base = null;
    errorFila = "";
  }

  async function guardarEquipo(e) {
    if (!borrador.nombre.trim() || anioInvalido(borrador.anioAdquisicion)) return;
    guardando = true;
    errorFila = "";
    try {
      await substationAdmin.actualizarEquipo(e.id, cuerpoEquipo(borrador, { estacionId: e.estacionId, conjunto }));
      flash(`${borrador.nombre.trim()} guardado`);
      cerrarFicha();
      dispatch("cambio");
    } catch (err) {
      errorFila = err.message;
    } finally {
      guardando = false;
    }
  }

  async function cambiarEstado(e) {
    guardando = true;
    errorFila = "";
    try {
      await substationAdmin.cambiarEstadoEquipo(e.id, !e.activo);
      flash(e.activo ? `${e.nombre} dado de baja` : `${e.nombre} reactivado`);
      cerrarFicha();
      dispatch("cambio");
    } catch (err) {
      errorFila = err.message;
    } finally {
      guardando = false;
    }
  }

  function empezarNuevo(g) {
    const deEstacion = equipos.filter((e) => e.estacionId === g.estacionId && e.activo);
    const propuesto = proponerNombre(deEstacion, conjunto, equipos);
    // Va al final de su estación (si no, el nuevo saldría de primero).
    const orden = Math.max(0, ...equipos.filter((e) => e.estacionId === g.estacionId).map((e) => e.orden ?? 0)) + 1;
    nuevo = { estacionId: g.estacionId, estacionNombre: g.estacionNombre, nombre: propuesto, propuesto, orden };
    errorNuevo = "";
    abiertas = new Set([...abiertas, g.estacionId]);
  }

  $: patronOk = !nuevo || sigueElPatron(nuevo.nombre, equipos.filter((e) => e.estacionId === nuevo.estacionId && e.activo));
  let confirmarPatron = false;
  $: if (nuevo) confirmarPatron = confirmarPatron && !patronOk;

  async function agregar() {
    if (!nuevo?.nombre.trim()) return;
    if (!patronOk && !confirmarPatron) {
      confirmarPatron = true;
      return;
    }
    guardando = true;
    errorNuevo = "";
    try {
      const creado = await substationAdmin.crearEquipo({
        ...cuerpoEquipo(borradorEquipo({ nombre: nuevo.nombre }), { estacionId: nuevo.estacionId, conjunto }),
        orden: nuevo.orden,
      });
      flash(`${creado?.nombre ?? nuevo.nombre.trim()} agregado en ${nuevo.estacionNombre}`);
      nuevo = null;
      confirmarPatron = false;
      dispatch("cambio");
    } catch (err) {
      errorNuevo = err.message;
    } finally {
      guardando = false;
    }
  }

  function alternarDisciplina(codigo) {
    borrador.disciplinas = borrador.disciplinas.includes(codigo)
      ? borrador.disciplinas.filter((d) => d !== codigo)
      : [...borrador.disciplinas, codigo];
  }

  function enfocar(node) {
    node.focus();
    node.select?.();
  }
</script>

<div class="sub-card">
  <div class="cab">
    <span class="titulo">Equipos de cada estación</span>
    {#if varios}
      <span class="ayuda">Los equipos <strong>físicos</strong> de «{conjunto.nombre}» en cada estación. Cada uno lleva su propia hoja de vida y en la visita el operario elige en cuál trabajó («¿Cuál?»). Cada equipo se guarda en su fila.</span>
    {:else}
      <div class="aviso ok" role="note">
        <strong>No hay que cargar nada.</strong> «{conjunto.nombre}» es de uno por estación: se crea solo la primera vez que un operario lo marca en esa estación. Aquí puedes completar su ficha técnica para el formato F18.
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
        <tr><th>Equipo</th><th>Serie</th><th>Ficha técnica</th><th>Horas</th><th>Cómo se creó</th><th>Estado</th><th><span class="sr">Acciones</span></th></tr>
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
                  <button type="button" class="enlace" on:click={() => empezarNuevo(g)}>+ Agregar en {g.estacionNombre}</button>
                {:else}
                  <!-- Uno por estación y ya lo tiene: se dice por qué no hay «Agregar» y cómo tener más. -->
                  <span class="gris">Ya tiene su equipo · uno por estación</span>
                  <button type="button" class="enlace" on:click={() => dispatch("irADatos")}
                    title="Marca «Hay varios por estación» en Datos para poder agregar más">¿Hay más de uno?</button>
                {/if}
              </span>
            </td>
          </tr>
          {#if desplegada(g)}
            {#each g.visibles as e (e.id)}
              <tr id="equipo-{e.id}" class:abierta={editandoId === e.id} class:baja={!e.activo}>
                <td class="nombre">{e.nombre}{#if !e.activo} <span class="sub-badge neu">Dado de baja</span>{/if}
                  {#if esCompartidoAqui(e)}<span class="sub-badge neu" title="Se creó en «{nombreConjunto(e.conjuntoId)}» ({disciplinaDeConjunto(e.conjuntoId)}) y aparece también aquí">De «{nombreConjunto(e.conjuntoId)}»</span>{/if}
                  {#if e.subsistemaNombre}<span class="gris sub">· {e.subsistemaNombre}</span>{/if}</td>
                <td>{e.serie ?? "—"}</td>
                <td>{estadoFicha(e)}
                  {#if estadoFicha(e) !== "Sin ficha" && faltaEnFicha(e).length}<span class="falta">Falta {faltaEnFicha(e).join(", ")}</span>{/if}
                  {#if e.observaciones}<span class="falta obs" title={e.observaciones}>Tiene observaciones</span>{/if}
                </td>
                <td>{horasTexto(e.ultimaLecturaHoras)}</td>
                <td class="gris">{ORIGEN_EQUIPO[e.origen] ?? "—"}</td>
                <td>{#if e.activo}<span class="sub-badge ok">✓ Activo</span>{:else}<span class="sub-badge neu">Inactivo</span>{/if}</td>
                <td class="der">
                  <button type="button" class="enlace" aria-expanded={editandoId === e.id}
                    on:click={() => (editandoId === e.id ? cerrarFicha() : abrirFicha(e))}>{editandoId === e.id ? "Cerrar ▴" : "Editar ▾"}</button>
                </td>
              </tr>
              {#if editandoId === e.id && borrador}
                <tr class="editor-tr">
                  <td colspan="7">
                    <div class="editor">
                      <span class="editor-t">Ficha técnica de {e.nombre}
                        {#if cambio(borrador, base)}<span class="sub-badge warn">Sin guardar</span>{/if}
                        <span class="gris">· opcional, sale en el formato F18</span></span>
                      <div class="campos">
                        <label class="sub-field">Nombre<input class="sub-input" bind:value={borrador.nombre} maxlength="200" /></label>
                        <label class="sub-field">Marca<input class="sub-input" bind:value={borrador.marca} maxlength="120" placeholder="Ej. Siemens" /></label>
                        <label class="sub-field">No. de serie<input class="sub-input" bind:value={borrador.serie} maxlength="120" /></label>
                        <label class="sub-field">Potencia o capacidad<input class="sub-input" bind:value={borrador.potencia} maxlength="120" placeholder="Ej. 200 HP · 460 V" /></label>
                        <label class="sub-field">Modelo<input class="sub-input" bind:value={borrador.modelo} maxlength="120" /></label>
                        <label class="sub-field">Año de adquisición<input class="sub-input" type="number" min="1900" max="2100" bind:value={borrador.anioAdquisicion} placeholder="Ej. 2013" />
                          {#if anioInvalido(borrador.anioAdquisicion)}<span class="sub-field-error">Entre 1900 y 2100</span>{/if}</label>
                        <label class="sub-field">¿Tiene manual?
                          <select class="sub-select" bind:value={borrador.tieneManual}><option value="">No se sabe</option><option value="true">Sí</option><option value="false">No</option></select></label>
                        <label class="sub-field">Cargo responsable<input class="sub-input" bind:value={borrador.cargoResponsable} maxlength="120" placeholder="Ej. Administrador de unidad" /></label>
                        <label class="sub-field">Código<input class="sub-input" bind:value={borrador.codigo} maxlength="60" /></label>
                        <label class="sub-field ancho">Observaciones<input class="sub-input" bind:value={borrador.observaciones} maxlength="500" /></label>
                        <label class="sub-field">Subsistema
                          <span class="subsis">
                            <!-- El select espera a tener sus opciones: si se dibuja antes, se queda en «Ninguno» y lo guardaría así. -->
                            {#if subsistemas[e.estacionId]}
                              <select class="sub-select" bind:value={borrador.subsistemaId} aria-label="Subsistema">
                                <option value="">Ninguno</option>
                                {#each subsistemasDe(e) as s (s.id)}<option value={String(s.id)}>{s.nombre}{s.activo ? "" : " (quitado)"}</option>{/each}
                              </select>
                              <button type="button" class="enlace" disabled={creandoSubsistema} on:click={() => crearSubsistema(e)}
                                title="Crea la siguiente línea de bombeo de {e.estacionNombre}">+ {proponerSubsistema(e.estacionId)}</button>
                            {:else}
                              <span class="gris">Cargando…</span>
                            {/if}
                          </span>
                          <span class="sub-field-hint">Línea de bombeo (bomba, motor y válvulas). La hoja de vida y el F18 se agrupan por ella.</span>
                        </label>
                      </div>
                      {#if esCompartidoAqui(e)}
                        <div class="aviso ok" role="note">Este equipo se creó en «{nombreConjunto(e.conjuntoId)}» ({disciplinaDeConjunto(e.conjuntoId)}) y aparece también aquí. Es uno solo: la ficha y dar de baja valen para todas las disciplinas.</div>
                      {/if}
                      {#if compartibles.length}
                        <div class="compartir">
                          <span class="compartir-t">También aparece en</span>
                          <span class="gris">Es el mismo equipo visto por cada especialidad: en cada conjunto marcado el operario lo elige en «¿Cuál?» y revisa los elementos de ese conjunto.</span>
                          {#each compartibles as d (d.codigo)}
                            <div class="compartir-fila">
                              <strong>{d.nombre}:</strong>
                              {#each d.conjuntos as c (c.id)}
                                <label class="check"><input type="checkbox" checked={borrador.otrosConjuntoIds.includes(c.id) || borrador.conjuntoId === c.id}
                                  disabled={borrador.conjuntoId === c.id} on:change={() => alternarConjunto(c.id)} />{c.nombre}{c.activa ? "" : " (inactivo)"}</label>
                              {:else}
                                <span class="gris">sin conjuntos todavía</span>
                              {/each}
                              <!-- Sin ningún conjunto suyo marcado, puede verlo igual en su hoja de vida (los motores cargados antes de V59). -->
                              {#if !d.conjuntos.some((c) => borrador.otrosConjuntoIds.includes(c.id) || borrador.conjuntoId === c.id)}
                                <label class="check" title="Sale en la hoja de vida de {d.nombre} aunque todavía no esté en ninguno de sus conjuntos">
                                  <input type="checkbox" checked={borrador.disciplinas.includes(d.codigo)} on:change={() => alternarDisciplina(d.codigo)} />Solo en su hoja de vida</label>
                              {/if}
                            </div>
                          {/each}
                        </div>
                      {/if}
                      {#if errorFila}<div class="sub-field-error" role="alert">{errorFila}</div>{/if}
                      <div class="acciones">
                        {#if e.activo && confirmarBajaId === e.id}
                          <span class="confirmar-baja">¿Dar de baja {e.nombre}? Deja de aparecer en el móvil en todas las especialidades donde está.</span>
                          <button type="button" class="sub-btn" disabled={guardando} on:click={() => (confirmarBajaId = null)}>Cancelar</button>
                          <button type="button" class="sub-btn-danger-outline" disabled={guardando} on:click={() => cambiarEstado(e)}>Sí, dar de baja</button>
                        {:else}
                        <button type="button" class="sub-btn-danger-outline" disabled={guardando} on:click={() => (e.activo ? (confirmarBajaId = e.id) : cambiarEstado(e))}>{e.activo ? "Dar de baja" : "Reactivar"}</button>
                        <span class="gris">{e.activo ? (esCompartidoAqui(e) || borrador.otrosConjuntoIds.length ? "Lo quita del móvil en todas las disciplinas; su hoja de vida y sus visitas se conservan." : "Lo quita del móvil; su hoja de vida y sus visitas se conservan.") : "Vuelve a aparecer en el móvil."}</span>
                        {/if}
                        <span class="espacio"></span>
                        <button type="button" class="sub-btn" disabled={guardando} on:click={cerrarFicha}>Descartar</button>
                        <button type="button" class="sub-btn-primary" disabled={guardando || !borrador.nombre.trim() || anioInvalido(borrador.anioAdquisicion) || !cambio(borrador, base)}
                          on:click={() => guardarEquipo(e)}>{guardando ? "Guardando…" : "Guardar este equipo"}</button>
                      </div>
                    </div>
                  </td>
                </tr>
              {/if}
            {/each}
            {#if nuevo?.estacionId === g.estacionId}
              <tr class="editor-tr">
                <td colspan="7">
                  <div class="nuevo">
                    <label class="nuevo-campo">Nuevo en {g.estacionNombre}
                      <input class="sub-input" bind:value={nuevo.nombre} maxlength="200" aria-label="Nombre del equipo nuevo" use:enfocar
                        on:keydown={(ev) => ev.key === "Enter" && agregar()} />
                    </label>
                    <button type="button" class="sub-btn-primary" disabled={guardando || !nuevo.nombre.trim()} on:click={agregar}>
                      {confirmarPatron ? "Agregar así" : "Agregar"}</button>
                    <button type="button" class="sub-btn" on:click={() => (nuevo = null)}>Cancelar</button>
                  </div>
                  {#if !patronOk}
                    <div class="aviso warn">«{nuevo.nombre.trim()}» no sigue el nombre de los demás de {g.estacionNombre}. Con nombres mezclados el móvil ya no sabe preguntar «¿Cuál?» por su tipo. {confirmarPatron ? "Pulsa «Agregar así» si de verdad va con ese nombre." : ""}</div>
                  {:else}
                    <span class="gris pista">{varios ? "Propuesto con el mismo patrón de los demás. La ficha técnica se llena después." : "Normalmente no hace falta: se crea solo con la primera visita. Agrégalo si quieres llenar su ficha antes."}</span>
                  {/if}
                  {#if errorNuevo}<div class="sub-field-error" role="alert">{errorNuevo}</div>{/if}
                </td>
              </tr>
            {/if}
            {#if !g.equipos.length && nuevo?.estacionId !== g.estacionId}
              <tr><td colspan="7" class="vacio">{varios ? "Sin equipos cargados en esta estación." : "Aún no se ha marcado en una visita."}</td></tr>
            {/if}
          {/if}
        {:else}
          <tr><td colspan="7" class="vacio">{q ? `Ningún equipo coincide con «${q}».` : varios ? "No hay estaciones activas. Créalas en Configuración › Estaciones." : "Todavía ninguna visita lo ha marcado."}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  {#if varios}<span class="pie">Aquí se agrega un equipo nuevo, se completa su ficha o se da de baja. Los dados de baja conservan su historia.</span>{/if}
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
  .aviso.warn {
    margin-top: 8px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
    color: #7a5000;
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
  .gris {
    color: #52514e;
    font-size: 13px;
  }
  .der {
    text-align: right;
  }
  .abierta td,
  .editor-tr td {
    background: #f7f9fd;
  }
  .confirmar-baja {
    font-size: 13px;
    color: #d03b3b;
    font-weight: 600;
  }
  .baja td {
    color: #898781;
  }
  .editor {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 4px 0 6px 14px;
  }
  .editor-t {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    font-size: 14px;
  }
  .editor-t .gris {
    font-weight: 400;
  }
  .campos {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px 14px;
  }
  .campos .ancho {
    grid-column: span 2;
  }
  .compartir {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-size: 13px;
  }
  .compartir-t {
    font-weight: 600;
  }
  .compartir-fila {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .subsis {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .subsis .sub-select {
    flex: 1;
    min-width: 0;
  }
  .gris.sub {
    font-size: 12px;
    margin-left: 4px;
  }
  .acciones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .nuevo {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 10px;
    padding-left: 14px;
  }
  .nuevo-campo {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    font-weight: 600;
  }
  .nuevo-campo .sub-input {
    width: 260px;
  }
  .pista {
    display: block;
    margin: 6px 0 0 14px;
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
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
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

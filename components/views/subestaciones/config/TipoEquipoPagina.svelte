<script>
  /**
   * Página de un tipo de equipo (Configuración › Tipos de equipo › Bomba estándar): lo que sale en el F18 de cada
   * equipo de ese tipo. Tres secciones:
   *   1 Componentes: el nombre del tipo y sus piezas (código, descripción y cantidad como en el papel), en orden.
   *   2 Preventivo: actividad, periodicidad (escrita o tomada de un repuesto) y materiales.
   *   3 Equipos de este tipo: solo lectura, cada uno lleva a su página.
   * Cada sección se guarda entera. «nuevo» crea el tipo con su nombre y sus componentes.
   * Un componente guardado que es una pieza que se cambia («Retenedor», «Rodamiento 6313-C3») puede volverse repuesto
   * de un elemento con «Crear como repuesto»: así el celular lo ofrece en el paso «Repuestos» de la visita.
   */
  import { push, replace, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinas } from "../../../../stores/disciplinas.js";
  import { RUTA_CONFIGURACION, rutaTipoEquipo, rutaEquipo, rutaListaRepuestos } from "../../../../utils/configuracion.js";
  import { cambio } from "../../../../utils/conjuntoPagina.js";
  import { lugarTexto } from "../../../../utils/equipoPagina.js";
  import {
    componentesDe, preventivoDe, componenteVacio, preventivoVacio, cuerpoComponentes, cuerpoPreventivo,
    problemaComponentes, problemaPreventivo, repuestosConVida,
    tieneReferencia, nombreSugerido, elementosConRepuestos, yaEsRepuesto, elementoSugerido, vidaSugerida,
    cuerpoRepuestoDesdeTipo,
  } from "../../../../utils/tipoEquipo.js";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";

  /** { id }: el id del tipo o «nuevo». */
  export let params = {};

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
  $: esNuevo = params?.id === "nuevo";

  let cargando = true;
  let errorCarga = "";
  let tipo = null;
  let nombre = "";
  let nombreBase = "";
  let componentes = [];
  let componentesBase = [];
  let preventivo = [];
  let preventivoBase = [];
  let equipos = [];
  let repuestos = [];
  let seccion = "componentes";
  let guardando = "";
  let errores = { componentes: "", preventivo: "" };
  let confirmarQuitar = false;
  /** Elementos que pueden llevar repuestos (de los conjuntos de las disciplinas con repuestos). */
  let elementosRep = [];
  /** El componente que se está volviendo repuesto (su id) y lo que se escribe en el panel. */
  let nuevoRep = null;
  let creandoRep = false;
  let errorRep = "";

  $: compSucio = nombre !== nombreBase || cambio(componentes, componentesBase);
  $: prevSucio = cambio(preventivo, preventivoBase);
  $: problemaComp = !nombre.trim() ? "Falta el nombre" : problemaComponentes(componentes);
  $: problemaPrev = problemaPreventivo(preventivo);
  $: SECCIONES = [
    { id: "componentes", n: 1, label: "Componentes", sucio: compSucio, cuenta: esNuevo ? null : componentesBase.length },
    { id: "preventivo", n: 2, label: "Preventivo", sucio: prevSucio, activa: !esNuevo, cuenta: esNuevo ? null : preventivoBase.length },
    { id: "equipos", n: 3, label: "Equipos de este tipo", activa: !esNuevo, cuenta: esNuevo ? null : equipos.filter((e) => e.activo).length },
  ];
  $: titulo = esNuevo ? (nombre.trim() || "Nuevo tipo de equipo") : (tipo?.nombre ?? "…");
  $: subtitulo = esNuevo
    ? "Primero su nombre y sus componentes; después su preventivo."
    : `Lo usan ${tipo?.equipos ?? 0} ${tipo?.equipos === 1 ? "equipo" : "equipos"}: un cambio aquí se ve en el F18 de todos.`;

  function aplicar(t) {
    tipo = t;
    nombre = t?.nombre ?? "";
    nombreBase = nombre;
    componentes = componentesDe(t);
    componentesBase = componentesDe(t);
    preventivo = preventivoDe(t);
    preventivoBase = preventivoDe(t);
  }

  async function cargar() {
    errorCarga = "";
    try {
      const conRepuestos = $disciplinas.filter((d) => d.usaRepuestos).map((d) => d.codigo);
      const [tipos, eqs, listas, conjuntos] = await Promise.all([
        esNuevo ? Promise.resolve([]) : substationAdmin.listarTiposEquipo(),
        esNuevo ? Promise.resolve([]) : substationAdmin.listarEquipos(),
        Promise.all(conRepuestos.map((d) => substationAdmin.listarListasRepuestos(d).catch(() => []))),
        esNuevo || !conRepuestos.length ? Promise.resolve([]) : substationAdmin.listarConjuntos().catch(() => []),
      ]);
      repuestos = repuestosConVida(listas.flat().filter((l) => l.activa));
      elementosRep = elementosConRepuestos(conjuntos ?? [], conRepuestos);
      if (esNuevo) {
        aplicar(null);
        componentes = [componenteVacio()];
        componentesBase = [componenteVacio()];
        seccion = "componentes";
      } else {
        const t = tipos.find((x) => String(x.id) === String(params.id));
        if (!t) throw new Error("Este tipo de equipo no existe o ya no está disponible.");
        aplicar(t);
        equipos = eqs.filter((e) => e.tipoEquipoId === t.id);
        const pedida = new URLSearchParams($querystring ?? "").get("seccion");
        seccion = ["componentes", "preventivo", "equipos"].includes(pedida) ? pedida : "componentes";
      }
    } catch (e) {
      errorCarga = e.message;
    } finally {
      cargando = false;
    }
  }

  let iniciado = null;
  $: if (esAdmin && $disciplinas.length && iniciado !== params?.id) {
    iniciado = params?.id;
    cargando = true;
    cargar();
  }

  /** Guarda una sección. El nombre va siempre (lo exige el servidor); la lista de la otra sección no se toca. */
  async function guardar(que) {
    if (guardando) return;
    guardando = que;
    errores = { ...errores, [que]: "" };
    try {
      if (esNuevo) {
        const t = await substationAdmin.crearTipoEquipo({ nombre: nombre.trim(), componentes: cuerpoComponentes(componentes), preventivo: [] });
        nombreBase = nombre;
        componentesBase = componentes;
        flash(`${t.nombre} creado`);
        replace(rutaTipoEquipo(t.id, { seccion: "preventivo" }));
        return;
      }
      const body = que === "componentes"
        ? { nombre: nombre.trim(), componentes: cuerpoComponentes(componentes), preventivo: null }
        : { nombre: nombreBase, componentes: null, preventivo: cuerpoPreventivo(preventivo) };
      const r = await substationAdmin.actualizarTipoEquipo(tipo.id, body);
      // Lo que se editaba en la otra sección y no se guardó se conserva.
      const [n, c, p] = [nombre, componentes, preventivo];
      aplicar(r);
      if (que !== "componentes") [nombre, componentes] = [n, c];
      if (que !== "preventivo") preventivo = p;
      flash(`${r.nombre} guardado`);
    } catch (e) {
      errores = { ...errores, [que]: e.message };
    } finally {
      guardando = "";
    }
  }

  function descartar(que) {
    if (que === "componentes") {
      nombre = nombreBase;
      componentes = componentesBase.map((c) => ({ ...c }));
    } else {
      preventivo = preventivoBase.map((p) => ({ ...p }));
    }
    errores = { ...errores, [que]: "" };
  }

  function mover(lista, i, paso) {
    const j = i + paso;
    if (j < 0 || j >= lista.length) return lista;
    const copia = [...lista];
    [copia[i], copia[j]] = [copia[j], copia[i]];
    return copia;
  }

  async function cambiarEstado() {
    if (tipo.activo && !confirmarQuitar) {
      confirmarQuitar = true;
      return;
    }
    try {
      const r = await substationAdmin.cambiarEstadoTipoEquipo(tipo.id, !tipo.activo);
      tipo = { ...tipo, ...(r ?? {}), activo: r?.activo ?? !tipo.activo };
      flash(tipo.activo ? `${tipo.nombre} reactivado` : `${tipo.nombre} quitado`);
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      confirmarQuitar = false;
    }
  }

  // ---- Crear como repuesto ----
  /** Los conjuntos de los equipos de este tipo: ahí se busca primero el elemento que se propone. */
  $: conjuntosDelTipo = [...new Set(equipos.filter((e) => e.activo).flatMap((e) => e.conjuntoIds ?? [e.conjuntoId]))];
  /** Solo los componentes ya guardados y sin tocar (el panel usa lo que está en el servidor). */
  $: guardado = (c) => c.id != null && componentesBase.some((b) => b.id === c.id && b.descripcion === c.descripcion);
  $: dondeYa = (c) => yaEsRepuesto(c.descripcion, elementosRep);

  function abrirRepuesto(c) {
    const vida = vidaSugerida(c.descripcion, preventivoBase);
    nuevoRep = {
      componenteId: c.id, descripcion: c.descripcion,
      elemento: elementoSugerido(c.descripcion, elementosRep, conjuntosDelTipo) ?? "",
      nombre: nombreSugerido(c.descripcion), unidad: "",
      vida: vida ? String(vida.valor) : "", unidadVida: vida?.unidad ?? "horas",
    };
    errorRep = "";
  }

  $: elementoElegido = nuevoRep ? elementosRep.find((e) => e.valor === nuevoRep.elemento) : null;
  $: cuerpoRep = nuevoRep ? cuerpoRepuestoDesdeTipo(nuevoRep) : null;

  async function crearRepuesto() {
    if (!cuerpoRep || creandoRep) return;
    creandoRep = true;
    errorRep = "";
    try {
      const r = await substationAdmin.crearRepuestoDesdeTipo(tipo.id, cuerpoRep);
      const donde = elementoElegido?.lista ? `la lista ${elementoElegido.lista}` : elementoElegido?.texto;
      flash(`${r?.nombre ?? cuerpoRep.nombre} ahora es repuesto de ${donde}: el celular lo ofrece al marcar ese elemento`);
      elementosRep = elementosRep.map((e) => (e.valor === nuevoRep.elemento
        || (elementoElegido?.lista && e.lista === elementoElegido.lista)
        ? { ...e, repuestos: [...e.repuestos, r?.nombre ?? cuerpoRep.nombre] } : e));
      nuevoRep = null;
    } catch (e) {
      errorRep = e.message;
    } finally {
      creandoRep = false;
    }
  }

  const periodicidadDe = (p) => repuestos.find((r) => String(r.id) === p.repuestoId)?.periodicidad || p.periodicidadRepuesto;
  // Un repuesto que ya no está en las listas activas sigue saliendo mientras la fila lo use.
  $: opcionesRepuesto = (p) => (p.repuestoId && !repuestos.some((r) => String(r.id) === p.repuestoId)
    ? [{ id: Number(p.repuestoId), nombre: p.repuestoNombre || `Repuesto ${p.repuestoId}` }, ...repuestos] : repuestos);

  /** «Cambiar allá»: la periodicidad se cambia en la referencia, en la pestaña Repuestos. */
  function cambiarAlla(p) {
    const r = repuestos.find((x) => String(x.id) === p.repuestoId);
    if (!r?.listaId) return;
    if (prevSucio && !confirm("Hay cambios sin guardar en el preventivo. ¿Salir sin guardarlos?")) return;
    configuracionTab.set("rep");
    push(rutaListaRepuestos(r.listaId, r.disciplina));
  }

  function irA(ruta) {
    if (ruta === RUTA_CONFIGURACION) configuracionTab.set("tipos");
    push(ruta);
  }
  $: migas = [
    { label: "Configuración", ruta: RUTA_CONFIGURACION },
    { label: "Tipos de equipo", ruta: RUTA_CONFIGURACION },
    { label: titulo },
  ];
</script>

<EsperaDisciplinas recargar>
<PaginaConfig {migas} volverTexto="← Tipos de equipo" {titulo} {subtitulo} activo={tipo ? tipo.activo : null}
  secciones={SECCIONES} bind:seccion {cargando} {errorCarga} que="el tipo de equipo"
  on:volver={() => irA(RUTA_CONFIGURACION)} on:ir={(e) => irA(e.detail)} on:reintentar={() => { cargando = true; cargar(); }}>

  <!-- 1 · Componentes -->
  <section class="sub-card seccion" hidden={seccion !== "componentes"} aria-label="Componentes">
    <div class="cuerpo">
      <div class="sec-cab">
        <span class="sec-titulo">Componentes</span>
        <span class="se-ve">Se ve en: <span class="se-ve-chip">F18 · Componentes</span></span>
      </div>
      <label class="sub-field nombre-tipo">Nombre del tipo
        <input class="sub-input" bind:value={nombre} maxlength="120" placeholder="Ej. Bomba estándar" />
        <span class="sub-field-hint">«Tipo de equipo», no «Modelo»: el modelo del fabricante va en la ficha de cada equipo.</span>
      </label>
      <table class="tabla">
        <thead><tr><th class="c-orden">Orden</th><th class="c-cod">Código</th><th>Descripción</th><th class="c-cant">Cantidad</th>{#if elementosRep.length}<th class="c-rep">Repuesto</th>{/if}<th class="c-quitar"><span class="sr">Quitar</span></th></tr></thead>
        <tbody>
          {#each componentes as c, i}
            <tr>
              <td class="c-orden"><span class="flechas">
                <button type="button" aria-label="Subir componente {i + 1}" disabled={i === 0} on:click={() => (componentes = mover(componentes, i, -1))}>↑</button>
                <button type="button" aria-label="Bajar componente {i + 1}" disabled={i === componentes.length - 1} on:click={() => (componentes = mover(componentes, i, 1))}>↓</button>
              </span></td>
              <td><input class="sub-input" bind:value={c.codigo} maxlength="40" aria-label="Código del componente {i + 1}" /></td>
              <td><input class="sub-input" bind:value={c.descripcion} maxlength="300" placeholder="Ej. Impulsor" aria-label="Descripción del componente {i + 1}" /></td>
              <td><input class="sub-input" bind:value={c.cantidad} maxlength="40" placeholder="Ej. 1" aria-label="Cantidad del componente {i + 1}" /></td>
              {#if elementosRep.length}
                <td class="c-rep">
                  {#if guardado(c) && dondeYa(c)}
                    <span class="gris" title="El celular ya lo ofrece al marcar ese elemento">Ya es repuesto de {dondeYa(c)}</span>
                  {:else if guardado(c) && tieneReferencia(c.descripcion)}
                    <button type="button" class="enlace" aria-label="Crear «{c.descripcion}» como repuesto"
                      on:click={() => abrirRepuesto(c)}>Crear como repuesto</button>
                  {/if}
                </td>
              {/if}
              <td class="c-quitar"><button type="button" class="quitar" aria-label="Quitar componente {i + 1}" on:click={() => (componentes = componentes.filter((_, k) => k !== i))}>Quitar</button></td>
            </tr>
          {:else}
            <tr><td colspan={elementosRep.length ? 6 : 5} class="gris">Sin componentes: la sección sale vacía en el F18, como el papel.</td></tr>
          {/each}
        </tbody>
      </table>
      {#if nuevoRep}
        <div class="panel-rep" role="group" aria-label="Crear como repuesto">
          <span class="sec-titulo">«{nuevoRep.descripcion}» como repuesto</span>
          <span class="sec-ayuda">Queda en el elemento que elijas: el operario lo verá en el paso «Repuestos» cuando marque ese elemento. La ficha F18 no cambia.</span>
          <div class="campos-rep">
            <label class="sub-field">Elemento
              <select class="sub-select" bind:value={nuevoRep.elemento} aria-label="Elemento del repuesto">
                <option value="">Elige…</option>
                {#each elementosRep as e (e.valor)}<option value={e.valor}>{e.texto}</option>{/each}
              </select>
              {#if elementoElegido?.lista}<span class="sub-field-hint">Usa la lista «{elementoElegido.lista}»: el repuesto va a la lista y lo ven todos los elementos que la usan.</span>{/if}
            </label>
            <label class="sub-field">Nombre<input class="sub-input" bind:value={nuevoRep.nombre} maxlength="200" aria-label="Nombre del repuesto" /></label>
            <label class="sub-field">Se cambia cada
              <span class="vida">
                <input class="sub-input" type="number" min="1" bind:value={nuevoRep.vida} placeholder="Sin vida útil" aria-label="Vida útil del repuesto" />
                <select class="sub-select" bind:value={nuevoRep.unidadVida} aria-label="Unidad de la vida útil">
                  <option value="horas">horas</option><option value="meses">meses</option>
                </select>
              </span>
            </label>
            <label class="sub-field">Unidad<input class="sub-input" bind:value={nuevoRep.unidad} maxlength="30" placeholder="unidad" aria-label="Unidad del repuesto" /></label>
          </div>
          {#if errorRep}<div class="sub-field-error" role="alert">{errorRep}</div>{/if}
          <div class="acciones-rep">
            <button type="button" class="sub-btn" disabled={creandoRep} on:click={() => (nuevoRep = null)}>Cancelar</button>
            <button type="button" class="sub-btn-primary" disabled={!cuerpoRep || creandoRep} on:click={crearRepuesto}>
              {creandoRep ? "Creando…" : "Crear repuesto"}</button>
          </div>
        </div>
      {/if}
      <button type="button" class="sub-btn agregar" on:click={() => (componentes = [...componentes, componenteVacio()])}>+ Agregar componente</button>
      <span class="sub-field-hint">La cantidad es texto, como en el papel: «5 vueltas de ½" × 28 cm».</span>
      {#if errores.componentes}<div class="sub-field-error" role="alert">{errores.componentes}</div>{/if}
    </div>
    <div class="pie">
      {#if compSucio && !esNuevo}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en los componentes.</span>{/if}
      {#if problemaComp && (compSucio || esNuevo)}<span class="gris">{problemaComp}</span>{/if}
      <span class="espacio"></span>
      {#if !esNuevo}<button class="sub-btn" disabled={!compSucio || !!guardando} on:click={() => descartar("componentes")}>Descartar</button>{/if}
      <button class="sub-btn-primary" disabled={!!problemaComp || (!esNuevo && !compSucio) || !!guardando} on:click={() => guardar("componentes")}>
        {guardando === "componentes" ? "Guardando…" : esNuevo ? "Crear tipo" : "Guardar componentes"}</button>
    </div>
  </section>

  {#if tipo}
    <!-- 2 · Preventivo -->
    <section class="sub-card seccion" hidden={seccion !== "preventivo"} aria-label="Preventivo">
      <div class="cuerpo">
        <div class="sec-cab">
          <span class="sec-titulo">Mantenimiento preventivo</span>
          <span class="se-ve">Se ve en: <span class="se-ve-chip">F18 · Mantenimiento preventivo</span></span>
        </div>
        <span class="sec-ayuda">Una fila puede tomar su periodicidad de un repuesto («Cada 5000 horas», de Rodamientos › 6313-C3): así la ficha nunca contradice el próximo cambio. Las demás se escriben como en el papel.</span>
        {#each preventivo as p, i}
          <div class="prev">
            <span class="flechas">
              <button type="button" aria-label="Subir actividad {i + 1}" disabled={i === 0} on:click={() => (preventivo = mover(preventivo, i, -1))}>↑</button>
              <button type="button" aria-label="Bajar actividad {i + 1}" disabled={i === preventivo.length - 1} on:click={() => (preventivo = mover(preventivo, i, 1))}>↓</button>
            </span>
            <label class="sub-field">Actividad<input class="sub-input" bind:value={p.actividad} maxlength="300" placeholder="Ej. Cambio de rodamientos" aria-label="Actividad {i + 1}" /></label>
            <label class="sub-field">Periodicidad
              <select class="sub-select" bind:value={p.repuestoId} aria-label="Periodicidad de la actividad {i + 1}">
                <option value="">Escrita</option>
                {#each opcionesRepuesto(p) as r (r.id)}<option value={String(r.id)}>De {r.nombre}</option>{/each}
              </select>
              {#if p.repuestoId}
                <span class="sub-field-hint">Sale «{periodicidadDe(p) || "—"}» en la ficha. Lo toma de Repuestos › {opcionesRepuesto(p).find((r) => String(r.id) === p.repuestoId)?.nombre ?? p.repuestoNombre}.
                  {#if repuestos.some((r) => String(r.id) === p.repuestoId && r.listaId)}<button type="button" class="enlace-alla" on:click={() => cambiarAlla(p)}>Cambiar allá</button>{/if}</span>
              {:else}
                <input class="sub-input" bind:value={p.periodicidad} maxlength="80" placeholder="Ej. Diario (operador); quincenal (mecánico)" aria-label="Periodicidad escrita {i + 1}" />
              {/if}
            </label>
            <label class="sub-field">Materiales<input class="sub-input" bind:value={p.materiales} maxlength="300" placeholder="Ej. Grasa" aria-label="Materiales {i + 1}" /></label>
            <button type="button" class="quitar" aria-label="Quitar actividad {i + 1}" on:click={() => (preventivo = preventivo.filter((_, k) => k !== i))}>Quitar</button>
          </div>
        {:else}
          <span class="gris">Sin preventivo: la sección sale vacía en el F18, como el papel.</span>
        {/each}
        <button type="button" class="sub-btn agregar" on:click={() => (preventivo = [...preventivo, preventivoVacio()])}>+ Agregar actividad</button>
        {#if !repuestos.length}<span class="sub-field-hint">Para tomar la periodicidad de un repuesto, crea primero su lista en la pestaña Repuestos (con «Se cambia cada»).</span>{/if}
        {#if errores.preventivo}<div class="sub-field-error" role="alert">{errores.preventivo}</div>{/if}
      </div>
      <div class="pie">
        {#if prevSucio}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en el preventivo.</span>{/if}
        {#if problemaPrev && prevSucio}<span class="gris">{problemaPrev}</span>{/if}
        <span class="espacio"></span>
        <button class="sub-btn" disabled={!prevSucio || !!guardando} on:click={() => descartar("preventivo")}>Descartar</button>
        <button class="sub-btn-primary" disabled={!prevSucio || !!problemaPrev || !!guardando} on:click={() => guardar("preventivo")}>
          {guardando === "preventivo" ? "Guardando…" : "Guardar preventivo"}</button>
      </div>
    </section>

    <!-- 3 · Equipos de este tipo -->
    <section class="sub-card seccion" hidden={seccion !== "equipos"} aria-label="Equipos de este tipo">
      <div class="cuerpo">
        <span class="sec-titulo">Equipos de este tipo</span>
        <span class="sec-ayuda">El tipo se le pone a cada equipo en su página, en «Piezas y mantenimiento».</span>
        <table class="tabla">
          <thead><tr><th>Estación</th><th>Equipo</th><th>Línea</th><th>Estado</th></tr></thead>
          <tbody>
            {#each equipos as e (e.id)}
              <tr class:baja={!e.activo}>
                <td>{e.estacionNombre}</td>
                <td><button type="button" class="enlace" on:click={() => irA(rutaEquipo(e.id))}>{e.nombre}</button></td>
                <td class="gris">{[e.subsistemaNombre, e.rolPar ? lugarTexto(e.rolPar) : null].filter(Boolean).join(" · ") || "—"}</td>
                <td>{#if e.activo}<span class="sub-badge ok">✓ Activo</span>{:else}<span class="sub-badge neu">Dado de baja</span>{/if}</td>
              </tr>
            {:else}
              <tr><td colspan="4" class="gris">Ningún equipo tiene este tipo todavía.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>

    <div class="sub-card estado-pie">
      <span>{tipo.activo
        ? (confirmarQuitar ? "¿Confirmar? Deja de ofrecerse al elegir el tipo de un equipo." : "Quitarlo lo deja de ofrecer al elegir el tipo de un equipo. Solo se puede si ningún equipo activo lo tiene.")
        : "Quitado: no se ofrece al elegir el tipo de un equipo."}</span>
      <span class="acciones-baja">
        {#if confirmarQuitar}<button class="sub-btn" on:click={() => (confirmarQuitar = false)}>Cancelar</button>{/if}
        <button class={tipo.activo && confirmarQuitar ? "sub-btn-danger" : "sub-btn-danger-outline"} on:click={cambiarEstado}>
          {tipo.activo ? (confirmarQuitar ? "Sí, quitar" : "Quitar tipo") : "Reactivar"}</button>
      </span>
    </div>
  {/if}
</PaginaConfig>
</EsperaDisciplinas>

<style>
  .enlace-alla {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-weight: 600;
  }
  .enlace-alla:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .nombre-tipo {
    max-width: 420px;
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
  .c-orden {
    width: 64px;
  }
  .c-cod {
    width: 130px;
  }
  .c-cant {
    width: 200px;
  }
  .c-rep {
    width: 220px;
    font-size: 13px;
  }
  .panel-rep {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border: 1px solid #d9e4f2;
    border-radius: 8px;
    background: #f7faff;
  }
  .campos-rep {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 0.6fr);
    gap: 10px;
  }
  .vida {
    display: flex;
    gap: 6px;
  }
  .acciones-rep {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .c-quitar {
    width: 64px;
    text-align: right;
  }
  .prev {
    display: grid;
    grid-template-columns: 56px minmax(0, 1.4fr) minmax(0, 1.2fr) minmax(0, 1fr) 56px;
    gap: 10px;
    align-items: start;
    padding-bottom: 10px;
    border-bottom: 1px solid #f1efeb;
  }
  .prev .flechas,
  .prev .quitar {
    margin-top: 26px;
  }
  .agregar {
    align-self: flex-start;
  }
  .flechas {
    display: inline-flex;
    gap: 4px;
  }
  .flechas button {
    all: unset;
    cursor: pointer;
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid #e0dcd5;
    border-radius: 6px;
    font-size: 13px;
    background: #fff;
  }
  .flechas button:disabled {
    opacity: 0.3;
    cursor: default;
  }
  .quitar,
  .enlace {
    all: unset;
    cursor: pointer;
    font-size: 13px;
  }
  .quitar {
    color: #6b6a66;
  }
  .enlace {
    color: #1f5fae;
    font-weight: 600;
  }
  .flechas button:focus-visible,
  .quitar:focus-visible,
  .enlace:focus-visible {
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
  .baja td {
    color: #898781;
  }
  .acciones-baja {
    display: flex;
    gap: 8px;
  }
  @media (max-width: 860px) {
    .prev,
    .campos-rep {
      grid-template-columns: 1fr;
    }
  }
</style>

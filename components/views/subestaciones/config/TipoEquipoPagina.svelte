<script>
  /**
   * Página de un tipo de equipo (Configuración › Tipos de equipo › Bomba estándar). Desde V74 el tipo es la PLANTILLA de
   * sus equipos. Tres secciones:
   *   1 Componentes: el nombre y el rol del tipo y sus piezas (código, descripción y cantidad como en el F18). Cada una
   *     se marca en las disciplinas donde aparece, y en su «Detalle» se dice si pide cómo está, su propio paso, cada
   *     cuánto se cambia entero, sus repuestos y lo que se mide en cada disciplina.
   *   2 Preventivo: actividad, periodicidad (escrita o tomada de un repuesto) y materiales.
   *   3 Equipos de este tipo: solo lectura, cada uno lleva a su página.
   * Cada sección se guarda entera. «nuevo» crea el tipo con su nombre y sus componentes. Al guardar se manda la versión que
   * se vio: si otra persona guardó antes, el servidor responde 409 y se ofrece recargar.
   */
  import { push, replace, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinas, disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { RUTA_CONFIGURACION, rutaTipoEquipo, rutaEquipo, rutaListaRepuestos } from "../../../../utils/configuracion.js";
  import { cambio } from "../../../../utils/conjuntoPagina.js";
  import { lugarTexto } from "../../../../utils/equipoPagina.js";
  import {
    ROLES, rolDe, clonar, componentesDe, preventivoDe, componenteVacio, preventivoVacio, cuerpoComponentes, cuerpoPreventivo,
    problemaComponentes, problemaPreventivo, repuestosConVida, repuestosDeComponentes, gruposPeriodicidad, avisoQuitarDisciplina, seCambia, conDisciplina, cuantasMedidas,
    textoUsadoEn, esChoqueDeTipo, cambiosDeFuente, fuentesDeRepuestos, conReferenciasDe,
  } from "../../../../utils/tipoEquipo.js";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";
  import SelectBuscable from "../../../shared/SelectBuscable.svelte";
  import PanelRepuestos from "./PanelRepuestos.svelte";
  import PanelMedidas from "./PanelMedidas.svelte";

  /** { id }: el id del tipo o «nuevo». */
  export let params = {};

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
  $: esNuevo = params?.id === "nuevo";
  // Una casilla por cada disciplina con equipos: el back dice cuáles son.
  $: conEquipos = $disciplinas.filter((d) => d.usaEquipos);
  $: codigosEq = conEquipos.map((d) => d.codigo);

  let cargando = true;
  let errorCarga = "";
  let tipo = null;
  let nombre = "";
  let nombreBase = "";
  let rol = "";
  let rolBase = "";
  let componentes = [];
  let componentesBase = [];
  let preventivo = [];
  let preventivoBase = [];
  let equipos = [];
  let repuestos = [];
  /** Los demás tipos y las listas compartidas: de ahí se copian referencias ya escritas. */
  let otrosTipos = [];
  let listasCompartidas = [];
  let seccion = "componentes";
  let guardando = "";
  let errores = { componentes: "", preventivo: "" };
  let confirmarQuitar = false;
  /** Los componentes con su «Detalle» abierto (por uid). */
  let abiertos = {};
  /** Va a guardar componentes de un tipo con equipos: pide confirmar. */
  let confirmando = false;
  /** Otra persona guardó el tipo mientras se editaba (409): el mensaje del servidor. */
  let choque = "";

  $: compSucio = nombre !== nombreBase || rol !== rolBase || cambio(componentes, componentesBase);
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
    : "Es la plantilla de sus equipos: un cambio aquí se ve en el F18 y en el celular de todos.";
  $: nEquipos = tipo?.equipos ?? 0;
  $: usadoEn = tipo?.usadoEn ?? [];
  $: fuente = cambiosDeFuente(componentesBase, componentes, usadoEn);
  $: columnas = 7 + conEquipos.length;

  function aplicar(t) {
    tipo = t;
    nombre = t?.nombre ?? "";
    nombreBase = nombre;
    rol = rolDe(t);
    rolBase = rol;
    componentes = componentesDe(t, codigosEq);
    componentesBase = clonar(componentes);
    preventivo = preventivoDe(t);
    preventivoBase = preventivoDe(t);
  }

  async function cargar() {
    errorCarga = "";
    choque = "";
    try {
      const conRepuestos = $disciplinas.filter((d) => d.usaRepuestos).map((d) => d.codigo);
      const [tipos, eqs, listas] = await Promise.all([
        substationAdmin.listarTiposEquipo(),
        esNuevo ? Promise.resolve([]) : substationAdmin.listarEquipos(),
        Promise.all(conRepuestos.map((d) => substationAdmin.listarListasRepuestos(d).catch(() => []))),
      ]);
      listasCompartidas = listas.flat().filter((l) => l.activa);
      repuestos = repuestosConVida(listasCompartidas);
      otrosTipos = (tipos ?? []).filter((x) => x.activo !== false && String(x.id) !== String(params.id));
      if (esNuevo) {
        aplicar(null);
        componentes = [componenteVacio(codigosEq)];
        componentesBase = clonar(componentes);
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

  /** Guardar componentes: si el tipo ya tiene equipos, primero se pide confirmar (el cambio les llega a todos). */
  function pedirGuardarComponentes() {
    if (!esNuevo && nEquipos > 0 && !confirmando) {
      confirmando = true;
      return;
    }
    guardar("componentes");
  }

  /** Guarda una sección. El nombre va siempre (lo exige el servidor); la lista de la otra sección no se toca. */
  async function guardar(que) {
    if (guardando) return;
    guardando = que;
    confirmando = false;
    errores = { ...errores, [que]: "" };
    try {
      if (esNuevo) {
        const t = await substationAdmin.crearTipoEquipo({ nombre: nombre.trim(), componentes: cuerpoComponentes(componentes), preventivo: [], rol });
        nombreBase = nombre;
        componentesBase = clonar(componentes);
        rolBase = rol;
        flash(`${t.nombre} creado`);
        replace(rutaTipoEquipo(t.id, { seccion: "preventivo" }));
        return;
      }
      const body = que === "componentes"
        ? { nombre: nombre.trim(), componentes: cuerpoComponentes(componentes), preventivo: null, rol, version: tipo.version }
        : { nombre: nombreBase, componentes: null, preventivo: cuerpoPreventivo(preventivo), rol: null, version: tipo.version };
      const r = await substationAdmin.actualizarTipoEquipo(tipo.id, body);
      // Lo que se editaba en la otra sección y no se guardó se conserva.
      const [n, ro, c, p] = [nombre, rol, componentes, preventivo];
      aplicar(r);
      if (que !== "componentes") [nombre, rol, componentes] = [n, ro, c];
      if (que !== "preventivo") preventivo = p;
      flash(`${r.nombre} guardado`);
    } catch (e) {
      if (esChoqueDeTipo(e)) choque = e.message;
      else errores = { ...errores, [que]: e.message };
    } finally {
      guardando = "";
    }
  }

  function recargar() {
    choque = "";
    cargando = true;
    cargar();
  }

  function descartar(que) {
    if (que === "componentes") {
      nombre = nombreBase;
      rol = rolBase;
      componentes = clonar(componentesBase);
      confirmando = false;
    } else {
      preventivo = clonar(preventivoBase);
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

  function alternarDetalle(c) {
    abiertos = { ...abiertos, [c.uid]: !abiertos[c.uid] };
  }

  /** «Es "Terminal de ojo 4/0"»: se une ya (no espera a Guardar) y las visitas pasan al que queda. */
  async function unirRepuesto(i, j, destinoId) {
    const origen = componentes[i].repuestos[j];
    if (!origen?.id || !destinoId) return;
    try {
      const destino = await substationAdmin.unirRepuesto(origen.id, Number(destinoId));
      const sin = (lista) => lista.map((c) => ({ ...c, repuestos: c.repuestos.filter((r) => r.id !== origen.id) }));
      componentes = sin(componentes);
      componentesBase = sin(componentesBase);
      flash(`«${origen.nombre}» unido con «${destino.nombre}»: las visitas quedaron con ese nombre`);
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  /** Copia al componente las referencias de otro; quedan como las demás, por guardar. */
  function copiarReferencias(i, fuentes, valor) {
    const f = fuentes.find((x) => x.value === valor);
    if (!f) return;
    const antes = componentes[i].repuestos.length;
    componentes[i].repuestos = conReferenciasDe(componentes[i].repuestos, f);
    const n = componentes[i].repuestos.length - antes;
    flash(n ? `${n} ${n === 1 ? "referencia copiada" : "referencias copiadas"}: falta guardar` : "Ya tenía todas esas referencias");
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

  /** «Duplicar tipo»: una copia de lo guardado para un modelo parecido; se abre la copia para renombrarla. */
  let duplicando = false;
  async function duplicar() {
    if ((compSucio || prevSucio) && !confirm("Se copia lo guardado; los cambios sin guardar no van en la copia. ¿Duplicar?")) return;
    duplicando = true;
    try {
      const r = await substationAdmin.duplicarTipoEquipo(tipo.id);
      flash(`Se creó «${r.nombre}»: cámbiale el nombre y lo que lo diferencia`);
      irA(rutaTipoEquipo(r.id));
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      duplicando = false;
    }
  }

  // Los repuestos que dan la periodicidad: los de las listas compartidas y los de los componentes de este tipo.
  $: propiosRepuestos = repuestosDeComponentes(componentesBase);
  $: todosRepuestos = [...propiosRepuestos, ...repuestos];
  $: gruposDe = (p) => gruposPeriodicidad(propiosRepuestos, repuestos, disciplinaLabel,
    p.repuestoId ? { id: Number(p.repuestoId), nombre: p.repuestoNombre || `Repuesto ${p.repuestoId}` } : null);
  const periodicidadDe = (p) => todosRepuestos.find((r) => String(r.id) === p.repuestoId)?.periodicidad || p.periodicidadRepuesto;
  // Un repuesto que ya no está en las listas activas sigue saliendo mientras la fila lo use.
  $: opcionesRepuesto = (p) => (p.repuestoId && !todosRepuestos.some((r) => String(r.id) === p.repuestoId)
    ? [{ id: Number(p.repuestoId), nombre: p.repuestoNombre || `Repuesto ${p.repuestoId}` }, ...todosRepuestos] : todosRepuestos);

  /** «Cambiar allá»: la periodicidad se cambia en la referencia, en la pestaña Repuestos. */
  function cambiarAlla(p) {
    const r = todosRepuestos.find((x) => String(x.id) === p.repuestoId);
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

  {#if choque}
    <div class="choque" role="alert">
      <span>{choque}</span>
      <button type="button" class="sub-btn" on:click={recargar}>Recargar</button>
    </div>
  {/if}

  <!-- 1 · Componentes -->
  <section class="sub-card seccion" hidden={seccion !== "componentes"} aria-label="Componentes">
    <div class="cuerpo">
      <div class="sec-cab">
        <span class="sec-titulo">Componentes</span>
        <span class="se-ve">Se ve en: <span class="se-ve-chip">F18 · Componentes</span><span class="se-ve-chip">Celular · cada disciplina marcada</span></span>
      </div>
      <div class="dos">
        <label class="sub-field nombre-tipo">Nombre del tipo
          <input class="sub-input" bind:value={nombre} maxlength="120" placeholder="Ej. Bomba estándar" />
          <span class="sub-field-hint">«Tipo de equipo», no «Modelo»: el modelo del fabricante va en la ficha de cada equipo.</span>
        </label>
        <label class="sub-field rol-tipo">Rol
          <select class="sub-select" bind:value={rol} aria-label="Rol del tipo">
            {#each ROLES as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
          </select>
          <span class="sub-field-hint">En una línea motor-bomba, a qué equipo van sus componentes.</span>
        </label>
      </div>
      <table class="tabla">
        <thead><tr>
          <th class="c-orden">Orden</th><th class="c-cod">Código</th><th>Componente</th><th class="c-cant">Cantidad</th>
          {#each conEquipos as d (d.codigo)}<th class="c-disc">{d.nombre}</th>{/each}
          <th class="c-cambia">Se cambia</th><th class="c-det"><span class="sr">Detalle</span></th><th class="c-quitar"><span class="sr">Quitar</span></th>
        </tr></thead>
        <tbody>
          {#each componentes as c, i (c.uid)}
            <tr>
              <td class="c-orden"><span class="flechas">
                <button type="button" aria-label="Subir componente {i + 1}" disabled={i === 0} on:click={() => (componentes = mover(componentes, i, -1))}>↑</button>
                <button type="button" aria-label="Bajar componente {i + 1}" disabled={i === componentes.length - 1} on:click={() => (componentes = mover(componentes, i, 1))}>↓</button>
              </span></td>
              <td><input class="sub-input" bind:value={c.codigo} maxlength="40" aria-label="Código del componente {i + 1}" /></td>
              <td><input class="sub-input" bind:value={c.descripcion} maxlength="300" placeholder="Ej. Impulsor" aria-label="Descripción del componente {i + 1}" /></td>
              <td><input class="sub-input" bind:value={c.cantidad} maxlength="40" placeholder="Ej. 1" aria-label="Cantidad del componente {i + 1}" /></td>
              {#each conEquipos as d (d.codigo)}
                <td class="c-disc"><input type="checkbox" checked={c.disciplinas.includes(d.codigo)}
                  aria-label="{c.descripcion || `Componente ${i + 1}`} en {d.nombre}"
                  on:change={(e) => {
                    const aviso = e.currentTarget.checked ? null : avisoQuitarDisciplina(c, d.codigo, d.nombre);
                    if (aviso && !confirm(aviso)) { e.currentTarget.checked = true; return; }
                    c.disciplinas = conDisciplina(c.disciplinas, d.codigo, e.currentTarget.checked);
                  }} /></td>
              {/each}
              <td class="c-cambia">{#if seCambia(c)}<span class="sub-badge ok">Se cambia</span>{:else}<span class="gris">—</span>{/if}</td>
              <td class="c-det"><button type="button" class="enlace" aria-expanded={!!abiertos[c.uid]}
                aria-label="Detalle de {c.descripcion || `componente ${i + 1}`}" on:click={() => alternarDetalle(c)}>{abiertos[c.uid] ? "Cerrar" : "Detalle"}</button></td>
              <td class="c-quitar"><button type="button" class="quitar" aria-label="Quitar componente {i + 1}" on:click={() => (componentes = componentes.filter((_, k) => k !== i))}>Quitar</button></td>
            </tr>
            {#if abiertos[c.uid]}
              <tr class="fila-detalle">
                <td colspan={columnas}>
                  <div class="detalle" role="group" aria-label="Detalle de {c.descripcion || `componente ${i + 1}`}">
                    <div class="checks">
                      <label class="check"><input type="checkbox" bind:checked={c.pasoPropio} />Se pregunta en su propio paso del celular</label>
                      {#if !c.pasoPropio}
                        <label class="check"><input type="checkbox" bind:checked={c.pideDetalle} />Al marcarlo, el operario escribe cómo lo encontró</label>
                      {/if}
                      {#if c.disciplinas.length}
                        <label class="check"><input type="checkbox" bind:checked={c.saleEnF18} />Sale en «Componentes» del F18</label>
                      {/if}
                    </div>
                    {#if c.disciplinas.length && !c.saleEnF18}
                      <span class="sub-field-hint">Solo se pregunta en la visita. Sirve cuando es el equipo entero y no una pieza del papel, como «Válvulas mariposa».</span>
                    {/if}
                    {#if c.pasoPropio}
                      <span class="sub-field-hint">En su propio paso el celular solo pide sus medidas: no pregunta cómo está ni ofrece estos repuestos. Los repuestos sirven aquí para la periodicidad del preventivo en el F18.</span>
                    {/if}
                    <span class="mini-t">Repuestos y cambio total</span>
                    <PanelRepuestos bind:elemento={componentes[i]} nombre={c.descripcion} on:unir={(e) => unirRepuesto(i, e.detail.j, e.detail.destinoId)} />
                    {#each [fuentesDeRepuestos(c.uid, componentes, otrosTipos, listasCompartidas)] as fuentes}
                      {#if fuentes.length}
                        <div class="copiar">
                          <span>Copiar referencias de</span>
                          <SelectBuscable value="" opciones={fuentes} todas="Elija un componente o una lista" ariaLabel="Copiar referencias a {c.descripcion || `componente ${i + 1}`}"
                            buscarPlaceholder="Buscar rodamiento, sello…" on:change={(e) => copiarReferencias(i, fuentes, e.detail)} />
                        </div>
                      {/if}
                    {/each}
                    {#each conEquipos.filter((d) => c.disciplinas.includes(d.codigo)) as d (d.codigo)}
                      {#if c.medidasPor[d.codigo]}
                        <span class="mini-t">Lo que se mide en {d.nombre}</span>
                        <PanelMedidas bind:elemento={componentes[i].medidasPor[d.codigo]} />
                      {/if}
                    {:else}
                      <span class="sub-field-hint">Marca una disciplina para poder definir lo que se mide ahí.</span>
                    {/each}
                  </div>
                </td>
              </tr>
            {/if}
          {:else}
            <tr><td colspan={columnas} class="gris">Sin componentes: la sección sale vacía en el F18, como el papel.</td></tr>
          {/each}
        </tbody>
      </table>
      <button type="button" class="sub-btn agregar" on:click={() => (componentes = [...componentes, componenteVacio(codigosEq)])}>+ Agregar componente</button>
      <span class="sub-field-hint">La cantidad es texto, como en el papel: «5 vueltas de ½" × 28 cm». Las casillas dicen en qué disciplinas el operario ve el componente; sin casillas solo sale en el F18. Si no debe salir en el F18, desmárcalo en su «Detalle».</span>
      {#if errores.componentes}<div class="sub-field-error" role="alert">{errores.componentes}</div>{/if}
      {#if !esNuevo}
        <p class="uso">{#if nEquipos}{nEquipos === 1 ? "Lo usa" : "Lo usan"} {nEquipos} {nEquipos === 1 ? "equipo" : "equipos"}{#if usadoEn.length}{" "}en: {textoUsadoEn(usadoEn, disciplinaLabel)}{/if}.{:else}Ningún equipo lo usa todavía.{/if}</p>
        {#if confirmando}
          <div class="confirma" role="alert">Este cambio se verá en {nEquipos} {nEquipos === 1 ? "equipo" : "equipos"} en su próxima sincronización.
            {#each fuente.pasanAlTipo as d (d)}
              <p><strong>{disciplinaLabel(d)}:</strong> hasta ahora se les pregunta lo del conjunto; con este cambio se les pregunta lo que marcaste aquí y lo propio del conjunto deja de salirles. Revisa que no falte ningún componente.</p>
            {/each}
            {#each fuente.vuelvenAlConjunto as d (d)}
              <p><strong>{disciplinaLabel(d)}:</strong> este tipo queda sin componentes marcados; se les vuelve a preguntar lo del conjunto.</p>
            {/each}
          </div>
        {/if}
      {/if}
    </div>
    <div class="pie">
      {#if compSucio && !esNuevo}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en los componentes.</span>{/if}
      {#if problemaComp && (compSucio || esNuevo)}<span class="gris">{problemaComp}</span>{/if}
      <span class="espacio"></span>
      {#if confirmando}<button class="sub-btn" on:click={() => (confirmando = false)}>Cancelar</button>{/if}
      {#if !esNuevo && !confirmando}<button class="sub-btn" disabled={!compSucio || !!guardando} on:click={() => descartar("componentes")}>Descartar</button>{/if}
      <button class="sub-btn-primary" disabled={!!problemaComp || (!esNuevo && !compSucio) || !!guardando} on:click={pedirGuardarComponentes}>
        {guardando === "componentes" ? "Guardando…" : esNuevo ? "Crear tipo" : confirmando ? "Sí, guardar" : "Guardar componentes"}</button>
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
                {#each gruposDe(p) as g (g.titulo)}
                  <optgroup label={g.titulo}>
                    {#each g.opciones as r (r.id)}<option value={String(r.id)}>De {r.nombre}</option>{/each}
                  </optgroup>
                {/each}
              </select>
              {#if p.repuestoId}
                <span class="sub-field-hint">Sale «{periodicidadDe(p) || "—"}» en la ficha. Lo toma de Repuestos › {opcionesRepuesto(p).find((r) => String(r.id) === p.repuestoId)?.nombre ?? p.repuestoNombre}.
                  {#if todosRepuestos.some((r) => String(r.id) === p.repuestoId && r.listaId)}<button type="button" class="enlace-alla" on:click={() => cambiarAlla(p)}>Cambiar allá</button>{/if}</span>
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
        {#if !todosRepuestos.length}<span class="sub-field-hint">Para tomar la periodicidad de un repuesto, crea primero su lista en la pestaña Repuestos (con «Se cambia cada»).</span>{/if}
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
        <button class="sub-btn" disabled={duplicando} title="Crea una copia con los mismos componentes, repuestos, medidas y preventivo, sin equipos"
          on:click={duplicar}>{duplicando ? "Duplicando…" : "Duplicar tipo"}</button>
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
    width: 150px;
  }
  .c-disc,
  .c-cambia,
  .c-det {
    text-align: center;
    font-size: 13px;
    white-space: nowrap;
  }
  .c-disc input {
    width: 18px;
    height: 18px;
  }
  .fila-detalle td {
    background: #f9f8f5;
    padding: 10px 14px 14px;
  }
  .detalle {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .detalle .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
  }
  .check {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 13px;
  }
  .mini-t {
    font-weight: 600;
    font-size: 13px;
  }
  .rol-tipo {
    max-width: 320px;
  }
  .uso {
    margin: 0;
    font-size: 13px;
    color: #52514e;
  }
  .confirma p { margin: 6px 0 0; }
  .confirma {
    padding: 8px 12px;
    border: 1px solid #f0e0bd;
    border-radius: 8px;
    background: #fdf8ec;
    font-size: 13px;
  }
  .choque {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border: 1px solid #f0e0bd;
    border-radius: 8px;
    background: #fdf8ec;
    font-size: 13px;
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
    .prev {
      grid-template-columns: 1fr;
    }
  }
  .copiar {
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: 520px;
    font-size: 13px;
  }
  .copiar > span {
    white-space: nowrap;
  }
</style>

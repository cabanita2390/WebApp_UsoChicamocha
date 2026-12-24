<script>
  import AyudaTermino from "../../../shared/AyudaTermino.svelte";
  /**
   * Página de una estación (Configuración › Estaciones › Surba): ¿qué hay en ella?
   *   1 Datos: nombre, tipo y frecuencia base; desactivarla.
   *   2 Líneas y equipos: una sola tabla agrupada por línea de bombeo (D12), cada equipo con su lugar en la
   *     línea, su tipo y los conjuntos donde aparece. Los equipos se editan en su propia página.
   * «nuevo» crea una estación (solo la sección Datos hasta guardarla).
   */
  import { push, replace, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { TIPOS_ESTACION, FRECUENCIAS, tipoLabel, frecuenciaLabel } from "../../../../config/subestaciones.js";
  import { RUTA_CONFIGURACION, rutaEstacion, rutaEquipo } from "../../../../utils/configuracion.js";
  import { cambio } from "../../../../utils/conjuntoPagina.js";
  import { gruposPorLinea, proponerLinea, lugarTexto, faltaPorLlenar } from "../../../../utils/equipoPagina.js";
  import { activa } from "../../../../utils/teclado.js";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";

  /** { id }: el id de la estación o «nuevo». */
  export let params = {};

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
  $: esNuevo = params?.id === "nuevo";

  const datosDe = (s) => ({ nombre: s?.nombre ?? "", tipo: s?.tipo ?? "BOMBEO", frecuenciaBase: s?.frecuenciaBase ?? "TRIMESTRAL" });

  let cargando = true;
  let errorCarga = "";
  let estacion = null;
  let datos = datosDe(null);
  let datosBase = datosDe(null);
  let lineas = [];
  let equipos = [];
  let conjuntos = [];
  let seccion = "datos";
  let guardando = false;
  let error = "";
  let confirmarBaja = false;
  // Líneas: renombrar y quitar en su encabezado.
  let editandoLinea = null;
  let nombreLinea = "";
  let confirmarQuitarLinea = null;
  let ocupadoLinea = false;
  let errorLineas = "";

  $: datosSucios = cambio(datos, datosBase);
  $: grupos = gruposPorLinea(equipos, lineas);
  $: activos = equipos.filter((e) => e.activo);
  $: falta = faltaPorLlenar(equipos, lineas);
  $: SECCIONES = [
    { id: "datos", n: 1, label: "Datos", sucio: datosSucios },
    { id: "lineas", n: 2, label: "Líneas y equipos", activa: !esNuevo, cuenta: esNuevo ? null : activos.length },
  ];
  $: titulo = esNuevo ? (datos.nombre.trim() || "Nueva estación") : (estacion?.nombre ?? "…");
  $: subtitulo = esNuevo
    ? "Primero sus datos; después sus líneas y equipos."
    : `${tipoLabel(estacion?.tipo)} · ${frecuenciaLabel(estacion?.frecuenciaBase)}`;

  const nombreConjunto = (id) => conjuntos.find((c) => c.id === id);
  const apareceEn = (e) => (e.conjuntoIds?.length ? e.conjuntoIds : [e.conjuntoId]).map(nombreConjunto).filter(Boolean);

  async function cargarEquipos() {
    [lineas, equipos] = await Promise.all([
      substationAdmin.listarSubsistemas(estacion.id),
      substationAdmin.listarEquipos(estacion.id),
    ]);
    lineas = lineas ?? [];
    equipos = (equipos ?? []).filter((e) => e.estacionId == null || e.estacionId === estacion.id);
  }

  async function cargar() {
    errorCarga = "";
    try {
      if (esNuevo) {
        estacion = null;
        datos = datosDe(null);
        datosBase = datosDe(null);
        lineas = [];
        equipos = [];
        seccion = "datos";
      } else {
        const [ests, conjs] = await Promise.all([substationAdmin.listarEstaciones(), substationAdmin.listarConjuntos()]);
        conjuntos = conjs;
        estacion = ests.find((s) => String(s.id) === String(params.id));
        if (!estacion) throw new Error("Esta estación no existe o ya no está disponible.");
        datos = datosDe(estacion);
        datosBase = datosDe(estacion);
        await cargarEquipos();
        const pedida = new URLSearchParams($querystring ?? "").get("seccion");
        seccion = pedida === "datos" ? "datos" : "lineas";
      }
    } catch (e) {
      errorCarga = e.message;
    } finally {
      cargando = false;
    }
  }

  let iniciado = null;
  $: if (esAdmin && iniciado !== params?.id) {
    iniciado = params?.id;
    cargando = true;
    cargar();
  }

  async function guardar() {
    guardando = true;
    error = "";
    const body = { nombre: datos.nombre.trim(), tipo: datos.tipo, frecuenciaBase: datos.frecuenciaBase };
    try {
      if (esNuevo) {
        const r = await substationAdmin.crearEstacion(body);
        datosBase = datos;
        flash(`${r.nombre} creada`);
        replace(rutaEstacion(r.id, { seccion: "lineas" }));
        return;
      }
      const r = await substationAdmin.actualizarEstacion(estacion.id, body);
      estacion = { ...estacion, ...(r ?? body) };
      datos = datosDe(estacion);
      datosBase = datosDe(estacion);
      flash(`${estacion.nombre} guardada`);
    } catch (e) {
      error = e.message;
    } finally {
      guardando = false;
    }
  }

  async function cambiarEstado() {
    if (estacion.activa && !confirmarBaja) {
      confirmarBaja = true;
      return;
    }
    try {
      const r = await substationAdmin.cambiarEstadoEstacion(estacion.id, !estacion.activa);
      const n = r?.citasRetiradas ?? 0;
      estacion = { ...estacion, activa: !estacion.activa };
      flash(estacion.activa
        ? `${estacion.nombre} reactivada`
        : "Estación desactivada" + (n ? ` · ${n} cita(s) futura(s) quedan en borrador para quitarse al publicar` : ""));
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      confirmarBaja = false;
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

  function irA(ruta) {
    if (ruta === RUTA_CONFIGURACION) configuracionTab.set("est");
    push(ruta);
  }

  $: migas = [
    { label: "Configuración", ruta: RUTA_CONFIGURACION },
    { label: "Estaciones", ruta: RUTA_CONFIGURACION },
    { label: titulo },
  ];
  const cols = "minmax(0,1.3fr) 130px minmax(0,1fr) minmax(0,1.4fr) 110px";
</script>

<EsperaDisciplinas recargar>
<PaginaConfig {migas} volverTexto="← Estaciones" {titulo} {subtitulo} activo={estacion ? estacion.activa : null}
  secciones={SECCIONES} bind:seccion {cargando} {errorCarga} que="la estación"
  on:volver={() => irA(RUTA_CONFIGURACION)} on:ir={(e) => irA(e.detail)} on:reintentar={() => { cargando = true; cargar(); }}>

  <!-- 1 · Datos -->
  <section class="sub-card seccion" hidden={seccion !== "datos"} aria-label="Datos de la estación">
    <div class="cuerpo">
      <div class="sec-cab">
        <span class="sec-titulo">Datos</span>
        <span class="se-ve">Se ve en: <span class="se-ve-chip">Cronograma</span><span class="se-ve-chip">Celular</span></span>
      </div>
      <div class="tres">
        <label class="sub-field">Nombre<input class="sub-input" bind:value={datos.nombre} maxlength="120" /></label>
        <label class="sub-field">Tipo
          <select class="sub-select" bind:value={datos.tipo}>{#each TIPOS_ESTACION as t}<option value={t.value}>{t.label}</option>{/each}</select></label>
        <label class="sub-field">Frecuencia base<AyudaTermino termino="frecuenciaBase" />
          <select class="sub-select" bind:value={datos.frecuenciaBase}>{#each FRECUENCIAS as f}<option value={f.value}>{f.label}</option>{/each}</select></label>
      </div>
      {#if error}<div class="sub-field-error" role="alert">{error}</div>{/if}
    </div>
    <div class="pie">
      {#if datosSucios && !esNuevo}<span class="pendiente"><span class="punto"></span>Cambios sin guardar.</span>{/if}
      <span class="espacio"></span>
      {#if !esNuevo}<button class="sub-btn" disabled={!datosSucios || guardando} on:click={() => ((datos = { ...datosBase }), (error = ""))}>Descartar</button>{/if}
      <button class="sub-btn-primary" disabled={!datos.nombre.trim() || (!esNuevo && !datosSucios) || guardando} on:click={guardar}>
        {guardando ? "Guardando…" : esNuevo ? "Crear estación" : "Guardar"}</button>
    </div>
  </section>

  {#if estacion}
    <!-- 2 · Líneas y equipos -->
    <section class="sub-card seccion" hidden={seccion !== "lineas"} aria-label="Líneas y equipos">
      <div class="cuerpo">
        <div class="sec-cab">
          <span class="sec-titulo">Líneas y equipos</span>
          <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular · «¿Cuál?»</span><span class="se-ve-chip">F18 · columnas por línea</span></span>
        </div>
        <span class="sec-ayuda">Cada línea de bombeo agrupa su motor y su bomba, que se revisan juntos. Un equipo se edita en su página: clic en su nombre.</span>
        {#if falta}<div class="aviso-ambar">Falta por llenar: {falta}.</div>{/if}
        <div class="acciones-lineas">
          <button class="sub-btn" disabled={ocupadoLinea} on:click={nuevaLinea}>+ Línea de bombeo</button>
          <button class="sub-btn-primary" on:click={() => irA(rutaEquipo("nuevo", { estacion: estacion.id }))}>+ Equipo</button>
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
                aria-label={`Abrir ${e.nombre}`} on:click={() => irA(rutaEquipo(e.id))} on:keydown={(ev) => activa(ev) && irA(rutaEquipo(e.id))}>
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
      </div>
    </section>

    <div class="sub-card estado-pie">
      <span>{estacion.activa
        ? (confirmarBaja ? "¿Confirmar? Sus citas de los próximos meses quedan en borrador para quitarse al publicar. Su historial se conserva." : "Desactivarla la quita del cronograma y del celular. Su historial se conserva.")
        : "Inactiva: no aparece en el cronograma ni en el celular."}</span>
      <span class="acciones-baja">
        {#if confirmarBaja}<button class="sub-btn" on:click={() => (confirmarBaja = false)}>Cancelar</button>{/if}
        <button class={estacion.activa && confirmarBaja ? "sub-btn-danger" : "sub-btn-danger-outline"} on:click={cambiarEstado}>
          {estacion.activa ? (confirmarBaja ? "Sí, desactivar" : "Desactivar") : "Reactivar"}</button>
      </span>
    </div>
  {/if}
</PaginaConfig>
</EsperaDisciplinas>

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
  .acciones-baja {
    display: flex;
    gap: 8px;
  }
</style>

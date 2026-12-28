<script>
  import AyudaTermino from "../../../shared/AyudaTermino.svelte";
  /**
   * Página de una estación (Configuración › Estaciones › Surba): nombre, tipo y frecuencia base; desactivarla.
   * Sus líneas y equipos se arman en la página de cada disciplina (reunión del 28/12): aquí van los enlaces.
   */
  import { push, replace } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinas } from "../../../../stores/disciplinas.js";
  import { TIPOS_ESTACION, FRECUENCIAS, tipoLabel, frecuenciaLabel } from "../../../../config/subestaciones.js";
  import { RUTA_CONFIGURACION, rutaEstacion, rutaEquiposDe, conLineas, nombresPorLinea } from "../../../../utils/configuracion.js";
  import { cambio } from "../../../../utils/conjuntoPagina.js";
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
  let conjuntos = [];
  let seccion = "datos";
  let guardando = false;
  let error = "";
  let confirmarBaja = false;

  $: datosSucios = cambio(datos, datosBase);
  $: disciplinasConEquipos = $disciplinas.filter((d) => d.usaEquipos);
  $: porLineas = nombresPorLinea(disciplinasConEquipos, conjuntos).join(" y ");
  $: SECCIONES = [
    { id: "datos", n: 1, label: "Datos", sucio: datosSucios },
  ];
  $: titulo = esNuevo ? (datos.nombre.trim() || "Nueva estación") : (estacion?.nombre ?? "…");
  $: subtitulo = esNuevo
    ? "Primero sus datos; sus equipos se agregan después en cada disciplina."
    : `${tipoLabel(estacion?.tipo)} · ${frecuenciaLabel(estacion?.frecuenciaBase)}`;

  async function cargar() {
    errorCarga = "";
    try {
      if (esNuevo) {
        estacion = null;
        datos = datosDe(null);
        datosBase = datosDe(null);
      } else {
        const [ests, conjs] = await Promise.all([substationAdmin.listarEstaciones(), substationAdmin.listarConjuntos()]);
        conjuntos = conjs;
        estacion = ests.find((s) => String(s.id) === String(params.id));
        if (!estacion) throw new Error("Esta estación no existe o ya no está disponible.");
        datos = datosDe(estacion);
        datosBase = datosDe(estacion);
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
        replace(rutaEstacion(r.id));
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

  function irA(ruta) {
    if (ruta === RUTA_CONFIGURACION) configuracionTab.set("est");
    push(ruta);
  }

  $: migas = [
    { label: "Configuración", ruta: RUTA_CONFIGURACION },
    { label: "Estaciones", ruta: RUTA_CONFIGURACION },
    { label: titulo },
  ];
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
    <div class="sub-card equipos-en">
      <span>Sus equipos se arman en cada disciplina.{#if porLineas}{" "}Las líneas de bombeo (un motor y su bomba) son de {porLineas}.{/if}</span>
      {#each disciplinasConEquipos as d (d.codigo)}
        <button class="sub-btn" on:click={() => irA(rutaEquiposDe(d.codigo, conjuntos, estacion.id))}>{conLineas(d.codigo, conjuntos) ? "Líneas y equipos" : "Conjuntos y equipos"} de {d.nombre} →</button>
      {/each}
    </div>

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
  .equipos-en {
    display: flex;
    align-items: center;
    gap: 8px 12px;
    flex-wrap: wrap;
    padding: 12px 16px;
    font-size: 13px;
  }
  .espacio {
    flex: 1;
  }
  .acciones-baja {
    display: flex;
    gap: 8px;
  }
</style>

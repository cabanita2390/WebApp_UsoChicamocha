<script>
  import { push } from "svelte-spa-router";
  import { auth } from "../../../stores/auth.js";
  import { substationAdmin } from "../../../stores/substationAdmin.js";
  import { flash } from "../../../stores/subestacionesToast.js";
  import {
    disciplinaFiltro,
    configuracionTab,
    cronogramaAnioInicial,
    subestacionesActiveTab,
  } from "../../../stores/subestacionesFilters.js";
  import Loader from "../../shared/Loader.svelte";
  import SubToast from "./SubToast.svelte";
  import ErrorCarga from "./ErrorCarga.svelte";
  import EstacionesTabla from "./config/EstacionesTabla.svelte";
  import ActividadesTabla from "./config/ActividadesTabla.svelte";
  import ItemsCatalogoTabla from "./config/ItemsCatalogoTabla.svelte";
  import MotivosRetrasoTabla from "./config/MotivosRetrasoTabla.svelte";
  import ProgramacionPanel from "./config/ProgramacionPanel.svelte";
  import CatalogoModal from "./config/CatalogoModal.svelte";
  import { rutaConjunto } from "../../../utils/conjuntoPagina.js";
  import EsperaDisciplinas from "./EsperaDisciplinas.svelte";
  import { disciplinas, usaConjuntos, usaEquipos } from "../../../stores/disciplinas.js";

  // Con hoja de vida por equipo (lo dice el back), los equipos viven dentro de cada conjunto: una sola pestaña.
  $: conEquipos = $disciplinas.some((d) => usaEquipos(d.codigo));
  $: TABS = [
    ["est", "Estaciones"],
    ["act", "Actividades"],
    ["conj", conEquipos ? "Conjuntos y equipos" : "Conjuntos y elementos"],
    ["prog", "Programación"],
    ["motivos", "Motivos de retraso"],
  ];
  // Lo que el operario marca en el paso «¿Qué se intervino?» del móvil: el conjunto y, adentro, sus elementos.
  $: TEXTOS_CONJUNTOS = {
    singular: "conjunto",
    plural: "conjuntos",
    ayuda: conEquipos ? "clic en una fila para abrir su página" : "cada conjunto con los elementos que el operario revisa adentro",
  };
  // La pestaña "Elementos" se unió a Conjuntos: quien la tenía abierta llega a la nueva.
  // «Elementos» y «Equipos» se unieron a Conjuntos: quien las tenía abiertas llega a la nueva.
  $: if ($configuracionTab === "elem" || $configuracionTab === "eq") configuracionTab.set("conj");

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";

  let cargando = true;
  let errorCarga = "";
  let estaciones = [];
  let actividades = [];
  let conjuntos = [];
  let equipos = [];
  let anioActual = new Date().getFullYear();
  let citasOrigen = 0;
  let citasDestino = 0;
  /** { tipo: "est" | "act", registro } | null (los conjuntos tienen su propia página) */
  let modal = null;

  $: estacionesInactivas = estaciones.filter((e) => !e.activa).length;

  async function cargarCronogramas() {
    // "Año actual" lo decide el servidor (hora de Colombia): se pide con el año del
    // navegador y se corrige si difiere (ej. 31-dic por la noche).
    let actual = await substationAdmin.obtenerCronograma(anioActual);
    if (actual.anioActual !== anioActual) {
      anioActual = actual.anioActual;
      actual = await substationAdmin.obtenerCronograma(anioActual);
    }
    citasOrigen = actual.citas.filter((c) => c.estado === "PUBLICADA").length;
    const siguiente = await substationAdmin.obtenerCronograma(anioActual + 1);
    citasDestino = siguiente.citas.length;
  }

  async function cargar() {
    errorCarga = "";
    try {
      [estaciones, actividades, conjuntos, equipos] = await Promise.all([
        substationAdmin.listarEstaciones(),
        substationAdmin.listarActividades(),
        substationAdmin.listarConjuntos(),
        substationAdmin.listarEquipos(),
        cargarCronogramas(),
      ]);
    } catch (e) {
      // Primera carga: pantalla de error con "Reintentar". Recarga tras guardar: se
      // conservan los datos y se avisa.
      if (cargando) errorCarga = e.message;
      else flash(e.message, { error: true });
    } finally {
      cargando = false;
    }
  }

  function reintentar() {
    cargando = true;
    cargar();
  }

  async function guardado() {
    modal = null;
    await cargar();
  }

  function irAlCronograma(anio) {
    cronogramaAnioInicial.set(anio);
    subestacionesActiveTab.set("cronograma");
    push("/subestaciones");
  }

  // Carga una sola vez, cuando se sabe que el usuario es ADMIN.
  let iniciado = false;
  $: if (esAdmin && !iniciado) {
    iniciado = true;
    cargar();
  }

  /**
   * Disciplina con la que abre un registro nuevo: la del filtro si sirve para ese catálogo; si no,
   * la primera que lo usa (conjuntos y elementos) o la primera de todas (actividades).
   */
  function disciplinaDelModal(tipo, filtro) {
    const sirve = tipo === "conj" ? usaConjuntos : () => true;
    if (filtro && sirve(filtro)) return filtro;
    return $disciplinas.find((d) => sirve(d.codigo))?.codigo ?? "";
  }
</script>

<EsperaDisciplinas>
<div class="sub-mod">
  {#if !esAdmin}
    <div class="sub-card denegado">
      <svg width="22" height="22" viewBox="0 0 16 16" fill="none" stroke="#898781" stroke-width="1.4" aria-hidden="true">
        <rect x="3" y="7" width="10" height="7" rx="1.5"></rect><path d="M5.5 7V5a2.5 2.5 0 015 0v2"></path>
      </svg>
      <strong>Configuración disponible solo para ADMIN</strong>
      <span class="denegado-sub">Su rol actual permite consultar. Solicite acceso a un administrador.</span>
      <button class="sub-btn" on:click={() => push("/subestaciones")}>Volver a Seguimiento</button>
    </div>
  {:else}
    <div class="sub-head">
      <div class="sub-head-text">
        <h1 class="sub-title">Configuración de Estaciones de Bombeo</h1>
        <p class="sub-subtitle">Catálogos por disciplina. Los registros no se eliminan: se desactivan.</p>
      </div>
      <div class="sub-seg" role="tablist">
        {#each TABS as [id, label]}
          <button role="tab" aria-selected={$configuracionTab === id} class:on={$configuracionTab === id}
            on:click={() => configuracionTab.set(id)}>{label}</button>
        {/each}
      </div>
    </div>

    {#if cargando}
      <div class="cargando"><Loader /></div>
    {:else if errorCarga}
      <ErrorCarga que="la configuración" mensaje={errorCarga} on:reintentar={reintentar} />
    {:else if $configuracionTab === "est"}
      <EstacionesTabla {estaciones}
        on:nueva={() => (modal = { tipo: "est", registro: null })}
        on:editar={(e) => (modal = { tipo: "est", registro: e.detail })} />
    {:else if $configuracionTab === "act"}
      <ActividadesTabla {actividades} {anioActual}
        on:nueva={() => (modal = { tipo: "act", registro: null })}
        on:editar={(e) => (modal = { tipo: "act", registro: e.detail })} />
    {:else if $configuracionTab === "conj"}
      {#if conEquipos}
        <div class="sub-card pasos-conjunto">
          <span class="pasos-t">Cómo se arma un conjunto</span>
          <ol class="pasos-lista">
            <li><span class="paso-n">1</span><span><strong>Crea el conjunto</strong>Nombre, disciplina y el ícono que verá el operario en el teléfono.</span></li>
            <li><span class="paso-n">2</span><span><strong>Agrega sus elementos</strong>Lo que el operario marca en la visita y, si quieres, los repuestos de cada elemento.</span></li>
            <li><span class="paso-n">3</span><span><strong>Dile cuántos hay en cada estación</strong>Si hay varios (Motores) los cargas en «Equipos». Si hay uno, se crea solo con la primera visita.</span></li>
          </ol>
        </div>
      {/if}
      <ItemsCatalogoTabla items={conjuntos} textos={TEXTOS_CONJUNTOS} conIcono conElementos {equipos} {conEquipos}
        on:nueva={() => push(rutaConjunto("nuevo", { disciplina: disciplinaDelModal("conj", $disciplinaFiltro) }))}
        on:editar={(e) => push(rutaConjunto(e.detail.id))}
        on:abrirEquipo={(e) => push(rutaConjunto(e.detail.conjuntoId, { seccion: "equipos", equipo: e.detail.id }))} />
    {:else if $configuracionTab === "motivos"}
      <MotivosRetrasoTabla />
    {:else}
      <ProgramacionPanel {anioActual} {citasOrigen} {citasDestino} {estacionesInactivas}
        on:copiado={(e) => irAlCronograma(e.detail)}
        on:abrirCronograma={(e) => irAlCronograma(e.detail)} />
    {/if}

    {#if modal}
      {#key modal}
        <CatalogoModal tipo={modal.tipo} registro={modal.registro}
          disciplinaInicial={disciplinaDelModal(modal.tipo, $disciplinaFiltro)}
          on:close={() => (modal = null)} on:saved={guardado} />
      {/key}
    {/if}
  {/if}
  <SubToast />
</div>
</EsperaDisciplinas>

<style>
  .denegado {
    padding: 48px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    box-shadow: none;
  }
  .denegado strong {
    font-size: 15px;
  }
  .denegado-sub {
    font-size: 13px;
    color: #52514e;
  }
  .denegado .sub-btn {
    margin-top: 8px;
    padding: 8px 18px;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .pasos-conjunto {
    padding: 14px 18px;
    margin-bottom: 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .pasos-t {
    font-size: 15px;
    font-weight: 800;
  }
  .pasos-lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .pasos-lista li {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    font-size: 13px;
    color: #3f3e3b;
  }
  .pasos-lista strong {
    display: block;
    font-size: 14px;
    color: #0b0b0b;
  }
  .paso-n {
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #1f5fae;
    color: #fff;
    font-size: 12.5px;
    font-weight: 800;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  @media (max-width: 760px) {
    .pasos-lista {
      grid-template-columns: 1fr;
    }
  }
</style>

<script>
  /**
   * Página de una disciplina (Configuración › Disciplinas › Eléctrico): qué revisa el operario y cómo lo
   * registra. 1 Cómo se registra (cada pregunta con su respuesta; se guarda con PUT /disciplinas) ·
   * 2 Conjuntos (si la disciplina los usa) · 3 Actividades.
   */
  import { push, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinas, usaConjuntos, usaEquipos } from "../../../../stores/disciplinas.js";
  import { rutaConjunto } from "../../../../utils/conjuntoPagina.js";
  import {
    RUTA_CONFIGURACION, comoSeRegistra, rutaEquipo, registroDe, cambiosRegistro, problemaRegistro,
  } from "../../../../utils/configuracion.js";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";
  import ItemsCatalogoTabla from "./ItemsCatalogoTabla.svelte";
  import ActividadesTabla from "./ActividadesTabla.svelte";
  import CatalogoModal from "./CatalogoModal.svelte";

  /** { codigo } */
  export let params = {};

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
  $: codigo = params?.codigo;
  $: disciplina = $disciplinas.find((d) => d.codigo === codigo);
  $: conConjuntos = !!disciplina && usaConjuntos(codigo);
  $: conEquipos = !!disciplina && usaEquipos(codigo);

  let cargando = true;
  let errorCarga = "";
  let conjuntos = [];
  let actividades = [];
  let equipos = [];
  let anioActual = null;
  /** { registro } | null: alta o edición de una actividad. */
  let modal = null;

  let seccion = "registro";
  $: SECCIONES = [
    { id: "registro", n: 1, label: "Cómo se registra" },
    ...(conConjuntos ? [{ id: "conjuntos", n: 2, label: "Conjuntos", cuenta: conjuntosDisc.filter((c) => c.activa).length }] : []),
    { id: "actividades", n: conConjuntos ? 3 : 2, label: "Actividades", cuenta: actividadesDisc.filter((a) => a.activa).length },
  ];
  $: conjuntosDisc = conjuntos.filter((c) => c.disciplina === codigo);
  $: actividadesDisc = actividades.filter((a) => a.disciplina === codigo);
  // «Cómo se registra»: el borrador de las respuestas; lo que provoca cada una se ve mientras se elige.
  let registroBase = null;
  let registro = null;
  let registroDeCodigo = null;
  let guardandoRegistro = false;
  let errorRegistro = "";
  $: if (disciplina && registroDeCodigo !== codigo) {
    registroDeCodigo = codigo;
    registroBase = registroDe(disciplina);
    registro = { ...registroBase };
    errorRegistro = "";
  }
  $: preguntas = disciplina ? comoSeRegistra({ ...disciplina, ...(registro ?? {}) }) : [];
  $: cambiosReg = registro ? cambiosRegistro(registroBase, registro) : {};
  $: registroSucio = Object.keys(cambiosReg).length > 0;
  $: problemaReg = registro ? problemaRegistro(registro, !!disciplina?.usaElementos) : null;

  async function guardarRegistro() {
    guardandoRegistro = true;
    errorRegistro = "";
    try {
      const r = await substationAdmin.actualizarDisciplina(codigo, cambiosReg);
      // La lista de disciplinas la leen todas las páginas: se actualiza ahí mismo.
      disciplinas.update((l) => l.map((d) => (d.codigo === r.codigo ? { ...d, ...r } : d)));
      registroBase = registroDe(r);
      registro = { ...registroBase };
      flash(`Guardado: así se registra ${r.nombre ?? codigo}.`);
    } catch (e) {
      // 400 (combinación sin sentido) o 409 (quitaría conjuntos o equipos activos): el back dice por qué.
      errorRegistro = e.message;
    } finally {
      guardandoRegistro = false;
    }
  }
  $: subtitulo = disciplina
    ? [
        disciplina.capturaMovil ? "Se registra desde el celular" : "Solo desde la web",
        conConjuntos ? `${conjuntosDisc.filter((c) => c.activa).length} conjuntos` : null,
        `${actividadesDisc.filter((a) => a.activa).length} actividades`,
      ].filter(Boolean).join(" · ")
    : "";

  async function cargar() {
    errorCarga = "";
    try {
      if (!disciplina) throw new Error("Esta disciplina no existe.");
      [conjuntos, actividades, equipos] = await Promise.all([
        usaConjuntos(codigo) ? substationAdmin.listarConjuntos() : Promise.resolve([]),
        substationAdmin.listarActividades(),
        usaEquipos(codigo) ? substationAdmin.listarEquipos() : Promise.resolve([]),
      ]);
      // El año de la columna «Citas» lo dice el servidor; si no llega, la columna va sin año.
      substationAdmin.aniosCronograma?.().then((r) => (anioActual = r?.anioActual ?? null)).catch(() => {});
      const pedida = new URLSearchParams($querystring ?? "").get("seccion");
      seccion = SECCIONES.some((s) => s.id === pedida) ? pedida : "registro";
    } catch (e) {
      errorCarga = e.message;
    } finally {
      cargando = false;
    }
  }

  let iniciado = null;
  $: if (esAdmin && $disciplinas.length && iniciado !== codigo) {
    iniciado = codigo;
    cargando = true;
    cargar();
  }

  async function guardado() {
    modal = null;
    try {
      actividades = await substationAdmin.listarActividades();
    } catch (e) {
      flash(e.message, { error: true });
    }
  }

  function volver() {
    configuracionTab.set("disc");
    push(RUTA_CONFIGURACION);
  }
</script>

<EsperaDisciplinas>
<PaginaConfig
  migas={[{ label: "Configuración", ruta: RUTA_CONFIGURACION }, { label: "Disciplinas", ruta: RUTA_CONFIGURACION }, { label: disciplina?.nombre ?? codigo }]}
  volverTexto="← Disciplinas"
  titulo={disciplina?.nombre ?? codigo}
  {subtitulo}
  secciones={SECCIONES}
  bind:seccion
  {cargando}
  {errorCarga}
  que="la disciplina"
  on:volver={volver}
  on:ir={volver}
  on:reintentar={() => { cargando = true; cargar(); }}>

  <!-- 1 · Cómo se registra -->
  <section class="sub-card seccion" hidden={seccion !== "registro"} aria-label="Cómo se registra">
    <div class="cuerpo">
      <div class="sec-cab">
        <span class="sec-titulo">Cómo se registra</span>
        <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular</span><span class="se-ve-chip">Detalle de la visita</span></span>
      </div>
      <span class="sec-ayuda">Lo que el celular le pregunta al operario en una visita de {disciplina?.nombre}.</span>
      <div class="preguntas" role="table" aria-label="Cómo se registra">
        {#each preguntas as p (p.campo)}
          <div class="pregunta" role="row" class:cambiada={registro && registroBase && registro[p.campo] !== registroBase[p.campo]}>
            <span class="p-txt" role="cell">{p.pregunta}</span>
            <span class="p-resp" role="cell">
              {#if registro}
                <select class="sub-select" aria-label={p.pregunta} bind:value={registro[p.campo]} disabled={guardandoRegistro}>
                  {#each p.opciones as o}<option value={o.value}>{o.label}</option>{/each}
                </select>
              {:else}{p.respuesta}{/if}
            </span>
            <span class="p-cons" role="cell">{p.consecuencia}</span>
          </div>
        {/each}
      </div>
      {#if problemaReg}<div class="aviso-ambar" role="note">{problemaReg}</div>{/if}
      {#if errorRegistro}<div class="sub-field-error" role="alert">{errorRegistro}</div>{/if}
      <div class="aviso-info">
        «¿Qué le encontraste?» no es una opción: se pregunta en las tres disciplinas. Los celulares toman los
        cambios la próxima vez que se sincronizan; las visitas ya guardadas no cambian.
      </div>
      <div class="pie">
        {#if registroSucio}<span class="pendiente"><span class="punto"></span>Cambios sin guardar.</span>{/if}
        <span class="espacio"></span>
        <button class="sub-btn" disabled={!registroSucio || guardandoRegistro}
          on:click={() => ((registro = { ...registroBase }), (errorRegistro = ""))}>Descartar</button>
        <button class="sub-btn-primary" disabled={!registroSucio || !!problemaReg || guardandoRegistro} on:click={guardarRegistro}>
          {guardandoRegistro ? "Guardando…" : "Guardar"}</button>
      </div>
    </div>
  </section>

  <!-- 2 · Conjuntos -->
  {#if conConjuntos}
    <section class="seccion" hidden={seccion !== "conjuntos"} aria-label="Conjuntos">
      <ItemsCatalogoTabla items={conjuntosDisc} conDisciplina={false} conIcono conElementos {equipos} {conEquipos}
        textos={{ singular: "conjunto", plural: "conjuntos", ayuda: "lo que el operario elige en la visita · clic para abrir su página" }}
        on:nueva={() => push(rutaConjunto("nuevo", { disciplina: codigo }))}
        on:editar={(e) => push(rutaConjunto(e.detail.id))}
        on:abrirEquipo={(e) => push(rutaEquipo(e.detail.id))} />
    </section>
  {/if}

  <!-- 3 · Actividades -->
  <section class="seccion" hidden={seccion !== "actividades"} aria-label="Actividades">
    <ActividadesTabla actividades={actividadesDisc} {anioActual} conDisciplina={false}
      on:nueva={() => (modal = { registro: null })}
      on:editar={(e) => (modal = { registro: e.detail })} />
  </section>

  {#if modal}
    {#key modal}
      <CatalogoModal tipo="act" registro={modal.registro} disciplinaInicial={codigo}
        on:close={() => (modal = null)} on:saved={guardado} />
    {/key}
  {/if}
</PaginaConfig>
</EsperaDisciplinas>

<style>
  .preguntas {
    display: flex;
    flex-direction: column;
    border: 1px solid #ebe9e4;
    border-radius: 10px;
    max-width: 1000px;
  }
  .pregunta {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) 130px minmax(0, 1.4fr);
    gap: 12px;
    align-items: center;
    padding: 12px 14px;
    font-size: 14px;
  }
  .pregunta + .pregunta {
    border-top: 1px solid #f1efeb;
  }
  .p-txt {
    font-weight: 600;
  }
  .p-resp {
    justify-self: start;
  }
  .pregunta.cambiada .p-txt {
    font-weight: 700;
  }
  .p-cons {
    color: #52514e;
  }
  @media (max-width: 760px) {
    .pregunta {
      grid-template-columns: 1fr;
      gap: 4px;
    }
  }
</style>

<script>
  /**
   * Página de una disciplina (Configuración › Disciplinas › Eléctrico): qué revisa el operario.
   * Conjuntos (si la disciplina los usa) · Líneas y equipos (si revisa por par motor-bomba) · Actividades. Cómo se registra la disciplina no se
   * cambia desde aquí (decisión del 14/12/2026).
   */
  import { tick } from "svelte";
  import { push, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinas, usaConjuntos, usaEquipos } from "../../../../stores/disciplinas.js";
  import { opcionesEstaciones } from "../../../../utils/opcionesFiltro.js";
  import { rutaConjunto } from "../../../../utils/conjuntoPagina.js";
  import { RUTA_CONFIGURACION, rutaEquipo, conLineas, sinConjuntosActivos, AVISO_SIN_CONJUNTOS } from "../../../../utils/configuracion.js";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";
  import ItemsCatalogoTabla from "./ItemsCatalogoTabla.svelte";
  import LineasEquipos from "./LineasEquipos.svelte";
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
  let estaciones = [];
  /** La estación de «Líneas y equipos». */
  let estacionId = "";
  let anioActual = null;
  /** { registro } | null: alta o edición de una actividad. */
  let modal = null;

  $: porLineas = conConjuntos && conEquipos && conLineas(codigo, conjuntos);

  let seccion = "";
  $: SECCIONES = [
    ...(conConjuntos ? [{ id: "conjuntos", n: 1, label: "Conjuntos", cuenta: conjuntosDisc.filter((c) => c.activa).length }] : []),
    ...(porLineas ? [{ id: "lineas", n: 2, label: "Líneas y equipos", cuenta: equipos.filter((e) => e.activo && (e.disciplinas ?? []).includes(codigo)).length }] : []),
    { id: "actividades", n: 1 + (conConjuntos ? 1 : 0) + (porLineas ? 1 : 0), label: "Actividades", cuenta: actividadesDisc.filter((a) => a.activa).length },
  ];
  $: conjuntosDisc = conjuntos.filter((c) => c.disciplina === codigo);
  $: sinConjuntos = !cargando && sinConjuntosActivos(disciplina, conjuntosDisc.filter((c) => c.activa).length);
  $: actividadesDisc = actividades.filter((a) => a.disciplina === codigo);
  $: subtitulo = disciplina
    ? [
        disciplina.capturaMovil ? "Se registra desde el celular" : "Solo desde la web",
        conConjuntos ? `${conjuntosDisc.filter((c) => c.activa).length} conjuntos` : null,
        sinConjuntos ? AVISO_SIN_CONJUNTOS : null,
        `${actividadesDisc.filter((a) => a.activa).length} actividades`,
      ].filter(Boolean).join(" · ")
    : "";

  async function cargar() {
    errorCarga = "";
    try {
      if (!disciplina) throw new Error("Esta disciplina no existe.");
      [conjuntos, actividades, equipos] = await Promise.all([
        // Con los elementos que vienen de los tipos de equipo: también son los que el operario marca (si no, un
        // conjunto que solo tiene los de su tipo avisaba «Sin elementos»).
        usaConjuntos(codigo) ? substationAdmin.listarConjuntos({ conTipos: true }) : Promise.resolve([]),
        substationAdmin.listarActividades(),
        usaEquipos(codigo) ? substationAdmin.listarEquipos() : Promise.resolve([]),
      ]);
      // El año de la columna «Citas» lo dice el servidor; si no llega, la columna va sin año.
      substationAdmin.aniosCronograma?.().then((r) => (anioActual = r?.anioActual ?? null)).catch(() => {});
      const q = new URLSearchParams($querystring ?? "");
      if (conLineas(codigo, conjuntos)) {
        estaciones = await substationAdmin.listarEstaciones();
        const conEquipo = new Set(equipos.filter((e) => e.activo && (e.disciplinas ?? []).includes(codigo)).map((e) => e.estacionId));
        const activas = opcionesEstaciones(estaciones.filter((s) => s.activa));
        // Sin estación en la dirección: la primera que ya tiene equipos de esta disciplina.
        const pedidaEst = estaciones.find((s) => String(s.id) === q.get("estacion"));
        estacionId = pedidaEst?.id ?? (activas.find((o) => conEquipo.has(o.value)) ?? activas[0])?.value ?? "";
      }
      await tick(); // las secciones dependen de lo recién cargado
      const pedida = q.get("seccion");
      seccion = SECCIONES.some((s) => s.id === pedida) ? pedida : SECCIONES[0].id;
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

<EsperaDisciplinas recargar>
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

  <!-- 1 · Conjuntos -->
  {#if conConjuntos}
    <section class="seccion" hidden={seccion !== "conjuntos"} aria-label="Conjuntos">
      {#if sinConjuntos}<div class="aviso-conjuntos" role="status">{AVISO_SIN_CONJUNTOS}.</div>{/if}
      <ItemsCatalogoTabla items={conjuntosDisc} conDisciplina={false} conIcono conElementos {equipos} {conEquipos}
        textos={{ singular: "conjunto", plural: "conjuntos", ayuda: "lo que el operario elige en la visita · clic para abrir su página" }}
        on:nueva={() => push(rutaConjunto("nuevo", { disciplina: codigo }))}
        on:editar={(e) => push(rutaConjunto(e.detail.id))}
        on:abrirEquipo={(e) => push(rutaEquipo(e.detail.id))} />
    </section>
  {/if}

  <!-- Líneas y equipos, entre Conjuntos y Actividades (reunión del 28/12) -->
  {#if porLineas}
    <section class="sub-card seccion" hidden={seccion !== "lineas"} aria-label="Líneas y equipos">
      <LineasEquipos disciplina={codigo} {estaciones} {conjuntos} bind:estacionId />
    </section>
  {/if}

  <!-- Actividades -->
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
  .aviso-conjuntos {
    margin-bottom: 10px;
    padding: 10px 14px;
    border-radius: 8px;
    background: var(--sub-warn-bg);
    color: var(--sub-warn);
    font-size: 13px;
    font-weight: 600;
  }
</style>

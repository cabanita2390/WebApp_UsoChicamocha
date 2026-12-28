<script>
  import AyudaTermino from "../../../shared/AyudaTermino.svelte";
  import { atraparFoco } from "../../../../lib/atraparFoco.js";
  /**
   * Página de un conjunto (Configuración › Conjuntos y equipos › Motores). Reemplaza al modal: con 55 a 150
   * equipos hacía falta espacio, y una ventana flotante se cerraba con un clic afuera perdiendo lo escrito.
   * Tres secciones en el orden del trabajo, cada una guarda lo suyo:
   *   1. Datos: nombre, disciplina, ícono, ¿varios por estación?, ¿horómetro?
   *   2. Elementos y repuestos: lo que el operario marca en la visita.
   *   3. Equipos: los equipos físicos de cada estación (cada uno se guarda en su fila).
   * Protecciones (estudio de riesgos): «varios por estación» no se desmarca con equipos cargados, se pregunta
   * antes de salir con cambios y se avisa si otra persona guardó el conjunto mientras tanto.
   */
  import { onDestroy, onMount } from "svelte";
  import { push, replace, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { disciplinaFiltro } from "../../../../stores/subestacionesFilters.js";
  import { RUTA_CONFIGURACION, rutaDisciplina, rutaEquipo, rutaTipoEquipo } from "../../../../utils/configuracion.js";
  import { disciplinas, disciplinaLabel, usaConjuntos, usaElementos, usaEquipos, usaRepuestos } from "../../../../stores/disciplinas.js";
  import { ICONOS_CONJUNTO } from "../../../../config/iconosConjunto.js";
  import {
    rutaConjunto, datosDe, partesDe, cuerpoPartes, cambio, estacionesConVarios, esChoqueDeVersion, esHashDeConjunto, rutaDeHash, hashSinParametro, sinElementosConfirmados, AVISO_SIN_ELEMENTOS,
  } from "../../../../utils/conjuntoPagina.js";
  import { elementosPorTipo } from "../../../../utils/tipoEquipo.js";
  import { aQuienSePregunta, equiposPorFuente } from "../../../../utils/equipoPagina.js";
  import ElementosDeTipos from "./ElementosDeTipos.svelte";
  import Loader from "../../../shared/Loader.svelte";
  import SubToast from "../SubToast.svelte";
  import ErrorCarga from "../ErrorCarga.svelte";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import IconoConjunto from "./IconoConjunto.svelte";
  import ElementosDelConjunto from "./ElementosDelConjunto.svelte";
  import EquiposDelConjunto from "./EquiposDelConjunto.svelte";

  /** { id }: el id del conjunto o «nuevo». */
  export let params = {};

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
  $: esNuevo = params?.id === "nuevo";
  $: consulta = new URLSearchParams($querystring ?? "");

  let cargando = true;
  let errorCarga = "";
  let conjunto = null;
  let estaciones = [];
  let catalogoElementos = [];
  let equiposTodos = [];
  /** Todos los conjuntos (de todas las disciplinas): la ficha de un equipo elige dónde más aparece (D10). */
  let todosConjuntos = [];
  /** Tipos de equipo (V74): para elegir el de los equipos que nacen con la primera visita y para nombrar los grupos de abajo. */
  let tipos = [];
  /** Los elementos de este conjunto que vienen de tipos de equipo (solo lectura). */
  let delTipo = [];

  let datos = datosDe(null);
  let datosBase = datosDe(null);
  let partes = [];
  let partesBase = [];
  /** Cambia para volver a montar la lista de partes (después de guardar o descartar). */
  let llavePartes = 0;

  let seccion = "datos";
  let guardandoDatos = false;
  let guardandoPartes = false;
  let errorDatos = "";
  let errorPartes = "";
  /** Otra persona guardó el conjunto mientras se editaba (409 por versión). */
  let choque = false;
  let confirmarEstado = false;
  /** «¿Salir sin guardar?» */
  let preguntaSalir = false;
  /** Recién creado: aviso con el botón para seguir a sus partes (no salta solo de sección). */
  let recienCreado = false;

  // Los suyos y los compartidos con este conjunto (D10): el Motor 1 de «Motores» sale también en «Motor».
  $: equiposConjunto = conjunto ? equiposTodos.filter((e) => (e.conjuntoIds ?? [e.conjuntoId]).includes(conjunto.id)) : [];
  $: conVarios = estacionesConVarios(equiposConjunto);
  // Solo se bloquea lo guardado: si hoy tiene varios y alguna estación tiene más de uno, no se puede desmarcar.
  $: variosBloqueado = !!conjunto?.variosEquipos && conVarios.length > 0;
  $: opcionesDisc = $disciplinas.filter((d) => usaConjuntos(d.codigo) || d.codigo === conjunto?.disciplina);
  $: disciplinaBloqueada = !esNuevo && conjunto?.enUso === true;
  $: conElementos = $disciplinas.length > 0 && usaElementos(datos.disciplina);
  $: conEquipos = $disciplinas.length > 0 && usaEquipos(datos.disciplina);
  $: conRepuestos = conElementos && usaRepuestos(datos.disciplina);
  $: datosSucio = cambio(datos, datosBase);
  $: partesSucio = cambio(partes, partesBase);
  $: hayCambios = datosSucio || partesSucio;
  $: catalogoDisciplina = catalogoElementos.filter((e) => e.disciplina === datos.disciplina);
  /** Listas de repuestos compartidas de la disciplina (V61), para «¿Qué piezas se cambian?». */
  let listas = [];
  let listasDe = "";
  $: if (conRepuestos && conjunto && listasDe !== conjunto.disciplina) cargarListas(conjunto.disciplina);
  async function cargarListas(disciplina) {
    listasDe = disciplina;
    try {
      const r = (await substationAdmin.listarListasRepuestos(disciplina)) ?? [];
      if (listasDe === disciplina) listas = r;
    } catch {
      listas = []; // sin listas se usan las piezas propias, como antes
    }
  }
  $: tiposDeEquipo = tipos.filter((t) => t.activo || String(t.id) === datos.tipoEquipoId);
  // En un par, el motor de la línea nueva toma un tipo con rol Motor y la bomba uno con rol Bomba (el servidor lo exige).
  $: tiposMotor = tiposDeEquipo.filter((t) => t.rol === "MOTOR" || String(t.id) === datos.tipoEquipoId);
  $: tiposBomba = tipos.filter((t) => (t.activo && t.rol === "BOMBA") || String(t.id) === datos.tipoEquipoBombaId);
  $: fuentes = equiposPorFuente(equiposConjunto, delTipo);
  $: gruposDelTipo = elementosPorTipo(delTipo, tipos).map((g) => ({ ...g, equipos: fuentes.porTipo[g.tipoEquipoId] ?? 0 }));
  // Con tipos en el conjunto, cada elemento propio dice a quién se le pregunta (null = a todos, no hace falta decirlo).
  $: alcance = delTipo.length ? (x) => aQuienSePregunta(x, { esPar: !!conjunto?.esPar, delTipo }) : null;
  $: SECCIONES = [
    { id: "datos", n: 1, label: "Datos", sucio: datosSucio, activa: true },
    ...(conElementos ? [{ id: "partes", n: 2, label: "Elementos y repuestos", cuenta: partesBase.length, sucio: partesSucio, activa: !esNuevo }] : []),
    ...(conEquipos ? [{ id: "equipos", n: conElementos ? 3 : 2, label: "Equipos", cuenta: equiposConjunto.filter((e) => e.activo).length, activa: !esNuevo }] : []),
  ];
  $: estacionesConEquipo = new Set(equiposConjunto.filter((e) => e.activo).map((e) => e.estacionId)).size;
  $: subtitulo = conjunto
    ? [
        disciplinaLabel(conjunto.disciplina),
        conEquipos ? (conjunto.variosEquipos ? "varios por estación" : "uno por estación") : null,
        conEquipos && conjunto.llevaHoras ? "con horómetro" : null,
        conElementos ? `${(conjunto.elementos ?? []).length} ${(conjunto.elementos ?? []).length === 1 ? "elemento" : "elementos"}` : null,
        conEquipos ? `${equiposConjunto.filter((e) => e.activo).length} ${equiposConjunto.filter((e) => e.activo).length === 1 ? "equipo" : "equipos"} en ${estacionesConEquipo} ${estacionesConEquipo === 1 ? "estación" : "estaciones"}` : null,
      ].filter(Boolean).join(" · ")
    : "Nuevo: primero sus datos; después sus elementos y sus equipos.";

  function aplicarConjunto(c, { tambienPartes = true } = {}) {
    conjunto = c;
    datos = datosDe(c);
    datosBase = datosDe(c);
    if (tambienPartes) {
      partes = partesDe(c);
      partesBase = partesDe(c);
      llavePartes += 1;
    }
  }

  // Cada carga lleva su número: si se pasa a otro conjunto (o a «nuevo») antes de que responda, la vieja no pisa la nueva.
  let carga = 0;
  async function cargar() {
    const mia = ++carga;
    errorCarga = "";
    // Lo de la página anterior no sigue: al pasar de un conjunto recién creado a «nuevo» (atrás/adelante) quedaba su
    // aviso «creado» sin conjunto y la página se caía.
    recienCreado = false;
    confirmarEstado = false;
    choque = false;
    delTipo = [];
    // Los enlaces de antes abrían un equipo dentro del conjunto: ahora tiene su propia página.
    if (!esNuevo && consulta.get("equipo")) {
      replace(rutaEquipo(consulta.get("equipo")));
      return;
    }
    try {
      const [crudos, elementos, ests, equipos, tps] = await Promise.all([
        esNuevo ? Promise.resolve([]) : substationAdmin.listarConjuntos({ conTipos: true }),
        substationAdmin.listarElementos(),
        substationAdmin.listarEstaciones(),
        esNuevo ? Promise.resolve([]) : substationAdmin.listarEquipos(),
        substationAdmin.listarTiposEquipo().catch(() => []),
      ]);
      if (mia !== carga) return;
      // Los elementos que vienen de tipos se muestran aparte; en el resto de la página solo cuentan los propios.
      const conjuntos = (crudos ?? []).map((c) => ({ ...c, elementos: (c.elementos ?? []).filter((e) => e.tipoEquipoId == null) }));
      delTipo = esNuevo ? [] : ((crudos ?? []).find((x) => String(x.id) === String(params.id))?.elementos ?? []).filter((e) => e.tipoEquipoId != null);
      tipos = tps ?? [];
      catalogoElementos = elementos;
      todosConjuntos = conjuntos;
      estaciones = ests;
      equiposTodos = equipos;
      if (esNuevo) {
        const inicial = consulta.get("disciplina") || $disciplinaFiltro;
        const disciplina = inicial && usaConjuntos(inicial) ? inicial : ($disciplinas.find((d) => usaConjuntos(d.codigo))?.codigo ?? "");
        conjunto = null;
        datos = datosDe(null, disciplina);
        datosBase = datosDe(null, disciplina);
        seccion = "datos";
      } else {
        const c = conjuntos.find((x) => String(x.id) === String(params.id));
        if (!c) throw new Error("Este conjunto no existe o ya no está disponible.");
        aplicarConjunto(c);
        // Siempre abre en «1 · Datos», salvo que se pida otra (el buscador abre «Equipos»).
        const pedida = consulta.get("seccion");
        seccion = ["datos", "partes", "equipos"].includes(pedida) ? pedida : "datos";
        recienCreado = consulta.get("creado") === "1";
        // El aviso se muestra una vez: al recargar la página ya no debe volver (se quita el parámetro sin navegar).
        if (recienCreado) window.history.replaceState(window.history.state, "", hashSinParametro(window.location.hash, "creado"));
      }
      choque = false;
    } catch (e) {
      if (mia === carga) errorCarga = e.message;
    } finally {
      if (mia === carga) cargando = false;
    }
  }

  let iniciado = null;
  $: if (esAdmin && $disciplinas.length && iniciado !== params?.id) {
    iniciado = params?.id;
    cargando = true;
    cargar();
  }

  async function guardarDatos() {
    if (!datos.nombre.trim() || guardandoDatos) return;
    guardandoDatos = true;
    errorDatos = "";
    try {
      const body = {
        nombre: datos.nombre.trim(),
        disciplina: datos.disciplina,
        icono: datos.icono,
        ...(conEquipos ? { variosEquipos: datos.variosEquipos || datos.esPar, llevaHoras: datos.llevaHoras, esPar: datos.esPar } : {}),
        // El tipo de los equipos que nacen con la primera visita (en un par, el del motor y el de la bomba de la línea
        // nueva): solo si cambió (0 = ninguno).
        ...(conEquipos && datos.tipoEquipoId !== datosBase.tipoEquipoId ? { tipoEquipoId: datos.tipoEquipoId === "" ? 0 : Number(datos.tipoEquipoId) } : {}),
        ...(conEquipos && datos.esPar && datos.tipoEquipoBombaId !== datosBase.tipoEquipoBombaId ? { tipoEquipoBombaId: datos.tipoEquipoBombaId === "" ? 0 : Number(datos.tipoEquipoBombaId) } : {}),
      };
      if (esNuevo) {
        const creado = await substationAdmin.crearConjunto(body);
        datosBase = datos; // para que no pregunte al salir
        replace(`${rutaConjunto(creado.id)}?creado=1`);
      } else {
        const r = await substationAdmin.actualizarConjunto(conjunto.id, { ...body, version: conjunto.version });
        aplicarConjunto(r, { tambienPartes: false });
        partesBase = partesDe(r);
        flash("Datos guardados");
      }
    } catch (e) {
      if (esChoqueDeVersion(e)) choque = true;
      else errorDatos = e.message;
    } finally {
      guardandoDatos = false;
    }
  }

  async function guardarPartes() {
    if (guardandoPartes) return;
    guardandoPartes = true;
    errorPartes = "";
    try {
      const r = await substationAdmin.guardarElementosConjunto(conjunto.id, cuerpoPartes(partes, conRepuestos, { esPar: !!conjunto.esPar }), conjunto.version);
      // Los datos que no se guardaron se conservan; la versión y las partes vienen del servidor.
      const enEdicion = datos;
      aplicarConjunto(r);
      datos = enEdicion;
      flash("Elementos guardados: el teléfono los recibe en la próxima sincronización");
    } catch (e) {
      if (esChoqueDeVersion(e)) choque = true;
      else errorPartes = e.message;
    } finally {
      guardandoPartes = false;
    }
  }

  function descartarDatos() {
    datos = { ...datosBase };
    errorDatos = "";
  }
  function descartarPartes() {
    partes = partesDe(conjunto);
    llavePartes += 1;
    errorPartes = "";
  }

  async function cambiarEstado() {
    if (conjunto.activa && !confirmarEstado) {
      confirmarEstado = true;
      return;
    }
    try {
      const r = await substationAdmin.cambiarEstadoConjunto(conjunto.id, !conjunto.activa);
      // Lo que se estaba editando y no se guardó se conserva; el estado y la versión vienen del servidor.
      const [datosEnEdicion, teniaDatos, teniaPartes] = [datos, datosSucio, partesSucio];
      aplicarConjunto(r, { tambienPartes: !teniaPartes });
      if (teniaDatos) datos = datosEnEdicion;
      if (teniaPartes) partesBase = partesDe(r);
      flash(r.activa ? "Conjunto reactivado" : "Conjunto desactivado");
    } catch (e) {
      if (esChoqueDeVersion(e)) choque = true;
      else flash(e.message, { error: true });
    } finally {
      confirmarEstado = false;
    }
  }

  function volver() {
    if (hayCambios) {
      preguntaSalir = true;
      return;
    }
    salir();
  }
  function salir() {
    preguntaSalir = false;
    saliendo = true;
    // Vuelve a los conjuntos de su disciplina (los conjuntos viven dentro de cada disciplina).
    const disciplina = conjunto?.disciplina ?? datos.disciplina;
    push(disciplina ? rutaDisciplina(disciplina, { seccion: "conjuntos" }) : RUTA_CONFIGURACION);
  }

  // Salir por el Sidebar, el botón Atrás del navegador o un enlace: con cambios sin guardar se devuelve el hash
  // anterior (sin agregar entrada al historial) y se pregunta con el mismo aviso del botón Volver.
  // `popstate` llega antes que el `hashchange` del router, así que el conjunto sigue montado con sus cambios.
  let ultimoHash = "";
  let destinoPendiente = null;
  let saliendo = false;
  function alCambiarHash() {
    if (esHashDeConjunto(window.location.hash)) ultimoHash = window.location.hash;
  }
  function alNavegar() {
    const hash = window.location.hash;
    if (saliendo || !hayCambios || esHashDeConjunto(hash)) {
      alCambiarHash();
      return;
    }
    if (ultimoHash) window.history.replaceState(window.history.state, "", ultimoHash);
    destinoPendiente = hash;
    preguntaSalir = true;
  }
  function confirmarSalida() {
    datos = datosBase;
    partes = partesBase;
    const destino = destinoPendiente;
    destinoPendiente = null;
    if (!destino) return salir();
    preguntaSalir = false;
    saliendo = true;
    push(rutaDeHash(destino));
  }
  function quedarme() {
    preguntaSalir = false;
    destinoPendiente = null;
  }

  // Cerrar la pestaña o recargar con cambios: el navegador pregunta.
  function antesDeCerrar(e) {
    if (!hayCambios) return;
    e.preventDefault();
    e.returnValue = "";
  }
  onMount(() => {
    alCambiarHash();
    window.addEventListener("beforeunload", antesDeCerrar);
    window.addEventListener("popstate", alNavegar);
    window.addEventListener("hashchange", alCambiarHash);
  });
  onDestroy(() => {
    window.removeEventListener("beforeunload", antesDeCerrar);
    window.removeEventListener("popstate", alNavegar);
    window.removeEventListener("hashchange", alCambiarHash);
  });

  function enfocar(node) {
    if (esNuevo) node.focus();
  }
</script>

<EsperaDisciplinas recargar>
<div class="sub-mod">
  {#if !esAdmin}
    <div class="sub-card denegado">
      <strong>Configuración disponible solo para ADMIN</strong>
      <button class="sub-btn" on:click={() => push("/subestaciones")}>Volver a Seguimiento</button>
    </div>
  {:else}
    <nav class="ruta" aria-label="Ruta">
      <button type="button" class="sub-btn" on:click={volver}>← Conjuntos de {disciplinaLabel(conjunto?.disciplina ?? datos.disciplina)}</button>
      <span class="migas">Configuración › Disciplinas › {disciplinaLabel(conjunto?.disciplina ?? datos.disciplina)} › <strong>{esNuevo ? "Nuevo conjunto" : (conjunto?.nombre ?? "…")}</strong></span>
    </nav>

    {#if cargando}
      <div class="cargando"><Loader /></div>
    {:else if errorCarga}
      <ErrorCarga que="el conjunto" mensaje={errorCarga} on:reintentar={() => { cargando = true; cargar(); }} />
    {:else}
      <div class="sub-card encabezado">
        <span class="icono-grande">
          <IconoConjunto codigo={conjunto?.icono ?? datos.icono} size={24} color="#ffffff" />
        </span>
        <span class="enc-texto">
          <h1 class="enc-titulo">{esNuevo ? (datos.nombre.trim() || "Nuevo conjunto") : conjunto.nombre}</h1>
          <span class="enc-sub">{subtitulo}</span>
        </span>
        {#if conjunto}
          {#if conjunto.activa}<span class="sub-badge ok">✓ Activo</span>{:else}<span class="sub-badge neu">○ Inactivo</span>{/if}
        {/if}
      </div>

      <div class="sub-seg secciones" role="tablist" aria-label="Secciones del conjunto">
        {#each SECCIONES as s (s.id)}
          <button role="tab" aria-selected={seccion === s.id} class:on={seccion === s.id} disabled={!s.activa}
            title={s.activa ? "" : "Primero crea el conjunto con sus datos"} on:click={() => (seccion = s.id)}>
            <span class="num">{s.n}</span>{s.label}{#if s.cuenta != null}<span class="cuenta">· {s.cuenta}</span>{/if}
            {#if s.sucio}<span class="punto" title="Cambios sin guardar"><span class="sr">(sin guardar)</span></span>{/if}
          </button>
        {/each}
      </div>

      {#if recienCreado && conjunto}
        <div class="sub-card creado" role="status">
          <span><strong>✓ Conjunto «{conjunto.nombre}» creado.</strong>
            {#if conElementos}Sigue con sus elementos: lo que el operario marca dentro de él en la visita.{:else}Ya lo ve el operario en el teléfono.{/if}</span>
          {#if conElementos}
            <button class="sub-btn-primary" on:click={() => { seccion = "partes"; recienCreado = false; }}>Seguir con 2 · Elementos y repuestos →</button>
          {/if}
          <button class="sub-btn" on:click={() => (recienCreado = false)}>Cerrar aviso</button>
        </div>
      {/if}

      {#if choque}
        <div class="sub-card choque" role="alert">
          <span><strong>Otra persona guardó cambios en este conjunto mientras lo editabas.</strong> Si guardas ahora se perderían los suyos. Recarga para ver la versión nueva y vuelve a aplicar tus cambios.</span>
          <button class="sub-btn" on:click={() => { cargando = true; cargar(); }}>Recargar</button>
        </div>
      {/if}

      <!-- 1 · Datos -->
      <section class="sub-card seccion" hidden={seccion !== "datos"} aria-label="Datos del conjunto">
        <div class="cuerpo">
          <span class="sec-titulo">Datos del conjunto<AyudaTermino termino="conjunto" /></span>
          {#if esNuevo}
            <span class="sec-ayuda">Un conjunto es un grupo de elementos de la estación que el operario marca en la visita (ej. Motores, Transformador). Primero sus datos; al crearlo se habilitan sus elementos y sus equipos.</span>
          {/if}
          <div class="dos">
            <label class="sub-field">Nombre
              <input class="sub-input" bind:value={datos.nombre} maxlength="200" use:enfocar />
            </label>
            <label class="sub-field">Disciplina<AyudaTermino termino="disciplina" />
              <select class="sub-select" bind:value={datos.disciplina} disabled={disciplinaBloqueada}>
                {#each opcionesDisc as d (d.codigo)}<option value={d.codigo}>{d.nombre}</option>{/each}
              </select>
              <span class="sub-field-hint">{disciplinaBloqueada ? "No se puede cambiar: ya está marcado en visitas registradas." : "El operario lo verá al registrar una visita de esta disciplina, en «¿Qué se intervino?»."}</span>
            </label>
          </div>
          <div class="sub-field">
            <span id="icono-label">Ícono en el móvil</span>
            <div class="iconos" role="radiogroup" aria-labelledby="icono-label">
              {#each ICONOS_CONJUNTO as ic (ic.value)}
                <button type="button" role="radio" aria-checked={(datos.icono ?? "ENERGIA") === ic.value} class="icono-op"
                  class:on={(datos.icono ?? "ENERGIA") === ic.value}
                  on:click={() => (datos.icono = ic.value === "ENERGIA" ? null : ic.value)}>
                  <span class="icono-caja"><IconoConjunto codigo={ic.value} size={22} color={(datos.icono ?? "ENERGIA") === ic.value ? "#ffffff" : "#7a5a12"} /></span>
                  <span class="icono-nombre">{ic.label}</span>
                </button>
              {/each}
            </div>
            <span class="sub-field-hint">Así aparece el mosaico de este conjunto en el teléfono.</span>
          </div>

          {#if conEquipos}
            <div class="equipos-cfg">
              <label class="check"><input type="checkbox" bind:checked={datos.esPar} />Es un par motor-bomba</label>
              <span class="sub-field-hint sangria">{datos.esPar
                ? "En la visita el operario elige la línea (Motor 1 + Bomba 1) y cada elemento dice si es del motor o de la bomba: lo de cada uno queda en su hoja de vida."
                : "Márcalo si en la visita se revisan juntos el motor y la bomba de una línea de bombeo."}</span>
              <span class="sec-sub">¿Cuántos hay en cada estación?</span>
              <label class="check" class:bloqueado={variosBloqueado || datos.esPar}>
                <input type="checkbox" checked={datos.variosEquipos || datos.esPar} on:change={(e) => (datos.variosEquipos = e.currentTarget.checked)}
                  disabled={variosBloqueado || datos.esPar} />
                Hay varios por estación (ej. Motor 1, Motor 2…)
                {#if variosBloqueado}<span class="candado"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 0 1 8 0v4"></path></svg>Bloqueado</span>{/if}
              </label>
              {#if variosBloqueado}
                <div class="aviso azul">
                  <strong>No se puede desmarcar:</strong> {conVarios.length === 1 ? "1 estación tiene" : `${conVarios.length} estaciones tienen`} más de un equipo
                  ({conVarios[0].estacion} tiene {conVarios[0].cantidad}). Si se desmarcara, el teléfono dejaría de preguntar «¿Cuál?» y todas las visitas
                  irían al primer equipo de cada estación. Si de verdad hay uno solo por estación, primero da de baja los que sobran en <strong>Equipos</strong>.
                </div>
              {:else}
                <span class="sub-field-hint sangria">{datos.esPar
                  ? "Un par siempre tiene varios: un motor y una bomba por línea. Se cargan en la sección «Equipos» de esta página."
                  : datos.variosEquipos
                  ? "Se cargan en la sección «Equipos» de esta página. En la visita el operario elige en cuál trabajó («¿Cuál?»)."
                  : "Hay uno por estación: no hay que cargarlo, se crea solo la primera vez que un operario marca este conjunto allí."}</span>
              {/if}
              {#if !datos.esPar}
                <label class="sub-field">Tipo de los equipos que nacen con la primera visita
                  <select class="sub-select" bind:value={datos.tipoEquipoId}>
                    <option value="">— Ninguno</option>
                    {#each tiposDeEquipo as t (t.id)}<option value={String(t.id)}>{t.nombre}{t.activo ? "" : " (quitado)"}</option>{/each}
                  </select>
                  <span class="sub-field-hint">Si todavía no hay equipo cargado, el que crea la primera visita toma este tipo y trae sus componentes.</span>
                </label>
              {:else}
                <label class="sub-field">Tipo del motor de una línea nueva
                  <select class="sub-select" bind:value={datos.tipoEquipoId} aria-label="Tipo del motor de una línea nueva">
                    <option value="">— Ninguno</option>
                    {#each tiposMotor as t (t.id)}<option value={String(t.id)}>{t.nombre}{t.activo ? "" : " (quitado)"}</option>{/each}
                  </select>
                </label>
                <label class="sub-field">Tipo de la bomba de una línea nueva
                  <select class="sub-select" bind:value={datos.tipoEquipoBombaId} aria-label="Tipo de la bomba de una línea nueva">
                    <option value="">— Ninguno</option>
                    {#each tiposBomba as t (t.id)}<option value={String(t.id)}>{t.nombre}{t.activo ? "" : " (quitado)"}</option>{/each}
                  </select>
                  <span class="sub-field-hint">Cuando la primera visita crea el motor y la bomba de una línea, cada uno toma su tipo y trae sus componentes. Solo se ofrecen los tipos con rol Motor o Bomba.</span>
                </label>
              {/if}
              <label class="check"><input type="checkbox" bind:checked={datos.llevaHoras} />Tienen horómetro (registran horas de funcionamiento)</label>
              <span class="sub-field-hint sangria">{datos.llevaHoras ? "En cada visita el operario anota las horas que marca el horómetro (es opcional)." : "No se preguntan horas en la visita."}</span>
            </div>
          {/if}
          {#if errorDatos}<div class="sub-field-error" role="alert">{errorDatos}</div>{/if}
        </div>
        <div class="pie">
          {#if datosSucio}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en Datos. Las otras secciones no se tocan.</span>{/if}
          <span class="espacio"></span>
          {#if !esNuevo}<button class="sub-btn" disabled={!datosSucio || guardandoDatos} on:click={descartarDatos}>Descartar</button>{/if}
          <button class="sub-btn-primary" disabled={!datos.nombre.trim() || (!esNuevo && !datosSucio) || guardandoDatos} on:click={guardarDatos}>
            {guardandoDatos ? "Guardando…" : esNuevo ? "Crear conjunto" : "Guardar datos"}</button>
        </div>
      </section>

      <!-- 2 · Elementos y repuestos -->
      {#if conElementos && !esNuevo}
        <section class="sub-card seccion" hidden={seccion !== "partes"} aria-label="Elementos y repuestos">
          <div class="cuerpo">
            <span class="sec-titulo">Elementos y repuestos</span>
            {#if delTipo.length}
              <div class="aviso azul sin-sangria" role="note">
                <strong>{fuentes.sinTipo
                  ? `${fuentes.conTipo} ${fuentes.conTipo === 1 ? "equipo" : "equipos"} de «${conjunto.nombre}» con tipo y ${fuentes.sinTipo} sin tipo.`
                  : fuentes.conTipo ? `Todos los equipos de «${conjunto.nombre}» tienen tipo (${fuentes.conTipo}).` : `«${conjunto.nombre}» todavía no tiene equipos cargados.`}</strong>
                A un equipo con tipo se le pregunta lo de su tipo. De esta primera lista solo le llega lo que dice «También a equipos con tipo»;
                el resto es para equipos sin tipo. Para agregarle algo a una clase de máquina, edita su tipo.
              </div>
            {:else}
              <span class="sec-ayuda">Lo que tiene <strong>cada</strong> equipo de «{conjunto.nombre}», igual en todas las estaciones. Agrega cada elemento con su nombre; repuestos y «Pedir cómo está» son opcionales.</span>
            {/if}
            {#if !esNuevo && sinElementosConfirmados({ activa: conjunto.activa, elementos: [...partesBase, ...delTipo] })}
              <div class="sub-badge warn" role="status">{AVISO_SIN_ELEMENTOS}</div>
            {/if}
            {#key llavePartes}
              <ElementosDelConjunto bind:lista={partes} catalogo={catalogoDisciplina} {conRepuestos} conjunto={conjunto.nombre}
                esPar={!!conjunto.esPar} {listas} {alcance} todos={todosConjuntos} conjuntoId={conjunto.id}
                on:unido={(e) => (partesBase = partesBase.map((p) => ({ ...p, repuestos: (p.repuestos ?? []).filter((r) => r.id !== e.detail.repuestoId) })))} />
            {/key}
            {#if errorPartes}<div class="sub-field-error" role="alert">{errorPartes}</div>{/if}
            {#if gruposDelTipo.length}
              <ElementosDeTipos grupos={gruposDelTipo} {conRepuestos} esPar={!!conjunto.esPar} on:abrir={(e) => push(rutaTipoEquipo(e.detail))} />
            {/if}
          </div>
          <div class="pie">
            {#if partesSucio}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en los elementos.</span>{/if}
            <span class="espacio"></span>
            <button class="sub-btn" disabled={!partesSucio || guardandoPartes} on:click={descartarPartes}>Descartar</button>
            <button class="sub-btn-primary" disabled={!partesSucio || guardandoPartes} on:click={guardarPartes}>{guardandoPartes ? "Guardando…" : "Guardar elementos"}</button>
          </div>
        </section>
      {/if}

      <!-- 3 · Equipos -->
      {#if conEquipos && !esNuevo}
        <section hidden={seccion !== "equipos"} aria-label="Equipos">
          <EquiposDelConjunto {conjunto} equipos={equiposConjunto} {estaciones} conjuntos={todosConjuntos}
            on:irADatos={() => (seccion = "datos")} />
        </section>
      {/if}

      {#if conjunto}
        <div class="sub-card estado">
          <span>{conjunto.activa
            ? (confirmarEstado ? "¿Confirmar? El teléfono deja de ofrecerlo. Las visitas que ya lo marcaron lo conservan." : "Desactivar quita el conjunto de la lista del móvil. Las visitas que ya lo marcaron lo conservan.")
            : "Inactivo: el móvil no lo ofrece. Las visitas que ya lo marcaron lo conservan."}</span>
          <button class={conjunto.activa && confirmarEstado ? "sub-btn-danger" : "sub-btn-danger-outline"} on:click={cambiarEstado}>
            {conjunto.activa ? (confirmarEstado ? "Confirmar" : "Desactivar conjunto") : "Reactivar conjunto"}</button>
        </div>
      {/if}
    {/if}

    {#if preguntaSalir}
      <div class="sub-overlay">
        <div class="sub-modal salir" role="alertdialog" aria-modal="true" aria-label="¿Salir sin guardar?" use:atraparFoco>
          <div class="sub-modal-body">
            <strong class="salir-t">¿Salir sin guardar?</strong>
            <span>Tienes cambios sin guardar en {[datosSucio && "Datos", partesSucio && "Elementos y repuestos"].filter(Boolean).join(", ")}. Si sales ahora, se pierden.</span>
            <div class="salir-acciones">
              <button class="sub-btn-danger-outline" on:click={confirmarSalida}>Salir sin guardar</button>
              <button class="sub-btn-primary" on:click={quedarme}>Quedarme</button>
            </div>
          </div>
        </div>
      </div>
    {/if}
  {/if}
  <SubToast />
</div>
</EsperaDisciplinas>

<style>
  .ruta {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 14px;
  }
  .migas {
    font-size: 14px;
    color: #6b6a66;
  }
  .migas strong {
    color: #0b0b0b;
  }
  .cargando {
    display: flex;
    justify-content: center;
    padding: 48px;
  }
  .encabezado {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    padding: 18px 20px;
    margin-bottom: 14px;
  }
  .icono-grande {
    width: 46px;
    height: 46px;
    border-radius: 13px;
    background: #5b3fa0;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .enc-texto {
    flex: 1 1 320px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .enc-titulo {
    margin: 0;
    font-size: 24px;
    font-weight: 800;
  }
  .enc-sub {
    font-size: 14px;
    color: #3f3e3b;
  }
  .secciones {
    margin-bottom: 14px;
  }
  .secciones button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .secciones button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .num {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #d8d6d1;
    font-size: 11.5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .secciones .on .num {
    background: #1f5fae;
    color: #fff;
  }
  .cuenta {
    color: #6b6a66;
    font-weight: 600;
  }
  .punto {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #e2b33a;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .creado {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 16px;
    margin-bottom: 14px;
    background: #eef6ee;
    border: 1px solid #cfe3cf;
    color: #1e5a1e;
    font-size: 13.5px;
  }
  .creado span {
    flex: 1 1 300px;
  }
  .choque {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 16px;
    margin-bottom: 14px;
    background: #fdf8ec;
    border: 1px solid #f0e0bd;
    color: #7a5000;
    font-size: 13.5px;
  }
  .choque span {
    flex: 1 1 300px;
  }
  .seccion {
    margin-bottom: 14px;
  }
  .seccion[hidden],
  section[hidden] {
    display: none;
  }
  .cuerpo {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 18px 20px;
  }
  .sec-titulo {
    font-size: 16px;
    font-weight: 800;
  }
  .sec-ayuda {
    font-size: 13.5px;
    color: #3f3e3b;
    margin-top: -8px;
  }
  .sec-sub {
    font-size: 15px;
    font-weight: 800;
  }
  .dos {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
    max-width: 900px;
  }
  .equipos-cfg {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: 14px;
    border-top: 1px solid #f1efeb;
    max-width: 900px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 14px;
  }
  .check.bloqueado {
    color: #6b6a66;
  }
  .candado {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    background: #f1efeb;
    font-size: 12px;
    font-weight: 700;
    color: #3f3e3b;
  }
  .sangria {
    margin-left: 28px;
  }
  .aviso.azul.sin-sangria {
    margin-left: 0;
  }
  .aviso.azul {
    margin-left: 28px;
    padding: 10px 12px;
    border-radius: 10px;
    background: #f3f7fd;
    border: 1px solid #d6e4f6;
    color: #174a88;
    font-size: 13.5px;
  }
  .pie {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 14px 20px;
    border-top: 1px solid #ebe9e4;
  }
  .pendiente {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 13.5px;
    color: #7a5000;
  }
  .espacio {
    flex: 1 1 auto;
  }
  .estado {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 18px;
    border: 1px solid rgba(208, 59, 59, 0.2);
    font-size: 13.5px;
    color: #3f3e3b;
    margin-top: 14px;
  }
  .salir {
    max-width: 460px;
  }
  .salir .sub-modal-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 20px 22px;
    font-size: 14px;
  }
  .salir-t {
    font-size: 17px;
  }
  .salir-acciones {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
  }
  .denegado {
    padding: 48px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
  }
  .iconos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 8px;
    max-width: 900px;
  }
  .icono-op {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 10px 4px;
    border: 1.5px solid #e6e1ee;
    border-radius: 12px;
    background: #fff;
    font: inherit;
    cursor: pointer;
  }
  .icono-op:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .icono-op.on {
    border-color: #5b3fa0;
    background: #f7f3fc;
  }
  .icono-caja {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: #fdf3d8;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .icono-op.on .icono-caja {
    background: #5b3fa0;
  }
  .icono-nombre {
    font-size: 11.5px;
    color: #3f3e3b;
    text-align: center;
  }
</style>

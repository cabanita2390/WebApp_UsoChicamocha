<script>
  import AyudaTermino from "../../../shared/AyudaTermino.svelte";
  /**
   * Página de un equipo (Configuración › Electromecánico · Surba › Bomba 1). Es el único lugar donde se edita un
   * equipo: la estación y el conjunto lo muestran y traen aquí. Tres secciones, cada una se guarda por su lado:
   *   1 Ficha (F18): los datos de la placa, la línea, el lugar en el par y el manual.
   *   2 Piezas y mantenimiento: «¿De qué tipo es?»; sus componentes y su preventivo salen del tipo, más las piezas solo de
   *     este equipo (V78), que se guardan una por una.
   *   3 Dónde aparece: en qué conjunto lo revisan en cada disciplina (D10), y darlo de baja.
   * «nuevo» crea uno con la estación, el conjunto, la línea y el nombre que vengan en la dirección.
   */
  import { push, replace, querystring } from "svelte-spa-router";
  import { auth } from "../../../../stores/auth.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { flash } from "../../../../stores/subestacionesToast.js";
  import { configuracionTab } from "../../../../stores/subestacionesFilters.js";
  import { disciplinas, disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { RUTA_CONFIGURACION, rutaEquiposDe, conLineas, rutaEquipo, rutaTipoEquipo } from "../../../../utils/configuracion.js";
  import { anioInvalido, cambio, sigueElPatron } from "../../../../utils/conjuntoPagina.js";
  import {
    lugaresPara, fichaDe, tipoDe, dondeDe, conjuntosElegidos, cuerpoEquipo, ubicacion, proponerLinea,
    quitadosDe, conQuitado, piezasDelEquipo, tiposParaLugar, tipoNoCuadra, loQueDejaDePreguntarse,
  } from "../../../../utils/equipoPagina.js";
  import { hayPar } from "../../../../utils/tipoEquipo.js";
  import EsperaDisciplinas from "../EsperaDisciplinas.svelte";
  import PaginaConfig from "./PaginaConfig.svelte";
  import PiezaPropiaEditor from "./PiezaPropiaEditor.svelte";
  import HojaVidaEquipoModal from "../hojaVida/HojaVidaEquipoModal.svelte";

  /** { id }: el id del equipo o «nuevo». */
  export let params = {};

  $: esAdmin = $auth?.currentUser?.role === "ADMIN";
  $: esNuevo = params?.id === "nuevo";

  let cargando = true;
  let errorCarga = "";
  let equipo = null;
  let estaciones = [];
  let conjuntos = [];
  let tipos = [];
  /** Líneas de bombeo por estación, según se necesiten. */
  let lineasPorEstacion = {};

  let ficha = fichaDe(null);
  let fichaBase = fichaDe(null);
  let tipo = "";
  let tipoBase = "";
  /** V74: los componentes del tipo que este equipo no tiene (ids). */
  let quitados = [];
  let quitadosBase = [];
  /** V78: las piezas que solo tiene este equipo. */
  let propias = [];
  /** El editor abierto: null, "nueva" o el id de la pieza. */
  let editando = null;
  let piezaSucia = false;
  let porQuitar = null;
  let donde = {};
  let dondeBase = {};

  let seccion = "ficha";
  let guardando = "";
  let errores = { ficha: "", tipo: "", donde: "" };
  let confirmarBaja = false;
  let verHojaVida = false;
  let preguntaSalir = false;
  let destinoSalida = null;

  // Las disciplinas con hoja de vida por equipo: en cada una el equipo puede aparecer en un conjunto.
  $: conEquipos = $disciplinas.filter((d) => d.usaEquipos);
  $: codigosEquipos = conEquipos.map((d) => d.codigo);
  $: conjuntosDe = (codigo) =>
    conjuntos.filter((c) => c.disciplina === codigo && (c.activa || String(c.id) === donde[codigo]));
  $: conjuntosParaCrear = conjuntos.filter((c) => c.activa && codigosEquipos.includes(c.disciplina));
  // En un conjunto por par solo van motor y bomba: ahí no se ofrece «Válvula».
  $: enPar = hayPar(conjuntos, [...conjuntosElegidos(donde), ...(esNuevo && ficha.conjuntoId ? [Number(ficha.conjuntoId)] : [])]);
  $: lugares = lugaresPara(enPar, fichaBase?.rolPar ?? "");
  $: lineas = (lineasPorEstacion[ficha.estacionId] ?? []).filter((l) => l.activo || String(l.id) === ficha.subsistemaId);
  $: tipoElegido = tipos.find((t) => String(t.id) === tipo) ?? null;
  // Solo los tipos de su lugar en la línea (motor, bomba, válvula) o sin rol; el que ya tiene, siempre.
  $: tiposVisibles = tiposParaLugar(tipos, fichaBase?.rolPar, tipoBase);
  $: noCuadra = tipoNoCuadra(tipoElegido, fichaBase?.rolPar);
  $: tipoAnterior = tipos.find((t) => String(t.id) === tipoBase) ?? null;
  $: dejaDePreguntarse = tipo !== tipoBase ? loQueDejaDePreguntarse(tipoAnterior, tipoElegido, $disciplinas,
    conjuntos.filter((c) => Object.values(dondeBase).includes(String(c.id))), fichaBase?.rolPar) : [];
  $: estacion = estaciones.find((s) => String(s.id) === String(ficha.estacionId));
  $: compartido = (equipo?.disciplinas ?? []).length > 1;

  // Al crear: los equipos de la estación, para avisar si el nombre no sigue el de los demás del conjunto (el
  // móvil pregunta «¿Cuál motor eléctrico?» por ese nombre) y para que el nuevo vaya al final.
  let equiposEstacion = [];
  let estacionCargada = "";
  $: if (esNuevo && ficha.estacionId && ficha.estacionId !== estacionCargada) cargarEquiposEstacion(ficha.estacionId);
  async function cargarEquiposEstacion(id) {
    estacionCargada = id;
    try {
      const lista = (await substationAdmin.listarEquipos(Number(id))) ?? [];
      if (estacionCargada === id) equiposEstacion = lista;
    } catch {
      equiposEstacion = [];
    }
  }
  $: hermanos = equiposEstacion.filter((e) => e.activo && (e.conjuntoIds ?? [e.conjuntoId]).includes(Number(ficha.conjuntoId)));
  $: patronOk = !esNuevo || !ficha.nombre.trim() || sigueElPatron(ficha.nombre, hermanos);

  $: fichaSucia = cambio(ficha, fichaBase);
  $: tipoSucio = tipo !== tipoBase || cambio(quitados, quitadosBase);
  /** Sus conjuntos guardados y todas sus piezas en un solo listado: las del tipo y las del conjunto que también le tocan. */
  $: susConjuntos = conjuntos.filter((c) => Object.values(dondeBase).includes(String(c.id)));
  $: piezas = piezasDelEquipo(tipoElegido, conEquipos, susConjuntos, fichaBase?.rolPar || null, propias);
  $: disciplinasDelEquipo = conEquipos.filter((d) => susConjuntos.some((c) => c.disciplina === d.codigo));
  $: if (editando == null) piezaSucia = false;
  $: dondeSucio = cambio(donde, dondeBase);
  $: hayCambios = fichaSucia || tipoSucio || dondeSucio || piezaSucia;
  $: fichaInvalida = !ficha.nombre.trim() || !ficha.estacionId || anioInvalido(ficha.anioAdquisicion)
    || (esNuevo && !ficha.conjuntoId);

  $: SECCIONES = [
    { id: "ficha", n: 1, label: "Ficha (F18)", sucio: fichaSucia },
    { id: "tipo", n: 2, label: "Piezas y mantenimiento", sucio: tipoSucio || piezaSucia, activa: !esNuevo },
    { id: "donde", n: 3, label: "Dónde aparece", sucio: dondeSucio, activa: !esNuevo,
      cuenta: equipo ? conjuntosElegidos(dondeBase).length : null },
  ];
  $: titulo = esNuevo ? (ficha.nombre.trim() || "Nuevo equipo") : (equipo?.nombre ?? "…");
  $: subtitulo = esNuevo ? "Primero su ficha y dónde se revisa; después su tipo." : ubicacion(equipo);

  async function cargarLineas(estacionId) {
    if (!estacionId || lineasPorEstacion[estacionId]) return;
    try {
      lineasPorEstacion = { ...lineasPorEstacion, [estacionId]: (await substationAdmin.listarSubsistemas(estacionId)) ?? [] };
    } catch (e) {
      lineasPorEstacion = { ...lineasPorEstacion, [estacionId]: [] };
      flash(e.message, { error: true });
    }
  }
  $: if (ficha.estacionId) cargarLineas(ficha.estacionId);
  // Sin línea no hay lugar en el par.
  $: if (!ficha.subsistemaId && ficha.rolPar) ficha.rolPar = "";

  function aplicar(e) {
    equipo = e;
    ficha = fichaDe(e);
    fichaBase = fichaDe(e);
    tipo = tipoDe(e);
    tipoBase = tipoDe(e);
    quitados = quitadosDe(e);
    quitadosBase = quitadosDe(e);
    donde = dondeDe(e, conjuntos, codigosEquipos);
    dondeBase = dondeDe(e, conjuntos, codigosEquipos);
  }

  // Cada carga lleva su número: si se pasa a otro equipo (o a «nuevo») antes de que responda, la vieja no pisa la nueva.
  let carga = 0;
  async function cargar() {
    const mia = ++carga;
    errorCarga = "";
    try {
      const [ests, conjs, tps, eqs, pzs] = await Promise.all([
        substationAdmin.listarEstaciones(),
        substationAdmin.listarConjuntos(),
        substationAdmin.listarTiposEquipo().catch(() => []),
        esNuevo ? Promise.resolve([]) : substationAdmin.listarEquipos(),
        esNuevo ? Promise.resolve([]) : substationAdmin.listarPiezasEquipo(params.id),
      ]);
      if (mia !== carga) return;
      estaciones = ests;
      conjuntos = conjs;
      tipos = tps ?? [];
      propias = pzs ?? [];
      editando = porQuitar = null;
      const q = new URLSearchParams($querystring ?? "");
      if (esNuevo) {
        // Todo de cero: al venir de otro equipo sin salir de la página (atrás/adelante) quedaban su tipo y sus
        // conjuntos, y el lugar en la línea se calculaba con los de él.
        aplicar(null);
        ficha = fichaDe(null, {
          estacionId: q.get("estacion") ?? "",
          conjuntoId: q.get("conjunto") ?? "",
          subsistemaId: q.get("linea") ?? "",
          nombre: q.get("nombre") ?? "",
        });
        fichaBase = { ...ficha };
        seccion = "ficha";
      } else {
        const e = eqs.find((x) => String(x.id) === String(params.id));
        if (!e) throw new Error("Este equipo no existe o ya no está disponible.");
        aplicar(e);
        const pedida = q.get("seccion");
        seccion = ["ficha", "tipo", "donde"].includes(pedida) ? pedida : "ficha";
      }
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

  /** Guarda una sección: manda lo que se editó en ella y lo guardado de las otras. */
  async function guardar(que) {
    if (guardando) return;
    guardando = que;
    errores = { ...errores, [que]: "" };
    try {
      if (esNuevo) {
        const conjunto = conjuntos.find((c) => String(c.id) === ficha.conjuntoId);
        const creado = await substationAdmin.crearEquipo({
          ...cuerpoEquipo({ ficha, tipo: "", donde: { [conjunto.disciplina]: ficha.conjuntoId }, conjuntos, origenId: Number(ficha.conjuntoId) }),
          // Al final de su estación (si no, saldría de primero).
          orden: Math.max(0, ...equiposEstacion.map((e) => e.orden ?? 0)) + 1,
        });
        fichaBase = ficha; // para que no pregunte al salir
        flash(`${creado.nombre} creado en ${creado.estacionNombre}`);
        replace(rutaEquipo(creado.id, { seccion: "tipo" }));
        return;
      }
      const cuerpo = cuerpoEquipo({
        ficha: que === "ficha" ? ficha : fichaBase,
        tipo: que === "tipo" ? tipo : tipoBase,
        quitados: que === "tipo" ? quitados : quitadosBase,
        donde: que === "donde" ? donde : dondeBase,
        conjuntos,
        origenId: equipo.conjuntoId,
        disciplinasPrevias: equipo.disciplinas ?? [],
      });
      const r = await substationAdmin.actualizarEquipo(equipo.id, cuerpo);
      // Lo que se editaba en las otras secciones y no se guardó se conserva.
      const [f, t, q, d] = [ficha, tipo, quitados, donde];
      aplicar(r);
      if (que !== "ficha") ficha = f;
      if (que !== "tipo") [tipo, quitados] = [t, q];
      if (que !== "donde") donde = d;
      flash(`${r.nombre} guardado`);
    } catch (e) {
      errores = { ...errores, [que]: e.message };
    } finally {
      guardando = "";
    }
  }

  async function cambiarEstado() {
    if (equipo.activo && !confirmarBaja) {
      confirmarBaja = true;
      return;
    }
    try {
      const r = await substationAdmin.cambiarEstadoEquipo(equipo.id, !equipo.activo);
      equipo = { ...equipo, ...(r ?? {}), activo: r?.activo ?? !equipo.activo };
      flash(equipo.activo ? `${equipo.nombre} reactivado` : `${equipo.nombre} dado de baja`);
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      confirmarBaja = false;
    }
  }

  function piezaGuardada(p) {
    propias = propias.some((x) => x.id === p.id) ? propias.map((x) => (x.id === p.id ? p : x)) : [...propias, p];
    editando = null;
  }

  async function quitarPieza(p) {
    try {
      await substationAdmin.quitarPiezaEquipo(equipo.id, p.id);
      propias = propias.filter((x) => x.id !== p.id);
      if (editando === p.id) editando = null;
      flash(`«${p.descripcion}» quitada de ${equipo.nombre}`);
    } catch (e) {
      flash(e.message, { error: true });
    } finally {
      porQuitar = null;
    }
  }

  let creandoLinea = false;
  async function nuevaLinea() {
    creandoLinea = true;
    try {
      const nombre = proponerLinea(lineasPorEstacion[ficha.estacionId] ?? []);
      const l = await substationAdmin.crearSubsistema({ estacionId: Number(ficha.estacionId), nombre });
      lineasPorEstacion = { ...lineasPorEstacion, [ficha.estacionId]: [...(lineasPorEstacion[ficha.estacionId] ?? []), l] };
      ficha.subsistemaId = String(l.id);
      flash(`${l.nombre} creada en ${estacion?.nombre ?? "la estación"}`);
    } catch (e) {
      errores = { ...errores, ficha: e.message };
    } finally {
      creandoLinea = false;
    }
  }

  function descartar(que) {
    if (que === "ficha") ficha = { ...fichaBase };
    if (que === "tipo") [tipo, quitados] = [tipoBase, [...quitadosBase]];
    if (que === "donde") donde = { ...dondeBase };
    errores = { ...errores, [que]: "" };
  }

  // Volver: a su línea en la disciplina que trabaja por líneas; si no, a los conjuntos de su disciplina.
  $: susDisciplinas = equipo?.disciplinas ?? conjuntos.filter((c) => String(c.id) === String(ficha.conjuntoId)).map((c) => c.disciplina);
  $: disciplinaVolver = susDisciplinas.find((d) => conLineas(d, conjuntos)) ?? susDisciplinas[0] ?? null;
  $: rutaVolver = disciplinaVolver ? rutaEquiposDe(disciplinaVolver, conjuntos, ficha.estacionId) : RUTA_CONFIGURACION;
  $: textoVolver = !disciplinaVolver ? "Estaciones"
    : disciplinaLabel(disciplinaVolver) + (estacion && conLineas(disciplinaVolver, conjuntos) ? ` · ${estacion.nombre}` : "");
  function irA(ruta) {
    if (hayCambios) {
      destinoSalida = ruta;
      preguntaSalir = true;
      return;
    }
    if (ruta === RUTA_CONFIGURACION) configuracionTab.set("est");
    push(ruta);
  }
  function salirSinGuardar() {
    preguntaSalir = false;
    const r = destinoSalida;
    destinoSalida = null;
    ficha = fichaBase;
    tipo = tipoBase;
    quitados = quitadosBase;
    donde = dondeBase;
    editando = null;
    if (r === RUTA_CONFIGURACION) configuracionTab.set("est");
    push(r);
  }

  $: migas = [
    { label: "Configuración", ruta: RUTA_CONFIGURACION },
    { label: textoVolver, ruta: rutaVolver },
    { label: titulo },
  ];
</script>

<EsperaDisciplinas recargar>
<PaginaConfig {migas} volverTexto={`← ${textoVolver}`} {titulo} {subtitulo}
  activo={equipo ? equipo.activo : null} secciones={SECCIONES} bind:seccion {cargando} {errorCarga} que="el equipo"
  on:volver={() => irA(rutaVolver)} on:ir={(e) => irA(e.detail)} on:reintentar={() => { cargando = true; cargar(); }}>
  <svelte:fragment slot="sub">
    {#if compartido}
      <span class="chips">
        <span class="sub-badge warn">Compartido</span>
        {#each equipo.disciplinas as d}<span class="chip-disc">{disciplinaLabel(d)}</span>{/each}
      </span>
    {/if}
  </svelte:fragment>
  <svelte:fragment slot="acciones">
    {#if equipo}<button class="sub-btn" on:click={() => (verHojaVida = true)}>Ver hoja de vida</button>{/if}
  </svelte:fragment>

  <!-- 1 · Ficha (F18) -->
  <section class="sub-card seccion" hidden={seccion !== "ficha"} aria-label="Ficha del equipo">
    <div class="cuerpo">
      <div class="sec-cab">
        <span class="sec-titulo">Ficha (F18)<AyudaTermino termino="f18" /></span>
        <span class="se-ve">Se ve en: <span class="se-ve-chip">F18 · encabezado</span><span class="se-ve-chip">Celular · «¿Cuál?»</span></span>
      </div>
      {#if esNuevo}
        <div class="dos">
          <label class="sub-field">Estación
            <select class="sub-select" bind:value={ficha.estacionId}>
              <option value="">Elegir estación…</option>
              {#each estaciones.filter((s) => s.activa) as s (s.id)}<option value={String(s.id)}>{s.nombre}</option>{/each}
            </select>
          </label>
          <label class="sub-field">¿En qué conjunto lo revisan?<AyudaTermino termino="conjunto" />
            <select class="sub-select" bind:value={ficha.conjuntoId}>
              <option value="">Elegir conjunto…</option>
              {#each conEquipos as d (d.codigo)}
                <optgroup label={d.nombre}>
                  {#each conjuntosParaCrear.filter((c) => c.disciplina === d.codigo) as c (c.id)}<option value={String(c.id)}>{c.nombre}</option>{/each}
                </optgroup>
              {/each}
            </select>
            <span class="sub-field-hint">Si también lo revisan en otra disciplina, se agrega después en «Dónde aparece».</span>
          </label>
        </div>
      {/if}
      <div class="tres">
        <label class="sub-field">Nombre<input class="sub-input" bind:value={ficha.nombre} maxlength="200" /></label>
        <label class="sub-field">Código<input class="sub-input" bind:value={ficha.codigo} maxlength="60" /></label>
        <label class="sub-field">Cargo responsable<input class="sub-input" bind:value={ficha.cargoResponsable} maxlength="120" placeholder="Ej. Administrador de unidad" /></label>
        <label class="sub-field">Marca<input class="sub-input" bind:value={ficha.marca} maxlength="120" placeholder="Ej. Siemens" /></label>
        <label class="sub-field">Modelo<input class="sub-input" bind:value={ficha.modelo} maxlength="120" /></label>
        <label class="sub-field">No. de serie<input class="sub-input" bind:value={ficha.serie} maxlength="120" /></label>
        <label class="sub-field">Año de adquisición<input class="sub-input" type="number" min="1900" max="2100" bind:value={ficha.anioAdquisicion} placeholder="Ej. 2013" />
          {#if anioInvalido(ficha.anioAdquisicion)}<span class="sub-field-error">Entre 1900 y 2100</span>{/if}</label>
        <label class="sub-field">Potencia o capacidad<input class="sub-input" bind:value={ficha.potencia} maxlength="120" placeholder="Ej. 200 HP · 460 V" /></label>
      </div>
      <div class="tres">
        <label class="sub-field">Línea de bombeo
          <span class="con-boton">
            <!-- Las líneas llegan después de la ficha: se vuelve a pintar al llegar para que muestre la que ya tiene
                 (si no, el navegador deja «— Sin línea» a la vista aunque el equipo sí tenga línea). -->
            {#key lineasPorEstacion[ficha.estacionId]}
              <select class="sub-select" bind:value={ficha.subsistemaId} disabled={!ficha.estacionId || !lineasPorEstacion[ficha.estacionId]}
                aria-label="Línea de bombeo">
                <option value="">— Sin línea</option>
                {#each lineas as l (l.id)}<option value={String(l.id)}>{l.nombre}</option>{/each}
              </select>
            {/key}
            <button type="button" class="sub-btn" disabled={!ficha.estacionId || creandoLinea} on:click={nuevaLinea}>+ Línea</button>
          </span>
        </label>
        <label class="sub-field">Lugar en la línea
          <select class="sub-select" bind:value={ficha.rolPar} disabled={!ficha.subsistemaId}>
            {#each lugares as l}<option value={l.value}>{l.label}</option>{/each}
          </select>
          <span class="sub-field-hint">{!ficha.subsistemaId ? "Primero elige su línea." : enPar && ficha.rolPar === "VALVULA" ? "Se revisa en un conjunto por par (motor y bomba): una válvula no va ahí. Elige Motor o Bomba, o cámbiala de conjunto en «Dónde aparece»." : ficha.rolPar === "VALVULA" ? "Una línea puede tener varias válvulas; no forman par con el motor y la bomba." : "El motor y la bomba de una línea se revisan juntos; la bomba usa las horas de su motor."}</span>
        </label>
        <span></span>
        <label class="sub-field">¿Tiene manual?
          <select class="sub-select" bind:value={ficha.tieneManual}><option value="">No se sabe</option><option value="true">Sí</option><option value="false">No</option></select></label>
        <label class="sub-field">Dónde está el manual<input class="sub-input" bind:value={ficha.ubicacionManual} maxlength="200" placeholder="Ej. Copia magnética (Mantenimiento)" /></label>
      </div>
      {#if !patronOk}
        <div class="aviso-ambar" role="note">«{ficha.nombre.trim()}» no sigue el nombre de los demás de «{conjuntos.find((c) => String(c.id) === ficha.conjuntoId)?.nombre}» en {estacion?.nombre}
          ({hermanos.map((e) => e.nombre).join(", ")}). Con nombres mezclados el celular ya no sabe preguntar «¿Cuál?» por su tipo.</div>
      {/if}
      <label class="sub-field">Observaciones<input class="sub-input" bind:value={ficha.observaciones} maxlength="500" /></label>
      <span class="sub-field-hint">En el F18: fila 7 Nombre, Código y Cargo; fila 8 Ubicación, Marca (con la potencia), Modelo, Serie y Año; fila 9 el manual (SI / NO y dónde está).</span>
      {#if errores.ficha}<div class="sub-field-error" role="alert">{errores.ficha}</div>{/if}
    </div>
    <div class="pie">
      {#if fichaSucia && !esNuevo}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en la ficha.</span>{/if}
      <span class="espacio"></span>
      {#if !esNuevo}<button class="sub-btn" disabled={!fichaSucia || !!guardando} on:click={() => descartar("ficha")}>Descartar</button>{/if}
      <button class="sub-btn-primary" disabled={fichaInvalida || (!esNuevo && !fichaSucia) || !!guardando} on:click={() => guardar("ficha")}>
        {guardando === "ficha" ? "Guardando…" : esNuevo ? "Crear equipo" : "Guardar ficha"}</button>
    </div>
  </section>

  {#if equipo}
    <!-- 2 · Piezas y mantenimiento -->
    <section class="sub-card seccion" hidden={seccion !== "tipo"} aria-label="Piezas y mantenimiento">
      <div class="cuerpo">
        <div class="sec-cab">
          <span class="sec-titulo">Piezas y mantenimiento</span>
          <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular · elementos</span><span class="se-ve-chip">F18 · Componentes y preventivo</span></span>
        </div>
        <span class="sec-ayuda">Las piezas y el preventivo son los de su tipo de equipo. Si esta máquina tiene además algo que las otras de su tipo no, agrégalo abajo con «+ Pieza solo de este equipo».</span>
        <div class="dos">
          <label class="sub-field">¿De qué tipo es?
            <select class="sub-select" bind:value={tipo} on:change={() => (quitados = tipo === tipoBase ? [...quitadosBase] : [])}>
              <option value="">— Sin tipo (el F18 sale con esas secciones vacías)</option>
              {#each tiposVisibles as t (t.id)}<option value={String(t.id)}>{t.nombre}{t.activo ? "" : " (inactivo)"}</option>{/each}
            </select>
          </label>
        </div>
        {#if noCuadra}<div class="sub-field-error" role="alert">{noCuadra}</div>{/if}
        {#if dejaDePreguntarse.length}
          <div class="aviso-cambio" role="status">
            Con este cambio, en las visitas ya no se pregunta a este equipo por:
            <ul>{#each dejaDePreguntarse as g (g.codigo)}<li><strong>{g.nombre}:</strong> {g.componentes.join(", ")}</li>{/each}</ul>
            {#if tipoElegido}Si algo hace falta, agrégalo al tipo: a un equipo con tipo se le pregunta lo de su tipo, no lo del conjunto.{/if}
            Lo que ya se registró en visitas anteriores se conserva en su hoja de vida.
          </div>
        {/if}
        {#if tipoElegido}
          <div class="aviso-info">
            «{tipoElegido.nombre}» lo usan {tipoElegido.equipos ?? 0} {tipoElegido.equipos === 1 ? "equipo" : "equipos"}: un cambio en el tipo se ve en todos.
            <button type="button" class="enlace" on:click={() => irA(rutaTipoEquipo(tipoElegido.id))}>Editar el tipo →</button>
          </div>
        {/if}
        <div>
          <span class="mini-t">Piezas de este equipo</span>
          <span class="sub-field-hint">{tipoElegido
            ? "Las de su tipo, las que se le preguntan del conjunto donde lo revisan y las que solo tiene él. Desmarca «Lo tiene» en lo que este equipo no tiene: el celular no se lo preguntará."
            : "Sin tipo, se le pregunta lo del conjunto donde lo revisan y las piezas que solo tiene él."}</span>
          {#if piezas.length}
            <div class="scroll-x">
              <table class="tabla piezas" aria-label="Piezas de este equipo">
                <thead><tr><th>Lo tiene</th><th>Pieza</th><th>Cantidad</th><th>Viene de</th><th>Se ve en</th><th>Se mide</th><th>Repuestos</th><th><span class="sr">Acciones</span></th></tr></thead>
                <tbody>
                  {#each piezas as x (x.key)}
                    <tr class:no-tiene={quitados.includes(x.componenteId)}>
                      <td class="c-tiene">{#if x.componenteId != null && x.sePregunta}<input type="checkbox" checked={!quitados.includes(x.componenteId)}
                        aria-label="Lo tiene: {x.nombre}" on:change={(e) => (quitados = conQuitado(quitados, x.componenteId, e.currentTarget.checked))} />{:else}<span class="gris">—</span>{/if}</td>
                      <td><strong>{x.nombre}</strong>{#if x.codigo}<span class="gris"> · {x.codigo}</span>{/if}</td>
                      <td>{x.cantidad || "—"}</td>
                      <td>{#if x.propia}<span class="sub-badge ok">Solo este equipo</span>{:else}{x.componenteId != null ? "Su tipo" : `«${x.conjunto}»`}{/if}</td>
                      <td>{x.donde.join(", ") || "—"}</td>
                      <td>{x.medidas.join(", ") || "—"}</td>
                      <td>{x.repuestos.join(", ") || "—"}</td>
                      <td class="c-acc">{#if x.propia}
                        {#if porQuitar === x.propia.id}
                          <button type="button" class="enlace rojo" on:click={() => quitarPieza(x.propia)}>Sí, quitar</button>
                          <button type="button" class="enlace" on:click={() => (porQuitar = null)}>No</button>
                        {:else}
                          <button type="button" class="enlace" aria-label="Editar {x.nombre}" disabled={editando != null} on:click={() => (editando = x.propia.id)}>Editar</button>
                          <button type="button" class="enlace rojo" aria-label="Quitar {x.nombre}" on:click={() => (porQuitar = x.propia.id)}>Quitar</button>
                        {/if}
                      {/if}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          {:else}<p class="gris">Sin piezas todavía.</p>{/if}
          {#if editando != null}
            {#key editando}
              <PiezaPropiaEditor {equipo} pieza={propias.find((p) => p.id === editando) ?? null} disciplinas={disciplinasDelEquipo}
                bind:sucia={piezaSucia} on:guardada={(e) => piezaGuardada(e.detail)} on:cerrar={() => (editando = null)} />
            {/key}
          {:else if equipo.activo}
            <button type="button" class="sub-btn agregar" on:click={() => (editando = "nueva")}>+ Pieza solo de este equipo</button>
          {/if}
        </div>
        {#if tipoElegido}
          <div>
            <span class="mini-t">Mantenimiento preventivo</span>
            {#if tipoElegido.preventivo?.length}
              <table class="tabla">
                <thead><tr><th>Actividad</th><th>Periodicidad</th><th>Materiales</th></tr></thead>
                <tbody>{#each tipoElegido.preventivo as p (p.id)}<tr><td>{p.actividad}</td><td>{p.periodicidad ?? "—"}{#if p.repuestoNombre}<span class="gris"> · de {p.repuestoNombre}</span>{/if}</td><td>{p.materiales ?? "—"}</td></tr>{/each}</tbody>
              </table>
            {:else}<span class="gris">Sin preventivo: la sección sale vacía, como el papel.</span>{/if}
          </div>
        {/if}
        {#if errores.tipo}<div class="sub-field-error" role="alert">{errores.tipo}</div>{/if}
      </div>
      <div class="pie">
        {#if tipoSucio}<span class="pendiente"><span class="punto"></span>Cambio sin guardar en el tipo.</span>{/if}
        <span class="espacio"></span>
        <button class="sub-btn" disabled={!tipoSucio || !!guardando} on:click={() => descartar("tipo")}>Descartar</button>
        <button class="sub-btn-primary" disabled={!tipoSucio || !!guardando} on:click={() => guardar("tipo")}>{guardando === "tipo" ? "Guardando…" : "Guardar tipo"}</button>
      </div>
    </section>

    <!-- 3 · Dónde aparece -->
    <section class="sub-card seccion" hidden={seccion !== "donde"} aria-label="Dónde aparece">
      <div class="cuerpo">
        <div class="sec-cab">
          <span class="sec-titulo">Dónde aparece</span>
          <span class="se-ve">Se ve en: <span class="se-ve-chip">Celular · «¿Cuál?»</span><span class="se-ve-chip">Hoja de vida</span></span>
        </div>
        <span class="sec-ayuda">En cada disciplina, el conjunto donde lo revisan. El mismo equipo revisado en dos disciplinas tiene una sola hoja de vida.</span>
        <div class="donde">
          {#each conEquipos as d (d.codigo)}
            <label class="donde-fila">
              <span class="donde-disc">{d.nombre}</span>
              <span class="gris">¿En qué conjunto lo revisan?</span>
              <select class="sub-select" bind:value={donde[d.codigo]}>
                <option value="">— No lo revisan en {d.nombre}</option>
                {#each conjuntosDe(d.codigo) as c (c.id)}<option value={String(c.id)}>{c.nombre}{c.activa ? "" : " (inactivo)"}</option>{/each}
              </select>
            </label>
          {/each}
        </div>
        {#if !conjuntosElegidos(donde).length}<div class="sub-field-error" role="alert">Debe revisarse en al menos un conjunto. Para que deje de salir, dalo de baja.</div>{/if}
        {#if errores.donde}<div class="sub-field-error" role="alert">{errores.donde}</div>{/if}
      </div>
      <div class="pie">
        {#if dondeSucio}<span class="pendiente"><span class="punto"></span>Cambios sin guardar en dónde aparece.</span>{/if}
        <span class="espacio"></span>
        <button class="sub-btn" disabled={!dondeSucio || !!guardando} on:click={() => descartar("donde")}>Descartar</button>
        <button class="sub-btn-primary" disabled={!dondeSucio || !conjuntosElegidos(donde).length || !!guardando} on:click={() => guardar("donde")}>
          {guardando === "donde" ? "Guardando…" : "Guardar"}</button>
      </div>
    </section>

    <div class="sub-card estado-pie">
      <span>{equipo.activo
        ? (confirmarBaja ? "¿Confirmar? El celular deja de ofrecerlo en todas sus disciplinas. Su hoja de vida y sus visitas se conservan." : "Dar de baja lo quita del celular en todas sus disciplinas. Su hoja de vida y sus visitas se conservan.")
        : "Dado de baja: el celular no lo ofrece. Su hoja de vida se conserva."}</span>
      <span class="acciones-baja">
        {#if confirmarBaja}<button class="sub-btn" on:click={() => (confirmarBaja = false)}>Cancelar</button>{/if}
        <button class={equipo.activo && confirmarBaja ? "sub-btn-danger" : "sub-btn-danger-outline"} on:click={cambiarEstado}>
          {equipo.activo ? (confirmarBaja ? "Sí, dar de baja" : "Dar de baja") : "Reactivar"}</button>
      </span>
    </div>
  {/if}

  {#if preguntaSalir}
    <div class="sub-overlay">
      <div class="sub-modal salir" role="alertdialog" aria-modal="true" aria-label="¿Salir sin guardar?">
        <div class="sub-modal-body">
          <strong class="salir-t">¿Salir sin guardar?</strong>
          <span>Tienes cambios sin guardar en {[fichaSucia && "Ficha", (tipoSucio || piezaSucia) && "Piezas y mantenimiento", dondeSucio && "Dónde aparece"].filter(Boolean).join(", ")}. Si sales ahora, se pierden.</span>
          <div class="salir-acciones">
            <button class="sub-btn-danger-outline" on:click={salirSinGuardar}>Salir sin guardar</button>
            <button class="sub-btn-primary" on:click={() => ((preguntaSalir = false), (destinoSalida = null))}>Quedarme</button>
          </div>
        </div>
      </div>
    </div>
  {/if}

  {#if verHojaVida && equipo}
    <HojaVidaEquipoModal equipoId={equipo.id} ids={[equipo.id]} disciplina={equipo.disciplinas?.[0]} anio={new Date().getFullYear()}
      on:close={() => (verHojaVida = false)} />
  {/if}
</PaginaConfig>
</EsperaDisciplinas>

<style>
  .chips {
    display: inline-flex;
    gap: 6px;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 4px;
  }
  .chip-disc {
    padding: 2px 10px;
    border-radius: 999px;
    background: #f0f0ee;
    font-size: 13px;
    font-weight: 600;
  }
  .con-boton {
    display: flex;
    gap: 8px;
  }
  .con-boton select {
    flex: 1;
  }
  .enlace {
    all: unset;
    cursor: pointer;
    color: #1f5fae;
    font-weight: 600;
    margin-left: 6px;
  }
  .enlace:focus-visible {
    outline: 2px solid #2a78d6;
  }
  .mini-t {
    display: block;
    font-size: 14px;
    font-weight: 700;
    margin-bottom: 6px;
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
    padding: 8px;
    border-bottom: 1px solid #f1efeb;
  }
  .scroll-x {
    overflow-x: auto;
    margin-top: 8px;
  }
  .piezas {
    min-width: 860px;
  }
  .c-tiene {
    width: 70px;
    text-align: center;
  }
  .c-acc {
    white-space: nowrap;
    text-align: right;
  }
  .rojo {
    color: #b42318;
  }
  .enlace:disabled {
    color: #898781;
    cursor: default;
  }
  .agregar {
    margin-top: 10px;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
  .no-tiene td {
    color: #898781;
  }
  .no-tiene strong {
    text-decoration: line-through;
  }
  .donde {
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-width: 900px;
  }
  .donde-fila {
    display: grid;
    grid-template-columns: 170px 220px minmax(0, 1fr);
    gap: 12px;
    align-items: center;
    font-size: 14px;
  }
  .donde-disc {
    font-weight: 700;
  }
  .acciones-baja {
    display: flex;
    gap: 8px;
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
  @media (max-width: 760px) {
    .donde-fila {
      grid-template-columns: 1fr;
    }
  }
  .aviso-cambio { margin: 8px 0; padding: 8px 12px; border-radius: 8px; background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; font-size: 13px; }
  .aviso-cambio ul { margin: 4px 0 4px 18px; padding: 0; }
</style>

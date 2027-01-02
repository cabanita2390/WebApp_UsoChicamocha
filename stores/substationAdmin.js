import fetchWithAuth from './api.js';

/**
 * Escrituras y lecturas "de pantalla" del módulo Subestaciones web v2 (Configuración y
 * Cronograma). No pasan por el store global `data`: cada pantalla guarda su propio estado y
 * vuelve a leer después de escribir. Los errores 400/409 traen el mensaje legible del backend
 * en `err.message`.
 */
const json = (body) => JSON.stringify(body);

/** "?a=1&b=2" sin los parámetros vacíos (null, undefined o ""). */
const query = (params) => {
    const q = Object.entries(params)
        .filter(([, v]) => v != null && v !== '')
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('&');
    return q ? `?${q}` : '';
};

export const substationAdmin = {
    // Catálogos (Configuración)
    listarEstaciones: () => fetchWithAuth('substation/estaciones?incluirInactivas=true'),
    crearEstacion: (body) => fetchWithAuth('substation/estaciones', { method: 'POST', body: json(body) }),
    actualizarEstacion: (id, body) => fetchWithAuth(`substation/estaciones/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoEstacion: (id, activa) =>
        fetchWithAuth(`substation/estaciones/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),

    listarActividades: () => fetchWithAuth('substation/actividades?incluirInactivas=true'),
    crearActividad: (body) => fetchWithAuth('substation/actividades', { method: 'POST', body: json(body) }),
    actualizarActividad: (id, body) => fetchWithAuth(`substation/actividades/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoActividad: (id, activa) =>
        fetchWithAuth(`substation/actividades/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),

    // Conjuntos y elementos (Eléctrico: "¿Qué se intervino?"). body: { nombre, disciplina, icono, variosEquipos, llevaHoras, tipoEquipoId (V74: tipo de los equipos que nacen con la primera visita; 0 = ninguno), version }.
    // version: la que se vio al abrir; si otra persona guardó después, el servidor responde 409 (no se borra lo suyo).
    /** conTipos (V74): agrega los elementos que vienen de tipos de equipo (cada uno con tipoEquipoId y tipoComponenteId). */
    listarConjuntos: ({ conTipos = false } = {}) =>
        fetchWithAuth(`substation/conjuntos?incluirInactivas=true${conTipos ? '&conTipos=true' : ''}`),
    crearConjunto: (body) => fetchWithAuth('substation/conjuntos', { method: 'POST', body: json(body) }),
    actualizarConjunto: (id, body) => fetchWithAuth(`substation/conjuntos/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoConjunto: (id, activa) =>
        fetchWithAuth(`substation/conjuntos/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),
    /**
     * Lo que tiene adentro el conjunto, en orden: [{ elementoId | nombre, pideDetalle, vidaUtilMeses, vidaUtilHoras, repuestos? }]. Reemplaza la
     * lista. repuestos: [{ id | nombre, unidad, vidaUtilMeses, vidaUtilHoras }]; sin repuestos (undefined) no se tocan.
     * vidaUtilMeses / vidaUtilHoras del elemento (cada cuánto se cambia «completo», nunca los dos): solo se toman junto con repuestos.
     */
    guardarElementosConjunto: (id, elementos, version) =>
        fetchWithAuth(`substation/conjuntos/${id}/elementos`, { method: 'PUT', body: json({ elementos, ...(version != null ? { version } : {}) }) }),

    // Equipos de cada instalación (hoja de vida, V55)
    /** Configuración: todos (también los dados de baja), opcionalmente de una estación. */
    listarEquipos: (estacionId) => fetchWithAuth(`substation/equipos/configuracion${query({ estacionId })}`),
    /**
     * body: { estacionId, conjuntoId (el de origen), nombre, disciplinas: [], codigo, marca, modelo, potencia, serie,
     * anioAdquisicion, tieneManual, cargoResponsable, observaciones, otrosConjuntoIds: [] (D10), subsistemaId (D12),
     * rolPar (V61: MOTOR | BOMBA | VALVULA | "" = ninguno), tipoEquipoId (V61: 0 = sin tipo), ubicacionManual (V61),
     * componentesQuitados (V74: ids de componente del tipo que este equipo NO tiene; null = no cambia, [] = tiene todo) }
     */
    crearEquipo: (body) => fetchWithAuth('substation/equipos', { method: 'POST', body: json(body) }),
    actualizarEquipo: (id, body) => fetchWithAuth(`substation/equipos/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoEquipo: (id, activa) =>
        fetchWithAuth(`substation/equipos/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),
    // Piezas solo de un equipo (V78): lo que él tiene y los demás de su tipo no. Cada una como un componente de tipo.
    listarPiezasEquipo: (id) => fetchWithAuth(`substation/equipos/${id}/piezas`),
    crearPiezaEquipo: (id, body) => fetchWithAuth(`substation/equipos/${id}/piezas`, { method: 'POST', body: json(body) }),
    actualizarPiezaEquipo: (id, piezaId, body) =>
        fetchWithAuth(`substation/equipos/${id}/piezas/${piezaId}`, { method: 'PUT', body: json(body) }),
    quitarPiezaEquipo: (id, piezaId) => fetchWithAuth(`substation/equipos/${id}/piezas/${piezaId}`, { method: 'DELETE' }),
    // Subsistemas: líneas de bombeo de una estación (V59, D12)
    /** [{ id, estacionId, estacionNombre, nombre, orden, activo, equipos }], también los quitados. */
    listarSubsistemas: (estacionId) => fetchWithAuth(`substation/subsistemas${query({ estacionId })}`),
    /** body: { estacionId, nombre, orden } */
    crearSubsistema: (body) => fetchWithAuth('substation/subsistemas', { method: 'POST', body: json(body) }),
    actualizarSubsistema: (id, body) => fetchWithAuth(`substation/subsistemas/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoSubsistema: (id, activa) =>
        fetchWithAuth(`substation/subsistemas/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),

    // Tipos de equipo (V61): la clase de máquina, con sus componentes y su preventivo del F18
    /** [{ id, nombre, activo, componentes: [{ id, codigo, descripcion, cantidad }], preventivo: [{ id, actividad, periodicidad, materiales, repuestoId, repuestoNombre }], equipos }] */
    listarTiposEquipo: () => fetchWithAuth('substation/tipos-equipo?incluirInactivos=true'),
    /**
     * V74: el tipo es la plantilla de sus equipos. body: { nombre, rol ("MOTOR" | "BOMBA" | "VALVULA" | "" = ninguno; null = no cambia),
     * version (la que se vio; 409 si otra persona guardó), preventivo?: [{ id?, actividad, periodicidad, materiales, repuestoId }],
     * componentes?: [{ id?, codigo, descripcion, cantidad, disciplinas (las casillas; [] = solo F18), pideDetalle, pasoPropio,
     * vidaUtilMeses, vidaUtilHoras (cambio total), repuestos: [{ id?, nombre, unidad, vidaUtilMeses, vidaUtilHoras }],
     * medidas: [{ disciplina, nombre, tipo, unidad, minimo, maximo, entero, opciones, grupo }] }] }
     */
    crearTipoEquipo: (body) => fetchWithAuth('substation/tipos-equipo', { method: 'POST', body: json(body) }),
    actualizarTipoEquipo: (id, body) => fetchWithAuth(`substation/tipos-equipo/${id}`, { method: 'PUT', body: json(body) }),
    duplicarTipoEquipo: (id) => fetchWithAuth(`substation/tipos-equipo/${id}/duplicar`, { method: 'POST' }),
    cambiarEstadoTipoEquipo: (id, activa) =>
        fetchWithAuth(`substation/tipos-equipo/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),
    /**
     * Asistente «Pasar a tipo» (V74). body: { conjuntoIds, nombre, rol, elementoIds?, equipoIds?, porDefecto, simular }.
     * Con simular = true solo dice lo que haría: { simulado, nombre, componentes: [{ nombre, disciplinas, repuestos, medidas }],
     * equipos: [texto], quedanEnElConjunto: [texto], tipo }; con false crea el tipo y responde con él en `tipo`.
     */
    pasarATipo: (body) => fetchWithAuth('substation/tipos-equipo/desde-conjunto', { method: 'POST', body: json(body) }),

    // Listas de repuestos compartidas (V61): «Rodamientos de bombas» la usan varios elementos
    /** [{ id, nombre, disciplina, activa, repuestos: RepuestoResponse[], usadaEn: ["Conjunto › Elemento"] }] */
    listarListasRepuestos: (disciplina) =>
        fetchWithAuth(`substation/listas-repuestos${query({ disciplina, incluirInactivas: true })}`),
    /** body: { disciplina, nombre, repuestos?: [{ id?, nombre, unidad, vidaUtilMeses, vidaUtilHoras }] } (repuestos reemplaza la lista) */
    crearListaRepuestos: (body) => fetchWithAuth('substation/listas-repuestos', { method: 'POST', body: json(body) }),
    actualizarListaRepuestos: (id, body) => fetchWithAuth(`substation/listas-repuestos/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoListaRepuestos: (id, activa) =>
        fetchWithAuth(`substation/listas-repuestos/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),

    // «Por revisar» (V61): lo que los operarios escribieron a mano en el celular
    /** { elementos: [], repuestos: [], criticos: [], total }; sin disciplina, todas. */
    porRevisar: (disciplina) => fetchWithAuth(`substation/por-revisar${query({ disciplina })}`),
    marcarCriticoVisto: (ejecucionId) =>
        fetchWithAuth(`substation/ejecuciones/${ejecucionId}/critico-otro/visto`, { method: 'PATCH' }),

    // Motivos de retraso: la lista que el operario elige al registrar una cita vencida
    listarMotivosRetraso: () => fetchWithAuth('substation/motivos-retraso?incluirInactivos=true'),
    crearMotivoRetraso: (body) => fetchWithAuth('substation/motivos-retraso', { method: 'POST', body: json(body) }),
    actualizarMotivoRetraso: (id, body) => fetchWithAuth(`substation/motivos-retraso/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoMotivoRetraso: (id, activa) =>
        fetchWithAuth(`substation/motivos-retraso/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),
    /** «Es "Terminal de ojo 4/0"»: une un repuesto (por revisar) con otro del mismo elemento. */
    unirRepuesto: (origenId, destinoId) =>
        fetchWithAuth(`substation/repuestos/${origenId}/unir`, { method: 'PUT', body: json({ destinoId }) }),

    /** «Confirmar» una referencia por revisar: cuerpo { nombre, vidaUtilMeses, vidaUtilHoras, cambiarVidaUtil }. Devuelve el RepuestoResponse. */
    confirmarRepuesto: (id, cuerpo = {}) =>
        fetchWithAuth(`substation/repuestos/${id}/confirmar`, { method: 'PATCH', body: json(cuerpo) }),
    /** «Confirmar» un elemento escrito por un operario (queda como parte del conjunto). 204 sin cuerpo. */
    confirmarElemento: (conjuntoElementoId) =>
        fetchWithAuth(`substation/conjunto-elementos/${conjuntoElementoId}/confirmar`, { method: 'PATCH' }),

    // Hoja de vida (solo ADMIN y SUPERVISOR_OPERATIVO)
    /** [{ estacionId, estacionNombre, cifras, necesitanAtencion, sinVisitas }]: solo estaciones con equipos de la disciplina. */
    resumenHojaVida: (disciplina, anio) =>
        fetchWithAuth(`substation/hoja-vida/estaciones${query({ disciplina, anio })}`),
    /** { estacionId, estacionNombre, disciplina, anio, cifras, equipos: [fila] } con lo que necesita atención primero. */
    hojaVidaEstacion: (estacionId, disciplina, anio) =>
        fetchWithAuth(`substation/hoja-vida${query({ estacionId, disciplina, anio })}`),
    /** { equipo, estado, atencion: [], ultimaVisita, visitasAnio, hallazgosAbiertos, proximoCambio, elementos, repuestos } */
    hojaVidaEquipo: (equipoId, disciplina, anio) =>
        fetchWithAuth(`substation/hoja-vida/equipos/${equipoId}${query({ disciplina, anio })}`),
    /** Página de Spring con las visitas que tocaron el equipo, de la más reciente a la más vieja. */
    visitasDeEquipo: (equipoId, { disciplina, anio, soloHallazgo, incluirOtras } = {}, page = 0, size = 10) =>
        fetchWithAuth(`substation/hoja-vida/equipos/${equipoId}/visitas${query({ disciplina, anio, soloHallazgo: soloHallazgo || '', incluirOtras: incluirOtras || '', page, size })}`),

    listarElementos: () => fetchWithAuth('substation/elementos?incluirInactivas=true'),
    crearElemento: (body) => fetchWithAuth('substation/elementos', { method: 'POST', body: json(body) }),
    actualizarElemento: (id, body) => fetchWithAuth(`substation/elementos/${id}`, { method: 'PUT', body: json(body) }),
    cambiarEstadoElemento: (id, activa) =>
        fetchWithAuth(`substation/elementos/${id}/estado`, { method: 'PATCH', body: json({ activa }) }),

    // Dashboard y Detalle por estación
    /**
     * Sin anio: el año actual del servidor. Sin disciplina: todas. Cada fila trae anio, vencidas,
     * ejecutadasVencidas, conHallazgos, hallazgosAbiertos.
     */
    indicadoresPorEstacion: (anio, disciplina) =>
        fetchWithAuth(`substation/indicadores/por-estacion${query({ anio, disciplina })}`),
    criticidad: (estacionId, disciplina) =>
        fetchWithAuth(`substation/indicadores/criticidad${query({ estacionId, disciplina })}`),
    /** Elementos más intervenidos del año: [{ elementoId, nombre, intervenciones, estaciones }], de más a menos. */
    elementosIntervenidos: (anio, disciplina, estacionId) =>
        fetchWithAuth(`substation/indicadores/elementos${query({ anio, disciplina, estacionId })}`),
    /** Últimas ejecuciones de una estación en el año y la disciplina del detalle (página de Spring). */
    ultimasEjecuciones: (estacionId, anio, disciplina, size = 6) =>
        fetchWithAuth(
            `substation/ejecuciones${query({ estacionId, disciplina, fechaInicio: `${anio}-01-01`, fechaFin: `${anio}-12-31` })}` +
                `&page=0&size=${size}&sort=fecha,desc&sort=id,desc`,
        ),
    obtenerEjecucion: (id) => fetchWithAuth(`substation/ejecuciones/${id}`),
    /** { anioActual, programables: [actual, siguiente], conDatos: [años con citas o registros, desc] } */
    aniosCronograma: () => fetchWithAuth('substation/cronograma/anios'),
    /** El registro con el que se cumplió una cita del cronograma (404 si la cita no se ejecutó). */
    ejecucionDeCita: (programacionId) => fetchWithAuth(`substation/ejecuciones/por-programacion/${programacionId}`),
    /** Registros fuera de cronograma (sin cita) de una estación en el año, del más reciente al más antiguo. */
    noProgramadasDeEstacion: (estacionId, anio, disciplina, size = 50) =>
        fetchWithAuth(
            `substation/ejecuciones${query({ estacionId, disciplina, esProgramada: false, fechaInicio: `${anio}-01-01`, fechaFin: `${anio}-12-31` })}` +
                `&page=0&size=${size}&sort=fecha,desc&sort=id,desc`,
        ),

    // Resumen por actividad
    /** Una fila por actividad activa, con lo publicado y lo ejecutado del año (sin anio: el actual; sin disciplina: todas). */
    resumenPorActividad: (anio, disciplina) =>
        fetchWithAuth(`substation/indicadores/por-actividad${query({ anio, disciplina })}`),
    /** Imprevistos (registros sin cita) de una actividad en el año, del más reciente al más antiguo. */
    noProgramadasDeActividad: (actividadId, anio, size = 50) =>
        fetchWithAuth(
            `substation/ejecuciones?actividadId=${actividadId}&esProgramada=false&fechaInicio=${anio}-01-01` +
                `&fechaFin=${anio}-12-31&page=0&size=${size}&sort=fecha,desc&sort=id,desc`,
        ),
    /** Registros de una actividad en el año, del más reciente al más antiguo (página de Spring). */
    ejecucionesDeActividad: (actividadId, anio, page = 0, size = 20) =>
        fetchWithAuth(
            `substation/ejecuciones?actividadId=${actividadId}&fechaInicio=${anio}-01-01&fechaFin=${anio}-12-31` +
                `&page=${page}&size=${size}&sort=fecha,desc&sort=id,desc`,
        ),

    // Cronograma
    // ---- Hallazgos y órdenes de trabajo (OT-EB) ----
    marcarHallazgoEnProceso: (ejecucionId) => fetchWithAuth(`substation/hallazgos/${ejecucionId}/en-proceso`, { method: 'PUT' }),
    /** { observacionesCierre, resueltoEnEjecucionId?, resueltoMismaVisita? } */
    resolverHallazgo: (ejecucionId, body) =>
        fetchWithAuth(`substation/hallazgos/${ejecucionId}/resolver`, { method: 'PUT', body: json(body) }),
    operarios: () => fetchWithAuth('substation/ordenes/operarios'),
    /** { ejecucionOrigenId, prioridad, fechaLimite, asignadoAId, paraCualquiera, actividadId | actividadTexto (de un solo uso), instrucciones } */
    crearOrden: (body) => fetchWithAuth('substation/ordenes', { method: 'POST', body: json(body) }),
    /** filtros: { estado: [], estacionId, prioridad, vencidas, disciplina }; página de Spring. */
    /** sort: "campo,asc|desc" (el servidor solo acepta los campos de la tabla; sin sort, las más recientes). */
    listarOrdenes: ({ estado = [], estacionId, prioridad, vencidas, disciplina, buscar } = {}, page = 0, size = 20, sort) =>
        fetchWithAuth(`substation/ordenes${query({ estado: estado.join(','), estacionId, prioridad, vencidas: vencidas || '', disciplina, buscar: buscar?.trim(), page, size, sort })}`),
    obtenerOrden: (id) => fetchWithAuth(`substation/ordenes/${id}`),
    editarOrden: (id, body) => fetchWithAuth(`substation/ordenes/${id}`, { method: 'PUT', body: json(body) }),
    anularOrden: (id, comentario) => fetchWithAuth(`substation/ordenes/${id}/anular`, { method: 'PUT', body: json({ comentario }) }),
    cerrarOrden: (id, comentario) => fetchWithAuth(`substation/ordenes/${id}/cerrar`, { method: 'PUT', body: json({ comentario }) }),
    devolverOrden: (id, comentario) => fetchWithAuth(`substation/ordenes/${id}/devolver`, { method: 'PUT', body: json({ comentario }) }),
    /** Visitas de la estación posteriores al hallazgo, para "se resolvió en la visita del…". */
    visitasPosteriores: (estacionId, desde, size = 30) =>
        fetchWithAuth(`substation/ejecuciones${query({ estacionId, fechaInicio: desde })}&size=${size}&sort=fecha,desc`),

    obtenerCronograma: (anio, disciplina) =>
        fetchWithAuth(`substation/cronograma?anio=${anio}${disciplina ? `&disciplina=${disciplina}` : ''}`),
    copiarAnio: (anioOrigen, anioDestino) =>
        fetchWithAuth('substation/cronograma/copiar', { method: 'POST', body: json({ anioOrigen, anioDestino }) }),
    /** { anio, actividadId, estacionIds: [], meses: [1..12], sinMes?, semana? } (sinMes: true con meses vacíos) → { creadas, omitidasDuplicadas, omitidasMesCerrado, omitidasEstacionInactiva } */
    asignar: (body) => fetchWithAuth('substation/cronograma/citas', { method: 'POST', body: json(body) }),
    quitar: (citaId) => fetchWithAuth(`substation/cronograma/citas/${citaId}`, { method: 'DELETE' }),
    restaurar: (citaId) => fetchWithAuth(`substation/cronograma/citas/${citaId}/restaurar`, { method: 'POST' }),
    descartarBorrador: (anio) => fetchWithAuth(`substation/cronograma/borrador?anio=${anio}`, { method: 'DELETE' }),
    resumenBorrador: (anio) => fetchWithAuth(`substation/cronograma/borrador/resumen?anio=${anio}`),
    /** El comentario (por qué) es opcional: el supervisor que modifica algo ya publicado usa solicitarPublicacion. */
    publicar: (anio, comentario) => fetchWithAuth(`substation/cronograma/publicar?anio=${anio}`,
        { method: 'POST', ...(comentario ? { body: json({ comentario }) } : {}) }),
    publicaciones: (anio) => fetchWithAuth(`substation/cronograma/publicaciones?anio=${anio}`),
    /** semana: 1..4 o null (sin semana). Todas o ninguna. */
    cambiarSemana: (citaIds, semana) =>
        fetchWithAuth('substation/cronograma/citas/semana', { method: 'PUT', body: json({ citaIds, semana }) }),
    // Aprobación de cambios (V76): el supervisor la pide con el porqué; el administrador responde.
    solicitarPublicacion: (anio, comentario) =>
        fetchWithAuth('substation/cronograma/solicitudes', { method: 'POST', body: json({ anio, comentario }) }),
    solicitudesCronograma: (anio) => fetchWithAuth(`substation/cronograma/solicitudes?anio=${anio}`),
    /** Cada cambio de cada publicación o solicitud del año (V79). */
    cambiosCronograma: (anio) => fetchWithAuth(`substation/cronograma/historial/cambios?anio=${anio}`),
    solicitudesPendientes: () => fetchWithAuth('substation/cronograma/solicitudes/pendientes'),
    /** accion: aprobar | rechazar (comentario obligatorio) | retirar */
    responderSolicitud: (id, accion, comentario = null) =>
        fetchWithAuth(`substation/cronograma/solicitudes/${id}/${accion}`, { method: 'POST', body: json({ comentario }) }),
    deshacerPublicacion: (anio) =>
        fetchWithAuth(`substation/cronograma/publicaciones/deshacer?anio=${anio}`, { method: 'POST' }),
};

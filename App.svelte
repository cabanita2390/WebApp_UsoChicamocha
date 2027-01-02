<script>
  import { onMount, onDestroy } from "svelte";
  import { get } from "svelte/store";
  import Router, { location, replace } from "svelte-spa-router";
  import { wrap } from "svelte-spa-router/wrap";
  import { getPageTitle } from "./config/page-titles.js";
  import { puedeVerRuta } from "./config/route-access.js";
  import { guardarUltimaRuta, rutaParaRestaurar } from "./utils/preferencias.js";
  import MainLayout from "./components/layouts/MainLayout.svelte";
  import WorkOrderModal from "./components/shared/WorkOrderModal.svelte";
  import Login from "./components/views/Login.svelte";
  import UserManagement from "./components/views/UserManagement.svelte";
  import Loader from "./components/shared/Loader.svelte";
  import DashboardTabbed from "./components/views/DashboardTabbed.svelte";
  import WorkOrdersTabbed from "./components/views/WorkOrdersTabbed.svelte";
  import ConsolidadoTabbed from "./components/views/ConsolidadoTabbed.svelte";
  import OilManagement from "./components/views/OilManagement.svelte";
  import VehicleOilHistory from "./components/views/VehicleOilHistory.svelte";
  import MachineOilHistory from "./components/views/MachineOilHistory.svelte";
  import MotoCambioAceiteHistorial from "./components/views/MotoCambioAceiteHistorial.svelte";
  import MotoCambioAceiteForm from "./components/views/MotoCambioAceiteForm.svelte";
  import InventoryTabbed from "./components/views/InventoryTabbed.svelte";
  import FuelTabbed from "./components/views/FuelTabbed.svelte";
  import SubestacionesTabbed from "./components/views/SubestacionesTabbed.svelte";
  import SubestacionesConfiguracion from "./components/views/subestaciones/SubestacionesConfiguracion.svelte";
  import ConjuntoPagina from "./components/views/subestaciones/config/ConjuntoPagina.svelte";
  import DisciplinaPagina from "./components/views/subestaciones/config/DisciplinaPagina.svelte";
  import EstacionPagina from "./components/views/subestaciones/config/EstacionPagina.svelte";
  import EquipoPagina from "./components/views/subestaciones/config/EquipoPagina.svelte";
  import TipoEquipoPagina from "./components/views/subestaciones/config/TipoEquipoPagina.svelte";
  import PorRevisarPagina from "./components/views/subestaciones/config/PorRevisarPagina.svelte";
  import FuelHistory from "./components/views/FuelHistory.svelte";
  import FuelPerformanceHistory from "./components/views/FuelPerformanceHistory.svelte";
  import DocumentErrorModal from "./components/shared/DocumentErrorModal.svelte";
  import { auth } from "./stores/auth.js";
  import {
    ui,
    notificationCount,
    addNotification,
    notificationMessages,
    removeNotification,
    visibleAlertCount,
  } from "./stores/ui.js";
  import { data } from "./stores/data.js";
  import {
    initializeWebSocketNotifications,
    disconnectFromWebSocket,
    wsNotificationService,
    setWebSocketSoundNeedsActivation,
    soundNeedsActivation,
    activateSound as activateWebSocketSound,
  } from "./composables/useWebSocketNotifications.js";
  import {
    startAutoRefresh,
    stopAutoRefresh,
    toggleAutoRefresh,
    isAutoRefreshEnabled,
    isAutoRefreshActive,
  } from "./composables/useAutoRefresh.js";
  import { syncPreventiveAlertsFromServer } from "./composables/useAlerts.js";
  import fetchWithAuth from "./stores/api.js";
  import { preventiveAlerts, preventiveAlertCount } from "./stores/ui.js";
  import ImageCarouselModal from "./components/shared/ImageCarouselModal.svelte";

  // --- ROUTES DEFINITION ---
  // Las rutas de RUTAS_SOLO_ADMIN se protegen aquí, no solo en el Sidebar: la URL abre la
  // página aunque el enlace esté oculto (ver handleConditionsFailed).
  const soloSiPuedeVer = (component) =>
    wrap({
      component,
      conditions: [(detail) => puedeVerRuta(detail.location, get(auth).currentUser?.role)],
    });

  const routes = {
    "/": DashboardTabbed,
    "/users": soloSiPuedeVer(UserManagement),
    "/inventory": InventoryTabbed,
    "/work-orders": WorkOrdersTabbed,
    "/consolidado": ConsolidadoTabbed,
    "/oil-management": OilManagement,
    "/vehicle-oil-history/:placa": VehicleOilHistory,
    "/machine-oil-history/:machineId/:tipo": MachineOilHistory,
    "/moto-oil-history/:placa": MotoCambioAceiteHistorial,
    "/moto-oil-change": MotoCambioAceiteForm,
    "/fuel": FuelTabbed,
    "/fuel-history/:tipoElemento/:id": FuelHistory,
    "/fuel-performance-history/:tipoElemento/:id": FuelPerformanceHistory,
    "/subestaciones": SubestacionesTabbed,
    "/subestaciones/configuracion": soloSiPuedeVer(SubestacionesConfiguracion),
    "/subestaciones/configuracion/conjunto/:id": soloSiPuedeVer(ConjuntoPagina),
    "/subestaciones/configuracion/disciplina/:codigo": soloSiPuedeVer(DisciplinaPagina),
    "/subestaciones/configuracion/estacion/:id": soloSiPuedeVer(EstacionPagina),
    "/subestaciones/configuracion/equipo/:id": soloSiPuedeVer(EquipoPagina),
    "/subestaciones/configuracion/tipo-equipo/:id": soloSiPuedeVer(TipoEquipoPagina),
    "/subestaciones/configuracion/por-revisar": soloSiPuedeVer(PorRevisarPagina),
  };

  function handleActivateSound() {
    console.log(
      "🔊 [AUDIO] Activando sonido WebSocket por click del usuario...",
    );

    activateWebSocketSound();

    // Update the WebSocket sound activation state
    setWebSocketSoundNeedsActivation(false);

    console.log("Contexto de audio WebSocket activado por el usuario.");
  }

  function handleActivateSoundKey(event) {
    if (event.key === "Enter" || event.key === " ") {
      handleActivateSound();
    }
  }

  // 📢 Cargar alertas preventivas automáticamente al iniciar sesión o recargar página
  async function loadInitialAlerts() {
    console.log("📢 [APP] Cargando alertas iniciales al iniciar sesión...");
    // recalculate=true: fuerza un recálculo completo en el servidor antes de leer,
    // para reflejar la fecha actual (ej. algo que venció desde la última vez).
    await syncPreventiveAlertsFromServer(true);
  }

  let unsubscribeAuth;
  let wsInitialized = false;
  let rutaRestaurada = false;
  let gestoPendiente = false;

  // --- LIFECYCLE HOOKS ---
  onMount(async () => {
    console.log("🚀 [APP] Iniciando aplicación...");
    const isAuthenticated = await auth.checkAuth();
    console.log(
      "🚀 [APP] Estado de autenticación:",
      isAuthenticated ? "AUTENTICADO" : "NO AUTENTICADO",
    );

    if (isAuthenticated) {
      console.log(
        "🚀 [APP] Usuario autenticado en onMount - La suscripción iniciará los servicios.",
      );
    } else {
      console.log("🚀 [APP] Usuario no autenticado - mostrando login");
    }

    unsubscribeAuth = auth.subscribe((value) => {
      console.log(
        "🚀 [APP] Cambio en estado de auth:",
        value.isAuthenticated ? "AUTENTICADO" : "NO AUTENTICADO",
      );

      if (value.isAuthenticated) {
        console.log("🚀 [APP] Usuario autenticado - Verificando servicios...");

        // Reabre la última sección usada (solo si se entró por la raíz y el rol puede verla).
        if (!rutaRestaurada) {
          rutaRestaurada = true;
          const destino = rutaParaRestaurar(localStorage, get(location), value.currentUser?.role, puedeVerRuta);
          if (destino) replace(destino);
        }

        // Sonido ya activado en otra sesión: no se pregunta; el navegador exige un gesto, y el primero vale.
        if (!get(soundNeedsActivation) && !gestoPendiente) {
          gestoPendiente = true;
          const alPrimerGesto = () => {
            gestoPendiente = false;
            activateWebSocketSound();
            window.removeEventListener("pointerdown", alPrimerGesto);
            window.removeEventListener("keydown", alPrimerGesto);
          };
          window.addEventListener("pointerdown", alPrimerGesto);
          window.addEventListener("keydown", alPrimerGesto);
        }

        // ✅ ALERTAS HABILITADAS
        loadInitialAlerts().catch(err => console.error("Error en loadInitialAlerts:", err));

        // ✅ WebSocket HABILITADO
        if (!wsInitialized) {
          wsInitialized = true;
          console.log("🚀 [APP] Inicializando WebSocket notifications...");
          initializeWebSocketNotifications();

          // ✅ WebSocket conectado - alertas vienen por useWebSocketNotifications
        }

        // ✅ AUTO-REFRESH HABILITADO
        if (!get(isAutoRefreshActive)) {
          startAutoRefresh();
        }
      } else {
        console.log("🚀 [APP] Usuario desconectado - cerrando streams WebSocket");
        wsInitialized = false;
        rutaRestaurada = false;
        disconnectFromWebSocket();
        stopAutoRefresh();

        // Resetear alertas y notificaciones
        preventiveAlerts.set([]);
        preventiveAlertCount.set(0);
        visibleAlertCount.set(0);
        notificationMessages.set([]);
        console.log("🧹 [APP] Alertas y notificaciones limpiadas al cerrar sesión");
      }
    });
  });

  onDestroy(() => {
    if (unsubscribeAuth) unsubscribeAuth();
    disconnectFromWebSocket();
    stopAutoRefresh();
  });

  // --- EVENT HANDLERS ---

  /** Lo que dijo el servidor cuando el área ya tiene una orden sin ejecutar (409): la ventana pide confirmar. */
  let avisoOrdenDuplicada = '';
  let errorOrden = '';

  async function handleCreateWorkOrder(event) {
    avisoOrdenDuplicada = '';
    errorOrden = '';
    ui.setSaving(true);
    try {
      await data.createWorkOrder(event.detail);
      ui.closeWorkOrderModal();
    } catch (err) {
      if (err.status === 409) {
        avisoOrdenDuplicada = err.message;
        return;
      }
      console.error("Error creating work order:", err);
      errorOrden = `No se pudo crear la orden: ${err.message}`;
    } finally {
      ui.setSaving(false);
    }
  }

  function handleConditionsFailed() {
    addNotification({ id: Date.now(), text: "No tienes permiso para ver esa página." });
    replace("/");
  }

  function handleCancelWorkOrder() {
    avisoOrdenDuplicada = '';
    errorOrden = '';
    ui.closeWorkOrderModal();
  }

  async function handleCreateVehicleWorkOrder(event) {
    avisoOrdenDuplicada = '';
    errorOrden = '';
    ui.setSaving(true);
    try {
      await data.createVehicleWorkOrder(event.detail);
      ui.closeVehicleWorkOrderModal();
      addNotification({ id: Date.now(), text: 'Orden de trabajo de vehículo creada.' });
    } catch (err) {
      if (err.status === 409) {
        avisoOrdenDuplicada = err.message;
        return;
      }
      console.error("Error creating vehicle work order:", err);
      errorOrden = `No se pudo crear la orden: ${err.message}`;
    } finally {
      ui.setSaving(false);
    }
  }

  function handleCancelVehicleWorkOrder() {
    avisoOrdenDuplicada = '';
    errorOrden = '';
    ui.closeVehicleWorkOrderModal();
  }

  // Handle route loaded event to fetch data
  $: browserTabTitle = getPageTitle($location);

  function routeLoaded(event) {
    console.log("Route loaded:", event.detail.location);
    const location = event.detail.location;
    if (get(auth).isAuthenticated) guardarUltimaRuta(localStorage, location);

    // Fetch data based on route and update current view
    if (location === "/" || location === "") {
      ui.setCurrentView("dashboard");
      data.fetchDashboardData();
    } else if (location.includes("/users")) {
      ui.setCurrentView("users");
      data.fetchUsers();
    } else if (location.includes("/inventory")) {
      ui.setCurrentView("inventory");
      data.fetchMachines();
      data.fetchVehicles();
      data.fetchMotos();
    } else if (location.includes("/work-orders")) {
      ui.setCurrentView("work-orders");
      // Solo se precarga la pestaña por defecto (Maquinaria). Vehículos/Motos
      // los pide WorkOrdersTabbed.svelte al cambiar de pestaña, ya filtrados
      // por soloMotos — precargar aquí sin filtro corría en carrera contra ese
      // fetch filtrado y, según el timing de red, terminaba pisándolo con datos
      // sin filtrar (bug real detectado probando en navegador).
      data.fetchWorkOrders();
    } else if (location.includes("/consolidado")) {
      ui.setCurrentView("consolidado");
      data.fetchConsolidadoData();
    } else if (location.includes("/oil-management")) {
      ui.setCurrentView("oil-management");
      data.fetchOils();
    } else if (location.includes("/vehicle-oil-history")) {
      ui.setCurrentView("vehicle-oil-history");
    } else if (location.includes("/machine-oil-history")) {
      ui.setCurrentView("machine-oil-history");
    } else if (location.includes("/moto-oil-history")) {
      ui.setCurrentView("moto-oil-history");
    } else if (location.includes("/moto-oil-change")) {
      ui.setCurrentView("moto-oil-change");
      data.fetchMotos();
      data.fetchOils();
    } else if (location.includes("/fuel-performance-history")) {
      ui.setCurrentView("fuel-performance-history");
    } else if (location.includes("/fuel-history")) {
      ui.setCurrentView("fuel-history");
    } else if (location.includes("/fuel")) {
      ui.setCurrentView("fuel");
      // Cada pestaña dispara su propio fetch de forma perezosa (patrón WorkOrdersTabbed),
      // implementado en Tasks 18-24 a medida que existen las funciones fetchFuelX en data.js.
    }
  }
</script>

<svelte:head>
  <title
    >{$visibleAlertCount > 0 ? `(${$visibleAlertCount}) ` : ""}{browserTabTitle}</title
  >
</svelte:head>

{#if $soundNeedsActivation && $auth.isAuthenticated}
  <div
    class="sound-activation-overlay"
    on:click={handleActivateSound}
    on:keydown={handleActivateSoundKey}
    role="button"
    tabindex="0"
  >
    <div class="message-box">
      <h2>Activar Sonido</h2>
      <p>
        Haga clic en cualquier lugar para habilitar las notificaciones de
        sonido.
      </p>
    </div>
  </div>
{/if}

{#if $ui.isSaving}
  <div class="overlay">
    <Loader />
  </div>
{/if}

<DocumentErrorModal />

{#if $auth.isRefreshing}
  <div class="overlay">
    <div class="refresh-indicator">
      <Loader />
      <p>Renovando sesión...</p>
    </div>
  </div>
{/if}

{#if !$auth.isAuthenticated}
  <Login />
{:else}
  <MainLayout
    isAutoRefreshEnabled={$isAutoRefreshEnabled}
    isAutoRefreshActive={$isAutoRefreshActive}
    on:toggleAutoRefresh={toggleAutoRefresh}
  >
    <Router {routes} on:routeLoaded={routeLoaded} on:conditionsFailed={handleConditionsFailed} />
  </MainLayout>

  {#if $ui.showWorkOrderModal}
    <WorkOrderModal
      rowData={$ui.selectedRowData}
      columnDef={$ui.selectedColumnDef}
      currentUser={$auth.currentUser?.name}
      avisoDuplicada={avisoOrdenDuplicada}
      error={errorOrden}
      on:createWorkOrder={handleCreateWorkOrder}
      on:cancel={handleCancelWorkOrder}
    />
  {/if}

  {#if $ui.showVehicleWorkOrderModal}
    <WorkOrderModal
      assetType="vehicle"
      rowData={$ui.selectedVehicleRowData}
      columnDef={$ui.selectedVehicleColumnDef}
      currentUser={$auth.currentUser?.name}
      avisoDuplicada={avisoOrdenDuplicada}
      error={errorOrden}
      on:createVehicleOrder={handleCreateVehicleWorkOrder}
      on:cancel={handleCancelVehicleWorkOrder}
    />
  {/if}

  {#if $ui.showImageModal}
    <ImageCarouselModal
      imageUrls={$ui.imageModalUrls}
      isLoading={$ui.isImageModalLoading}
      on:close={ui.closeImageModal}
    />
  {/if}
{/if}

<style>
  .overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background-color: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 9999;
  }
  .refresh-indicator {
    display: flex;
    flex-direction: column;
    align-items: center;
    color: white;
    font-size: 14px;
  }

  .sound-activation-overlay {
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background-color: rgba(0, 0, 0, 0.7);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 10000;
    cursor: pointer;
    color: white;
  }
  .message-box {
    padding: 24px 48px;
    background: #e0e0e0;
    color: #000;
    border: 2px outset #c0c0c0;
    font-size: 14px;
    text-align: center;
    font-family: "MS Sans Serif", "Tahoma", sans-serif;
  }
  .message-box h2 {
    margin: 0 0 12px 0;
  }
</style>

import { writable, get } from 'svelte/store';
import { auth } from '../stores/auth.js';
import { data } from '../stores/data.js';
import { ui, addNotification, addPreventiveAlert } from '../stores/ui.js';
import { ejecucionCambio, ordenCambio } from '../stores/subestacionesEventos.js';
import { ordenFlotaCambio, inspeccionFlotaCambio } from '../stores/flotaEventos.js';
import { log, warn } from '@/lib/logger.js';
import { sonidoYaActivado, recordarSonido } from '../utils/preferencias.js';

// Import SockJS and STOMP for browser environment
import SockJS from 'sockjs-client';
import { Client as StompClient } from '@stomp/stompjs';

// WebSocket configuration
const WS_CONFIG = {
  protocol: window.location.protocol === 'https:' ? 'https:' : 'http:',
  host: window.location.hostname,
  port: window.location.port || (window.location.protocol === 'https:' ? 443 : 80),
  path: '/ws',
  reconnectDelay: 5000,
  heartbeatDelay: 30000
};

// Notification topics (STOMP subscriptions from backend)
const NOTIFICATION_TOPICS = {
  INSPECTION: '/topic/notifications/inspection',
  DATA_UPDATE: '/topic/notifications/data-update',
  OIL_CHANGE: '/topic/notifications/oil-change',
  CONNECTION: '/topic/notifications/connection',
  SOAT_RUNT: '/topic/notifications/soat-runt',
  ALERTS: '/topic/alerts',
  UNIFIED_ALERTS: '/topic/alerts/unified',
  SUBESTACIONES_EJECUCIONES: '/topic/subestaciones/ejecuciones',
  SUBESTACIONES_ORDENES: '/topic/subestaciones/ordenes'
};

// Notification types
export const NOTIFICATION_TYPES = {
  INSPECTION: 'inspection',
  DATA_UPDATE: 'data-update',
  SOAT_RUNT: 'soat-runt',
  OIL_CHANGE: 'oil-change'
};

// WebSocket notification service store
export const wsNotificationService = writable({
  isConnected: false,
  connection: null,
  stompClient: null,
  type: 'sockjs-stomp',
  isReconnecting: false,
  subscriptions: new Map(),
  connectionStats: {
    connectTime: null,
    reconnectAttempts: 0,
    messageCount: 0,
    lastError: null
  }
});

// WebSocket sound activation state store
// Si el usuario ya lo activó antes, no se vuelve a preguntar en cada recarga (se recuerda en localStorage).
export const soundNeedsActivation = writable(!sonidoYaActivado(typeof localStorage !== 'undefined' ? localStorage : null));

// Set sound activation status (WebSocket)
export function setWebSocketSoundNeedsActivation(needsActivation) {
  if (!needsActivation) recordarSonido(typeof localStorage !== 'undefined' ? localStorage : null);
  soundNeedsActivation.set(needsActivation);
}

// WebSocket connections - PERSISTENT
let sockJSConnection = null;
let stompClient = null;
let heartbeatIntervalId = null;
let messageCount = 0; // Local counter para evitar actualizar store constantemente

// Audio context for WebSocket sounds
let audioCtx = null;

// WebSocket URL builder
function buildWebSocketUrl() {
  const BASE_URL = import.meta.env.VITE_API_BASE_URL;

  // Use the backend URL from environment variables
  // SockJS expects HTTP/HTTPS URLs (not ws:// or wss://)
  const baseUrl = BASE_URL.replace(/\/$/, ''); // Remove trailing slash
  const wsPath = '/ws';

  return `${baseUrl}${wsPath}`;
}

// Initialize WebSocket notifications with SockJS + STOMP
export function initializeWebSocketNotifications() {
  const token = localStorage.getItem('accessToken');

  if (!token) {
    warn("❌ [WEBSOCKET] No se puede inicializar: falta el token.");
    return;
  }

  connectSockJS(token);
  activateSound();
}

// Debug connection status - solo errores y eventos críticos
function logConnectionStatus(event, data) {
  // Solo log eventos críticos y errores para evitar spam
  const criticalEvents = ['STOMP_CONNECT', 'STOMP_DISCONNECT', 'STOMP_ERROR', 'STOMP_PROTOCOL_ERROR', 'SOCKJS_ERROR', 'SOCKJS_CLOSE'];
  if (criticalEvents.includes(event)) {
    const timestamp = new Date().toLocaleTimeString();
    log(`🔍 [WEBSOCKET] [${timestamp}] ${event}:`, data);
  }
}

// 🔴 NUEVO: Limpiar todas las subscriptions activas
function cleanupSubscriptions() {
  wsNotificationService.update(state => {
    if (state.subscriptions && state.subscriptions.size > 0) {
      // Unsubscribe de cada topic
      state.subscriptions.forEach((subscription, topic) => {
        try {
          if (subscription && subscription.unsubscribe) {
            subscription.unsubscribe();
          }
        } catch (error) {
          warn(`⚠️ [WEBSOCKET] Error al unsubscribir de ${topic}:`, error);
        }
      });

      // Limpiar el Map
      state.subscriptions.clear();
    }
    return state;
  });
}

// WebSocket connection with SockJS + STOMP.
// Cada intento (el primero y cada reconexión automática de STOMP) abre un SockJS NUEVO: un SockJS
// cerrado no se puede reabrir. Antes la fábrica devolvía siempre la misma instancia, así que después
// de cualquier corte (redespliegue o reinicio del backend, el PC que se suspende, cambio de red) la web
// quedaba desconectada para siempre y las vistas de subestaciones dejaban de actualizarse solas.
function connectSockJS(token) {
  // Ya hay un cliente activo (conectado o reintentando solo): no abrir otro.
  if (stompClient && stompClient.active) {
    return;
  }

  const wsUrl = buildWebSocketUrl();
  let conectadoAntes = false;

  const client = new StompClient({
    webSocketFactory: function() {
      sockJSConnection = new SockJS(wsUrl);
      return sockJSConnection;
    },
    connectHeaders: {
      'Authorization': `Bearer ${token}`
    },
    reconnectDelay: WS_CONFIG.reconnectDelay,
    // El token pudo renovarse desde el primer intento.
    beforeConnect: () => {
      const actual = localStorage.getItem('accessToken') || token;
      client.connectHeaders = { 'Authorization': `Bearer ${actual}` };
    },
    // Silenciar debug de STOMP (spam en consola); solo errores.
    debug: function (str) {
      if (str.includes('ERROR') || str.includes('error')) {
        warn('STOMP DEBUG:', str);
      }
    },
    onConnect: () => {
      logConnectionStatus("STOMP_CONNECT", "Conectado exitosamente a STOMP");
      updateConnectionStatus(true);
      subscribeToAllTopics();
      if (conectadoAntes) {
        // Lo que pasó mientras no había conexión no llegó: las vistas abiertas recargan una vez.
        ejecucionCambio.set({ tipo: 'RECONEXION', recibido: Date.now() });
        ordenCambio.set({ tipo: 'RECONEXION', recibido: Date.now() });
        ordenFlotaCambio.set({ tipo: 'RECONEXION', recibido: Date.now() });
        inspeccionFlotaCambio.set({ tipo: 'RECONEXION', recibido: Date.now() });
      }
      conectadoAntes = true;
    },
    onWebSocketClose: (event) => {
      logConnectionStatus("SOCKJS_CLOSE", { code: event?.code, reason: event?.reason });
      cleanupSubscriptions();
      updateConnectionStatus(false, client.active);
    },
    onWebSocketError: (error) => {
      logConnectionStatus("SOCKJS_ERROR", error);
      updateConnectionError(`SockJS Error: ${error?.message || error?.type || error}`);
    },
    onDisconnect: (frame) => {
      logConnectionStatus("STOMP_DISCONNECT", frame);
      cleanupSubscriptions();
      updateConnectionStatus(false);
    },
    onStompError: function(frame) {
      logConnectionStatus("STOMP_PROTOCOL_ERROR", {
        headers: frame.headers,
        body: frame.body
      });
      console.error('❌ [WEBSOCKET] Error de protocolo STOMP:', frame);
      updateConnectionError(`Protocolo STOMP Error: ${frame.body}`);
    }
  });
  stompClient = client;

  try {
    client.activate();
  } catch (error) {
    console.error('❌ [WEBSOCKET] Error activando cliente STOMP:', error);
    updateConnectionError(`Activación STOMP Error: ${error.message}`);
  }
}

// Update connection status with error tracking
function updateConnectionStatus(isConnected, isReconnecting = false) {
  wsNotificationService.update(state => {
    return {
      ...state,
      isConnected: isConnected,
      connection: sockJSConnection,
      stompClient: stompClient,
      isReconnecting: isReconnecting,
      connectionStats: {
        ...state.connectionStats,
        connectTime: isConnected ? new Date().toISOString() : state.connectionStats.connectTime,
        lastError: isConnected ? null : state.connectionStats.lastError
      }
    };
  });
}

// Update connection error
function updateConnectionError(error) {
  console.error('💥 [WEBSOCKET] Error registrado:', error);

  wsNotificationService.update(state => ({
    ...state,
    connectionStats: {
      ...state.connectionStats,
      lastError: error
    }
  }));
}

// Subscribe to all notification topics
function subscribeToAllTopics() {
  const subscriptions = [
    {
      topic: NOTIFICATION_TOPICS.INSPECTION,
      type: NOTIFICATION_TYPES.INSPECTION,
      handler: handleInspectionMessage
    },
    {
      topic: NOTIFICATION_TOPICS.DATA_UPDATE,
      type: NOTIFICATION_TYPES.DATA_UPDATE,
      handler: handleDataUpdateMessage
    },
    {
      topic: NOTIFICATION_TOPICS.OIL_CHANGE,
      type: NOTIFICATION_TYPES.OIL_CHANGE,
      handler: handleOilChangeMessage
    },
    {
      topic: NOTIFICATION_TOPICS.SOAT_RUNT,
      type: NOTIFICATION_TYPES.SOAT_RUNT,
      handler: handleSoatRuntMessage
    },
    {
      topic: NOTIFICATION_TOPICS.CONNECTION,
      type: 'connection',
      handler: handleConnectionMessage
    },
    {
      topic: NOTIFICATION_TOPICS.ALERTS,
      type: 'alert',
      handler: handleAlertMessage
    },
    {
      topic: NOTIFICATION_TOPICS.UNIFIED_ALERTS,
      type: 'unified-alert',
      handler: handleUnifiedAlert
    },
    {
      topic: NOTIFICATION_TOPICS.SUBESTACIONES_EJECUCIONES,
      type: 'subestaciones-ejecucion',
      handler: handleSubestacionEjecucion
    },
    {
      topic: NOTIFICATION_TOPICS.SUBESTACIONES_ORDENES,
      type: 'subestaciones-orden',
      handler: handleSubestacionOrden
    }
  ];

  subscriptions.forEach(sub => {
    subscribeToTopic(sub.topic, sub.handler);
  });
}

// Subscribe to a specific topic
function subscribeToTopic(topic, handler) {
  if (!stompClient || !stompClient.connected) {
    warn(`⚠️ [WEBSOCKET] No se puede suscribir a ${topic}: cliente no conectado`);
    return;
  }

  try {
    const subscription = stompClient.subscribe(topic, (message) => {
      logConnectionStatus("STOMP_MESSAGE", {
        topic: topic,
        body: message.body,
        headers: message.headers
      });
      handleMessage(topic, message.body, handler);
    });

    // Store subscription
    wsNotificationService.update(state => {
      state.subscriptions.set(topic, subscription);
      return state;
    });

    logConnectionStatus("STOMP_SUBSCRIBE_SUCCESS", topic);

  } catch (error) {
    console.error(`❌ [WEBSOCKET] Error suscribiendo a ${topic}:`, error);
    logConnectionStatus("STOMP_SUBSCRIBE_ERROR", {
      topic: topic,
      error: error.message
    });
  }
}

// Send ping message
function sendPing() {
  sendWebSocketMessage('/app/ping', {
    timestamp: Date.now(),
    client: 'frontend'
  });
}

// Send message via STOMP
function sendWebSocketMessage(destination, body) {
  if (!stompClient || !stompClient.connected) {
    warn(`⚠️ [WEBSOCKET] No se puede enviar mensaje a ${destination}: cliente no conectado`);
    return;
  }

  try {
    stompClient.publish({
      destination: destination,
      body: JSON.stringify(body),
      headers: {}
    });
    logConnectionStatus("STOMP_PUBLISH_SUCCESS", destination);
  } catch (error) {
    console.error(`❌ [WEBSOCKET] Error enviando mensaje:`, error);
    logConnectionStatus("STOMP_PUBLISH_ERROR", {
      destination: destination,
      error: error.message
    });
  }
}

// Handle different message types
function handleMessage(topic, messageBody, handler) {
  try {
    let message = messageBody;

    // Try to parse as JSON, but handle plain strings gracefully
    if (typeof messageBody === 'string' && messageBody.trim()) {
      try {
        // Try JSON parsing first
        message = JSON.parse(messageBody);
      } catch (jsonError) {
        // If JSON parsing fails, treat as plain string
        message = messageBody;
      }
    }

    handler(message);

    // Incrementar contador local (evita actualizar store constantemente)
    messageCount++;

    // Actualizar stats en el store cada 10 mensajes para reducir actualización
    if (messageCount % 10 === 0) {
      wsNotificationService.update(state => ({
        ...state,
        connectionStats: {
          ...state.connectionStats,
          messageCount: messageCount
        }
      }));
    }

  } catch (error) {
    console.error(`❌ [WEBSOCKET] Error procesando mensaje:`, error);
  }
}

// Message handlers
function handleInspectionMessage(message) {
  if (message.type === 'stream_open' || message === 'stream_open') {
    return;
  }

  const machineInfo = message.machine ?
    `${message.machine.name} ${message.machine.model}` :
    'una máquina';

  addNotification({
    id: message.UUID || message.id || Date.now(),
    text: `¡IMPREVISTO EN ${machineInfo}!`
  });

  playNotificationSound();

  // Auto-refresh dashboard if on inspection view
  const currentView = get(ui).currentView;

  if (currentView === 'dashboard') {
    const dataState = get(data);
    data.fetchDashboardData(dataState.dashboard.currentPage, dataState.dashboard.pageSize);
  }
}

function handleDataUpdateMessage(message) {
  if (message.type === 'stream_open' || message === 'stream_open') {
    return;
  }

  const currentView = get(ui).currentView;
  const updateType = message.type || message;

  handleDataUpdate(currentView, updateType);
}

// Sin sonido ni toast: solo avisa a las vistas de subestaciones para que recarguen sus datos.
function handleSubestacionEjecucion(message) {
  if (!message || message.type === 'stream_open' || message === 'stream_open') {
    return;
  }
  ejecucionCambio.set({ ...message, recibido: Date.now() });
}

// Una orden de trabajo cambió: también sin sonido ni toast.
function handleSubestacionOrden(message) {
  if (!message || message.type === 'stream_open' || message === 'stream_open') {
    return;
  }
  ordenCambio.set({ ...message, recibido: Date.now() });
}

function handleOilChangeMessage(message) {
  if (message.type === 'stream_open' || message === 'stream_open') {
    return;
  }

  addNotification({
    id: message.id || Date.now(),
    text: message.message || 'Notificación de cambio de aceite'
  });
}

function handleSoatRuntMessage(message) {
  // DESHABILITADO: Las alertas SOAT/RUNT ya se generan como alertas preventivas en el servidor
  // No crear notificaciones simples duplicadas
  if (message.type === 'stream_open' || message === 'stream_open') {
    return;
  }
  // Las alertas preventivas se cargan desde el servidor - no crear notificaciones simples
}

function handleConnectionMessage(message) {
  // Silenciar logs de conexión
}

function handleAlertMessage(message) {
  if (message.type === 'stream_open' || message === 'stream_open') return;

  let alertData;

  // Si el mensaje es un string, es una notificación regular
  if (typeof message === 'string') {
    addNotification({
      id: Date.now(),
      text: message,
    });
    return;
  }

  // Si viene con propiedades de AlertDTO, es una alerta preventiva
  if (message.tipoAlerta && message.placa) {
    alertData = {
      id: message.id || Date.now(),
      placa: message.placa,
      tipoAlerta: message.tipoAlerta,
      descripcion: message.descripcion,
      fechaVencimiento: message.fechaVencimiento,
      fechaCreacion: message.fechaCreacion,
      estado: message.estado || 'ACTIVA',
      colorEstado: message.colorEstado || 'AMARILLO'
    };

    addPreventiveAlert(alertData);
  } else {
    // Fallback a notificación regular
    const text = message.message || message.text || 'Alerta del sistema';
    addNotification({
      id: message.id || Date.now(),
      text,
    });
  }
}

function handleUnifiedAlert(message) {
  if (message.type === 'stream_open' || message === 'stream_open') return;

  // Maneja tanto OilChangeAlertPayload como AlertDTO
  const alertData = {
    id: message.id || Date.now(),
    placa: message.placa,
    tipoAlerta: message.tipoAlerta,
    tipoMaquinaria: message.tipoMaquinaria || 'DOCUMENTO', // Para AlertDTO que no tiene tipoMaquinaria
    descripcion: message.descripcion,
    fechaVencimiento: message.fechaVencimiento,
    estado: message.estado || 'ACTIVA',
    colorEstado: message.colorEstado || 'AMARILLO',
    percentageUsed: message.percentageUsed
  };

  addPreventiveAlert(alertData);
}

// Heartbeat to maintain connection
function startHeartbeat() {
  stopHeartbeat();
  heartbeatIntervalId = setInterval(() => {
    if (stompClient && stompClient.connected) {
      sendPing();
    }
  }, WS_CONFIG.heartbeatDelay);
}

// Stop heartbeat
function stopHeartbeat() {
  if (heartbeatIntervalId !== null) {
    clearInterval(heartbeatIntervalId);
    heartbeatIntervalId = null;
  }
}

// Handle connection errors and reconnection
function handleConnectionError() {
  warn("⚠️ [WEBSOCKET] Error de conexión - intentando reconectar...");

  const currentState = get(wsNotificationService);
  const attempts = currentState.connectionStats.reconnectAttempts;

  if (attempts >= 3) {
    console.error("❌ [WEBSOCKET] Máximo número de intentos de reconexión alcanzado. Abandonando.");
    wsNotificationService.update(state => ({
      ...state,
      isReconnecting: false,
      connectionStats: {
        ...state.connectionStats,
        lastError: "Max reconnection attempts exceeded"
      }
    }));
    return;
  }

  wsNotificationService.update(state => ({
    ...state,
    isReconnecting: true,
    connectionStats: {
      ...state.connectionStats,
      reconnectAttempts: state.connectionStats.reconnectAttempts + 1
    }
  }));

  setTimeout(() => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      connectSockJS(token);
    } else {
      warn("⚠️ [WEBSOCKET] No hay token disponible para reconectar");
      wsNotificationService.update(state => ({
        ...state,
        isReconnecting: false
      }));
    }
  }, WS_CONFIG.reconnectDelay);
}

// Handle data updates (same logic as SSE)
function handleDataUpdate(currentView, message) {
  const dataState = get(data);

  // Órdenes de trabajo escucha estos avisos por su cuenta, sin importar la pestaña.
  if (message === 'orders-updated') ordenFlotaCambio.set({ tipo: message, recibido: Date.now() });
  if (typeof message === 'string' && message.endsWith('inspections-updated')) {
    inspeccionFlotaCambio.set({ tipo: message, recibido: Date.now() });
  }

  switch (message) {
    case 'inspections-updated':
      if (currentView === 'dashboard') {
        data.fetchDashboardData(dataState.dashboard.currentPage, dataState.dashboard.pageSize);
      }
      break;
    case 'machines-updated':
      if (currentView === 'inventory') {
        data.fetchMachines();
      }
      break;
    case 'users-updated':
      if (currentView === 'users') {
        data.fetchUsers();
      }
      break;
    case 'oil-changes-updated':
      if (currentView === 'consolidado') {
        data.fetchConsolidadoData();
      }
      break;
    case 'oil-change-alert-updated':
      // Refrescar consolidado cuando hay alerta de aceite
      if (currentView === 'consolidado') {
        data.fetchConsolidadoData();
      }
      break;
    case 'vehicle-inspections-updated':
      if (currentView === 'dashboard') {
        data.fetchVehicleInspections(dataState.vehicleInspections.currentPage, dataState.vehicleInspections.pageSize, { reload: true });
        data.fetchVehicles();
      } else if (currentView === 'inventory') {
        data.fetchVehicles();
      } else if (currentView === 'consolidado') {
        data.fetchVehicleMonitoring();
      }
      break;
    case 'moto-inspections-updated':
      if (currentView === 'dashboard') {
        data.fetchMotoInspections(dataState.motoInspections?.currentPage, dataState.motoInspections?.pageSize);
        data.fetchMotos();
      } else if (currentView === 'inventory') {
        data.fetchMotos();
      } else if (currentView === 'consolidado') {
        data.fetchMotoMonitoring();
      }
      break;
  }
}

// Disconnect from WebSocket
export function disconnectFromWebSocket() {
  stopHeartbeat();

  // 🔴 ACTUALIZADO: Usar función centralizada de cleanup
  cleanupSubscriptions();

  // También si está reintentando: si no, seguiría reconectando después de cerrar sesión.
  if (stompClient) {
    stompClient.deactivate();
  }

  stompClient = null;
  sockJSConnection = null;

  wsNotificationService.set({
    isConnected: false,
    connection: null,
    stompClient: null,
    type: null,
    isReconnecting: false,
    subscriptions: new Map(),
    connectionStats: {
      connectTime: null,
      reconnectAttempts: 0,
      messageCount: 0,
      lastError: null
    }
  });
}

// Audio functions - FIXED AUDIO CONTEXT
export function activateSound() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch(e) {
      console.error("❌ [AUDIO] Web Audio API no es soportada:", e.message);
      setWebSocketSoundNeedsActivation(false);
    }
  } else {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  }
}

export function playNotificationSound() {
  if (!audioCtx) {
    warn("⚠️ [AUDIO] El audio debe ser activado por un gesto del usuario.");
    return;
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  const now = audioCtx.currentTime;
  const duration = 0.8; // Sonido corto y limpio: 0.8 segundos

  // Usar solo 2-3 osciladores de alta calidad con mayor volumen
  const oscillators = [
    { type: "sine", freq: 1200, volume: 0.9 },
    { type: "sine", freq: 1800, volume: 0.7 },
    { type: "triangle", freq: 2400, volume: 0.5 }
  ];

  oscillators.forEach((oscConfig, index) => {
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.type = oscConfig.type;
    oscillator.frequency.setValueAtTime(oscConfig.freq, now);

    // Envolvente suave y profesional
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(oscConfig.volume, now + 0.05); // Ataque suave
    gainNode.gain.setValueAtTime(oscConfig.volume * 0.8, now + duration * 0.7); // Sostenimiento
    gainNode.gain.linearRampToValueAtTime(0, now + duration); // Decay limpio

    oscillator.start(now);
    oscillator.stop(now + duration);
  });

  // Añadir un segundo beep más corto para más impacto
  setTimeout(() => {
    const now2 = audioCtx.currentTime;
    const duration2 = 0.3;

    const oscillator2 = audioCtx.createOscillator();
    const gainNode2 = audioCtx.createGain();

    oscillator2.connect(gainNode2);
    gainNode2.connect(audioCtx.destination);

    oscillator2.type = "sine";
    oscillator2.frequency.setValueAtTime(2000, now2);
    oscillator2.frequency.linearRampToValueAtTime(1500, now2 + duration2);

    gainNode2.gain.setValueAtTime(0, now2);
    gainNode2.gain.linearRampToValueAtTime(0.8, now2 + 0.02);
    gainNode2.gain.linearRampToValueAtTime(0, now2 + duration2);

    oscillator2.start(now2);
    oscillator2.stop(now2 + duration2);
  }, 100);
}

export function getWebSocketSoundNeedsActivation() {
  return soundNeedsActivation;
}

export function getWebSocketConnectionStatus() {
  return wsNotificationService;
}

// Export legacy compatibility functions
export const initializeNotifications = initializeWebSocketNotifications;
export const disconnectFromAllStreams = disconnectFromWebSocket;
export const getSoundNeedsActivation = getWebSocketSoundNeedsActivation;
export const getConnectionStatus = getWebSocketConnectionStatus;

// Debug functions
export function getConnectionDebugInfo() {
  return {
    isConnected: get(wsNotificationService).isConnected,
    reconnectAttempts: get(wsNotificationService).connectionStats.reconnectAttempts,
    lastError: get(wsNotificationService).connectionStats.lastError,
    messageCount: get(wsNotificationService).connectionStats.messageCount,
    connectTime: get(wsNotificationService).connectionStats.connectTime,
    stompConnected: stompClient?.connected || false,
    sockJSReadyState: sockJSConnection?.readyState || 'undefined'
  };
}

export function forceReconnect() {
  disconnectFromWebSocket();
  setTimeout(() => {
    initializeWebSocketNotifications();
  }, 1000);
}

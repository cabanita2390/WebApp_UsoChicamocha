import { describe, it, expect, vi, beforeEach } from 'vitest';
import { get } from 'svelte/store';

// SockJS falso: cuenta cuántas instancias se abren.
const sockets = [];
vi.mock('sockjs-client', () => ({
  default: vi.fn(function (url) {
    this.url = url;
    this.readyState = 0;
    sockets.push(this);
  })
}));

// Cliente STOMP falso: guarda la configuración para disparar sus callbacks a mano.
const clientes = [];
vi.mock('@stomp/stompjs', () => ({
  Client: vi.fn(function (config) {
    Object.assign(this, config);
    this.active = false;
    this.connected = false;
    this.activate = vi.fn(() => { this.active = true; });
    this.deactivate = vi.fn(() => { this.active = false; });
    this.subscribe = vi.fn(() => ({ unsubscribe: vi.fn() }));
    clientes.push(this);
  })
}));

const { initializeWebSocketNotifications, disconnectFromWebSocket } = await import('../composables/useWebSocketNotifications.js');
const { ejecucionCambio, ordenCambio } = await import('../stores/subestacionesEventos.js');

describe('useWebSocketNotifications: reconexión', () => {
  beforeEach(() => {
    disconnectFromWebSocket();
    sockets.length = 0;
    clientes.length = 0;
    ejecucionCambio.set(null);
    ordenCambio.set(null);
    localStorage.setItem('accessToken', 'token-1');
  });

  it('cada intento de conexión abre un SockJS nuevo (uno cerrado no se puede reabrir)', () => {
    initializeWebSocketNotifications();
    const c = clientes[0];
    const primero = c.webSocketFactory();
    const segundo = c.webSocketFactory();
    expect(sockets).toHaveLength(2);
    expect(segundo).not.toBe(primero);
  });

  it('al reconectar avisa a las vistas de subestaciones para que recarguen; la primera conexión no', () => {
    initializeWebSocketNotifications();
    const c = clientes[0];
    c.connected = true;
    c.onConnect({ headers: {} });
    expect(get(ejecucionCambio)).toBeNull();

    c.onWebSocketClose({ code: 1006 });
    c.onConnect({ headers: {} });
    expect(get(ejecucionCambio)?.tipo).toBe('RECONEXION');
    expect(get(ordenCambio)?.tipo).toBe('RECONEXION');
  });

  it('reconecta con el token vigente, no con el del primer intento', () => {
    initializeWebSocketNotifications();
    const c = clientes[0];
    localStorage.setItem('accessToken', 'token-2');
    c.beforeConnect();
    expect(c.connectHeaders.Authorization).toBe('Bearer token-2');
  });

  it('no abre un segundo cliente mientras el primero sigue activo, y al cerrar sesión deja de reintentar', () => {
    initializeWebSocketNotifications();
    initializeWebSocketNotifications();
    expect(clientes).toHaveLength(1);

    const c = clientes[0];
    disconnectFromWebSocket();
    expect(c.deactivate).toHaveBeenCalled();
    initializeWebSocketNotifications();
    expect(clientes).toHaveLength(2);
  });
});

describe('useWebSocketNotifications: avisos de flota', () => {
  it('una orden y una inspección de flota avisan a Órdenes de trabajo; otro aviso no', async () => {
    const { ordenFlotaCambio, inspeccionFlotaCambio } = await import('../stores/flotaEventos.js');
    ordenFlotaCambio.set(null);
    inspeccionFlotaCambio.set(null);
    disconnectFromWebSocket();
    clientes.length = 0;
    localStorage.setItem('accessToken', 'token-1');
    initializeWebSocketNotifications();
    const c = clientes[0];
    c.connected = true;
    c.onConnect({ headers: {} });
    const recibir = c.subscribe.mock.calls.find(([t]) => t === '/topic/notifications/data-update')[1];

    recibir({ body: 'users-updated' });
    expect(get(ordenFlotaCambio)).toBeNull();
    expect(get(inspeccionFlotaCambio)).toBeNull();
    recibir({ body: 'orders-updated' });
    expect(get(ordenFlotaCambio).tipo).toBe('orders-updated');
    recibir({ body: 'moto-inspections-updated' });
    expect(get(inspeccionFlotaCambio).tipo).toBe('moto-inspections-updated');
  });
});

import { writable } from 'svelte/store';
import { jwtDecode } from "jwt-decode";
import { olvidarUltimaRuta } from "../utils/preferencias.js";

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

/** El rol sale del token firmado por el servidor ("ROLE_ADMIN" o "[ROLE_ADMIN]"), no de lo guardado en el navegador. */
export function rolDelToken(decodedPayload) {
  return (decodedPayload?.role || '').replace(/[\[\]']+/g, '').replace('ROLE_', '');
}

// Helper function to manage tokens and user data
function setSession(accessToken, refreshToken, decodedPayload, archivosToken) {
  const userRole = rolDelToken(decodedPayload);
  
  localStorage.setItem('accessToken', accessToken);
  if (refreshToken) {
    localStorage.setItem('refreshToken', refreshToken);
  }
  // Credencial para ver archivos de /uploads (ver conAccesoArchivo en api.js).
  if (archivosToken) {
    localStorage.setItem('archivosToken', archivosToken);
  }
  localStorage.setItem('userName', decodedPayload.sub);
  localStorage.setItem('userRole', userRole);

  return { name: decodedPayload.sub, role: userRole };
}

/**
 * Al terminar una sesión (salir, sesión vencida o token inválido) se vuelve al inicio y se olvida la última sección:
 * si no, la URL (#/subestaciones/configuracion/conjunto/2) sobrevive y el siguiente login, quizá de otro usuario u otro
 * rol, reabre esa misma página (front-test, 2026-12-23). replaceState no dispara hashchange: el Router se desmonta al
 * mostrar el login y al montarse de nuevo lee la URL limpia.
 */
function olvidarRuta() {
  olvidarUltimaRuta(typeof localStorage !== 'undefined' ? localStorage : null);
  if (typeof window !== 'undefined' && window.location.hash && window.location.hash !== '#/') {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  }
}

// Helper function to clear session data
function clearSession() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('archivosToken');
  localStorage.removeItem('userName');
  localStorage.removeItem('userRole');
}

function createAuthStore() {
  const { subscribe, set, update } = writable({
    isAuthenticated: false,
    currentUser: null,
    isRefreshing: false,
  });

  let tokenRefreshInterval = null;
  const TOKEN_REFRESH_CHECK_INTERVAL = 60000; // Chequear cada 1 minuto
  const TOKEN_REFRESH_THRESHOLD = 5 * 60 * 1000; // Refrescar si faltan 5 minutos para expirar

  function startTokenRefreshMonitor() {
    // Limpia cualquier intervalo anterior
    if (tokenRefreshInterval) {
      clearInterval(tokenRefreshInterval);
    }

    tokenRefreshInterval = setInterval(() => {
      const token = localStorage.getItem('accessToken');
      if (!token) return;

      try {
        const decodedPayload = jwtDecode(token);
        const expiryTime = decodedPayload.exp * 1000; // Convertir a milisegundos
        const now = Date.now();
        const timeUntilExpiry = expiryTime - now;

        // Si el token vence en menos de 5 minutos, refrescarlo ahora
        if (timeUntilExpiry < TOKEN_REFRESH_THRESHOLD && timeUntilExpiry > 0) {
          console.log(`⏰ Token vence en ${Math.floor(timeUntilExpiry / 1000)}s, refrescando proactivamente...`);
          refreshToken();
        }
      } catch (error) {
        console.error('Error al chequear expiración del token:', error);
      }
    }, TOKEN_REFRESH_CHECK_INTERVAL);
  }

  function stopTokenRefreshMonitor() {
    if (tokenRefreshInterval) {
      clearInterval(tokenRefreshInterval);
      tokenRefreshInterval = null;
      console.log('Monitor de refresh de token detenido');
    }
  }

  async function refreshToken() {
    console.log("Intentando renovar el token de acceso...");
    const storedRefreshToken = localStorage.getItem('refreshToken');
    if (!storedRefreshToken) {
      update(store => ({ ...store, isRefreshing: false }));
      return false;
    }

    try {
      const response = await fetch(`${BASE_URL}/api/v1/auth/token/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: storedRefreshToken }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Failed to refresh token, status: ${response.status}, body: ${errorBody}`);
      }

      const data = await response.json();
      if (!data.accessToken) {
        throw new Error('Invalid refresh response: "accessToken" field missing.');
      }

      const newAccessToken = data.accessToken;
      const newDecodedPayload = jwtDecode(newAccessToken);

      const currentUser = setSession(newAccessToken, storedRefreshToken, newDecodedPayload, data.archivosToken);
      set({ isAuthenticated: true, currentUser, isRefreshing: false });

      console.log(`✅ Token refrescado proactivamente. Próxima renovación en ~5min`);
      return true;

    } catch (error) {
      console.error("Refresh token failed:", error);
      clearSession();
      olvidarRuta();
      set({ isAuthenticated: false, currentUser: null, isRefreshing: false });
      return false;
    }
  }

  return {
    subscribe,
    login: async (username, password) => {
      try {
        const response = await fetch(`${BASE_URL}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });

        if (!response.ok) {
          console.error('Authentication error, Status:', response.status);
          throw new Error('Incorrect username or password.');
        }

        const data = await response.json();
        if (!data.status || !data.jwt || !data.refreshToken) {
          throw new Error(data.message || 'Login failed.');
        }

        const accessToken = data.jwt;
        const newRefreshToken = data.refreshToken;
        const decodedPayload = jwtDecode(accessToken);

        const userRole = rolDelToken(decodedPayload);

        // Los roles del sistema son 3: ADMIN y SUPERVISOR_OPERATIVO usan la web; OPERARIO solo la app móvil.
        const allowedRoles = ['ADMIN', 'SUPERVISOR_OPERATIVO'];
        if (!allowedRoles.includes(userRole)) {
          return { success: false, error: 'Acceso denegado. Usa la app móvil 📱' };
        }

        const currentUser = setSession(accessToken, newRefreshToken, decodedPayload, data.archivosToken);
        set({ isAuthenticated: true, currentUser, isRefreshing: false });

        // 🔄 NUEVO: Inicia monitor de refresh automático
        startTokenRefreshMonitor();

        return { success: true, error: null };

      } catch (err) {
        return { success: false, error: err.message };
      }
    },
    logout: () => {
      clearSession();
      olvidarRuta();
      stopTokenRefreshMonitor();
      set({ isAuthenticated: false, currentUser: null, isRefreshing: false });
    },
    checkAuth: async () => {
        const token = localStorage.getItem('accessToken');
        if (!token) {
            set({ isAuthenticated: false, currentUser: null, isRefreshing: false });
            return false;
        }

        try {
            const decodedPayload = jwtDecode(token);
            const isExpired = decodedPayload.exp * 1000 < Date.now();

            if (isExpired) {
                update(store => ({ ...store, isRefreshing: true }));
                console.log("Token de acceso expirado, intentando renovar...");
                return await refreshToken();
            }

            // Auditoría H-27: el rol viene del token; localStorage se podía editar desde la consola.
            const userRole = rolDelToken(decodedPayload);
            set({ isAuthenticated: true, currentUser: { name: decodedPayload.sub, role: userRole }, isRefreshing: false });

            // 🔄 NUEVO: Inicia monitor si no está activo
            if (!tokenRefreshInterval) {
                console.log('Iniciando monitor de refresh de token');
                startTokenRefreshMonitor();
            }

            return true;

        } catch (error) {
            // Nunca se escribe el token en la consola (H-27).
            console.warn('checkAuth: el token guardado no es válido, se cierra la sesión');
            clearSession();
            olvidarRuta();
            set({ isAuthenticated: false, currentUser: null, isRefreshing: false });
            return false;
        }
    },
    refreshToken,
    startTokenRefreshMonitor,
    stopTokenRefreshMonitor,
  };
}

export const auth = createAuthStore();

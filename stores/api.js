import { auth } from './auth';
import { documentErrorVisible } from './ui.js';

let isRefreshingToken = false;
let refreshTokenPromise = null;

function getTokenOrThrow() {
    const token = localStorage.getItem('accessToken');
    if (!token) {
        throw new Error('Sesión no válida. Por favor, inicie sesión de nuevo.');
    }
    return token;
}

function buildUrl(endpoint, version) {
    const BASE_URL = import.meta.env.VITE_API_BASE_URL;
    const apiVersion = version === undefined ? 'v1' : version;
    const path = apiVersion ? `/api/${apiVersion}/${endpoint}` : `/api/${endpoint}`;
    return `${BASE_URL}${path}`;
}

async function refreshTokenOnce() {
    console.warn('⚠️ Token expirado (401) - El monitor no refrescó a tiempo, intentando refrescar ahora...');
    try {
        if (!isRefreshingToken) {
            isRefreshingToken = true;
            refreshTokenPromise = auth.refreshToken();
        }
        const refreshSuccess = await refreshTokenPromise;
        isRefreshingToken = false;
        refreshTokenPromise = null;

        if (!refreshSuccess) {
            throw new Error('No se pudo renovar el token. Inicie sesión de nuevo.');
        }
        console.log('✅ Token refrescado en fallback, reintentando request...');
    } catch (refreshError) {
        console.error('Error al refrescar token:', refreshError);
        throw new Error('Su sesión ha expirado. Por favor, inicie sesión de nuevo.');
    }
}

export const MENSAJE_SIN_CONEXION =
    'No hay conexión con el servidor. Revise su conexión a internet e intente de nuevo.';

/**
 * fetch que traduce el fallo de red (servidor caído, sin internet, CORS) a un mensaje para
 * el usuario: el navegador solo da un TypeError "Failed to fetch".
 */
async function fetchConRed(url, init) {
    try {
        return await fetch(url, init);
    } catch (e) {
        if (e instanceof TypeError) {
            throw new Error(MENSAJE_SIN_CONEXION);
        }
        throw e;
    }
}

/** Mensaje en español cuando el servidor no explica el error (o responde una página HTML). */
export function mensajeGenerico(status) {
    if (status === 502 || status === 503 || status === 504) {
        return 'El servidor no está disponible en este momento. Intente de nuevo en unos minutos.';
    }
    if (status >= 500) return `Ocurrió un error en el servidor (código ${status}). Intente de nuevo.`;
    if (status === 404) return 'No se encontró lo que buscaba.';
    return `No se pudo completar la acción (código ${status}).`;
}

/** Un texto plano corto se muestra tal cual; HTML o textos largos no. */
function textoLegible(texto) {
    const t = texto?.trim();
    return t && t.length <= 300 && !t.startsWith('<') ? t : null;
}

async function fetchWithAuth(endpoint, options = {}, retryCount = 0) {
    const MAX_RETRIES = 1;
    const token = getTokenOrThrow();

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

    const defaultHeaders = {
        'Authorization': `Bearer ${token}`,
        ...(isFormData ? {} : { 'Content-Type': 'application/json; charset=UTF-8' })
    };

    const response = await fetchConRed(buildUrl(endpoint, options.version), {
        ...options,
        headers: { ...defaultHeaders, ...options.headers }
    });

    if (response.status === 403) {
        throw new Error('No tiene permisos para realizar esta acción.');
    }

    // 🔴 FALLBACK: Si llega un 401 (no debería, pero es failsafe)
    if (response.status === 401 && retryCount < MAX_RETRIES) {
        await refreshTokenOnce();
        return fetchWithAuth(endpoint, options, retryCount + 1);
    }

    const responseText = await response.text();

    if (!response.ok) {
        let message = mensajeGenerico(response.status);
        let body = null;
        if (responseText && responseText.trim()) {
            try {
                const parsed = JSON.parse(responseText);
                if (parsed && typeof parsed === 'object') {
                    body = parsed;
                    if (typeof parsed.message === 'string' && parsed.message.trim()) {
                        message = parsed.message.trim();
                    } else if (typeof parsed.error === 'string' && parsed.error.trim()) {
                        message = parsed.error.trim();
                    }
                }
            } catch {
                // Texto plano corto del backend sí; una página HTML (502 del proxy) no se muestra (H-28).
                message = textoLegible(responseText) ?? mensajeGenerico(response.status);
            }
        }
        const err = new Error(message);
        err.status = response.status;
        err.body = body;
        throw err;
    }

    if (response.status === 204 || !responseText) {
        return null;
    }

    try {
        return JSON.parse(responseText);
    } catch (e) {
        throw new Error("La respuesta del servidor no es un JSON válido.");
    }
}

/**
 * El nombre del archivo que manda el back en Content-Disposition (filename*=UTF-8''… o filename="…"),
 * o null si no viene.
 * @param {string|null|undefined} cabecera
 */
export function nombreDeDescarga(cabecera) {
    if (!cabecera) return null;
    const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera);
    if (utf8) {
        try {
            return decodeURIComponent(utf8[1].trim().replace(/^"|"$/g, ''));
        } catch {
            // Mal codificado: se prueba con el nombre simple.
        }
    }
    const simple = /filename="?([^";]+)"?/i.exec(cabecera);
    return simple ? simple[1].trim() : null;
}

/** El mensaje que manda el back en una respuesta de error (JSON con message/mensaje o texto corto). */
async function motivoDelError(response) {
    try {
        const texto = (await response.text())?.trim();
        if (!texto) return null;
        try {
            const j = JSON.parse(texto);
            return j?.message || j?.mensaje || j?.detail || null;
        } catch {
            return textoLegible(texto);
        }
    } catch {
        return null;
    }
}

/**
 * Descarga un archivo binario (ej. exports a Excel) reutilizando la autenticación,
 * el refresh de token en 401 y el manejo de 403 del resto de la app.
 * @param {string} endpoint - Ruta relativa, misma convención que fetchWithAuth (ej. 'vehicle/export').
 * @param {string} filename - Nombre con el que se descarga si el back no manda uno (Content-Disposition).
 * @param {object} options - { version, headers, ...resto de opciones de fetch }.
 */
export async function download(endpoint, filename, options = {}, retryCount = 0) {
    const MAX_RETRIES = 1;
    const token = getTokenOrThrow();

    const response = await fetchConRed(buildUrl(endpoint, options.version), {
        method: 'GET',
        ...options,
        headers: { 'Authorization': `Bearer ${token}`, ...options.headers }
    });

    if (response.status === 403) {
        throw new Error('No tiene permisos para realizar esta acción.');
    }

    if (response.status === 401 && retryCount < MAX_RETRIES) {
        await refreshTokenOnce();
        return download(endpoint, filename, options, retryCount + 1);
    }

    if (!response.ok) {
        // El back explica el motivo ("No hay historial de rendimiento para este activo", "Falta el
        // filtro tipo"…): se muestra ese texto y no solo el código.
        const motivo = await motivoDelError(response);
        throw new Error(motivo || `Error ${response.status}: no se pudo descargar el archivo.`);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreDeDescarga(response.headers?.get?.('Content-Disposition')) || filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * /uploads/** ya no es público: la URL lleva la credencial de archivos (?k=) que entregan el
 * login y el refresh, porque <img src> y window.open no pueden enviar el header Authorization.
 * Las URL que no son de /uploads se devuelven igual.
 * @param {string} url
 */
export function conAccesoArchivo(url) {
    if (typeof url !== 'string' || !url.includes('/uploads/')) return url;
    // Respaldo: una sesión iniciada antes del cambio aún no tiene token de archivos hasta el
    // próximo refresco; el backend también acepta el access token en ?k=.
    const k = localStorage.getItem('archivosToken') || localStorage.getItem('accessToken');
    if (!k) return url;
    const limpia = url.replace(/([?&])k=[^&]*(&|$)/, (m, a, b) => (b ? a : '')).replace(/[?&]$/, '');
    return `${limpia}${limpia.includes('?') ? '&' : '?'}k=${encodeURIComponent(k)}`;
}

export function getFileUrl(relativePath) {
    if (!relativePath) return null;
    if (relativePath.startsWith('http')) return conAccesoArchivo(relativePath);
    const BASE_URL = import.meta.env.VITE_API_BASE_URL;
    // Los *DocumentStorageService del backend devuelven la ruta con "/" inicial
    // (ej. "/uploads/documents/fuel/..."), así que concatenar sin normalizar deja
    // una doble barra ("http://host//uploads/...") que Spring Security no matchea
    // contra el patrón "/uploads/**" (permitAll) y cae al fallback ADMIN-only,
    // devolviendo 403 en vez de servir el archivo.
    const base = BASE_URL.endsWith('/') ? BASE_URL.slice(0, -1) : BASE_URL;
    const path = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
    return conAccesoArchivo(`${base}${path}`);
}

/**
 * Abre un documento (SOAT, Tecnomecánica, foto de factura, etc.) en una pestaña nueva,
 * pero primero verifica que el archivo exista. Si no existe (o falla la verificación),
 * no abre ninguna pestaña: en su lugar muestra el modal de "documento no disponible"
 * (ver `documentErrorVisible` en stores/ui.js), dejando al usuario justo donde estaba.
 * @param {string} url - URL absoluta del documento (ya resuelta con getFileUrl si aplica).
 */
export async function openDocumentSafely(url) {
    if (!url) {
        documentErrorVisible.set(true);
        return;
    }
    url = conAccesoArchivo(url);

    try {
        const res = await fetch(url, { method: 'HEAD' });
        if (res.ok) {
            window.open(url, '_blank', 'noopener,noreferrer');
        } else {
            documentErrorVisible.set(true);
        }
    } catch {
        documentErrorVisible.set(true);
    }
}

export default fetchWithAuth;

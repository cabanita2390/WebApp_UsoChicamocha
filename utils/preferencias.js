/**
 * Lo que la web recuerda del usuario entre recargas (localStorage): si ya activó el sonido de las
 * notificaciones y la última sección en la que estuvo. `almacen` es `localStorage` (o uno de prueba).
 */
import { normalizeAppPath } from '../config/page-titles.js';

export const CLAVE_SONIDO = 'sonidoActivado';
export const CLAVE_ULTIMA_RUTA = 'ultimaRuta';

const leer = (almacen, clave) => {
    try { return almacen?.getItem(clave) ?? null; } catch { return null; }
};
const escribir = (almacen, clave, valor) => {
    try { valor == null ? almacen?.removeItem(clave) : almacen?.setItem(clave, valor); } catch { /* sin almacenamiento */ }
};

/** ¿El usuario ya eligió activar el sonido en este navegador? */
export const sonidoYaActivado = (almacen) => leer(almacen, CLAVE_SONIDO) === '1';
export const recordarSonido = (almacen) => escribir(almacen, CLAVE_SONIDO, '1');

/** Guarda la sección actual; la raíz («/», el inicio) y las rutas vacías no se guardan. */
export function guardarUltimaRuta(almacen, ruta) {
    const r = normalizeAppPath(ruta);
    if (r === '/' || r.startsWith('/login')) return;
    escribir(almacen, CLAVE_ULTIMA_RUTA, r);
}

export const olvidarUltimaRuta = (almacen) => escribir(almacen, CLAVE_ULTIMA_RUTA, null);

/**
 * La ruta a reabrir al entrar: solo si se abrió la raíz (no se pisa un enlace directo) y el usuario
 * puede verla. `puedeVer(ruta, rol)` es `puedeVerRuta` (config/route-access.js). Null = quedarse donde está.
 */
export function rutaParaRestaurar(almacen, rutaActual, rol, puedeVer) {
    if (normalizeAppPath(rutaActual) !== '/') return null;
    const guardada = leer(almacen, CLAVE_ULTIMA_RUTA);
    if (!guardada || guardada === '/') return null;
    const ruta = normalizeAppPath(guardada);
    return puedeVer(ruta, rol) ? ruta : null;
}

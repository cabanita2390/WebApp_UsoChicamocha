/**
 * La licencia de tránsito solo importa a quien maneja vehículos. El usuario no trae ninguna marca de
 * «conduce» (ni vehículos asignados): lo que lo dice es el rol. ADMIN administra y no maneja; el
 * supervisor operativo y el operario usan los módulos de flota (inspecciones, tanqueos, órdenes).
 */
export const ROLES_CON_LICENCIA = ['SUPERVISOR_OPERATIVO', 'OPERARIO'];

/**
 * @param {string} rol rol del usuario (con o sin "ROLE_")
 * @param {{licenseCategory?: string, licenseExpiry?: string, licenseDocumentUrl?: string}} [usuario]
 *   si ya tiene datos de licencia cargados, se muestran aunque el rol no los pida (no se esconden datos guardados).
 */
export function usaLicencia(rol, usuario = null) {
    const r = String(rol ?? '').replace(/^ROLE_/, '');
    const conDatos = !!(usuario?.licenseCategory || usuario?.licenseExpiry || usuario?.licenseDocumentUrl);
    return ROLES_CON_LICENCIA.includes(r) || conDatos;
}

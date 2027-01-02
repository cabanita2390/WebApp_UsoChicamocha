/**
 * Texto de una celda de vencimiento (SOAT, tecnomecánica, seguro, extintor), sin pasar por new Date() cuando ya se sabe
 * la fecha: new Date("05/03/2027") lee mes/día (3 de mayo) y new Date("2026-12") es medianoche UTC (30 de noviembre aquí).
 * @param {string | null | undefined} s dd/mm/aaaa, aaaa-mm-dd (con o sin hora) o aaaa-mm (el extintor solo tiene mes)
 */
export function fechaDeCelda(s) {
    if (!s) return 'N/A';
    const texto = String(s).trim();
    const mes = texto.match(/^(\d{4})-(\d{2})$/);
    if (mes) return `${mes[2]}/${mes[1]}`;
    const dia = texto.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
    if (dia) return `${dia[3]}/${dia[2]}/${dia[1]}`;
    return texto;
}

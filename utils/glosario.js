/**
 * Explicación de una línea de los términos técnicos que aparecen como etiqueta (Configuración, F18, visita).
 * Se muestran con el «?» de `components/shared/AyudaTermino.svelte`.
 */
export const GLOSARIO = {
    f18: 'Formato de hoja de vida de equipos (código F18-P01-M): ficha del equipo, sus componentes y su mantenimiento preventivo.',
    conjunto: 'Grupo de partes que se revisan juntas en una visita, por ejemplo Motores.',
    disciplina: 'Especialidad del mantenimiento: Civil, Eléctrico, Electromecánico.',
    frecuenciaBase: 'Cada cuánto se visita la estación por defecto.',
    componenteCritico: 'Pieza cuya falla detiene la estación.',
};

/** El texto de ayuda de un término, o vacío si no está en el glosario. */
export const ayudaDe = (termino) => GLOSARIO[termino] ?? '';

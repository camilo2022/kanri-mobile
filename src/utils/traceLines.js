/**
 * Líneas del trazo (largo y cantidad) de los settings de una orden (kanri-frontend/src/utils/traceLines.js). En settings
 * también vive la prioridad de Gestión de producción, así que puede llegar como objeto: solo cuentan las que traen `large`.
 */
const traceLines = (settings) =>
  (Array.isArray(settings) ? settings : Object.values(settings ?? {})).filter((item) => item && typeof item === 'object' && 'large' in item)

export default traceLines

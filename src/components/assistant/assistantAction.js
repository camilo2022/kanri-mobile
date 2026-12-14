/**
 * Reglas de la tarjeta de acción de Blessi (guía sección 6.5), aparte del dibujo para poder leerlas de un vistazo.
 * `values`: cantidades escritas por talla ({ [sizeId]: texto }); `observation`: el texto escrito.
 */
export const OBSERVATION_MAX = 255

// Pendiente con la hora de vencimiento ya pasada cuenta como vencida, aunque el servidor aún no lo haya dicho
export const isExpired = (action, now = Date.now()) => action.status === 'expired' || (action.status === 'pending' && !!action.expiresAt && Date.parse(action.expiresAt) <= now)

export const isPending = (action, now = Date.now()) => action.status === 'pending' && !isExpired(action, now)

export const editsQuantities = (action) => action.kind === 'approve' && action.editable.includes('quantities')

export const editsObservation = (action) => action.editable.includes('observation')

// Al rechazar el motivo siempre es obligatorio
export const needsObservation = (action) => action.observationRequired || action.kind === 'decline'

// Cantidad válida: entero, no vacía, no negativa y nunca más de lo enviado
export const quantityError = (size, text) => {
  if (text === '' || text == null) return 'Falta'
  if (!/^\d+$/.test(String(text))) return 'Inválida'
  if (Number(text) > size.sent) return `Máx. ${size.sent}`
  return null
}

export const canConfirm = (action, values, observation, now = Date.now()) => {
  if (!isPending(action, now)) return false
  if (editsQuantities(action) && action.sizes.some((size) => quantityError(size, values[size.sizeId]))) return false
  if (needsObservation(action) && !observation.trim()) return false
  return true
}

const STATUS = {
  confirmed: { label: 'Hecho', icon: 'check-circle', tone: 'green' },
  cancelled: { label: 'Cancelado', icon: 'slash', tone: 'gray' },
  expired: { label: 'Venció', icon: 'clock', tone: 'amber' },
  error: { label: 'No se pudo', icon: 'alert-circle', tone: 'red' },
}

/** Línea compacta del estado final: { label, icon, tone, text } (text es el resultado que manda el servidor). */
export const statusLine = (action, now = Date.now()) => {
  const status = isExpired(action, now) ? 'expired' : action.status
  const line = STATUS[status] ?? STATUS.error
  return { ...line, text: action.result || (status === 'expired' ? 'La tarjeta venció sin confirmarse.' : '') }
}

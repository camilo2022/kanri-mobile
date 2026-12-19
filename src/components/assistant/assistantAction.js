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

// Al rechazar o cancelar un traslado el motivo siempre es obligatorio
export const needsObservation = (action) => action.observationRequired || ['decline', 'cancel'].includes(action.kind)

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

// Las tarjetas de un mensaje: la lista (varios lotes) o, en mensajes anteriores a las listas, la tarjeta única
export const actionsOf = (message) => (message.actions?.length ? message.actions : message.action ? [message.action] : [])

// Más de 5 tarjetas se muestran como un solo panel con una fila por lote; con 5 o menos, tarjetas normales
export const PANEL_AFTER = 5
export const usesPanel = (actions) => actions.length > PANEL_AFTER

export const pendingActions = (actions) => actions.filter((action) => action.status === 'pending')

export const replaceAction = (actions, updated) => actions.map((action) => (action.ticket === updated.ticket ? updated : action))

const ROW_STATES = { pending: 'Pendiente', confirmed: 'Confirmada', cancelled: 'Cancelada', expired: 'Vencida, pídela de nuevo', error: 'Error' }

export const rowState = (action) => ROW_STATES[action.status] ?? ROW_STATES.error

// La pregunta antes de confirmar todas: «¿Programar 12 lotes?», «¿Quitar la fecha a 3 lotes?» o «¿Aprobar 8 lotes?»
export const bulkQuestion = (kind, count) => {
  const lots = `${count} ${count === 1 ? 'lote' : 'lotes'}`
  if (kind === 'lot_unschedule') return `¿Quitar la fecha a ${lots}?`
  if (kind === 'lot_approve') return `¿Aprobar ${lots}?`
  return `¿Programar ${lots}?`
}

export const bulkTitle = (kind) => {
  if (kind === 'lot_unschedule') return 'Fechas por quitar'
  if (kind === 'lot_approve') return 'Lotes por aprobar'
  return 'Lotes por programar'
}

// El resumen de confirmar todas (o cancelar todas): cuántas se hicieron y, de las que fallaron, el lote y el motivo
export const runSummary = (rows) => ({
  done: rows.filter((row) => row.status === 'confirmed' || row.status === 'cancelled').length,
  failed: rows.filter((row) => row.status !== 'confirmed' && row.status !== 'cancelled').map((row) => ({ reference: row.reference, reason: row.result ?? rowState(row) })),
})

const DONE_TITLES = {
  approve: 'Traslado aprobado',
  decline: 'Traslado rechazado',
  cancel: 'Traslado cancelado',
  send: 'Traslado realizado',
  create: 'Turno creado',
  update: 'Turno ajustado',
  deactivate: 'Turno desactivado',
  lot_approve: 'Lote aprobado',
  lot_schedule: 'Lote programado',
  lot_unschedule: 'Fecha quitada',
  schedule: 'Lotes programados',
}

// La tarjeta de una acción hecha dice qué pasó («Traslado aprobado»), no el nombre del botón
export const doneTitle = (action) => DONE_TITLES[action.kind] ?? action.title

// Debajo del título: la referencia, de qué proceso a qué proceso y cuántas unidades
export const doneDetail = (action) => {
  const units = Number(action.units)
  return [
    action.target ? `${action.reference} → ${action.target}` : action.reference,
    action.detail ?? null,
    action.from && action.to ? `${action.from} → ${action.to}` : null,
    Number.isFinite(units) && action.units !== null ? `${units.toLocaleString('es-CO')} ${units === 1 ? 'unidad' : 'unidades'}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

// Color de la tarjeta según lo que hace: aprobar y programar en verde, rechazar y cancelar en rojo, lo demás en azul
export const toneOf = (action) => {
  if (['approve', 'lot_approve', 'lot_schedule', 'create', 'send'].includes(action.kind)) return 'green'
  if (['decline', 'cancel', 'deactivate', 'lot_unschedule'].includes(action.kind)) return 'red'
  return 'blue'
}

// Ícono de cada acción (nombres de Feather)
const ICONS = { approve: 'check-circle', decline: 'x-circle', cancel: 'slash', send: 'repeat', create: 'plus-circle', update: 'edit-2', deactivate: 'trash-2', lot_approve: 'check-circle', lot_schedule: 'calendar', lot_unschedule: 'x-circle' }

export const iconOf = (action) => ICONS[action.kind] ?? 'shield'

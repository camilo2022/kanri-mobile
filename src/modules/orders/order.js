/** Reglas y textos de un pedido, compartidos por la lista, la ficha y los formularios. */
export const SELLER_STATUSES = ['Pendiente', 'Aprobado', 'Cancelado']
export const MANAGED_STATUSES = ['Pendiente', 'Aprobado', 'Autorizado', 'Rechazado', 'Cancelado']
export const DISPATCH_TYPES = ['Inmediato', 'Antes', 'Después']
export const IMMEDIATE = 'Inmediato'

/** Color de los estados del pedido y de sus referencias. */
export const STATUS_TONES = {
  Pendiente: 'warning',
  Aprobado: 'success',
  Autorizado: 'info',
  Rechazado: 'danger',
  Cancelado: 'gray',
  Suspendido: 'orange',
  Agotado: 'danger',
  Comprometido: 'purple',
  Despachado: 'info',
}

export const toOptions = (values) => values.map((value) => ({ value, label: value }))

export const plural = (count, one, many) => `${Number(count).toLocaleString('es-CO')} ${Number(count) === 1 ? one : many}`

export const branchName = (branch) => [branch?.code, branch?.name].filter(Boolean).join(' - ')

/** 'Antes del 31/12/2026', 'Después del 31/12/2026' o 'Inmediato'. */
export const dispatchText = ({ dispatch_type, dispatch_date }) => (dispatch_type === IMMEDIATE || !dispatch_date ? dispatch_type : `${dispatch_type} del ${String(dispatch_date).slice(0, 10).split('-').reverse().join('/')}`)

/** Vendedor es el empleado con zonas asignadas: solo él puede tomar pedidos. */
export const isSeller = (user) => !!user?.employee?.zones?.length

export const canSeeOrders = ({ can }) => ['orders.all', 'orders.seller', 'orders.managed'].some((permission) => can(permission))

/** Permiso sobre un pedido: el general sirve para todos; `.seller`, para los que creó; `.managed`, para los aprobados por el vendedor. */
export const canOrder = ({ can, user }, action, order) =>
  can(`orders.${action}`) ||
  // El vendedor cancela referencias solo mientras tiene el pedido pendiente
  (can(`orders.${action}.seller`) && !!user && order.created_by === user.id && (action !== 'details.cancel' || order.status_seller === 'Pendiente')) || (can(`orders.${action}.managed`) && order.status_seller === 'Aprobado')

const hasDetail = (order, ...statuses) => (order.details ?? []).some((detail) => statuses.includes(detail.status))

/** Qué se le puede hacer a un pedido según sus estados (los mismos que valida cada ruta del backend). */
export const isEditable = (order) => order.status_seller === 'Pendiente'
export const isManageable = (order) => order.status_seller === 'Aprobado' && order.status_managed === 'Pendiente'
export const isReturnable = (order) => ['Aprobado', 'Cancelado'].includes(order.status_seller) && order.status_managed === 'Pendiente'
export const isCancelable = (order) => order.status_seller === 'Pendiente'
// Aprobar también termina una aprobación parcial: pasa las referencias que siguen pendientes; sin ninguna no hay qué aprobar
export const isApprovable = (order) => order.status_seller === 'Aprobado' && ['Pendiente', 'Aprobado', 'Autorizado'].includes(order.status_managed) && hasDetail(order, 'Pendiente')
// Un pedido ya aprobado no pasa a autorizado
export const isAuthorizable = (order) => isApprovable(order) && order.status_managed === 'Pendiente'
export const isDispatchable = (order) => order.status_seller === 'Aprobado' && order.status_managed === 'Autorizado' && hasDetail(order, 'Aprobado')

/** Cambios de estado que se le piden a una referencia (OrderDetailTransitionService del backend). */
const MOVES = {
  Pendiente: ['approve', 'cancel', 'reject'],
  Aprobado: ['suspend', 'cancel', 'reject'],
  Suspendido: ['approve', 'cancel', 'reject'],
  Cancelado: ['approve'],
  Rechazado: ['approve'],
  Comprometido: ['suspend', 'cancel', 'reject'],
}

export const isDetailEditable = (order, detail) => isEditable(order) && ['Pendiente', 'Aprobado', 'Agotado'].includes(detail.status)

export const canMove = (order, detail, move) => {
  if (order.status_seller === 'Cancelado' || !MOVES[detail.status]?.includes(move)) return false
  const approved = order.status_seller === 'Aprobado'
  const managed = ['Aprobado', 'Autorizado'].includes(order.status_managed)
  if (move === 'approve') return approved && (managed || (order.status_managed === 'Pendiente' && detail.status === 'Pendiente'))
  if (move === 'reject' && !approved) return false
  return detail.status === 'Pendiente' || (approved && managed)
}

/** Tallas en su orden de siempre (el del código interno). */
const byId = (a, b) => a.id - b.id

/** Suma las unidades de un objeto { size_id: cantidad }. */
export const sum = (quantities) => Object.values(quantities ?? {}).reduce((total, quantity) => total + (Number(quantity) || 0), 0)

/** Referencia que llega del backend → { sizes: [{ id, name }], quantities: { size_id: cantidad } }. */
export const sizesOf = (detail) => ({
  sizes: (detail.quantities ?? []).map((row) => ({ id: row.size_id, name: row.size?.name ?? `#${row.size_id}` })).sort(byId),
  quantities: Object.fromEntries((detail.quantities ?? []).map((row) => [row.size_id, row.quantity])),
})

/** Tallas con unidades en alguna de las referencias, sin repetir. */
export const usedSizes = (items) => {
  const sizes = {}
  items.forEach((item) =>
    item.sizes.forEach((size) => {
      if (Number(item.quantities[size.id]) > 0) sizes[size.id] = size
    }),
  )
  return Object.values(sizes).sort(byId)
}

/** Total por talla de varias referencias: { size_id: cantidad }. */
export const totalsOf = (items) => {
  const totals = {}
  items.forEach((item) =>
    Object.entries(item.quantities).forEach(([id, quantity]) => {
      totals[id] = (totals[id] ?? 0) + (Number(quantity) || 0)
    }),
  )
  return totals
}

/** Cantidades para la API: todas las tallas de la marca, en 0 las que no se piden. */
export const toQuantities = ({ sizes, quantities }) => sizes.map((size) => ({ size_id: size.id, quantity: Number(quantities[size.id]) || 0 }))

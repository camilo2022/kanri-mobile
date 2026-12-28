/** Reglas y textos de un pedido, compartidos por la lista, la ficha y los formularios. */
export const DISPATCH_TYPES = ['Inmediato', 'Antes', 'Después']
export const IMMEDIATE = 'Inmediato'

/** Color de los estados del pedido y de sus referencias. */
export const STATUS_TONES = {
  Pendiente: 'warning',
  Aprobado: 'success',
  Autorizado: 'info',
  Rechazado: 'orange',
  Cancelado: 'danger',
  Suspendido: 'gray',
  Agotado: 'gray',
  Comprometido: 'purple',
  Despachado: 'info',
}

export const toOptions = (values) => values.map((value) => ({ value, label: value }))

export const plural = (count, one, many) => `${Number(count).toLocaleString('es-CO')} ${Number(count) === 1 ? one : many}`

export const branchName = (branch) => [branch?.code, branch?.name].filter(Boolean).join(' - ')

/** Dirección con el barrio, si lo tiene. */
export const addressOf = (branch) => [branch?.address, branch?.neighborhood].filter(Boolean).join(', ')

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

// Cartera todavía no lo ha resuelto
const isWaiting = (order) => ['Pendiente', 'Suspendido'].includes(order.status_managed)
const isManaged = (order) => ['Aprobado', 'Autorizado'].includes(order.status_managed)

/** Qué se le puede hacer a un pedido según sus estados (los mismos que valida cada ruta del backend). */
export const isEditable = (order) => order.status_seller === 'Pendiente'
export const isReturnable = (order) => ['Aprobado', 'Cancelado'].includes(order.status_seller) && order.status_managed === 'Pendiente'
// Uno suspendido, rechazado o cancelado por cartera se reactiva con las referencias que quedaron igual que él
export const isApprovable = (order) =>
  order.status_seller === 'Aprobado' && (hasDetail(order, 'Pendiente') || (['Suspendido', 'Rechazado', 'Cancelado'].includes(order.status_managed) && hasDetail(order, order.status_managed)))
// Un pedido ya aprobado no pasa a autorizado ni se aprueba parcialmente otra vez
export const isAuthorizable = (order) => isApprovable(order) && !isManaged(order)
export const isSuspendable = (order) =>
  order.status_seller === 'Aprobado' && (order.status_managed === 'Pendiente' || (isManaged(order) && hasDetail(order, 'Pendiente', 'Aprobado', 'Comprometido')))
// Cartera rechaza o cancela también un pedido aprobado, mientras le queden referencias sin despachar
export const isClosable = (order) =>
  order.status_seller === 'Aprobado' && (isWaiting(order) || (isManaged(order) && hasDetail(order, 'Pendiente', 'Aprobado', 'Suspendido', 'Comprometido')))
export const isDispatchable = (order) => order.status_seller === 'Aprobado' && order.status_managed === 'Autorizado' && hasDetail(order, 'Aprobado')
/** Cartera gestiona las referencias y corrige su observación cuando ya aprobó el pedido. */
export const isInPortfolio = (order) => order.status_seller === 'Aprobado' && isManaged(order)

/** Cambios de estado que se le piden a una referencia (OrderDetailTransitionService del backend). */
const MOVES = {
  Pendiente: ['approve', 'reject', 'cancel'],
  Aprobado: ['suspend', 'reject', 'cancel'],
  Suspendido: ['approve', 'reject', 'cancel'],
  Cancelado: ['approve'],
  Rechazado: ['approve'],
  Comprometido: ['suspend', 'reject', 'cancel'],
}

export const isDetailEditable = (order, detail) => isEditable(order) && ['Pendiente', 'Aprobado', 'Agotado'].includes(detail.status)

/** Mientras el pedido está pendiente, el vendedor cancela sus referencias; lo demás es de cartera. */
export const canMove = (order, detail, move) => (isEditable(order) ? move === 'cancel' && detail.status === 'Pendiente' : isInPortfolio(order) && !!MOVES[detail.status]?.includes(move))

/** Si el cambio se le puede pedir a las referencias marcadas; cada una la valida el servidor. */
export const canMoveMany = (order, move) => isInPortfolio(order) || (move === 'cancel' && isEditable(order))

/** Lo despachado y lo agotado ya no se gestiona. */
export const isSelectable = ({ status }) => !['Despachado', 'Agotado'].includes(status)

/** Referencias por marca, en el orden en que aparece cada marca: [{ key, title, data }]. */
export const byTrademark = (details) => {
  const groups = {}
  details.forEach((detail) => {
    const { trademark } = detail.product ?? {}
    const key = `m${trademark?.id ?? 0}`
    groups[key] ??= { key, title: trademark?.name ?? 'Sin marca', data: [] }
    groups[key].data.push(detail)
  })
  return Object.values(groups)
}

/** Tallas en su orden de siempre (el del código interno). */
const byId = (a, b) => a.id - b.id

/** Suma las unidades de un objeto { size_id: cantidad }. */
export const sum = (quantities) => Object.values(quantities ?? {}).reduce((total, quantity) => total + (Number(quantity) || 0), 0)

/** Referencia que llega del backend → { sizes: [{ id, name }], quantities: { size_id: cantidad } }, con todas las tallas de su marca. */
export const sizesOf = (detail) => {
  const sizes = {}
  ;(detail.product?.trademark?.sizes ?? []).forEach(({ id, name }) => (sizes[id] = { id, name }))
  ;(detail.quantities ?? []).forEach((row) => (sizes[row.size_id] = { id: row.size_id, name: row.size?.name ?? `#${row.size_id}` }))
  return { sizes: Object.values(sizes).sort(byId), quantities: Object.fromEntries((detail.quantities ?? []).map((row) => [row.size_id, row.quantity])) }
}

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

import { isSeller } from '../orders/order'

/** Reglas y textos de una visita, compartidos por la lista, la ficha y los formularios (visits/visit.js de la web). */
export const STATUS_TONES = {
  Pendiente: 'purple',
  Programada: 'orange',
  'En curso': 'info',
  Efectiva: 'success',
  Inefectiva: 'danger',
  Cancelada: 'gray',
}

// Al leer, lo visitado llega como customer, company o branch
export const VISITED_LABELS = { customer: 'Cliente', company: 'Razón social', branch: 'Sucursal' }

/** Cliente, razón social y sucursal («001 - NOMBRE») de lo visitado, hasta el nivel que se visita. */
export const visitedLevels = ({ visited, visited_type }) => {
  if (!visited) return []
  const branch = visited_type === 'branch' ? visited : null
  const company = visited_type === 'company' ? visited : branch?.company
  const customer = visited_type === 'customer' ? visited : company?.customer
  return [
    { label: VISITED_LABELS.customer, value: customer?.name },
    { label: VISITED_LABELS.company, value: company?.name },
    { label: VISITED_LABELS.branch, value: branch && [branch.code, branch.name].filter(Boolean).join(' - ') },
  ].filter(({ value }) => value)
}

/** Lo visitado en una línea: «Cliente · Razón social · 001 - Sucursal». */
export const visitedName = (visit) => visitedLevels(visit).map(({ value }) => value).join(' · ') || `${VISITED_LABELS[visit.visited_type]} #${visit.visited_id}`

export const isOwn = (user, visit) => !!user?.employee_id && visit.employee_id === user.employee_id

/** Permiso sobre una visita: el general sirve para todas; el `.seller`, solo para las propias. */
export const canVisit = ({ can, user }, action, visit) => can(`visits.${action}`) || (can(`visits.${action}.seller`) && isOwn(user, visit))

export const isProgrammed = (visit) => !visit.deleted_at && visit.status === 'Programada'

// Un pedido pasa la visita en curso a Efectiva sin cerrarla: todavía se puede finalizar
export const isOpen = (visit) => !visit.deleted_at && ['En curso', 'Efectiva'].includes(visit.status) && !visit.ended_at

// Iniciar, finalizar y observar siempre son del empleado de la visita, tenga el permiso que tenga
export const canStart = ({ can, user }, visit) => isProgrammed(visit) && isOwn(user, visit) && can('visits.start')
export const canFinish = ({ can, user }, visit) => isOpen(visit) && isOwn(user, visit) && can('visits.finish')
// Los pedidos se toman en la visita en curso, y solo los toma un vendedor (con zonas)
export const canTakeOrder = ({ can, user }, visit) => isOpen(visit) && isOwn(user, visit) && isSeller(user) && can('orders.store')
export const canObserve = ({ can, user }, visit) => !visit.deleted_at && visit.status !== 'Cancelada' && isOwn(user, visit) && can('visits.observation')

/** 'AAAA-MM-DD' de hoy más `days` días, con la fecha del celular. */
export const dayFrom = (days = 0) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

/** '2026-12-25 15:04:00' → '25/12/2026 3:04 p. m.', sin pasar por Date para no correr la hora. */
export const formatDateTime = (value) => {
  if (!value) return null
  const [date, time = ''] = String(value).split(/[ T]/)
  const [hour, minute] = time.split(':')
  const day = date.split('-').reverse().join('/')
  return hour === undefined || minute === undefined ? day : `${day} ${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'a. m.' : 'p. m.'}`
}

export const formatDistance = (meters) => {
  if (meters === null || meters === undefined) return null
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1).replace('.', ',')} km`
}

/**
 * Qué tan cerca se inició. El backend no rechaza por distancia: la guarda y solo marca la sucursal si está dentro del
 * radio permitido.
 */
export const startNote = (visit) => {
  if (!visit.started_at) return null
  if (visit.distance === null || visit.distance === undefined) return { tone: 'warning', text: 'No se pudo medir la distancia: no hay sucursales con coordenadas registradas.' }
  if (visit.branch_id) return { tone: 'success', text: `Se inició en la sucursal ${[visit.branch?.code, visit.branch?.name].filter(Boolean).join(' - ')}, a ${formatDistance(visit.distance)}.` }
  return { tone: 'warning', text: `Se inició fuera del radio permitido: a ${formatDistance(visit.distance)} de la sucursal más cercana. Quedó sin sucursal confirmada.` }
}

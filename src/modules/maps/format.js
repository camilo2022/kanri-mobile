// Colores para distinguir personas o razones sociales (los mismos de la web). Son tonos medios: se ven sobre el mapa claro y
// sobre el oscuro, y ninguno se confunde con los de los estados de una visita. Si hay más elementos que colores se repiten,
// por eso cada uno lleva también su número o su nombre
const PALETTE = ['#7c3aed', '#c026d3', '#0891b2', '#b45309', '#db2777', '#0d9488', '#4f46e5', '#a16207', '#0369a1', '#9333ea', '#be185d', '#64748b']

export const colorAt = (index) => PALETTE[index % PALETTE.length]

/**
 * Estados de una visita en el mapa. El color dice cómo terminó y el signo lo repite para no depender solo del color.
 * Que una visita se hiciera sin programar no es un estado (puede terminar efectiva o inefectiva): se marca aparte con "!".
 */
export const VISIT_KINDS = {
  Efectiva: { label: 'Efectiva', many: 'efectivas', tone: 'success', icon: 'check' },
  Programada: { label: 'Programada', many: 'programadas', tone: 'orange', icon: 'calendar' },
  Pendiente: { label: 'Pendiente', many: 'pendientes', tone: 'purple', icon: 'clock' },
  'En curso': { label: 'En curso', many: 'en curso', tone: 'info', icon: 'play' },
  Inefectiva: { label: 'Inefectiva', many: 'inefectivas', tone: 'danger', icon: 'x' },
  Cancelada: { label: 'Cancelada', many: 'canceladas', tone: 'gray', icon: 'slash' },
}

// Dónde empezó y dónde va (o terminó) el recorrido del día
export const ROUTE_KINDS = {
  start: { label: 'Inicio del recorrido', tone: 'gray', icon: 'log-out' },
  end: { label: 'Último punto del recorrido', tone: 'gray', icon: 'log-in' },
}

/** A quién se visita, con los niveles que tenga: «Cliente · Razón social · 001 - SUCURSAL». */
export const visitedName = ({ customer, company, branch }) => [customer, company, branch].filter(Boolean).join(' · ')

/** '2026-12-22' → '22/12/2026'. */
export const formatDay = (date) => (date ? date.slice(0, 10).split('-').reverse().join('/') : null)

export const formatNumber = (value) => Number(value).toLocaleString('es-CO')

export const count = (total, singular, plural) => `${formatNumber(total)} ${Number(total) === 1 ? singular : plural}`

/** 45 → «45 min», 150 → «2 h 30 min». */
export const formatMinutes = (minutes) => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(' ')
}

/** '2026-12-22 08:16:00' → '8:16 a. m.', sin pasar por Date para no correr la hora. */
export const formatHour = (date) => {
  if (!date) return null
  const [hour, minute] = date.slice(11, 16).split(':')
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'a. m.' : 'p. m.'}`
}

/** Cuánto estuvo en el sitio: lo que duró la visita o, si sigue allí, desde cuándo. */
export const stay = ({ status, minutes, started_at }) => {
  if (minutes !== null && minutes !== undefined) return formatMinutes(minutes)
  return status === 'En curso' && started_at ? `Desde ${formatHour(started_at)}` : null
}

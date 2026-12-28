import { dayFrom } from '../visits/visit'

const text = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

const monthRange = () => {
  const now = new Date()
  return { from: text(new Date(now.getFullYear(), now.getMonth(), 1)), to: text(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }
}

export const PERIOD_LABELS = { today: 'Hoy', yesterday: 'Ayer', month: 'Este mes', all: 'Todas', range: 'Elegir fechas' }

/** Fechas de un periodo; `range` conserva las que ya había. */
export const datesOf = (period, current = {}) => {
  if (period === 'today') return { from: dayFrom(), to: dayFrom() }
  if (period === 'yesterday') return { from: dayFrom(-1), to: dayFrom(-1) }
  if (period === 'month') return monthRange()
  if (period === 'all') return { from: '', to: '' }
  return { from: current.from ?? '', to: current.to ?? '' }
}

const day = (value) => value.split('-').reverse().join('/')

/** 'Hoy', '25/12/2026' o '01/12/2026 a 25/12/2026'. */
export const periodText = ({ period, from, to }) => {
  if (period !== 'range' && period !== 'all') return PERIOD_LABELS[period]
  if (from && to) return from === to ? day(from) : `${day(from)} a ${day(to)}`
  if (from) return `Desde ${day(from)}`
  return to ? `Hasta ${day(to)}` : 'Todas las fechas'
}

/** El backend rechaza una fecha final anterior a la inicial. */
export const periodError = ({ from, to }) => (from && to && from > to ? 'La fecha «Hasta» debe ser igual o posterior a «Desde».' : null)

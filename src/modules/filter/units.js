/** Cuentas del filtro. Las cantidades por talla van en objetos { talla: unidades }. */
export const totalOf = (units) => Object.values(units ?? {}).reduce((total, quantity) => total + Number(quantity), 0)

/** Suma { talla: unidades } de varias fuentes. */
export const addUnits = (list) =>
  list.reduce((sum, units) => {
    for (const [size, quantity] of Object.entries(units ?? {})) sum[size] = (sum[size] ?? 0) + Number(quantity)
    return sum
  }, {})

/** Lo pedido en una referencia de un pedido, por talla: con eso arranca el despacho. */
export const orderedOf = (detail) => addUnits((detail.quantities ?? []).map((row) => ({ [row.size_id]: row.quantity })))

/** Lo que queda en la bodega por talla: disponible menos lo que se va a despachar. */
export const remainingOf = (available, requested) => {
  const sizes = [...new Set([...Object.keys(available ?? {}), ...Object.keys(requested)])]
  return Object.fromEntries(sizes.map((size) => [size, Number(available?.[size] ?? 0) - Number(requested[size] ?? 0)]))
}

/**
 * Por qué la curva que queda no se puede vender, con la misma regla del backend (InventoryService::curveError): si hay 3 o
 * más tallas disponibles, deben quedar unidades en 3 tallas seguidas como mínimo y sin una intermedia agotada; se pueden
 * agotar las de las puntas, o todas. Aquí solo avisa: al guardar decide el backend con el inventario de ese momento.
 *
 * @returns {{ sizes: string[], message: string }|null}
 */
export const curveProblem = (available, requested, sizes) => {
  if (!totalOf(requested)) return null
  const keys = Object.keys(available ?? {}).sort((a, b) => a - b)
  if (keys.filter((key) => Number(available[key]) > 0).length < 3) return null
  const left = keys.map((key) => Number(available[key]) - Number(requested[key] ?? 0))
  const withUnits = keys.map((_, index) => index).filter((index) => left[index] > 0)
  if (!withUnits.length) return null
  const gaps = keys.filter((_, index) => index > withUnits[0] && index < withUnits[withUnits.length - 1] && left[index] <= 0)
  const names = gaps.map((key) => sizes.find((size) => String(size.id) === key)?.name ?? key)
  if (gaps.length) return { sizes: gaps, message: `La curva que queda no se puede vender: se agotaría la talla ${names.join(', ')} entre tallas con unidades.` }
  if (withUnits.length < 3) return { sizes: [], message: 'La curva que queda no se puede vender: deben quedar unidades en 3 tallas seguidas como mínimo.' }
  return null
}

// Cuánto se puede alejar una talla del porcentaje total que queda y seguir siendo pareja: [total mayor que, puntos]
const TOLERANCES = [
  [95, 12],
  [90, 11],
  [80, 10],
  [70, 9],
  [60, 8],
  [50, 7],
  [40, 6],
  [30, 5],
  [20, 4],
  [10, 3],
  [5, 2],
  [0, 1],
]

/** Porcentaje del disponible que queda, en número. */
export const percentNumber = (left, available) => (Number(available) > 0 ? Math.round((left / available) * 100) : 0)

/**
 * Color de lo que queda de una talla comparado con lo que queda de toda la referencia, igual que en la web
 * (filter/remaining.js): verde si es igual, naranja si está cerca y rojo si la talla se agota o se descompensa.
 */
export const toneOf = (percent, total) => {
  if (percent === total) return 'success'
  const [, tolerance] = TOLERANCES.find(([over]) => total > over) ?? [0, 0]
  return percent > 0 && Math.abs(percent - total) <= tolerance ? 'warning' : 'danger'
}

/** Porcentaje del disponible que queda. */
export const percentOf = (left, available) => (Number(available) > 0 ? `${percentNumber(left, available)}%` : '-')

const PROBLEMS = {
  sin_informacion: 'no tiene información de esta referencia',
  error: 'respondió con un error',
  sin_conexion: 'no respondió',
}

/** Qué pasó con un sistema que no entregó inventario; null si respondió bien. */
export const sourceProblem = (source) => (source.status === 'ok' ? null : (PROBLEMS[source.status] ?? 'no entregó información'))

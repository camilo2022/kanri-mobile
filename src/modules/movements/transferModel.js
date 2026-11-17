/**
 * Reglas del traslado de unidades por talla, portadas de kanri-frontend/src/components/UnitTransferSection.js (la web
 * tiene todo dentro del componente; aquí son funciones puras para poder leerlas y probarlas aparte).
 *
 * Conceptos:
 * - saldo (available): lo que queda del movimiento por talla (curva de Show.js).
 * - requested: unidades que se piden trasladar por talla.
 * - distribution: redistribuciones { [talla que recibe]: { [talla que dona]: cantidad } }. Si una talla pide más de lo
 *   que tiene, debe recibir de otras tallas ("redistribuir") antes de poder trasladar.
 */

const num = (value) => Number(value || 0)
const sum = (values) => values.reduce((total, value) => total + num(value), 0)

/** Totales derivados: cuánto se usa de cada talla, cuánto dona, recibe, falta y queda. */
export const deriveTransfer = (sizes, available, requested, distribution) => {
  const donated = {}
  const received = {}
  sizes.forEach((size) => {
    donated[size.id] = sizes.reduce((total, target) => total + num(distribution[target.id]?.[size.id]), 0)
    received[size.id] = sum(Object.values(distribution[size.id] || {}))
  })

  // Lo que sale de la propia talla, sin pasar de lo disponible después de donar
  const used = {}
  sizes.forEach((size) => {
    used[size.id] = Math.min(num(requested[size.id]), Math.max(0, num(available[size.id]) - donated[size.id]))
  })

  const shortage = {}
  const remaining = {}
  sizes.forEach((size) => {
    shortage[size.id] = Math.max(0, num(requested[size.id]) - used[size.id] - received[size.id])
    remaining[size.id] = Math.max(0, num(available[size.id]) - donated[size.id] - used[size.id])
  })

  return {
    donated,
    received,
    used,
    shortage,
    remaining,
    requestedTotal: sum(sizes.map((size) => requested[size.id])),
    availableTotal: sum(sizes.map((size) => available[size.id])),
    remainingTotal: sum(sizes.map((size) => remaining[size.id])),
    pendingTargets: sizes.filter((size) => shortage[size.id] > 0),
  }
}

/**
 * Ajusta las redistribuciones a lo pedido: si una talla recibe más de lo que le falta, se devuelve el excedente
 * (igual que `reconcileDistribution` de la web).
 */
export const reconcileDistribution = (sizes, available, quantities, distribution) => {
  const next = Object.fromEntries(Object.entries(distribution).map(([targetId, sources]) => [targetId, { ...sources }]))

  for (let iteration = 0; iteration < sizes.length + 1; iteration += 1) {
    let changed = false
    const donatedBySource = {}
    Object.values(next).forEach((sources) => {
      Object.entries(sources).forEach(([sourceId, quantity]) => {
        donatedBySource[sourceId] = (donatedBySource[sourceId] || 0) + num(quantity)
      })
    })

    sizes.forEach((size) => {
      const targetId = String(size.id)
      const requested = num(quantities[targetId])
      const ownAvailable = Math.max(0, num(available[targetId]) - num(donatedBySource[targetId]))
      const usedAutomatically = Math.min(requested, ownAvailable)
      const needed = Math.max(0, requested - usedAutomatically)
      const sources = next[targetId] || {}
      const receivedNow = sum(Object.values(sources))

      if (receivedNow > needed) {
        let excess = receivedNow - needed
        Object.keys(sources).forEach((sourceId) => {
          if (excess <= 0) return
          const current = num(sources[sourceId])
          const returned = Math.min(current, excess)
          const left = current - returned
          if (left > 0) {
            sources[sourceId] = left
          } else {
            delete sources[sourceId]
          }
          excess -= returned
          changed = true
        })
        if (Object.keys(sources).length === 0) {
          delete next[targetId]
        } else {
          next[targetId] = sources
        }
      }
    })

    if (!changed) break
  }
  return next
}

/** Quitar de las redistribuciones las tallas que la referencia elegida no tiene (cambio de referencia). */
export const pruneDistribution = (distribution, allowedIds) => {
  const next = {}
  Object.entries(distribution).forEach(([targetId, sources]) => {
    if (!allowedIds.has(String(targetId))) return
    const kept = Object.fromEntries(Object.entries(sources).filter(([sourceId]) => allowedIds.has(String(sourceId))))
    if (Object.keys(kept).length > 0) next[targetId] = kept
  })
  return next
}

/** Cuánto puede aportar la talla `source` para cubrir la falta de la talla `target`. */
export const availableToContribute = (remaining, distribution, target, source) => {
  if (String(source) === String(target)) return 0
  return Math.max(0, num(remaining[source]) + num(distribution[target]?.[source]))
}

/** Tope de aporte de `source` dentro de la hoja de redistribución (no supera lo que falta, según lo ya escrito). */
export const maxContribution = ({ remaining, distribution, target, source, shortage, draft }) => {
  const available = availableToContribute(remaining, distribution, target, source)
  const others = Object.entries(draft).reduce(
    (total, [sizeId, quantity]) => (String(sizeId) === String(source) ? total : total + num(quantity)),
    0,
  )
  return Math.min(available, Math.max(0, shortage - others))
}

/** Lista plana para enviar al backend: { output_size_id: talla que dona, input_size_id: talla que recibe, quantity } */
export const buildRedistributions = (distribution) =>
  Object.entries(distribution).flatMap(([targetId, sources]) =>
    Object.entries(sources).map(([sourceId, quantity]) => ({
      output_size_id: Number(sourceId),
      input_size_id: Number(targetId),
      quantity: Number(quantity),
    })),
  )

/**
 * Movimientos de una talla para el resumen: lo que se traslada de ella, lo que recibe de otras y lo que dona.
 */
export const movementsForSize = (sizes, sizeId, used, distribution) => {
  const rows = []
  if (num(used[sizeId]) > 0) {
    rows.push({ key: 'own', label: 'Propias', quantity: num(used[sizeId]) })
  }
  sizes.forEach((source) => {
    const quantity = num(distribution[sizeId]?.[source.id])
    if (quantity > 0) rows.push({ key: `received-${source.id}`, label: `Recibe de ${source.name}`, quantity })
  })
  sizes.forEach((target) => {
    const quantity = num(distribution[target.id]?.[sizeId])
    if (quantity > 0) rows.push({ key: `donated-${target.id}`, label: `Dona a ${target.name}`, quantity })
  })
  return rows
}

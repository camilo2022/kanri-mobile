import rollCommitted from '../../utils/rollCommitted'

/**
 * Tela utilizada al finalizar el puesto que registra la curva (ModalFinishProductivityDetail de la web): cuántos metros
 * se gastaron de cada rollo de la orden y, si sobró, a qué otras referencias de la misma tela se pasa lo que queda. El
 * backend exige todos los rollos de la orden. Funciones puras, sin pantalla.
 *
 * Rollo (`rolls` del trabajo): { id, production_order_id, settings: { quantity, used }, model: { name, settings.values.meters,
 * production_order_details } }. `roll_targets[id]`: órdenes que pueden recibir lo que sobre.
 */
const twoDecimals = (value) => Math.round(value * 100) / 100

/** Texto válido de metros: dígitos y hasta dos decimales (la coma del teclado cuenta como punto). null si no sirve. */
export const metersText = (text) => {
  const value = String(text).replace(',', '.')
  return /^\d*\.?\d{0,2}$/.test(value) ? value : null
}

/** Metros con los que nace el formulario: lo ya registrado o, si no, lo asignado. */
export const initialUsed = (rolls) =>
  Object.fromEntries((rolls ?? []).map((roll) => [roll.id, String(roll.settings?.used ?? roll.settings?.quantity ?? 0)]))

export const assignedOf = (roll) => Number(roll.settings?.quantity ?? 0)

export const usedOf = (used, roll) => Number(used[roll.id]) || 0

/** Tope de metros: lo que el rollo tiene libre para esta orden; lo asignado siempre se acepta. */
export const rollLimit = (roll) => {
  const committed = rollCommitted(roll.model?.production_order_details, roll.production_order_id)
  return Math.max(assignedOf(roll), twoDecimals(Number(roll.model?.settings?.values?.meters ?? 0) - committed))
}

/** Lo que sobra de lo asignado (lo que se puede pasar a otra referencia). */
export const leftoverOf = (used, roll) => Math.max(0, twoDecimals(assignedOf(roll) - usedOf(used, roll)))

export const givenOf = (entries) => twoDecimals((entries ?? []).reduce((total, entry) => total + (Number(entry.quantity) || 0), 0))

/** ¿Están todos los rollos digitados, sin pasar su tope, y lo que se pasa a otras referencias completo y sin exceder? */
export const rollsReady = (rolls, used, redistributed) =>
  rolls.every((roll) => {
    const entries = redistributed[roll.id] ?? []
    return (
      used[roll.id] !== '' &&
      usedOf(used, roll) <= rollLimit(roll) &&
      givenOf(entries) <= leftoverOf(used, roll) &&
      entries.every((entry) => entry.production_order_id && Number(entry.quantity) > 0)
    )
  })

/** Cuerpo de `rolls` para POST .../finish. */
export const rollsPayload = (rolls, used, redistributed) =>
  rolls.map((roll) => {
    const entries = redistributed[roll.id] ?? []
    return {
      production_order_detail_id: roll.id,
      used: usedOf(used, roll),
      ...(entries.length
        ? { redistribute: entries.map((entry) => ({ production_order_id: entry.production_order_id, quantity: Number(entry.quantity) || 0 })) }
        : {}),
    }
  })

export const targetLabel = (order) => `${order.technical_sheet?.product?.code ?? ''}-${order.cut ?? ''}`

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

/** ¿El rollo ya tiene metros registrados en un cierre anterior del lote? */
export const hasUsed = (roll) => roll.settings?.used !== null && roll.settings?.used !== undefined

/** Metros registrados en los cierres anteriores: los que se digitan ahora se suman a estos en el servidor. */
export const alreadyUsed = (roll) => Number(roll.settings?.used ?? 0)

/** Metros con los que nace el formulario: lo asignado o, si ya hay un cierre anterior, 0 (solo se digita lo de este cierre). */
export const initialUsed = (rolls) =>
  Object.fromEntries((rolls ?? []).map((roll) => [roll.id, hasUsed(roll) ? '0' : String(roll.settings?.quantity ?? 0)]))

export const assignedOf = (roll) => Number(roll.settings?.quantity ?? 0)

export const usedOf = (used, roll) => Number(used[roll.id]) || 0

/** Tope de metros de este cierre: lo que el rollo tiene libre para esta orden (lo asignado siempre se acepta) menos lo ya utilizado. */
export const rollLimit = (roll) => {
  const committed = rollCommitted(roll.model?.production_order_details, roll.production_order_id)
  const free = twoDecimals(Number(roll.model?.settings?.values?.meters ?? 0) - committed)
  return Math.max(0, twoDecimals(Math.max(assignedOf(roll), free) - alreadyUsed(roll)))
}

/** Lo que sobra de lo asignado (lo que se puede pasar a otra referencia). */
export const leftoverOf = (used, roll) => Math.max(0, twoDecimals(assignedOf(roll) - alreadyUsed(roll) - usedOf(used, roll)))

/** Cuerpo de `rolls` para POST .../finish. Con el lote incompleto (`complete` false) lo que sobra no se redistribuye. */
export const rollsPayload = (rolls, used, redistributed, complete = true) =>
  rolls.map((roll) => {
    const entries = complete ? (redistributed[roll.id] ?? []) : []
    return {
      production_order_detail_id: roll.id,
      used: usedOf(used, roll),
      ...(entries.length
        ? { redistribute: entries.map((entry) => ({ production_order_id: entry.production_order_id || null, quantity: Number(entry.quantity) || 0 })) }
        : {}),
    }
  })

export const targetLabel = (order) => `${order.technical_sheet?.product?.code ?? ''}-${order.cut ?? ''}`

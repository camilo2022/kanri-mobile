/**
 * Metros comprometidos de un rollo en las órdenes que lo usan (kanri-frontend/src/utils/rollCommitted.js): lo realmente
 * utilizado si ya se registró; si no, lo asignado. Un lote cancelado o eliminado deja libre lo que no utilizó. Un lote que
 * se cerró faltándole unidades (`lot_marks` de la orden) conserva lo asignado para lo que falta.
 *
 * @param {Array} details - `production_order_details` del rollo
 * @param {number|null} [exceptProductionOrderId] - Orden que no se cuenta (la que se está editando o finalizando)
 */
const lotIncomplete = (productionOrder) => {
  const marks = productionOrder?.lot_marks ?? []
  return marks.some((mark) => mark.settings?.lot_complete === false) && !marks.some((mark) => mark.settings?.lot_complete === true)
}

const committedOf = (detail) => {
  const used = detail.settings?.used
  if (detail.production_order === null || detail.production_order?.status === 'Cancelado') return Number(used ?? 0)
  const assigned = Number(detail.settings?.quantity ?? 0)
  if (used === null || used === undefined) return assigned
  return lotIncomplete(detail.production_order) ? Math.max(assigned, Number(used)) : Number(used)
}

const rollCommitted = (details, exceptProductionOrderId = null) =>
  (details ?? [])
    .filter((detail) => detail.production_order_id !== exceptProductionOrderId)
    .reduce((total, detail) => total + committedOf(detail), 0)

export default rollCommitted

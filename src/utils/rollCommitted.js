/**
 * Metros comprometidos de un rollo en las órdenes que lo usan (kanri-frontend/src/utils/rollCommitted.js): lo realmente
 * utilizado si ya se registró; si no, lo asignado. Un lote cancelado o eliminado deja libre lo que no utilizó.
 *
 * @param {Array} details - `production_order_details` del rollo
 * @param {number|null} [exceptProductionOrderId] - Orden que no se cuenta (la que se está editando o finalizando)
 */
const committedOf = (detail) => {
  if (detail.settings?.used !== null && detail.settings?.used !== undefined) return Number(detail.settings.used)
  if (detail.production_order === null || detail.production_order?.status === 'Cancelado') return 0
  return Number(detail.settings?.quantity ?? 0)
}

const rollCommitted = (details, exceptProductionOrderId = null) =>
  (details ?? [])
    .filter((detail) => detail.production_order_id !== exceptProductionOrderId)
    .reduce((total, detail) => total + committedOf(detail), 0)

export default rollCommitted

import { FINISHED, IN_PROGRESS, PENDING, shiftStatus } from '../dashboards/shiftDashboard'

/*
 * Cálculos de un turno que el backend ya no envía en GET /productivity/all ni en /productivity/find (solo manda date,
 * start_time, end_time, goal_day y los productivity_details en crudo). Son los mismos de la web:
 * - estado: utils/shiftStatus.js (reusado del port de los tableros, modules/dashboards/shiftDashboard.js)
 * - producido y cumplimiento: shiftProduced / shiftCompliance de views/pages/productivity/Productivity.js
 * - estado de un registro de trabajo: detailStatus de productivityDetails/List.js
 * Si cambian allá, cámbialos aquí.
 */

export { FINISHED, IN_PROGRESS, PENDING, shiftStatus }

/**
 * Unidades producidas en el turno: las de los ingresos que crearon sus registros (sin los rechazados ni cancelados)
 * más lo que sumaron con el +1 o digitaron al finalizar (settings.produced).
 */
export const shiftProduced = (shift) =>
  (shift?.productivity_details ?? []).reduce(
    (total, detail) =>
      total +
      (detail.movement_details ?? [])
        .filter((movementDetail) => !['Rechazado', 'Cancelado'].includes(movementDetail.status))
        .reduce(
          (sum, movementDetail) =>
            sum + (movementDetail.movement_detail_quantities ?? []).reduce((units, quantity) => units + Number(quantity.quantity), 0),
          0,
        ) +
      Object.values(detail.settings?.produced ?? {}).reduce((units, quantity) => units + Number(quantity), 0),
    0,
  )

/** Cumplimiento del turno en % (producido ÷ meta del día), con dos decimales; null si no hay meta. */
export const shiftCompliance = (shift) =>
  shift?.goal_day ? Math.round((shiftProduced(shift) / shift.goal_day) * 10000) / 100 : null

/** Turno con lo calculado en el celular: `status`, `produced` y `compliance` (los nombres que usaban las pantallas). */
export const withShiftData = (shift, now = new Date()) => ({
  ...shift,
  status: shiftStatus(shift, now),
  produced: shiftProduced(shift),
  compliance: shiftCompliance(shift),
})

/** Estado de un registro de trabajo del turno: Terminada, En curso, No ejecutada (el turno ya acabó) o Programada (settings.scanned_at es el campo real del backend). */
export const detailStatus = (detail, shift, now = new Date()) => {
  if (detail.end) return 'Terminada'
  if (detail.settings?.scanned_at ?? detail.scanned_at) return 'En curso'
  const shiftEnd = shift?.date && shift?.end_time ? new Date(`${String(shift.date).slice(0, 10)}T${shift.end_time}`) : null
  return shiftEnd && shiftEnd <= now ? 'No ejecutada' : 'Programada'
}

/** Tono de la etiqueta del estado de un registro (como los status-badge de la web). */
export const detailTone = (status) => ({ Programada: 'warning', 'No ejecutada': 'danger', 'En curso': 'info', Terminada: 'success' })[status] ?? 'gray'

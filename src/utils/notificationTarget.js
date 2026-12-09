import api from '../api/api'
import { open } from '../navigation/params'

/**
 * A dónde lleva una notificación. El backend manda `model_type` y `model_id` (hoy solo ficha técnica y orden de
 * producción) y `path` viene vacío, así que la pantalla se resuelve por el modelo:
 * - TechnicalSheet → la ficha técnica del producto;
 * - ProductionOrder → el detalle de la orden;
 * - Movement → el detalle del movimiento (el backend manda además `path` con la ruta de la web, por ejemplo
 *   /movements?movement=12, de donde sale el id si falta model_id).
 * Pide el registro para saber el producto (las pantallas de la app se abren por producto). Devuelve false si no se pudo
 * abrir (sin permiso o ya no existe) para que quien llama avise.
 */
export const resolveTarget = async (router, notification) => {
  const type = notification?.model_type ?? ''
  const id = notification?.model_id
  const movementId = type.endsWith('Movement') ? id : /^\/movements\?movement=(\d+)/.exec(notification?.path ?? '')?.[1]
  if (movementId) {
    open(router, '/movements/view', { id: movementId })
    return true
  }
  if (!id) return false
  try {
    if (type.endsWith('TechnicalSheet')) {
      const response = await api.get('/technical_sheets/find', { params: { id } })
      const productId = response.data?.data?.technical_sheet?.product_id ?? response.data?.data?.technical_sheet?.product?.id
      if (!productId) return false
      open(router, '/products/technical-sheet', { id: productId })
      return true
    }
    if (type.endsWith('ProductionOrder')) {
      const response = await api.get(`/technical_sheets/production_orders/find/${id}`)
      const order = response.data?.data?.production_order
      const productId = order?.technical_sheet?.product_id ?? order?.technical_sheet?.product?.id
      if (!productId) return false
      open(router, '/products/orders/view', { id: productId, orderId: id })
      return true
    }
  } catch {
    return false
  }
  return false
}

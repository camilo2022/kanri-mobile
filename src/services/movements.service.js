import { isCancel } from 'axios'
import api, { toApiError } from '../api/api'

/**
 * Servicio de Movimientos (ver kanri-frontend/src/services/movements.service.js). Rutas verificadas en
 * kanri-backend/routes/api.php (prefijo /movements, permisos movements.*).
 *
 * Los errores salen como en toApiError: 422 de validación { message, attributes, errors } y el resto
 * { error: { message } }, igual que la web, para marcar los campos y mostrar el mensaje del backend.
 */
const request = async (call) => {
  try {
    const response = await call()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// Petición cancelada a propósito (salir de la pantalla, recarga nueva): no es un error que haya que avisar
export const isCanceled = (error) => !!error?.canceled

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * GET con un reintento: si falla sin respuesta del servidor (red móvil inestable, túnel que parpadea) se espera un
 * momento y se intenta una vez más antes de dar el error. Una cancelación (signal) nunca se reintenta.
 */
const getWithRetry = async (url, { signal, retries = 1 } = {}) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const response = await api.get(url, { signal })
      return response.data
    } catch (error) {
      if (isCancel(error) || error?.code === 'ERR_CANCELED' || signal?.aborted) throw { canceled: true }
      if (error?.response || attempt >= retries) throw toApiError(error)
      await sleep(800)
      if (signal?.aborted) throw { canceled: true }
    }
  }
}

const MovementsService = {
  /** Lista paginada (permiso movements.all): search, per_page, page, column, dir, with_trashed, with_stock (solo con inventario). */
  all: (params) => request(() => api.get('/movements/all', { params })),

  /**
   * Un movimiento con sus detalles de ingreso y salida (permiso movements.find). Devuelve { movement, statuses }.
   * `sizes`: tallas de la marca más las que tienen unidades en la curva o movimientos.
   */
  find: (id, options) => getWithRetry(`/movements/find/${id}`, options),

  /**
   * Referencias donde reasignar un traslado (permiso movements.find o movements.save). Params: production_order_detail_id,
   * has_destination. Devuelve data.production_order_details.
   */
  reassignmentOptions: (params) => request(() => api.get('/movements/reassignment_options', { params })),

  /**
   * Guarda un traslado (permiso movements.save). Mismo cuerpo que la web. El backend recalcula el estado del movimiento de origen (Ingreso, Movimiento,
   * Salida). La respuesta es el traslado (sin cantidades): se vuelve a pedir el movimiento con find.
   */
  save: (data) => request(() => api.post('/movements/save', data)),

  /**
   * Aprueba un detalle (permiso movements.approve). Enviamos movement_detail_id, quantities y observation. Al cambiar
   * el estado, el backend recalcula el estado del movimiento de origen y el saldo por talla del lote.
   */
  approve: (data) => request(() => api.post('/movements/approve', data)),

  /** Rechaza un detalle (permiso movements.decline). */
  decline: (data) => request(() => api.post('/movements/decline', data)),

  /**
   * Cancela un detalle (permiso movements.cancel). MovementCancelRequest exige que movement_origin_id sea el
   * movimiento que recibe (movement_details.movement_id), aunque se cancele desde el que envía.
   */
  cancel: (data) => request(() => api.post('/movements/cancel', data)),
}

export default MovementsService

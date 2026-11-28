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

const MovementsService = {
  /** Lista paginada (permiso movements.all): search, per_page, page, column, dir, with_trashed, with_stock (solo con inventario). */
  all: (params) => request(() => api.get('/movements/all', { params })),

  /**
   * Un movimiento con sus detalles de ingreso y salida (permiso movements.find). Devuelve { movement, statuses }.
   * `movement.transferable`: tope de unidades que se pueden trasladar a otro proceso (null = sin tope).
   */
  find: (id) => request(() => api.get(`/movements/find/${id}`)),

  /**
   * Guarda un traslado (permiso movements.save). Mismo cuerpo que la web. El backend valida el tope `transferable`
   * cuando el proceso destino es otro, y después recalcula el estado del movimiento de origen (Ingreso, Movimiento,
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

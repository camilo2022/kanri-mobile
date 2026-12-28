import api, { toApiError } from '../api/api'

/** Alistamiento de una orden de despacho (/dispatch_orders/picking_orders). Todo responde el alistamiento completo. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const BASE = '/dispatch_orders/picking_orders'

const PickingOrdersService = {
  find: (id) => call(() => api.get(`${BASE}/find/${id}`)),
  store: (dispatch_order_id) => call(() => api.post(`${BASE}/store`, { dispatch_order_id })),
  /** Conteo de varias tallas a la vez (quien alista, mientras está Pendiente). */
  update: (id, details) => call(() => api.put(`${BASE}/update/${id}`, { details })),
  /** Una talla (también el líder, con el alistamiento En revisión). */
  save: (data) => call(() => api.post(`${BASE}/details/save`, data)),
  /** `step`: review, approve o cancel. */
  move: (step, id) => call(() => api.post(`${BASE}/${step}/${id}`, {})),
}

export default PickingOrdersService

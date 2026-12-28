import api, { toApiError } from '../api/api'

/** Órdenes de despacho (/dispatch_orders). Cada cambio de estado responde la orden completa. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// Las facturas se verifican en línea con su sistema
const TIMEOUT = 60000

const DispatchOrdersService = {
  all: (params) => call(() => api.get('/dispatch_orders/all', { params })),
  find: (id) => call(() => api.get(`/dispatch_orders/find/${id}`)),
  /** Facturas, transportadora y guía. */
  update: (id, data) => call(() => api.put(`/dispatch_orders/update/${id}`, data, { timeout: TIMEOUT })),
  /** `step`: preparing, picking, packing, invoicing, dispatch o cancel. */
  move: (step, id) => call(() => api.post(`/dispatch_orders/${step}/${id}`, {})),
  /** `step`: pending o cancel. */
  moveLine: (step, id) => call(() => api.post(`/dispatch_orders/details/${step}/${id}`, {})),
}

export default DispatchOrdersService

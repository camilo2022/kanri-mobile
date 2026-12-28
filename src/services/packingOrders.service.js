import api, { toApiError } from '../api/api'

/** Empaque de una orden de despacho (/dispatch_orders/packing_orders) y sus paquetes. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const BASE = '/dispatch_orders/packing_orders'

const PackingOrdersService = {
  find: (id) => call(() => api.get(`${BASE}/find/${id}`)),
  store: (dispatch_order_id) => call(() => api.post(`${BASE}/store`, { dispatch_order_id })),
  /** `step`: approve o cancel. */
  move: (step, id) => call(() => api.post(`${BASE}/${step}/${id}`, {})),
  addPackage: (packing_order_id, package_type_id) => call(() => api.post(`${BASE}/packages/store`, { packing_order_id, package_type_id })),
  openPackage: (id) => call(() => api.post(`${BASE}/packages/open/${id}`, {})),
  closePackage: (id, weight) => call(() => api.post(`${BASE}/packages/close/${id}`, { weight })),
  removePackage: (id) => call(() => api.delete(`${BASE}/packages/delete/${id}`)),
  /** Unidades por talla de una referencia en el paquete: reemplazan las que tenía. */
  fill: (packing_order_package_id, dispatch_order_detail_id, quantities) => call(() => api.post(`${BASE}/packages/details/save`, { packing_order_package_id, dispatch_order_detail_id, quantities })),
  removeLine: (id, dispatch_order_detail_id) => call(() => api.delete(`${BASE}/packages/details/delete/${id}`, { params: { dispatch_order_detail_id } })),
}

export default PackingOrdersService

import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Pedidos (/orders) y sus referencias (/orders/details). No se eliminan: se cancelan. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const { all, find, store, update } = createCrudService('/orders')

// Al despachar, el backend verifica cada factura en Siesa o en TNS
const DISPATCH_TIMEOUT = 90000

const OrdersService = {
  all,
  find,
  store,
  update,
  sellerApprove: (id, data) => call(() => api.post(`/orders/seller/approve/${id}`, data)),
  sellerPending: (id) => call(() => api.post(`/orders/seller/pending/${id}`)),
  sellerCancel: (id) => call(() => api.post(`/orders/seller/cancel/${id}`)),
  managedApprove: (id, data) => call(() => api.post(`/orders/managed/approve/${id}`, data)),
  managedAuthorize: (id, data) => call(() => api.post(`/orders/managed/authorize/${id}`, data)),
  managedSuspend: (id, data) => call(() => api.post(`/orders/managed/suspend/${id}`, data)),
  managedReject: (id, data) => call(() => api.post(`/orders/managed/reject/${id}`, data)),
  managedCancel: (id, data) => call(() => api.post(`/orders/managed/cancel/${id}`, data)),
  dispatch: (id, data) => call(() => api.post(`/orders/dispatch/${id}`, data, { timeout: DISPATCH_TIMEOUT })),
  storeDetail: (data) => call(() => api.post('/orders/details/store', data)),
  updateDetail: (id, data) => call(() => api.put(`/orders/details/update/${id}`, data)),
  /** `action`: approve, cancel, reject o suspend. */
  moveDetail: (id, action) => call(() => api.post(`/orders/details/${action}/${id}`)),
  /** Una por una: cada referencia se valida aparte, unas pueden cambiar y otras no. Devuelve las que fallaron: [{ id, error }]. */
  moveDetails: async (ids, action) => {
    const failed = []
    for (const id of ids) {
      await call(() => api.post(`/orders/details/${action}/${id}`)).catch((error) => failed.push({ id, error }))
    }
    return failed
  },
}

export default OrdersService

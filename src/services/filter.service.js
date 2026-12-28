import api, { toApiError } from '../api/api'

/** Filtro (/filter): qué referencias aprobadas de la sede se comprometen y en qué cantidades. Todo pide `headquarter_id`. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// Se consulta en línea con Siesa y Visual TNS, que a veces tardan
const TIMEOUT = 60000

const FilterService = {
  references: (params) => call(() => api.get('/filter/references', { params })),
  inventory: (params) => call(() => api.get('/filter/inventory', { params, timeout: TIMEOUT })),
  orders: (params) => call(() => api.get('/filter/orders', { params })),
  store: (data) => call(() => api.post('/filter/store', data, { timeout: TIMEOUT })),
}

export default FilterService

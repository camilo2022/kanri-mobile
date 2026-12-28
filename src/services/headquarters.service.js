import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Sedes: CRUD genérico sobre /enterprises/headquarters (la empresa es un filtro, no va en la ruta), sus bodegas y sus zonas. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const BASE = '/enterprises/headquarters'
const crud = createCrudService(BASE)

const HeadquartersService = {
  ...crud,
  all: (params, enterprise_id) => crud.all({ ...params, ...(enterprise_id && { enterprise_id }) }),
  assignWarehouse: (id, warehouse_id) => call(() => api.post(`${BASE}/warehouse/assign/${id}`, { warehouse_id })),
  removeWarehouse: (id, warehouse_id) => call(() => api.post(`${BASE}/warehouse/remove/${id}`, { warehouse_id })),
  // { model_type: clase completa de la zona o subzona, model_id }
  assignZoning: (id, data) => call(() => api.post(`${BASE}/zoning/assign/${id}`, data)),
  removeZoning: (id, data) => call(() => api.post(`${BASE}/zoning/remove/${id}`, data)),
}

export default HeadquartersService

import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Zonas comerciales: CRUD genérico sobre /zones y sus ciudades (POST /zones/location/assign|remove/{id}). */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const ZonesService = {
  ...createCrudService('/zones'),
  assignCity: (id, city_id) => call(() => api.post(`/zones/location/assign/${id}`, { city_id })),
  removeCity: (id, city_id) => call(() => api.post(`/zones/location/remove/${id}`, { city_id })),
}

export default ZonesService

import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Subzonas de una zona: all(params, zoneId), CRUD genérico y sus ciudades (el backend las refleja también en la zona). */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const SubzonesService = {
  ...createCrudService('/zones/subzones'),
  assignCity: (id, city_id) => call(() => api.post(`/zones/subzones/location/assign/${id}`, { city_id })),
  removeCity: (id, city_id) => call(() => api.post(`/zones/subzones/location/remove/${id}`, { city_id })),
}

export default SubzonesService

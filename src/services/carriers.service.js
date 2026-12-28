import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'
import { MULTIPART, buildFormData } from './multipart'

/** Transportadoras (/carriers). Guardar lleva el logo (multipart); update va por POST con `_method=PUT`, como las marcas. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const CarriersService = {
  ...createCrudService('/carriers'),
  store: (data) => call(async () => api.post('/carriers/store', await buildFormData(data), MULTIPART)),
  update: (id, data) => call(async () => api.post(`/carriers/update/${id}`, await buildFormData({ ...data, _method: 'PUT' }), MULTIPART)),
}

export default CarriersService

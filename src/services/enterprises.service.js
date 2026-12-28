import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Empresas (/enterprises). store y update llevan el logo (multipart) y update va por POST con `_method=PUT`, porque PHP
 * no lee archivos en un PUT real. En multipart un null no viaja: se manda vacío (''), que el
 * backend convierte en null.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const toForm = (data) => buildFormData(Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value ?? ''])))

const EnterprisesService = {
  ...createCrudService('/enterprises'),
  store: (data) => call(async () => api.post('/enterprises/store', await toForm(data), MULTIPART)),
  update: (id, data) => call(async () => api.post(`/enterprises/update/${id}`, await toForm({ ...data, _method: 'PUT' }), MULTIPART)),
}

export default EnterprisesService

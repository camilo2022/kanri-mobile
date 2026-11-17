import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Proveedores de un tipo (/typification/supplier_types/suppliers). all(params, tipoId), find, remove y restore son
 * los genéricos; store y update llevan el certificado bancario (multipart) y update va por POST con `_method=PUT`.
 */
const BASE = '/typification/supplier_types/suppliers'

const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const SuppliersService = {
  ...createCrudService(BASE),
  store: (data) => call(async () => api.post(`${BASE}/store`, await buildFormData(data), MULTIPART)),
  update: (id, data) => call(async () => api.post(`${BASE}/update/${id}`, await buildFormData({ ...data, _method: 'PUT' }), MULTIPART)),
}

export default SuppliersService

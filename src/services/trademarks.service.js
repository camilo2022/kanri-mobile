import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Marcas (/trademarks). all, find, remove y restore son los genéricos; store y update llevan archivos (multipart) y
 * update va por POST con `_method=PUT`, como la web (PHP no lee archivos en un PUT real).
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const crud = createCrudService('/trademarks')

const TrademarksService = {
  ...crud,
  store: (data) => call(async () => api.post('/trademarks/store', await buildFormData(data), MULTIPART)),
  update: (id, data) =>
    call(async () => api.post(`/trademarks/update/${id}`, await buildFormData({ ...data, _method: 'PUT' }), MULTIPART)),
  // Reemplaza todo `settings`: hay que enviar también `code` y las validaciones que ya existían
  setting: (id, data) => call(() => api.put(`/trademarks/setting/${id}`, data)),
  assignSize: (id, size_id) => call(() => api.post(`/trademarks/size/assign/${id}`, { size_id })),
  removeSize: (id, size_id) => call(() => api.post(`/trademarks/size/remove/${id}`, { size_id })),
  sizes: () => call(() => api.get('/sizes/all', { params: { is_finished_product: true } })),
}

export default TrademarksService

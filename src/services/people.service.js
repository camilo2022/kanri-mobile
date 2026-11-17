import api, { toApiError } from '../api/api'
import { resolveFiles } from './multipart'

/**
 * Servicio de personas (ver kanri-frontend/src/services/people.service.js). Crear y editar envían FormData
 * (multipart) porque llevan la foto; el update va por POST con `_method=PUT`, ya que PHP no lee multipart en PUT.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// La foto llega como { uri, name, type } y resolveFiles la vuelve archivo en el navegador. Los vacíos no se envían.
const toFormData = (data) => {
  const formData = new FormData()
  Object.keys(data).forEach((key) => {
    const value = data[key]
    if (value === null || value === undefined || value === '') return
    formData.append(key, value)
  })
  return formData
}

const multipart = {
  headers: { 'Content-Type': 'multipart/form-data' },
  // Evita que axios intente convertir el FormData
  transformRequest: (body) => body,
}

const PeopleService = {
  all: (params) => call(() => api.get('/people/all', { params })),
  find: (id) => call(() => api.get(`/people/find/${id}`)),
  store: (data) => call(async () => api.post('/people/store', toFormData(await resolveFiles(data)), multipart)),
  update: (id, data) =>
    call(async () => api.post(`/people/update/${id}`, toFormData(await resolveFiles({ ...data, _method: 'PUT' })), multipart)),
  remove: (id) => call(() => api.delete(`/people/delete/${id}`)),
  restore: (id) => call(() => api.patch(`/people/restore/${id}`, {})),
}

export default PeopleService

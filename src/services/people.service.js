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

// La foto llega como { uri, name, type } y resolveFiles la vuelve archivo en el navegador. null/undefined no se envían;
// los textos vacíos sí ('' llega como null a Laravel y responde "Este campo es obligatorio."). Antes también se omitían
// y, con el formulario vacío, el multipart salía SIN partes: Android no puede enviar un multipart vacío, la petición
// fallaba sin respuesta (botón ocupado y luego el falso "No hay conexión con el servidor").
const toFormData = (data) => {
  const formData = new FormData()
  let parts = 0
  Object.keys(data).forEach((key) => {
    const value = data[key]
    if (value === null || value === undefined) return
    formData.append(key, value)
    parts += 1
  })
  // Nunca un multipart vacío
  if (parts === 0) formData.append('_empty', '1')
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

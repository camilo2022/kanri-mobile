import api, { toApiError } from '../api/api'

/**
 * Constructores de curva (kanri-frontend/src/services/builders.service.js). Rutas verificadas en
 * kanri-backend/routes/api.php, grupo /cache/builders (permisos cache.builders.all|store|update|delete). El id de un
 * constructor es un UUID.
 *
 * Cuerpo de store/update: { trademark_id: [], category_id: [], subcategory_id: [], percentages: { [size_id]: % } }.
 * La suma de los porcentajes debe ser exactamente 100.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const BuildersService = {
  all: () => call(() => api.get('/cache/builders/all')),
  store: (data) => call(() => api.post('/cache/builders/store', data)),
  update: (uuid, data) => call(() => api.put(`/cache/builders/update/${uuid}`, data)),
  remove: (uuid) => call(() => api.delete(`/cache/builders/delete/${uuid}`)),
}

export default BuildersService

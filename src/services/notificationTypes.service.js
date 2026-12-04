import api, { toApiError } from '../api/api'

/**
 * Tipos de notificación / Eventos (/notification_types), con las mismas rutas que la web
 * (kanri-frontend/src/services/notification_types.service.js): all (eventos con sus alertas, tipos de destinatario y
 * formatos), find/{id}, store y update/{id}. `catalog` pide las listas de destinatarios con la url que trae `model_types`.
 * Permisos del backend: notification_types.all, .find, .store, .update y .audit.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const NotificationTypesService = {
  all: (params) => call(() => api.get('/notification_types/all', { params })),
  find: (id) => call(() => api.get(`/notification_types/find/${id}`)),
  store: (data) => call(() => api.post('/notification_types/store', data)),
  update: (id, data) => call(() => api.put(`/notification_types/update/${id}`, data)),
  catalog: (url) => call(() => api.get(url)),
}

export default NotificationTypesService

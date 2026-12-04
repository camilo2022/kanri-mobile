import api, { toApiError } from '../api/api'

/**
 * Notificaciones del usuario (/notifications), con las mismas rutas que la web (kanri-frontend/src/services):
 * all (paginado, con `meta.unread`), update/{id} (marca una como leída) y update_all (marca todas).
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const NotificationsService = {
  all: (params) => call(() => api.get('/notifications/all', { params })),
  update: (id) => call(() => api.put(`/notifications/update/${id}`, {})),
  updateAll: (params) => call(() => api.put('/notifications/update_all', {}, { params })),
  // Guarda el token de Expo del celular en la sesión actual (PUT /auth/push_token). Cerrar sesión lo borra con la sesión.
  registerPush: (pushToken, platform) => call(() => api.put('/auth/push_token', { push_token: pushToken, platform })),
}

export default NotificationsService

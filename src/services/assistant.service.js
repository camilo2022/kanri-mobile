import api, { toApiError } from '../api/api'

/**
 * Llave de IA de la persona (kanri-frontend/src/services/assistant.service.js). Rutas verificadas en
 * kanri-backend/routes/api.php (prefijo /assistant/key, permiso assistant.connect):
 * - POST /assistant/key/store: genera la llave (reemplaza la anterior). Devuelve { key, expires_at, inactivity_minutes }.
 * - DELETE /assistant/key/delete: la revoca. Devuelve { deleted }.
 * Los errores salen como en toApiError, para mostrar el mensaje del backend.
 */
const request = async (call) => {
  try {
    const response = await call()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const AssistantService = {
  storeKey: () => request(() => api.post('/assistant/key/store', {})),
  deleteKey: () => request(() => api.delete('/assistant/key/delete')),
}

export default AssistantService

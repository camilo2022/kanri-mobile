import api, { toApiError } from '../api/api'

/**
 * Servicios de Gestión de Producción (equivalente a kanri-frontend/src/services/production_management.service.js).
 * Rutas verificadas en kanri-backend/routes/api.php, grupo /management/production.
 */
const ProductionManagementService = {
  /**
   * Colección con sus fichas técnicas, órdenes de producción y la configuración de prioridad (checks, niveles y
   * reglas) y los estados posibles de la orden. Permiso: management.production.find.
   */
  find: async (id) => {
    try {
      const response = await api.get(`/management/production/find/${id}`)
      return response.data
    } catch (error) {
      throw toApiError(error)
    }
  },

  /**
   * Guarda una orden completa (POST /management/production/save, JSON, permiso management.production.save). Devuelve
   * { success, data } o { success: false, error } con el cuerpo del error (422: { message, attributes, errors }),
   * igual que los servicios de colecciones, para marcar los campos con error.
   */
  save: async (payload) => {
    try {
      const response = await api.post('/management/production/save', payload)
      return { success: true, data: response.data.data }
    } catch (error) {
      return { success: false, error: toApiError(error) }
    }
  },
}

export default ProductionManagementService

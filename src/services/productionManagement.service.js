import api, { toApiError } from '../api/api'
import { findWithAllSheets } from './collectionManagement.service'

const findRaw = async (id, params) => {
  try {
    const response = await api.get(`/management/production/find/${id}`, { params })
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

/**
 * Servicios de Gestión de Producción (equivalente a kanri-frontend/src/services/production_management.service.js).
 * Rutas verificadas en kanri-backend/routes/api.php, grupo /management/production.
 */
const ProductionManagementService = {
  /**
   * Colección con sus fichas técnicas, órdenes de producción y la configuración de prioridad (checks, niveles y
   * reglas) y los estados posibles de la orden. Permiso: management.production.find.
   *
   * Sin `trademark_id` el backend solo devuelve el árbol de marcas (y ready_references, unworked_dates,
   * worked_processes) con `technical_sheets` vacío; por eso, sin `params`, se piden además las fichas de cada marca
   * y se juntan en `collection.technical_sheets` (ver findWithAllSheets). Con `params` la respuesta va tal cual.
   */
  find: (id, params, onProgress) => (params ? findRaw(id, params) : findWithAllSheets(findRaw, id, onProgress)),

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

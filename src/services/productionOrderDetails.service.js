import api, { toApiError } from '../api/api'

/**
 * Detalles de orden de producción para elegir el destino de un traslado (ver
 * kanri-frontend/src/services/production_order_details.service.js). Ruta verificada en routes/api.php:
 * GET /movements/production_order_details/all (permiso movements.production_order_details.all o movements.find o
 * movements.save).
 */
const ProductionOrderDetailsService = {
  all: async (params) => {
    try {
      const response = await api.get('/movements/production_order_details/all', { params })
      return response.data
    } catch (error) {
      throw toApiError(error)
    }
  },
}

export default ProductionOrderDetailsService

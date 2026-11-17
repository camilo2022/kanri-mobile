import api, { toApiError } from '../api/api'
import ProductionOrdersService from './productionOrders.service'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Transformaciones de órdenes de producción (kanri-frontend/src/services/transformations.service.js). La orden de
 * origen de cada transformación se lee con las mismas rutas de órdenes que usa la
 * pantalla de detalle (GET /technical_sheets/production_orders/find/{id}, permiso technical_sheets.production_orders.find).
 *
 * Crear: POST /technical_sheets/transformations/store (multipart, permiso technical_sheets.transformations.store).
 * Como la web, va en multipart porque lleva fotos. El origen se actualiza antes con ProductionOrdersWriteService.update.
 */
const TransformationsService = {
  /** Guarda la transformación. Los errores 422 llegan como { message, errors: { campo: [mensajes] } } */
  store: async (data) => {
    try {
      const response = await api.post('/technical_sheets/transformations/store', await buildFormData(data), MULTIPART)
      return response.data
    } catch (error) {
      throw toApiError(error)
    }
  },

  /**
   * Lee cada orden de origen por separado: si una falla (por ejemplo, fue eliminada), las demás siguen cargando.
   * Devuelve [{ id, order, error }], donde error es el mensaje del backend o null.
   */
  findOrigins: (ids) =>
    Promise.all(
      ids.map((id) =>
        ProductionOrdersService.find(id)
          .then((response) => ({ id, order: response.data?.production_order ?? null, error: null }))
          .catch((error) => ({
            id,
            order: null,
            error: error?.error?.message ?? error?.message ?? 'No se pudo cargar la orden de origen',
          })),
      ),
    ),
}

export default TransformationsService

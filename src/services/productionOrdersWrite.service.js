import api, { toApiError } from '../api/api'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Escritura de órdenes de producción (kanri-frontend/src/services/production_orders.service.js, store y update).
 * Rutas verificadas en kanri-backend/routes/api.php:
 * - POST /technical_sheets/production_orders/store (permiso technical_sheets.production_orders.store)
 * - POST /technical_sheets/production_orders/update/{id} con _method=PUT (permiso technical_sheets.production_orders.update).
 *   La ruta del backend es PUT; se envía por POST con _method, igual que la web, porque PHP no lee multipart en PUT.
 *
 * Los catálogos del formulario (tela, proveedores, productos) se piden con los servicios ya existentes.
 * Si el backend responde 422, el error trae { message, attributes, errors }, como en la web.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const ProductionOrdersWriteService = {
  store: (data) =>
    call(async () => api.post('/technical_sheets/production_orders/store', await buildFormData(data), MULTIPART)),

  update: (id, data) =>
    call(async () =>
      api.post(`/technical_sheets/production_orders/update/${id}`, await buildFormData({ ...data, _method: 'PUT' }), MULTIPART),
    ),
}

export default ProductionOrdersWriteService

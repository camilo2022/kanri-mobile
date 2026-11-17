import api, { toApiError } from '../api/api'

/**
 * Servicios del Cronograma de Producción (equivalente a kanri-frontend/src/views/pages/productionSchedule y a
 * ProductionOrdersService.all / ProcessesService.all de la web). No hay endpoint propio: la web usa la lista de
 * órdenes con filtros por fecha y proceso. Rutas verificadas en kanri-backend/routes/api.php:
 * - GET /technical_sheets/production_orders/all (permiso technical_sheets.production_orders.all). Sin ficha, el
 *   backend exige start_date y end_date (ProductionOrderAllRequest).
 * - GET /workflow/processes/all (permiso workflow.processes.all), con in_production_order=true para la lista.
 *
 * Cada función devuelve el cuerpo de la respuesta; los errores salen como en toApiError (mensaje del backend o
 * `errors` por campo en un 422).
 */
const request = async (call) => {
  try {
    const response = await call()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const ProductionScheduleService = {
  /** Órdenes con alguna programación en el rango. Respuesta: { data: { production_orders } }. */
  orders: (params) => request(() => api.get('/technical_sheets/production_orders/all', { params })),

  /** Procesos que aparecen en producción. Respuesta: { data: { processes } }. */
  processes: (params) => request(() => api.get('/workflow/processes/all', { params })),
}

export default ProductionScheduleService

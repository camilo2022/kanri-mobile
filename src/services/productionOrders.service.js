import api, { toApiError } from '../api/api'

/**
 * Órdenes de producción (kanri-frontend/src/services/production_orders.service.js). Rutas verificadas en
 * kanri-backend/routes/api.php:
 * - GET /technical_sheets/find?product_id=… (permiso technical_sheets.find): la ficha técnica del producto. Las
 *   órdenes cuelgan de la ficha, así que la pantalla la busca primero, igual que la web.
 * - GET /technical_sheets/production_orders/all/{technical_sheet_id} (permiso technical_sheets.production_orders.all)
 * - GET /technical_sheets/production_orders/find/{id} (permiso technical_sheets.production_orders.find)
 * - Los PDF se abren con las direcciones firmadas de la lista (pdf_url y technical_sheet_pdf_url): ver services/pdf.service.js.
 *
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

const ProductionOrdersService = {
  /** Ficha técnica de un producto. Devuelve { technical_sheet }. */
  findTechnicalSheet: (productId) =>
    request(() => api.get('/technical_sheets/find', { params: { product_id: productId } })),

  /** Lista paginada de órdenes de una ficha: search, per_page, page, column, dir, with_trashed. */
  all: (technicalSheetId, params) =>
    request(() =>
      api.get(
        technicalSheetId
          ? `/technical_sheets/production_orders/all/${technicalSheetId}`
          : '/technical_sheets/production_orders/all',
        { params },
      ),
    ),

  /** Una orden con sus curvas, telas, rollos y piezas. Devuelve { production_order, status_production_order }. */
  find: (id) => request(() => api.get(`/technical_sheets/production_orders/find/${id}`)),

  // Los PDF de la orden y de su ficha técnica salen de la lista (pdf_url, technical_sheet_pdf_url): ver services/pdf.service.js
}

export default ProductionOrdersService

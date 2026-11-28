import api, { toApiError } from '../api/api'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Fichas técnicas de un producto, con las mismas rutas que la web (kanri-frontend/src/services/technical_sheets.service.js
 * y routes/api.php, grupo /technical_sheets). Permisos del backend: technical_sheets.find, .store y .update.
 *
 * Guardar y actualizar van como multipart (pueden llevar fotos). Actualizar se hace con POST + `_method: PUT`,
 * igual que la web, porque PHP no lee bien un multipart enviado con PUT.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const TechnicalSheetsService = {
  /**
   * Ficha de un producto (GET /technical_sheets/find?product_id=…). Si el producto aún no tiene ficha, el backend
   * responde 404: se devuelve null para que la pantalla ofrezca crearla, y no un error.
   */
  find: async (productId) => {
    try {
      const response = await api.get('/technical_sheets/find', { params: { product_id: productId } })
      return response.data
    } catch (error) {
      if (error.response?.status === 404) return null
      throw toApiError(error)
    }
  },

  // Crear: POST /technical_sheets/store (multipart: datos, insumos, fotos y procesos)
  store: (data) => call(async () => api.post('/technical_sheets/store', await buildFormData(data), MULTIPART)),

  // Actualizar: POST /technical_sheets/update/{id} con _method PUT (multipart)
  update: (id, data) =>
    call(async () => api.post(`/technical_sheets/update/${id}`, await buildFormData({ ...data, _method: 'PUT' }), MULTIPART)),

  /**
   * Catálogo que pide un selectdinamic de la estructura (la url viene de `model_types` del producto, con {param}
   * ya reemplazado por quien llama). Devuelve el cuerpo tal cual: { data: { <clave>: [...] } }.
   */
  catalog: (url, params) => call(() => api.get(url, { params })),

  // La ficha de procesos en PDF sale de la lista de productos (process_pdf_url): ver services/pdf.service.js
}

/**
 * Catálogos fijos del encabezado de la ficha. Cada uno trae la ruta de la web y la clave de la respuesta.
 * `params` se pasa tal cual (solo supply_types pide in_technical_sheet, igual que la web).
 */
export const HEADER_CATALOGS = {
  collections: { url: '/collections/all', key: 'collections' },
  subgroups: { url: '/classification/subgroups/all', key: 'subgroups' },
  garmentTypes: { url: '/typification/garment_types/all', key: 'garment_types' },
  washTones: { url: '/wash_tones/all', key: 'wash_tones' },
  colors: { url: '/colors/all', key: 'colors' },
  backTypes: { url: '/typification/back_types/all', key: 'back_types' },
  bootTypes: { url: '/typification/boot_types/all', key: 'boot_types' },
  yokeTypes: { url: '/typification/yoke_types/all', key: 'yoke_types' },
  waistbandTypes: { url: '/typification/waistband_types/all', key: 'waistband_types' },
  employees: { url: '/employees/all', key: 'employees' },
  typologies: { url: '/typification/typologies/all', key: 'typologies' },
  supplyTypes: { url: '/typification/supply_types/all', key: 'supply_types', params: { in_technical_sheet: true } },
}

/** Lista de un catálogo fijo; las listas llegan en la clave de HEADER_CATALOGS, si no, vacía. */
export const fetchHeaderCatalog = async (name) => {
  const { url, key, params } = HEADER_CATALOGS[name]
  try {
    const response = await api.get(url, { params })
    return Array.isArray(response.data?.data?.[key]) ? response.data.data[key] : []
  } catch (error) {
    throw toApiError(error)
  }
}

export default TechnicalSheetsService

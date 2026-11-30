import api, { toApiError } from '../api/api'

/**
 * Servicios de Gestión de Colecciones (ver kanri-frontend/src/services/collection_management.service.js y los
 * servicios de los catálogos que carga ManagementCollection.js). Rutas verificadas en kanri-backend/routes/api.php.
 */
const get = async (url, params) => {
  try {
    const response = await api.get(url, { params })
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// Mismo aplanado que `appendFormData` de la web: objetos y listas con corchetes; null/undefined se omiten
const appendFormData = (formData, data, parentKey = '') => {
  if (data === null || data === undefined) return
  // Archivo de React Native: { uri, name, type }
  if (typeof data === 'object' && data.uri && data.name && data.type) {
    formData.append(parentKey, data)
    return
  }
  if (Array.isArray(data)) {
    data.forEach((value, index) => appendFormData(formData, value, `${parentKey}[${index}]`))
    return
  }
  if (typeof data === 'object') {
    Object.entries(data).forEach(([key, value]) =>
      appendFormData(formData, value, parentKey ? `${parentKey}[${key}]` : key),
    )
    return
  }
  formData.append(parentKey, String(data))
}

const CollectionManagementService = {
  /** Colección con su árbol marca → categoría → subcategoría (GET /management/collections/find/{id}, permiso management.collections.find). Con trademark_id y category_id (y subcategory_id) trae además las fichas técnicas de esa categoría. */
  find: (id, params) => get(`/management/collections/find/${id}`, params),

  /**
   * Guarda una ficha (POST /management/collections/save, permiso management.collections.save). Devuelve
   * { success, data } o { success: false, error } con el cuerpo del error del backend (422: { message, attributes,
   * errors }), igual que la web, para marcar los campos con error.
   */
  save: async (payload) => {
    try {
      const formData = new FormData()
      appendFormData(formData, payload)
      const response = await api.post('/management/collections/save', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return { success: true, data: response.data.data }
    } catch (error) {
      return { success: false, error: toApiError(error) }
    }
  },

  /**
   * Colecciones para elegir (GET /collections/all). Acepta los mismos parámetros que las listas de la web
   * (search, page, per_page, column, dir, with_trashed); sin `per_page` el backend devuelve todas.
   */
  collections: (params) => get('/collections/all', params),

  // Catálogos que usa la pantalla (mismas rutas que los servicios de la web)
  processes: () => get('/workflow/processes/all', { in_technical_sheet: true }),
  supplyTypes: () => get('/typification/supply_types/all', { in_technical_sheet: true }),
  garmentTypes: () => get('/typification/garment_types/all'),
  washTones: () => get('/wash_tones/all'),
  bootTypes: () => get('/typification/boot_types/all'),
  trademarks: () => get('/trademarks/all'),
  categories: () => get('/categorization/categories/all'),
  subcategories: (categoryId) => get(`/categorization/categories/subcategories/all/${categoryId}`),
  typologies: () => get('/typification/typologies/all'),
}

export default CollectionManagementService

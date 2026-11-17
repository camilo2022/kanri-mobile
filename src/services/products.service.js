import api, { toApiError } from '../api/api'

/**
 * Productos (/products), con las mismas rutas que la web (kanri-frontend/src/services/products.service.js):
 * all, find, store y update. Además están los catálogos que piden el formulario y la lista (marcas, categorías y
 * subcategorías), que la web también llama desde la misma página.
 *
 * No hay desactivar ni activar: el backend no tiene rutas delete/restore para productos (aunque el modelo usa
 * borrado lógico), así que este servicio no las incluye.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const ProductsService = {
  all: (params) => call(() => api.get('/products/all', { params })),
  find: (id) => call(() => api.get(`/products/find/${id}`)),
  store: (data) => call(() => api.post('/products/store', data)),
  update: (id, data) => call(() => api.put(`/products/update/${id}`, data)),
  trademarks: () => call(() => api.get('/trademarks/all')),
  categories: () => call(() => api.get('/categorization/categories/all')),
  subcategories: (categoryId) => call(() => api.get(`/categorization/categories/subcategories/all/${categoryId}`)),
}

export default ProductsService

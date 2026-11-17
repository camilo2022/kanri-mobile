import api, { toApiError } from '../api/api'

/**
 * Servicio genérico de un catálogo. Todos los catálogos de KANRI usan las mismas rutas
 * (ver kanri-frontend/src/services/*.service.js):
 *   GET <base>/all · GET <base>/find/{id} · POST <base>/store · PUT <base>/update/{id}
 *   DELETE <base>/delete/{id} (desactiva) · PATCH <base>/restore/{id} (activa)
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

export const createCrudService = (base) => ({
  // Los sub-catálogos (cargos de un área…) piden /all/{id del padre}
  all: (params, parentId) => call(() => api.get(parentId ? `${base}/all/${parentId}` : `${base}/all`, { params })),
  find: (id) => call(() => api.get(`${base}/find/${id}`)),
  store: (data) => call(() => api.post(`${base}/store`, data)),
  update: (id, data) => call(() => api.put(`${base}/update/${id}`, data)),
  remove: (id) => call(() => api.delete(`${base}/delete/${id}`)),
  restore: (id) => call(() => api.patch(`${base}/restore/${id}`, {})),
})

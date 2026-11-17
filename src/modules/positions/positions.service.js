import api, { toApiError } from '../../api/api'

/**
 * Permisos de un cargo (ver kanri-frontend/src/services/positions.service.js). El CRUD de cargos lo hace el
 * servicio genérico de catálogos; aquí van solo las rutas de autorización:
 *   GET  <base>/find/{id}                        → data.position con roles y permissions
 *   POST <base>/authorization/assign/{id}        { permission_id } → data.position actualizado
 *   POST <base>/authorization/remove/{id}        { permission_id } → data.position actualizado
 * `base` es CATALOGS.areas.children.base ('/organizational_structure/areas/positions').
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

export const createPositionsService = (base) => ({
  find: (id) => call(() => api.get(`${base}/find/${id}`)),
  assign: (id, permissionId) => call(() => api.post(`${base}/authorization/assign/${id}`, { permission_id: permissionId })),
  revoke: (id, permissionId) => call(() => api.post(`${base}/authorization/remove/${id}`, { permission_id: permissionId })),
})

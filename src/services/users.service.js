import api, { toApiError } from '../api/api'

/**
 * Servicio de usuarios (ver kanri-frontend/src/services/users.service.js). Además del CRUD, asigna y retira
 * permisos directos (`/users/authorization/*`) y accesos de producción (`/users/workflow/*`).
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const UsersService = {
  all: (params) => call(() => api.get('/users/all', { params })),
  find: (id) => call(() => api.get(`/users/find/${id}`)),
  store: (data) => call(() => api.post('/users/store', data)),
  update: (id, data) => call(() => api.put(`/users/update/${id}`, data)),
  remove: (id) => call(() => api.delete(`/users/delete/${id}`)),
  restore: (id) => call(() => api.patch(`/users/restore/${id}`, {})),
  // Permisos directos: la respuesta trae el usuario actualizado en data.user
  assign: (id, permissionId) => call(() => api.post(`/users/authorization/assign/${id}`, { permission_id: permissionId })),
  revoke: (id, permissionId) => call(() => api.post(`/users/authorization/remove/${id}`, { permission_id: permissionId })),
  // Producción: data = { model_type: 'App\\Models\\Process' | 'App\\Models\\Subprocess' | 'App\\Models\\Operation', model_id }
  assignWorkflow: (id, data) => call(() => api.post(`/users/workflow/assign/${id}`, data)),
  revokeWorkflow: (id, data) => call(() => api.post(`/users/workflow/remove/${id}`, data)),
}

export default UsersService

import api, { toApiError } from '../api/api'

/** Servicio de empleados (ver kanri-frontend/src/services/employees.service.js). Mismas rutas que cualquier catálogo. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const EmployeesService = {
  all: (params) => call(() => api.get('/employees/all', { params })),
  find: (id) => call(() => api.get(`/employees/find/${id}`)),
  store: (data) => call(() => api.post('/employees/store', data)),
  update: (id, data) => call(() => api.put(`/employees/update/${id}`, data)),
  remove: (id) => call(() => api.delete(`/employees/delete/${id}`)),
  restore: (id) => call(() => api.patch(`/employees/restore/${id}`, {})),
  // Permisos de un rol (pantalla "Visualizar")
  findRole: (id) => call(() => api.get(`/authorization/roles/find/${id}`)),
}

export default EmployeesService

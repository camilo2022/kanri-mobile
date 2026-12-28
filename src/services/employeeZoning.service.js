import api, { toApiError } from '../api/api'

/** Lo que se le asigna a un empleado: sedes, zonas y subzonas, bodegas y marcas (employee_zoning.service.js de la web). */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// El backend pide la clase completa del modelo
export const ZONE = 'App\\Models\\Zone'
export const SUBZONE = 'App\\Models\\Subzone'

const EmployeeZoningService = {
  assignHeadquarter: (id, headquarter_id) => call(() => api.post(`/employees/headquarter/assign/${id}`, { headquarter_id })),
  removeHeadquarter: (id, headquarter_id) => call(() => api.post(`/employees/headquarter/remove/${id}`, { headquarter_id })),
  // { model_type: ZONE o SUBZONE, model_id }
  assignZoning: (id, data) => call(() => api.post(`/employees/zoning/assign/${id}`, data)),
  removeZoning: (id, data) => call(() => api.post(`/employees/zoning/remove/${id}`, data)),
  assignWarehouse: (id, warehouse_id) => call(() => api.post(`/employees/warehouse/assign/${id}`, { warehouse_id })),
  removeWarehouse: (id, warehouse_id) => call(() => api.post(`/employees/warehouse/remove/${id}`, { warehouse_id })),
  assignTrademark: (id, trademark_id) => call(() => api.post(`/employees/trademark/assign/${id}`, { trademark_id })),
  removeTrademark: (id, trademark_id) => call(() => api.post(`/employees/trademark/remove/${id}`, { trademark_id })),
}

export default EmployeeZoningService

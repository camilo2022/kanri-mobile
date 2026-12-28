import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Sucursales de una razón social: all(params, companyId), CRUD genérico y el empleado a cargo. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const BranchesService = {
  ...createCrudService('/customers/companies/branches'),
  assignEmployee: (id, employee_id) => call(() => api.post(`/customers/companies/branches/employee/assign/${id}`, { employee_id })),
  removeEmployee: (id) => call(() => api.post(`/customers/companies/branches/employee/remove/${id}`, {})),
}

export default BranchesService

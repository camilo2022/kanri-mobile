import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Razones sociales de un cliente: all(params, customerId), CRUD genérico y configuración comercial. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const CompaniesService = {
  ...createCrudService('/customers/companies'),
  // Solo las secciones que cambian: las demás se conservan y una sección en null se quita
  setting: (id, settings) => call(() => api.put(`/customers/companies/setting/${id}`, { settings })),
}

export default CompaniesService

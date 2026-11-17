import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/**
 * Reglas de estándar (/rules, ver kanri-frontend/src/services/rules.service.js). Usa el CRUD genérico y agrega:
 *   PUT /rules/setting/{item_id}  guarda los pesos de los campos (settings.weights) del ítem de reglas
 *   GET <url del campo>           trae el catálogo de un campo (por ejemplo marcas); algunas urls piden el id del padre
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const RulesService = {
  ...createCrudService('/rules'),
  setting: (id, data) => call(() => api.put(`/rules/setting/${id}`, data)),
  catalog: (url) => call(() => api.get(url)),
}

export default RulesService

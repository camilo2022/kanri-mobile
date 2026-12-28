import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Niveles de las razones sociales: CRUD genérico sobre /rankings/levels, sus rangos, la matriz y la configuración del cálculo. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const LevelsService = {
  ...createCrudService('/rankings/levels'),
  matrix: () => call(() => api.get('/rankings/levels/matrix')),
  // El id es el del ítem de los niveles (level.item.id), no el de un nivel
  setting: (itemId, data) => call(() => api.put(`/rankings/levels/setting/${itemId}`, data)),
  assignRange: (id, range_id) => call(() => api.post(`/rankings/levels/range/assign/${id}`, { range_id })),
  removeRange: (id, range_id) => call(() => api.post(`/rankings/levels/range/remove/${id}`, { range_id })),
}

export default LevelsService

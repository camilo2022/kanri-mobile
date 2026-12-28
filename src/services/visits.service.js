import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/** Visitas: agenda (/visits), inicio y cierre con la ubicación del celular y observaciones. No tienen restore. */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const { all, find, store, update, remove } = createCrudService('/visits')

const VisitsService = {
  all,
  find,
  store,
  update,
  remove,
  options: () => call(() => api.get('/visits/options')),
  // Las propias desde la última que se inició: la que esté en curso siempre sale de primera
  started: () => all({ column: 'started_at', dir: 'desc', per_page: 20, page: 1, with_trashed: false }).then((response) => response.data?.visits ?? []),
  start: (id, data) => call(() => api.post(`/visits/start/${id}`, data)),
  finish: (id, data) => call(() => api.post(`/visits/finish/${id}`, data)),
  observation: (id, data) => call(() => api.post(`/visits/observation/${id}`, data)),
}

export default VisitsService

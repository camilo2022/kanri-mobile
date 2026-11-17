import api, { toApiError } from '../api/api'
import { createCrudService } from './crud.service'

/**
 * Servicios del flujo de procesos (ver kanri-frontend/src/services/processes|subprocesses|operations.service.js y
 * routes/api.php bajo /workflow/processes). Comparten las rutas del CRUD genérico y agregan:
 *   PUT <base>/setting/{id}  guarda `settings` (el esquema de tablas) · GET <base>/qr/{id}  genera el QR del puesto
 *
 * Los subprocesos y operaciones piden la lista con el id del padre: GET <base>/all/{process_id|subprocess_id}.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const createWorkflowService = (base) => ({
  ...createCrudService(base),
  setting: (id, data) => call(() => api.put(`${base}/setting/${id}`, data)),
  // Respuesta: { qr: 'data:image/svg+xml;base64,...', url, workstation: { type, id, name, path } }
  qr: (id) => call(() => api.get(`${base}/qr/${id}`)),
})

export const processesService = createWorkflowService('/workflow/processes')
export const subprocessesService = createWorkflowService('/workflow/processes/subprocesses')
export const operationsService = createWorkflowService('/workflow/processes/subprocesses/operations')

// Tonos de lavado: condiciones de los siguientes subprocesos (GET /wash_tones/all)
export const washTonesService = createCrudService('/wash_tones')

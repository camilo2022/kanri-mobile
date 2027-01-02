import api, { toApiError } from '../api/api'

/**
 * Gestión de productividad (turnos por proceso, registros de trabajo y paradas), con las mismas rutas de la web
 * (kanri-frontend/src/services/productivity.service.js y productivity_details.service.js; routes/api.php bajo
 * /productivity y /productivity/details). El flujo del puesto con QR (workstation, start, stops, finish) va aparte.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// Filtros que acepta GET /productivity/all (ProductivityAllRequest). `with_trashed` no está en el Request, pero el
// controlador lo lee ($request->boolean('with_trashed')) para incluir los turnos desactivados
const ALL_PARAMS = ['model_type', 'model_id', 'search', 'per_page', 'page', 'date', 'date_from', 'date_to', 'column', 'dir', 'with_trashed']

const ProductivityService = {
  /**
   * Turnos de un elemento. params: { model_type: 'App\\Models\\Process', model_id, per_page, page, date (un día),
   * date_from / date_to (rango), column (id, date, start_time, end_time, created_at, updated_at), dir, with_trashed }.
   * Cada turno trae sus productivity_details en crudo; el estado, lo producido y el cumplimiento se calculan en el
   * celular (modules/productivity/shiftModel.js).
   */
  all: (params = {}) =>
    call(() =>
      api.get('/productivity/all', {
        params: Object.fromEntries(
          Object.entries(params).filter(([key, value]) => ALL_PARAMS.includes(key) && value !== undefined && value !== null && value !== ''),
        ),
      }),
    ),
  find: (id) => call(() => api.get(`/productivity/find/${id}`)),
  store: (data) => call(() => api.post('/productivity/store', data)),
  update: (id, data) => call(() => api.put(`/productivity/update/${id}`, data)),
  // Registros de trabajo del turno (terminados, en curso y programados): { productivity_details, meta }. Con { page, per_page }
  // los pagina el backend (meta.pagination); sin ellos vienen todos
  workLogs: (id, params) => call(() => api.get(`/productivity/details/all/${id}`, { params })),
  // Desactivar (DELETE) y activar (PATCH) un turno
  remove: (id) => call(() => api.delete(`/productivity/delete/${id}`)),
  restore: (id) => call(() => api.patch(`/productivity/restore/${id}`, {})),
  // Productividad de un movimiento en su proceso (permiso movements.find): registros de trabajo en crudo de la
  // referencia en los puestos del proceso, con units / other_units por destino y su paso (`step`), y los pasos que la ficha
  // le exige al lote en el proceso (`steps`): { measurement, received, steps, productivity_details }
  movementProductivity: (movementId) => call(() => api.get(`/productivity/details/movement/${movementId}`)),
  // Productividad de una referencia (permiso products.find; botón "Ver productividad" del listado de productos): los
  // registros de trabajo iniciados de todos los lotes de la ficha, de todos los turnos y procesos, en crudo con el turno y
  // su proceso (`productivity.model`): { productivity_details, meta }. La línea por lote/proceso/puesto se arma en el celular
  technicalSheetProductivity: (technicalSheetId) =>
    call(() => api.get(`/productivity/details/technical_sheet/${technicalSheetId}`)),
  // Reprocesos de un registro de trabajo (permiso productivity.reprocess, procesos con settings.reprocesses): pasos del
  // lote y reprocesos hechos { productivity_detail, steps }; registrar { units, steps: [key], note } y anular por posición
  reprocesses: (id) => call(() => api.get(`/productivity/details/reprocess/${id}`)),
  reprocess: (id, data) => call(() => api.post(`/productivity/details/reprocess/${id}`, data)),
  removeReprocess: (id, index) => call(() => api.delete(`/productivity/details/reprocess/${id}/${index}`)),
  // Catálogo de paradas crudo con su tipo: { stops: [{ id, name, settings, stop_type: [{ settings }] }] }
  stops: () => call(() => api.get('/typification/stop_types/stops/all', { params: { with_trashed: false, column: 'name', dir: 'asc' } })),

  // Programación del turno (procesos con puestos que tienen medición, por lote o por unidades), como Schedule.js de la
  // web. Opciones para programar (ProductivityDetailOptionsResource, permiso productivity.store): { busy (ocupados en
  // otros turnos), by_lot (primer proceso: se digita la hora de fin), chain (se programa en cadena), workstations (solo
  // en cadena; si no, se arman con workstationsOf) }. 422 si el turno terminó o el proceso no tiene puestos con medición
  scheduleOptions: (id) => call(() => api.get(`/productivity/details/options/${id}`)),
  // Fila programada (ProductivityDetailStoreRequest): { productivity_id, model_type, model_id, production_order_id,
  // start (HH:MM, dentro del turno; con el turno en curso no antes de ahora), employees (mínimo 1), pending_employees
  // ({ id de fila pendiente: [empleados] } de las otras filas del mismo envío), multiplier (obligatorio si el puesto lo
  // pide), units (obligatorio en puestos por tandas, hasta lo que le falta al lote) y end (HH:MM posterior a start,
  // obligatorio en programación por lote) }
  scheduleStore: (data) => call(() => api.post('/productivity/details/store', data)),
  // Mismo cuerpo (ProductivityDetailUpdateRequest); solo filas que la estación no ha iniciado (productivity.update)
  scheduleUpdate: (id, data) => call(() => api.put(`/productivity/details/update/${id}`, data)),
  // Quitar una fila programada que la estación no ha iniciado y cuyo turno no terminó (productivity.delete)
  scheduleRemove: (id) => call(() => api.delete(`/productivity/details/delete/${id}`)),
  // Programación en cadena (Corte: proceso por lote con subprocesos en secuencia), como ChainSchedule.js de la web (POST
  // /productivity/details/schedule/{id}, permiso productivity.store). Cuerpo: { preview?, production_orders: [{ id,
  // removed: ['App\\Models\\Subprocess:604'], employees: { 'App\\Models\\Subprocess:602': [15, 16] } }] } en el orden en
  // que se trabajan (cada grupo de employees con al menos una persona). Con preview: true solo calcula y responde
  // { rows, errors } sin guardar (las filas con removed: true son los puestos quitados, para volver a programarlos);
  // sin preview reemplaza lo programado sin iniciar. Los problemas llegan como 422 con errors['production_orders.{n}']
  scheduleChain: (id, data) => call(() => api.post(`/productivity/details/schedule/${id}`, data)),
  // Lotes que se pueden programar en un puesto (GET /technical_sheets/production_orders/all con process_id, model_type y
  // model_id; permiso technical_sheets.production_orders.all): cada uno trae `estimate`, `planned_date` y
  // `previous_missing` (puestos anteriores de la cadena donde al lote aún le falta estar programado). Como la web
  // (fetchReferences de Productivity.js) se pide siempre con `pending_previous` (también trae los lotes que esperan un
  // anterior, que la pantalla maneja en vivo) y, con `productivityId`, sin contar las filas sin iniciar
  // de ese turno. `chain` (programación en cadena): los lotes a los que les falta algún puesto de la cadena, solo con su
  // referencia y su fecha planeada
  scheduleReferences: (processId, modelType, modelId, productivityId = null, chain = false) =>
    call(() =>
      api.get('/technical_sheets/production_orders/all', {
        params: {
          process_id: processId,
          model_type: modelType,
          model_id: modelId,
          with_trashed: false,
          pending_previous: 1,
          ...(productivityId ? { productivity_id: productivityId } : {}),
          ...(chain ? { chain: 1 } : {}),
        },
      }),
    ),
}

export default ProductivityService

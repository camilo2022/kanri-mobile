import api, { toApiError } from '../api/api'

/**
 * Servicio del registro de trabajo en un puesto (QR del puesto). Rutas de kanri-backend/routes/api.php bajo
 * /productivity/details (ProductivityDetailController), permiso productivity.workstation. Replica el servicio de la
 * web (productivity_details.service.js: workstation, myWorkstations, reference, start, startStop, endStop, plus,
 * minus, finish) y el de paradas (stops.service.js), pero devuelve { success, data } o { success: false, error }
 * como los demás servicios de la app, para que las pantallas no tengan que usar try/catch en cada llamada.
 */
const BASE = '/productivity/details'

const request = async (method, url, body, params) => {
  try {
    const response = method === 'get' ? await api.get(url, params ? { params } : undefined) : await api.post(url, body ?? {})
    return { success: true, data: response.data.data, message: response.data.message }
  } catch (error) {
    return { success: false, error: toApiError(error) }
  }
}

// Un puesto programado puede tener varios trabajos en curso (uno por grupo): cada acción dice sobre cuál actúa
const withDetail = (productivityDetailId, body = {}) => ({
  ...body,
  ...(productivityDetailId ? { productivity_detail_id: productivityDetailId } : {}),
})

const WorkstationService = {
  /**
   * Puesto crudo (con sus padres y los turnos de su proceso), el registro en curso si lo tiene y, en los puestos
   * programados, la lista de trabajos en curso y los lotes que se pueden trabajar
   * (GET /productivity/details/workstation/{token} → { workstation, productivity_detail, productivity_details,
   * references }). Con `productivityDetailId` abre ese trabajo en curso. `references: false` no trae los lotes para
   * elegir (más rápido): se usa al refrescar el trabajo y al abrir Finalizar.
   */
  workstation: (token, productivityDetailId = null, references = true) =>
    request('get', `${BASE}/workstation/${token}`, null, {
      ...(productivityDetailId ? { productivity_detail_id: productivityDetailId } : {}),
      ...(references ? {} : { references: 0 }),
    }),

  /**
   * Puestos del usuario, siempre con las tres listas (vacías si el backend no las trae):
   * - `workstations`: a los que entra a esta hora, por su programación o su puesto asignado: [{ token, name, path, start }]
   * - `own`: su puesto fijo, esté o no trabajando (mismos campos, `start` en null)
   * - `running`: trabajos en curso en los que está, en su puesto o prestado en otro (mismos campos, `start` = hora en que
   *   inició, más `productivity_detail_id` y `production_order`)
   */
  mine: async () => {
    const response = await request('get', `${BASE}/workstation/mine`)
    if (!response.success) return response
    const { workstations, own, running } = response.data ?? {}
    return { ...response, data: { workstations: workstations ?? [], own: own ?? [], running: running ?? [] } }
  },

  /**
   * Ficha técnica escaneada en el puesto: orden, referencia, regla, empleados elegibles, secuencia, etc. Si el lote
   * está programado para varios grupos (`groups`), `group` (id del registro programado) elige el de la tablet.
   */
  reference: (token, uuid, group = null) =>
    request('get', `${BASE}/workstation/${token}/reference/${uuid}`, null, group ? { group } : null),

  /**
   * Inicia el trabajo con la orden escaneada y los empleados que trabajan (mínimo 1). En lo programado, `replaces`
   * cambia, uno por uno, a un programado ocupado en otro trabajo por alguien libre: { id del que entra: id del programado }.
   */
  start: (token, productionOrder, employees, replaces = {}) =>
    request('post', `${BASE}/workstation/${token}/start`, { production_order: productionOrder, employees, replaces }),

  /** Registra una parada del catálogo (programada o no programada). */
  startStop: (token, stopId, productivityDetailId = null) =>
    request('post', `${BASE}/workstation/${token}/stop`, withDetail(productivityDetailId, { stop_id: stopId })),

  /** Termina la parada en curso. */
  endStop: (token, productivityDetailId = null) =>
    request('post', `${BASE}/workstation/${token}/stop_end`, withDetail(productivityDetailId)),

  /** Suma una unidad (+1) en procesos medidos por unidades. */
  plus: (token, productivityDetailId = null) => request('post', `${BASE}/workstation/${token}/plus`, withDetail(productivityDetailId)),

  /** Quita la última unidad que sumó este registro (−1). */
  minus: (token, productivityDetailId = null) => request('post', `${BASE}/workstation/${token}/minus`, withDetail(productivityDetailId)),

  /**
   * Finaliza el trabajo. `quantities` (unidades por destino y talla) solo en el puesto que crea ingresos; `units`
   * (total hecho) solo en los puestos que digitan el total al finalizar. Los demás no envían nada. `lotComplete` (true o
   * false) dice si el lote quedó completo cuando se registran menos unidades de las que le faltan.
   */
  finish: (token, quantities = null, units = null, productivityDetailId = null, rolls = null, lotComplete = null) =>
    request(
      'post',
      `${BASE}/workstation/${token}/finish`,
      withDetail(productivityDetailId, {
        ...(quantities ? { quantities } : {}),
        ...(units !== null && units !== undefined ? { units } : {}),
        // Tela utilizada de cada rollo: el backend la exige en el puesto que registra la curva si la orden tiene rollos
        ...(rolls?.length ? { rolls } : {}),
        ...(lotComplete !== null ? { lot_complete: lotComplete } : {}),
      }),
    ),

  /**
   * Catálogo de paradas crudo con su tipo (GET /typification/stop_types/stops/all → { stops }), como StopsService de la
   * web; el permiso productivity.workstation basta para consultarlo.
   */
  stops: () => request('get', '/typification/stop_types/stops/all', null, { with_trashed: false, column: 'name', dir: 'asc' }),
}

export default WorkstationService

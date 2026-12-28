import api, { toApiError } from '../api/api'

/**
 * Mapas (MapService del backend). Cada consulta devuelve en `data` los puntos y líneas (`map`, un FeatureCollection de GeoJSON
 * con las coordenadas [longitud, latitud]), sus resúmenes y las opciones de sus filtros.
 */
const load = (url) => async (params) => {
  try {
    const response = await api.get(url, { params })
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const MapsService = {
  /** zone_id, subzone_id, customer_id, company_id, branch_id: todos opcionales */
  customers: load('/maps/customers'),
  /** from y to obligatorios (máximo 31 días); zone_id, subzone_id, employee_id opcionales */
  sellers: load('/maps/sellers'),
  merchandisers: load('/maps/merchandisers'),
}

export default MapsService

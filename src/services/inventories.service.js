import { Directory, File, Paths } from 'expo-file-system'
import api, { toApiError } from '../api/api'
import { EXPORT_TIMEOUT, XLSX_MIME, reportFileName } from './reports.service'

/**
 * Inventario comercial (/inventories). Todas las consultas piden `headquarter_id`, y la bodega debe ser de esa sede y estar
 * asignada al usuario.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

// La descarga llega en binario, también cuando el backend responde un error en JSON
const toFileError = (error) => {
  const data = error?.response?.data
  if (!(data instanceof ArrayBuffer)) return toApiError(error)
  try {
    return JSON.parse(decodeURIComponent(Array.from(new Uint8Array(data), (byte) => `%${byte.toString(16).padStart(2, '0')}`).join('')))
  } catch {
    return { error: { message: `Error del servidor (${error.response.status}).` } }
  }
}

const InventoriesService = {
  all: (params) => call(() => api.get('/inventories/all', { params })),
  query: (params) => call(() => api.get('/inventories/query', { params })),

  /** Guarda en el caché del celular el Excel de una bodega y devuelve el archivo, listo para `shareReportFile`. */
  download: async (params, code) => {
    let response
    try {
      response = await api.get('/inventories/download', { params, responseType: 'arraybuffer', headers: { Accept: XLSX_MIME }, timeout: EXPORT_TIMEOUT })
    } catch (error) {
      throw toFileError(error)
    }
    const folder = new Directory(Paths.cache, 'kanri-exports')
    if (!folder.exists) folder.create({ intermediates: true })
    const file = new File(folder, reportFileName(`Inventario ${code}`))
    if (file.exists) file.delete()
    file.create()
    await file.write(new Uint8Array(response.data))
    return file
  },
}

export default InventoriesService

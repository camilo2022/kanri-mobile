import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import api, { toApiError } from '../api/api'
import { getToken } from '../api/token'
import { createCrudService } from './crud.service'
import { MULTIPART, buildFormData } from './multipart'

/**
 * Servicios de tipos de insumo e insumos (ver kanri-frontend/src/services/supply_types.service.js y
 * supplies.service.js, y routes/api.php bajo /typification/supply_types).
 *
 * Además del CRUD genérico:
 *   PUT  /supply_types/setting/{id}                 guarda `settings` (el formulario de los insumos)
 *   GET  /supply_types/supplies/export/{type_id}    descarga el Excel de insumos (binario, supplys.xlsx)
 *   POST /supply_types/supplies/import/{type_id}    sube un Excel (multipart, campo `file`)
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

const SUPPLY_TYPES = '/typification/supply_types'
const SUPPLIES = `${SUPPLY_TYPES}/supplies`

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
// Lo que acepta el selector de archivos: la web admite .xlsx y .xls
export const EXCEL_MIMES = [XLSX_MIME, 'application/vnd.ms-excel']

export const supplyTypesService = {
  ...createCrudService(SUPPLY_TYPES),
  setting: (id, data) => call(() => api.put(`${SUPPLY_TYPES}/setting/${id}`, data)),
}

// La descarga nativa no pasa por axios: el error trae el código HTTP dentro del mensaje
const toDownloadError = (error) => {
  const status = Number(/\b(4\d\d|5\d\d)\b/.exec(String(error?.message ?? ''))?.[1])
  if (status === 401) return { error: { message: 'La sesión venció. Vuelve a iniciar sesión.' } }
  if (status === 403) return { error: { message: 'No tienes permiso para descargar la información.' } }
  if (status === 404) return { error: { message: 'No se encontró el tipo de insumo.' } }
  if (status) return { error: { message: `Error del servidor (${status}).` } }
  return { error: { message: 'No se pudo descargar el archivo. Revisa tu conexión.' } }
}

// Nombre de archivo seguro a partir del nombre del tipo de insumo
export const fileSlug = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || 'archivo'

// all(params, supplyTypeId) → GET /supplies/all/{supply_type_id}
export const suppliesService = {
  ...createCrudService(SUPPLIES),

  /**
   * Descarga el Excel de insumos al caché del celular y devuelve el archivo (`File` de expo-file-system).
   * Se usa la descarga nativa (escribe directo en disco, sin pasar el binario por JavaScript) con la misma URL base
   * y el mismo Bearer que el cliente `api`.
   */
  exportFile: async (supplyTypeId, typeName) => {
    if (!api.defaults.baseURL) throw toApiError({})
    const folder = new Directory(Paths.cache, 'kanri-exports')
    folder.create({ idempotent: true, intermediates: true })
    const destination = new File(folder, `insumos-${fileSlug(typeName)}.xlsx`)
    try {
      return await File.downloadFileAsync(`${api.defaults.baseURL}${SUPPLIES}/export/${supplyTypeId}`, destination, {
        idempotent: true,
        headers: { Authorization: `Bearer ${getToken()}`, Accept: XLSX_MIME },
      })
    } catch (error) {
      throw toDownloadError(error)
    }
  },

  /**
   * Sube el Excel elegido con el selector de documentos. `file` es { uri, name, type } (lo que entiende FormData en
   * React Native). Si hay errores el backend responde 422 con { message, errors, file }.
   */
  importFile: (supplyTypeId, file) =>
    call(async () => api.post(`${SUPPLIES}/import/${supplyTypeId}`, await buildFormData({ file }), MULTIPART)),
}

/** Abre la hoja de compartir del sistema con un archivo local (Excel o imagen). */
export const shareFile = async (file, { title, mimeType }) => {
  if (!(await Sharing.isAvailableAsync())) {
    throw { error: { message: 'Este dispositivo no permite compartir archivos.' } }
  }
  await Sharing.shareAsync(file.uri, { dialogTitle: title, mimeType, UTI: mimeType === XLSX_MIME ? 'org.openxmlformats.spreadsheetml.sheet' : undefined })
}

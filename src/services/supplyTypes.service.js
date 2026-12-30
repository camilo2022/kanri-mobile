import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import api, { toApiError } from '../api/api'
import { getToken } from '../api/token'
import { createCrudService } from './crud.service'
import { MULTIPART, buildFormData, resolveFiles } from './multipart'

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
  // Lista de un campo del formulario, con la url que trae `model_types`
  catalog: (url) => call(() => api.get(url)),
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

const isUpload = (value) => value && typeof value === 'object' && typeof value.uri === 'string'

/**
 * Arma el FormData del insumo igual que el appendFormData de supplies.service.js de la web: los objetos y listas
 * pasan a `a[b][c]` / `a[0]`, los booleanos a 1 y 0, y los valores nulos o las listas vacías se envían vacíos (así
 * el backend sabe que se limpiaron; por FormData una lista vacía no llega). Las fotos son `{ uri, name, type }`.
 */
const appendSupplyData = (formData, data, parentKey = '') => {
  Object.entries(data).forEach(([key, value]) => {
    const formKey = parentKey ? `${parentKey}[${key}]` : key
    if (value === null || value === undefined || (Array.isArray(value) && value.length === 0)) {
      formData.append(formKey, '')
    } else if (isUpload(value) || (typeof Blob !== 'undefined' && value instanceof Blob)) {
      formData.append(formKey, value)
    } else if (typeof value === 'boolean') {
      formData.append(formKey, value ? '1' : '0')
    } else if (typeof value === 'object') {
      appendSupplyData(formData, value, formKey)
    } else {
      formData.append(formKey, value)
    }
  })
}

const buildSupplyFormData = async (data) => {
  const formData = new FormData()
  appendSupplyData(formData, await resolveFiles(data))
  return formData
}

// all(params, supplyTypeId) → GET /supplies/all/{supply_type_id}
export const suppliesService = {
  ...createCrudService(SUPPLIES),

  // Llevan fotos (multipart); update va por POST con `_method=PUT`, como la web (PHP no lee archivos en un PUT real)
  store: (data) => call(async () => api.post(`${SUPPLIES}/store`, await buildSupplyFormData(data), MULTIPART)),
  update: (id, data) => call(async () => api.post(`${SUPPLIES}/update/${id}`, await buildSupplyFormData({ ...data, _method: 'PUT' }), MULTIPART)),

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
  importFile: (supplyTypeId, file) => call(async () => api.post(`${SUPPLIES}/import/${supplyTypeId}`, await buildFormData({ file }), MULTIPART)),
}

/**
 * Descarga el Excel del reporte de una importación con errores (`file` del 422: ruta dentro de /storage): el mismo
 * archivo con las celdas malas marcadas y comentadas.
 */
export const importReportFile = async (path) => {
  if (!api.defaults.baseURL) throw toApiError({})
  const folder = new Directory(Paths.cache, 'kanri-exports')
  folder.create({ idempotent: true, intermediates: true })
  const destination = new File(folder, String(path).split('/').pop())
  try {
    return await File.downloadFileAsync(`${api.defaults.baseURL.replace(/\/api\/?$/, '')}/storage/${path}`, destination, { idempotent: true })
  } catch (error) {
    throw toDownloadError(error)
  }
}

/** Abre la hoja de compartir del sistema con un archivo local (Excel o imagen). */
export const shareFile = async (file, { title, mimeType }) => {
  if (!(await Sharing.isAvailableAsync())) {
    throw { error: { message: 'Este dispositivo no permite compartir archivos.' } }
  }
  await Sharing.shareAsync(file.uri, { dialogTitle: title, mimeType, UTI: mimeType === XLSX_MIME ? 'org.openxmlformats.spreadsheetml.sheet' : undefined })
}

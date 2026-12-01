import { isCancel as isAxiosCancel } from 'axios'
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import api, { toApiError } from '../api/api'

/**
 * Reportes (ver kanri-frontend/src/services/reports.service.js y kanri-backend/routes/api.php, bloque /reports).
 *   GET  /reports/all                 lista de reportes (cada uno trae `permissions`)
 *   GET  /reports/find/{id}           configuración del reporte, modelos, estados y destinos
 *   POST /reports/{id}/generate       datos del reporte con columnas y filtros (JSON)
 *   POST /reports/{id}/export         el mismo payload, pero responde el Excel (binario)
 *
 * Las respuestas se devuelven tal como llegan (`{ data, message, error }`), igual que la web.
 */
const call = async (request) => {
  try {
    const response = await request()
    return response.data
  } catch (error) {
    throw toApiError(error)
  }
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

// Decodifica bytes UTF-8 sin depender de TextDecoder (que no siempre existe en React Native)
const decodeUtf8 = (bytes) => decodeURIComponent(Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join(''))

/**
 * Con responseType 'arraybuffer' el error llega en binario: se intenta leer como JSON del backend (422 o 403 con
 * mensaje) y, si no se puede, se usa el mismo mensaje genérico del resto de servicios.
 */
const toExportError = (error) => {
  const data = error?.response?.data
  if (data instanceof ArrayBuffer) {
    try {
      const body = JSON.parse(decodeUtf8(new Uint8Array(data)))
      if (body && typeof body === 'object') return body
    } catch {
      // El cuerpo no era JSON: cae al error genérico
    }
  }
  return toApiError(error)
}

// Nombre del Excel igual que la web (<NOMBRE>.xlsx): sin tildes, en mayúsculas y con guion bajo entre palabras
export const reportFileName = (name) => {
  const safe = String(name || 'Reporte')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `${safe}.xlsx`
}

// Tiempo máximo de cada petición: generar trae una sola página (rápido); el Excel lleva todos los registros
export const GENERATE_TIMEOUT = 60000
export const EXPORT_TIMEOUT = 180000

// Petición cancelada a propósito (otro Filtrar, salir de la pantalla): quien llama la ignora, no es un error real
export const isCanceled = (error) => !!error?.canceled

/**
 * Error de generate / export con un mensaje claro: cancelada, tiempo agotado o error 5xx sin cuerpo JSON (un fallo
 * fatal de PHP responde HTML). El resto usa el formato común de toApiError.
 */
const toReportError = (error, parse = toApiError) => {
  if (isAxiosCancel(error) || error?.code === 'ERR_CANCELED') return { canceled: true }
  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
    return { error: { message: 'El reporte tardó demasiado en responder. Intenta de nuevo o agrega filtros para reducir la información.' } }
  }
  const body = parse(error)
  const status = error?.response?.status
  // Si el backend mandó su mensaje se respeta; si no (HTML, vacío o binario) se usa uno claro
  if (status >= 500 && !body?.message && !body?.errors && !body?.error?.message) {
    return { error: { message: `Error del servidor (${status}) al generar el reporte. Intenta de nuevo o agrega filtros.` } }
  }
  return body
}

const ReportsService = {
  all: (params) => call(() => api.get('/reports/all', { params })),

  find: (id) => call(() => api.get(`/reports/find/${id}`)),

  /**
   * Igual que la web: en pantalla se pide una página (`page`, `per_page`); sin `page` el backend devuelve TODOS los
   * registros (es lo que usa el Excel) y con reportes grandes tarda o falla (500).
   * @param {{ signal?: AbortSignal }} [options]
   */
  generate: async (id, payload, { signal } = {}) => {
    try {
      const response = await api.post(`/reports/${id}/generate`, payload, { signal, timeout: GENERATE_TIMEOUT })
      return response.data
    } catch (error) {
      throw toReportError(error)
    }
  },

  // Rutas que vienen en la configuración del reporte (contexto, campos dinámicos y catálogos de filtros)
  fetchUrl: (url, params) => call(() => api.get(url, { params })),

  /**
   * Descarga el Excel con POST (el export necesita el payload) y lo guarda en el caché del celular.
   * Devuelve el archivo (`File` de expo-file-system) listo para compartir.
   */
  exportFile: async (id, payload, name) => {
    let response
    try {
      response = await api.post(`/reports/${id}/export`, payload, {
        responseType: 'arraybuffer',
        headers: { Accept: XLSX_MIME },
        timeout: EXPORT_TIMEOUT,
      })
    } catch (error) {
      throw toReportError(error, toExportError)
    }

    const folder = new Directory(Paths.cache, 'kanri-exports')
    if (!folder.exists) folder.create({ intermediates: true })

    // Si ya existe un Excel con el mismo nombre se reemplaza, para no compartir una versión vieja
    const file = new File(folder, reportFileName(name))
    if (file.exists) file.delete()
    file.create()
    // write devuelve una promesa: hay que esperarla, si no el archivo puede compartirse vacío o incompleto
    await file.write(new Uint8Array(response.data))
    return file
  },
}

/** Abre la hoja de compartir del sistema con el Excel (guardar en Archivos, correo, WhatsApp…). */
export const shareReportFile = async (file, title) => {
  if (!(await Sharing.isAvailableAsync())) {
    throw { error: { message: 'Este dispositivo no permite compartir archivos.' } }
  }
  await Sharing.shareAsync(file.uri, {
    dialogTitle: title,
    mimeType: XLSX_MIME,
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  })
}

export default ReportsService

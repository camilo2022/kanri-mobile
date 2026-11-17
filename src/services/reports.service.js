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

// Nombre del Excel igual que la web (REPORT_<nombre>.xlsx); se quitan los caracteres que no van en un archivo
export const reportFileName = (name) => {
  const safe = String(name || 'Reporte')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[\\/:*?"<>|]/g, '')
  return `REPORT_${safe || 'Reporte'}.xlsx`
}

const ReportsService = {
  all: (params) => call(() => api.get('/reports/all', { params })),

  find: (id) => call(() => api.get(`/reports/find/${id}`)),

  generate: (id, payload) => call(() => api.post(`/reports/${id}/generate`, payload)),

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
      })
    } catch (error) {
      throw toExportError(error)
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

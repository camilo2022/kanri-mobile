import { Platform } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import api, { toApiError } from '../api/api'
import { getToken } from '../api/token'

/**
 * PDF que el backend entrega con el token de la sesión (utils/openPdf.js de la web). Desde el 10-nov las rutas
 * `/pdf/{uuid}` exigen firma (son las del QR impreso) y la app usa las `download_*` con `auth:sanctum`:
 *   GET /technical_sheets/production_orders/download_pdf/{uuid}  PDF de la orden
 *   GET /technical_sheets/download_pdf/{uuid}                    PDF de la ficha técnica (uuid de la ORDEN)
 *   GET /technical_sheets/download_process_pdf/{uuid}            ficha de procesos (uuid de la ficha)
 *
 * - Web: igual que la web, abre una pestaña en blanco (antes de esperar, para que el navegador no la bloquee) y le pone
 *   el PDF pedido con axios como blob.
 * - Celular: descarga nativa al caché con el Bearer y abre la hoja del sistema para verlo, guardarlo o compartirlo.
 */
export const PDF_PATHS = {
  productionOrder: (uuid) => `/technical_sheets/production_orders/download_pdf/${uuid}`,
  technicalSheet: (uuid) => `/technical_sheets/download_pdf/${uuid}`,
  processSheet: (uuid) => `/technical_sheets/download_process_pdf/${uuid}`,
}

const PDF_MIME = 'application/pdf'

// La descarga nativa no pasa por axios: el error trae el código HTTP dentro del mensaje
const toDownloadError = (error) => {
  const status = Number(/\b(4\d\d|5\d\d)\b/.exec(String(error?.message ?? ''))?.[1])
  if (status === 401) return { error: { message: 'La sesión venció. Vuelve a iniciar sesión.' } }
  if (status === 403) return { error: { message: 'No tienes permiso para ver este PDF.' } }
  if (status === 404 || status === 422) return { error: { message: 'No se encontró el documento (puede estar desactivado).' } }
  if (status) return { error: { message: `Error del servidor (${status}).` } }
  return { error: { message: 'No se pudo descargar el PDF. Revisa tu conexión.' } }
}

// Error de axios con responseType blob: el cuerpo JSON del backend viene como Blob
const blobError = async (error) => {
  const data = error?.response?.data
  if (data && typeof data.text === 'function') {
    try {
      return JSON.parse(await data.text())
    } catch {
      // cuerpo que no es JSON: se usa el error genérico
    }
  }
  return toApiError(error)
}

const openOnWeb = async (path) => {
  const tab = window.open('', '_blank')
  try {
    const response = await api.get(path, { responseType: 'blob', headers: { Accept: PDF_MIME } })
    const url = URL.createObjectURL(response.data)
    if (tab) tab.location.href = url
    else window.location.assign(url)
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  } catch (error) {
    tab?.close()
    throw await blobError(error)
  }
}

const openOnDevice = async (path, fileName) => {
  if (!api.defaults.baseURL) throw toApiError({})
  const folder = new Directory(Paths.cache, 'kanri-pdf')
  folder.create({ idempotent: true, intermediates: true })
  const safeName = String(fileName || 'documento').replace(/[^\w.-]+/g, '-')
  const destination = new File(folder, safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`)
  let file
  try {
    file = await File.downloadFileAsync(`${api.defaults.baseURL}${path}`, destination, {
      idempotent: true,
      headers: { Authorization: `Bearer ${getToken()}`, Accept: PDF_MIME },
    })
  } catch (error) {
    throw toDownloadError(error)
  }
  if (!(await Sharing.isAvailableAsync())) {
    throw { error: { message: 'Este dispositivo no permite abrir el PDF descargado.' } }
  }
  await Sharing.shareAsync(file.uri, { dialogTitle: safeName, mimeType: PDF_MIME, UTI: 'com.adobe.pdf' })
}

/**
 * Abre un PDF protegido. `path` sale de PDF_PATHS; `fileName` es el nombre del archivo en el celular.
 * Lanza { error: { message } } (o el JSON del backend) para mostrarlo en un aviso.
 */
export const openPdf = (path, fileName) => (Platform.OS === 'web' ? openOnWeb(path) : openOnDevice(path, fileName))

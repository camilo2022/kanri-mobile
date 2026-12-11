import { Platform } from 'react-native'
import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'

/**
 * PDF con la dirección firmada que envía el backend en cada fila (utils/openPdf.js de la web). La firma va dentro de
 * la dirección, así que no se manda token:
 *   Producto → `process_pdf_url`   ficha de procesos
 *   Orden    → `pdf_url`           PDF de la orden
 *   Orden    → `technical_sheet_pdf_url`  PDF de la ficha técnica
 *
 * - Web: abre la dirección en otra pestaña.
 * - Celular: descarga nativa al caché y abre la hoja del sistema para verlo, guardarlo o compartirlo.
 */
const PDF_MIME = 'application/pdf'

// La descarga nativa no pasa por axios: el error trae el código HTTP dentro del mensaje
const toDownloadError = (error) => {
  const status = Number(/\b(4\d\d|5\d\d)\b/.exec(String(error?.message ?? ''))?.[1])
  if (status === 403) return { error: { message: 'La dirección del PDF no es válida. Actualiza la lista e inténtalo de nuevo.' } }
  if (status === 404 || status === 422) return { error: { message: 'No se encontró el documento (puede estar desactivado).' } }
  if (status) return { error: { message: `Error del servidor (${status}).` } }
  return { error: { message: 'No se pudo descargar el PDF. Revisa tu conexión.' } }
}

const nameFromUrl = (url) => {
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() || '')
  } catch {
    return ''
  }
}

const openOnDevice = async (url, onDownloaded) => {
  const folder = new Directory(Paths.cache, 'kanri-pdf')
  folder.create({ idempotent: true, intermediates: true })
  const safeName = (nameFromUrl(url) || 'documento.pdf').replace(/[^\w.-]+/g, '-')
  const destination = new File(folder, safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`)
  let file
  try {
    file = await File.downloadFileAsync(url, destination, { idempotent: true, headers: { Accept: PDF_MIME } })
  } catch (error) {
    throw toDownloadError(error)
  }
  // Ya descargado: quien llama puede quitar su aviso de carga antes de que se abra la hoja del sistema
  await onDownloaded?.()
  if (!(await Sharing.isAvailableAsync())) {
    throw { error: { message: 'Este dispositivo no permite abrir el PDF descargado.' } }
  }
  await Sharing.shareAsync(file.uri, { dialogTitle: safeName, mimeType: PDF_MIME, UTI: 'com.adobe.pdf' })
}

/**
 * Abre un PDF a partir de su dirección firmada. Lanza { error: { message } } para mostrarlo en un aviso.
 * `onDownloaded` (opcional, puede devolver una promesa): se llama al terminar la descarga, antes de la hoja del sistema.
 */
export const openPdf = async (url, { onDownloaded } = {}) => {
  if (!url) throw { error: { message: 'Este documento no tiene PDF disponible.' } }
  if (Platform.OS === 'web') {
    window.open(url, '_blank', 'noopener')
    return
  }
  await openOnDevice(url, onDownloaded)
}

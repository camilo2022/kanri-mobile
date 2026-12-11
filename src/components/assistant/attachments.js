/**
 * Reglas de los adjuntos del chat (kanri-frontend/src/components/assistant/assistantImages.js): hasta 3 por mensaje;
 * imágenes JPG, PNG, WebP o GIF de máximo 5 MB; PDF de máximo 10 MB y Excel/CSV de máximo 2 MB. El backend vuelve a
 * validar todo; aquí se avisa antes de enviar. Un adjunto local es { id, uri, name, size, type, kind, width, height }.
 */
export const MAX_ATTACHMENTS = 3
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_PDF_BYTES = 10 * 1024 * 1024
export const MAX_EXCEL_BYTES = 2 * 1024 * 1024
export const MAX_IMAGE_SIDE = 6000

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const XLS_MIME = 'application/vnd.ms-excel'

// Tipos que acepta el selector de archivos (PDF, Excel y CSV)
export const DOCUMENT_TYPES = ['application/pdf', XLSX_MIME, XLS_MIME, 'text/csv', 'text/comma-separated-values']

// MIME por extensión, para cuando el teléfono no lo informa
const MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
  xlsx: XLSX_MIME,
  xls: XLS_MIME,
  csv: 'text/csv',
}

// Extensión por MIME, para armar el nombre cuando la foto llega sin él (cámara)
const EXTENSION = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf', [XLSX_MIME]: 'xlsx', [XLS_MIME]: 'xls', 'text/csv': 'csv' }

export const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

const extensionOf = (name) => {
  const match = /\.([a-z0-9]+)$/i.exec(String(name ?? ''))
  return match ? match[1].toLowerCase() : ''
}

const mimeOf = ({ name, type }) => {
  const extension = extensionOf(name)
  if (type && type !== 'application/octet-stream') return type === 'image/jpg' ? 'image/jpeg' : type
  return MIME[extension] ?? ''
}

/** 'image' | 'pdf' | 'excel' | null (tipo no permitido). */
export const kindOf = ({ name, type }) => {
  const mime = mimeOf({ name, type })
  const extension = extensionOf(name)
  if (IMAGE_TYPES.includes(mime)) return 'image'
  if (mime === 'application/pdf' || extension === 'pdf') return 'pdf'
  if (['xlsx', 'xls', 'csv'].includes(extension) || [XLSX_MIME, XLS_MIME, 'text/csv'].includes(mime)) return 'excel'
  return null
}

/** Texto del error de un adjunto local, o null si se puede enviar. */
export const checkAsset = (asset) => {
  const kind = kindOf(asset)
  const size = asset.size ?? 0
  if (!kind) return `«${asset.name}» no es un archivo permitido (imagen JPG, PNG, WebP o GIF, PDF, Excel o CSV).`
  if (kind === 'image' && size > MAX_IMAGE_BYTES) return `«${asset.name}» pesa más de 5 MB.`
  if (kind === 'image' && Math.max(asset.width ?? 0, asset.height ?? 0) > MAX_IMAGE_SIDE) return 'La imagen es demasiado grande (máximo 6000 px por lado).'
  if (kind === 'pdf' && size > MAX_PDF_BYTES) return `«${asset.name}» pesa más de 10 MB.`
  if (kind === 'excel' && size > MAX_EXCEL_BYTES) return `«${asset.name}» pesa más de 2 MB.`
  return null
}

/** El archivo como lo arma React Native en FormData: { uri, name, type }, con extensión en el nombre y tipo nunca vacío. */
export const toFile = (asset) => {
  const type = mimeOf(asset) || 'application/octet-stream'
  const base = String(asset.name ?? '').trim() || 'adjunto'
  const name = extensionOf(base) ? base : `${base}.${EXTENSION[type] ?? 'bin'}`
  return { uri: asset.uri, name, type }
}

/** Nombre para una foto que llega sin él (la cámara no siempre lo da). */
export const fallbackName = (type, index = 0) => `foto-${Date.now()}${index ? `-${index}` : ''}.${EXTENSION[type] ?? 'jpg'}`

/** MIME para compartir/abrir un adjunto ya enviado (pdf o excel). */
export const shareMimeOf = (name, kind) => MIME[extensionOf(name)] ?? (kind === 'pdf' ? 'application/pdf' : XLSX_MIME)

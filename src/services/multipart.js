import { Platform } from 'react-native'

/**
 * Arma el FormData de los formularios con archivos (marcas y proveedores), igual que los appendFormData de la web:
 * los objetos anidados pasan a `a[b][c]`, las listas a `a[0]`, y los valores null o undefined se omiten.
 * En React Native un archivo es `{ uri, name, type }`; se envía tal cual para que lo lea como archivo.
 */
const isFile = (value) => value && typeof value === 'object' && typeof value.uri === 'string'
// En el navegador, resolveFiles deja un File/Blob de verdad: se envía tal cual (no hay que recorrerlo como objeto)
const isBlob = (value) => typeof Blob !== 'undefined' && value instanceof Blob

const append = (formData, key, value) => {
  if (value === null || value === undefined) return
  if (isFile(value)) {
    formData.append(key, value)
  } else if (isBlob(value)) {
    formData.append(key, value, value.name)
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => append(formData, `${key}[${index}]`, item))
  } else if (typeof value === 'object') {
    Object.entries(value).forEach(([subKey, subValue]) => append(formData, `${key}[${subKey}]`, subValue))
  } else if (typeof value === 'boolean') {
    // Laravel entiende 1 y 0 como booleanos; 'true' y 'false' no
    formData.append(key, value ? '1' : '0')
  } else {
    formData.append(key, value)
  }
}

export const toFormData = (data) => {
  const formData = new FormData()
  Object.entries(data).forEach(([key, value]) => append(formData, key, value))
  return formData
}

// Sin esto axios no arma el boundary del multipart en algunos dispositivos
export const MULTIPART = { headers: { 'Content-Type': 'multipart/form-data' } }

/**
 * En el navegador un FormData no entiende `{ uri, name, type }` (lo vuelve el texto "[object Object]" y el backend
 * rechaza la foto): hay que leer la dirección de la imagen y mandarla como archivo de verdad. En el celular no hace
 * falta, ahí el objeto se envía tal cual. Devuelve los mismos datos con cada archivo ya convertido.
 */
const resolveValue = async (value) => {
  if (isFile(value)) {
    const blob = await (await fetch(value.uri)).blob()
    return new File([blob], value.name ?? 'archivo', { type: value.type ?? blob.type })
  }
  if (Array.isArray(value)) return Promise.all(value.map(resolveValue))
  if (value && typeof value === 'object') {
    const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await resolveValue(item)]))
    return Object.fromEntries(entries)
  }
  return value
}

// Recorre también los objetos y listas anidados (marcas: logo.file, cover.file; proveedores, fichas…)
export const resolveFiles = async (data) => (Platform.OS === 'web' ? resolveValue(data) : data)

// Los formularios con archivos arman el FormData con esto (en el navegador convierte antes los archivos)
export const buildFormData = async (data) => toFormData(await resolveFiles(data))

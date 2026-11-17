import { API_URL } from '../../config'

/**
 * URL con la que se muestra una imagen del backend. El backend arma `logo.path` con su propio APP_URL
 * (http://kanri-backend.test/storage/...), que el celular no alcanza cuando usa el túnel; por eso se reemplaza el
 * origen por el de la API (la misma máquina sirve /api y /storage).
 */
export const fileUrl = (path) => {
  if (!path) return null
  const index = path.indexOf('/storage/')
  if (index === -1 || !API_URL) return path
  return `${API_URL.replace(/\/api\/?$/, '')}${path.slice(index)}`
}

import axios from 'axios'
import { API_URL } from '../config'
import { getToken } from './token'
import { MOCK, installMock } from '../dev/mockApi'

/**
 * Cliente de la API. A diferencia de la web (que arma el header en cada servicio con getConfig()), aquí el token
 * se agrega solo en cada petición.
 */
const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { Accept: 'application/json', 'X-Kanri-Client': 'mobile' },
})

api.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Solo desarrollo: EXPO_PUBLIC_MOCK=1 responde con datos de ejemplo (ver dev/mockApi.js)
if (MOCK) installMock(api)

// Quien quiere enterarse de que la sesión venció (401) se registra aquí: el AuthContext cierra la sesión
let onUnauthorized = null
export const setOnUnauthorized = (callback) => {
  onUnauthorized = callback
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && getToken()) onUnauthorized?.()
    return Promise.reject(error)
  },
)

/**
 * Convierte el error de axios al mismo formato que usan los servicios del frontend:
 * - 422 de validación: { message, errors: { campo: ['mensaje'] } }
 * - otros errores del backend: { error: { message, error } }
 * - sin respuesta (sin internet, túnel caído): { error: { message } }
 */
export const toApiError = (error) => {
  if (error.response?.data && typeof error.response.data === 'object') return error.response.data
  if (error.response) return { error: { message: `Error del servidor (${error.response.status}).` } }
  if (!API_URL) return { error: { message: 'Falta configurar la dirección de la API (EXPO_PUBLIC_API_URL).' } }
  return { error: { message: 'No hay conexión con el servidor. Revisa tu internet o que el túnel esté abierto.' } }
}

export default api

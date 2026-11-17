/**
 * Inicio según el rol (utils/homePath.js de la web): quien puede registrar trabajo en un puesto
 * (productivity.workstation) pero no programa turnos (productivity.store) es un operario: al iniciar sesión entra
 * directo a «Mis puestos» en vez de al Inicio. Recibe la lista de nombres de permisos (`useAuth().permissions`).
 */
export const MY_WORKSTATIONS_PATH = '/productivity/mine'

export const isOperator = (permissions) =>
  (permissions ?? []).includes('productivity.workstation') && !(permissions ?? []).includes('productivity.store')

export const homePath = (permissions) => (isOperator(permissions) ? MY_WORKSTATIONS_PATH : '/')

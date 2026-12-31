/** Lista de los puestos del usuario, para elegir uno cuando tiene varios. */
export const MY_WORKSTATIONS_PATH = '/productivity/mine'

/**
 * Operario: registra trabajo en un puesto (productivity.workstation) pero no programa turnos (productivity.store).
 * Ya no decide a dónde se entra al iniciar sesión. Recibe los nombres de los permisos (`useAuth().permissions`).
 */
export const isOperator = (permissions) =>
  (permissions ?? []).includes('productivity.workstation') && !(permissions ?? []).includes('productivity.store')

/** Todos entran al Inicio al iniciar sesión (utils/homePath.js de la web): nadie va directo a Productividad. */
export const homePath = () => '/'

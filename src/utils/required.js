/**
 * Los campos obligatorios los valida SOLO el backend, igual que la web: el formulario pregunta "¿Deseas continuar?", manda la
 * petición y los errores 422 salen bajo cada campo. `requiredErrors` ya no revisa nada en el celular (devuelve siempre {}):
 * se conserva porque los formularios lo llaman, pero no marca ningún campo antes de enviar.
 */
export const REQUIRED_MESSAGE = 'Este campo es obligatorio.'

export const isBlank = (value) =>
  value === null || value === undefined || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0)

/**
 * Ya no valida en el celular: los obligatorios los valida el backend (ver arriba). Siempre devuelve {}.
 * @returns {Object}
 */
export const requiredErrors = () => ({})

/**
 * Aviso de «desactivar / activar en cadena» (como los avisos de la web): cuántos hijos cambian junto con el registro.
 *
 * @param {number} count - Hijos activos (al desactivar) o los que se desactivaron con él (al activar)
 * @param {{ active: boolean, one: string, many: string, feminine?: boolean }} options
 *   active: el registro está activo (se va a desactivar) · one / many: nombre del hijo en singular y plural
 * @returns {string|undefined} Texto para `note` de la confirmación; undefined si no hay hijos que avisar
 */
const childrenNotice = (count, { active, one, many, feminine = false }) => {
  const total = Number(count) || 0
  if (total <= 0) return undefined
  const state = feminine ? 'activa' : 'activo'
  if (active) return total === 1 ? `Se desactivará también su ${one} ${state}.` : `Se desactivarán también sus ${total} ${many} ${state}s.`
  return total === 1 ? `Se activará también su ${one}.` : `Se activarán también sus ${total} ${many}.`
}

export default childrenNotice

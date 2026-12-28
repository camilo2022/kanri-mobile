/**
 * Aviso al desactivar un proceso, subproceso u operación (utils/deactivationNotice.js de la web): cuántos hijos activos
 * se desactivan también y de qué registros es el siguiente.
 *
 * @param {'process'|'subprocess'|'operation'} level
 * @param {Object} row - Registro del listado
 * @returns {string|undefined}
 */
const activeOf = (items) => (items ?? []).filter((item) => !item.deleted_at)

const quantity = (total, one, many) => `${total} ${total === 1 ? one : many}`

const deactivationNotice = (level, row) => {
  const parts = []
  if (level === 'process') {
    const subprocesses = activeOf(row.subprocesses)
    const operations = subprocesses.flatMap((subprocess) => activeOf(subprocess.operations))
    const children = [
      subprocesses.length ? quantity(subprocesses.length, 'subproceso activo', 'subprocesos activos') : null,
      operations.length ? quantity(operations.length, 'operación activa', 'operaciones activas') : null,
    ].filter(Boolean)
    if (children.length) parts.push(`Se desactivarán también sus ${children.join(' y ')}.`)
  }
  // El listado de subprocesos no trae sus operaciones: se avisa sin la cantidad
  if (level === 'subprocess' && row.settings?.operations) parts.push('Se desactivarán también sus operaciones activas.')
  const previous = activeOf(row.before_processes ?? row.before_subprocesses ?? row.before_operations)
  if (previous.length) parts.push(`Está definido como siguiente de ${previous.map((item) => item.name).join(', ')}.`)
  return parts.length ? parts.join('\n') : undefined
}

export default deactivationNotice

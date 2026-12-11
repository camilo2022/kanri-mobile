/**
 * Orden de las columnas de una tabla con grupos (kanri-frontend/src/utils/tableLayout.js). Las columnas de un grupo
 * (por ejemplo «Curva»: T06, T08…) se juntan en el lugar de la primera, en el orden de `groups[].columns`.
 * Devuelve `order` (índices originales en el orden en que se dibujan), `cells` ({ title?, indices, start }) y `grouped`.
 */
const tableLayout = (columns, groups = []) => {
  const order = []
  const cells = []
  const placed = new Set()
  let start = 1

  columns.forEach((name, index) => {
    if (placed.has(index)) return
    const group = groups.find((item) => item.columns.includes(name))

    if (!group) {
      placed.add(index)
      order.push(index)
      cells.push({ indices: [index], start })
      start += 1
      return
    }

    const indices = group.columns.map((item) => columns.indexOf(item)).filter((item) => item >= 0)
    indices.forEach((item) => placed.add(item))
    order.push(...indices)
    cells.push({ title: group.title, indices, start })
    start += indices.length
  })

  return { order, cells, grouped: cells.some((cell) => cell.title) }
}

export default tableLayout

/**
 * Lee un dato de un objeto con ruta con punto ('settings.code', 'person.names'), como el dataGet de la web.
 * Si `path` es una lista, une los valores que existan con `separator` (['settings.code', 'name'] → '001 - ROJO'; el código
 * va separado con " - " y lo demás con espacio, salvo que se mande otro `separator`).
 */
export const dataGet = (path, data, defaultValue = undefined, separator) => {
  const single = (item) => {
    if (!item) return undefined
    return item
      .replace(/\[(\w+)\]/g, '.$1')
      .replace(/^\./, '')
      .split('.')
      .reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), data)
  }

  if (Array.isArray(path)) {
    const values = path.map(single).filter((value) => value !== undefined && value !== null && value !== '')
    const joiner = separator ?? (/(^|.)code$/.test(path[0]) ? ' - ' : ' ')
    return values.length ? values.join(joiner) : defaultValue
  }
  return single(path) ?? defaultValue
}

// Campos del formulario del tipo de insumo que se ven como columnas en el listado de insumos
export const listFields = (supplyType) =>
  (supplyType?.settings?.form ?? []).filter(
    // Las fotos y los campos «asociado a» no son una sola columna de texto: se ven en el formulario del insumo
    (item) => item.type !== 'photo' && item.type !== 'associated' && (item.type !== 'selectdinamic' || item.cardinality === 'single' || item.cardinality === 'multiple'),
  )

// Texto de un campo del insumo para la tarjeta del listado
export const supplyValue = (field, supply) => {
  if (field.type === 'selectdinamic') {
    const related = supply[field.field]
    // El proveedor se ve por su nombre (aunque el tipo se haya creado con la ruta del código)
    const option = field.model === 'App\\Models\\Supplier' ? 'name' : (field.path ?? 'name')
    if (Array.isArray(related))
      return (
        related
          .map((item) => dataGet(option, item, ''))
          .filter(Boolean)
          .join(', ') || '-'
      )
    return dataGet(option, related, '') || '-'
  }
  const value = supply.settings?.values?.[field.field]
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  return value === undefined || value === null || value === '' ? '-' : String(value)
}

/**
 * Funciones puras de los reportes, copiadas de kanri-frontend/src/views/pages/reports/Show.js para que el celular
 * arme exactamente el mismo payload que la web (el backend espera esa forma).
 */

// "COLUMNA DE PRUEBA" → "Columna de prueba", igual que la web
export const formatLabel = (value) => {
  if (!value) return ''
  const text = String(value).toLocaleLowerCase('es-ES')
  return text.charAt(0).toLocaleUpperCase('es-ES') + text.slice(1)
}

// Lee una ruta tipo 'person.full_name' o 'items[0].name' de un objeto (equivalente al dataGet de la web)
const readPath = (path, data) => {
  if (!path) return undefined
  return path
    .replace(/\[(\w+)\]/g, '.$1')
    .replace(/^\./, '')
    .split('.')
    .reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), data)
}

export const dataGet = (path, data, fallback = undefined, separator) => {
  if (Array.isArray(path)) {
    const values = path.map((item) => readPath(item, data)).filter((value) => value !== undefined && value !== null && value !== '')
    return values.length ? values.join(separator ?? (/(^|.)code$/.test(path[0]) ? ' - ' : ' ')) : fallback
  }
  return readPath(path, data) ?? fallback
}

// Mismo recorrido que lodash get(obj, 'a.b.c', fallback)
export const getPath = (data, path, fallback) => {
  if (!path) return fallback
  const value = path.split('.').reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), data)
  return value === undefined ? fallback : value
}

/**
 * Filtros para el payload: las listas con valores y los rangos de fecha con al menos un extremo.
 * `selectedFilters` guarda arrays (selección múltiple) o { from, to } (rango de fechas).
 */
export const buildFilters = (selectedFilters = {}) =>
  Object.entries(selectedFilters).reduce((acc, [key, values]) => {
    if (Array.isArray(values) && values.length > 0) {
      acc[key] = values
    }
    if (values && typeof values === 'object' && !Array.isArray(values) && (values.from || values.to)) {
      acc[key] = { from: values.from || null, to: values.to || null }
    }
    return acc
  }, {})

/**
 * Columnas para el payload. Las columnas de relación piden el campo a mostrar (`display`) o un data_key con el
 * campo anidado; las de fecha y booleanas mandan su formato; las del contexto mandan etiqueta y clave.
 */
export const buildFields = (selectedFields = []) =>
  [...selectedFields]
    .sort((a, b) => a.order - b.order)
    .map((field) => {
      const display = field.displayValue ?? field.display?.default
      const type = field.display?.type
      const result = { data_key: field.data_key }

      if (type === 'relation') {
        if (display === 'code_name') {
          result.display = display
        } else {
          result.data_key = `${field.data_key}.${display}`
        }
      }
      if (type === 'date') result.format = display
      if (type === 'boolean') result.format = display
      if (field.groupKey === 'context') {
        result.label = field.label
        result.key = field.key
        // El export marca las columnas del proceso (tabla dinámica) para agrupar el Excel por ficha
        result.context = true
      }
      if (field.relations) result.key = field.groupKey
      return result
    })

/**
 * Columnas con que abre el reporte (`settings.default_fields` de la web): cada entrada es "grupo.campo" o solo "grupo"
 * (todos sus campos), en el orden en que deben salir.
 * @param {string[]} paths
 * @param {Object} groups - grupos de columnas con los dinámicos ya resueltos
 */
export const defaultFields = (paths, groups) =>
  (paths ?? [])
    .flatMap((path) => {
      const [groupKey, fieldKey] = path.split('.')
      const group = groups[groupKey]
      const fields = fieldKey ? [group?.fields?.[fieldKey]] : Object.values(group?.fields ?? {})
      return fields.filter(Boolean).map((field) => ({
        ...field,
        groupKey,
        groupLabel: group.label,
        displayValue: field.display?.default ?? field.display?.styles ?? null,
        relations: field.relations ?? false,
      }))
    })
    .map((field, index) => ({ ...field, order: index + 1 }))

/**
 * Cuerpo de generate y export. Con contexto (origen de la información) se manda el modelo elegido en cada nivel.
 * @param {Object} settings - report.settings
 * @param {Object|null} contextSelection - selección del último nivel de contexto
 */
export const buildPayload = ({ settings, selectedFields, selectedFilters, contextSelection }) => ({
  model: settings?.model ?? null,
  ...(settings?.context
    ? {
        model_type: contextSelection?.model_type ?? contextSelection?.pivot?.model_type ?? null,
        model_id: contextSelection?.id ?? null,
      }
    : {}),
  fields: buildFields(selectedFields),
  filters: buildFilters(selectedFilters),
})

/**
 * Campos del grupo "context" a partir de la selección de origen (web: useEffect de contextSelections).
 * Hay dos formas: una lista de campos con `field` y `label`, o una tabla de filas con celdas `th` y `td`.
 */
export const buildContextFields = (contextGroup, selectedContext, level, hierarchy) => {
  if (!contextGroup) return undefined
  const contextLabel = hierarchy?.[level]?.label || 'Contexto'
  if (!selectedContext) return { ...contextGroup, fields: {} }

  const source = contextGroup.source
  if (!source?.fields) return { ...contextGroup, fields: {} }

  const sourceFields = getPath(selectedContext, source.fields, [])
  let fields = {}

  if (Array.isArray(sourceFields) && sourceFields.length > 0 && !Array.isArray(sourceFields[0])) {
    fields = sourceFields.reduce((acc, item) => {
      acc[item.field] = {
        ...item,
        label: formatLabel(item.label),
        type: 'context',
        key: item.field,
        data_key: source.values ? `${source.values}.${item.field}` : item.field,
      }
      return acc
    }, {})
  }

  if (Array.isArray(sourceFields) && Array.isArray(sourceFields[0])) {
    sourceFields.forEach((row) => {
      row.forEach((cell, index) => {
        if (cell.cell !== 'td' || !cell.field) return
        const header = row[index - 1]
        if (header?.cell !== 'th') return
        fields[cell.field] = {
          ...cell,
          label: formatLabel(header.label),
          type: 'context',
          key: cell.field,
          data_key: cell.field,
        }
      })
    })
  }

  return { ...contextGroup, label: contextLabel, fields }
}

// Un reporte es visible si el usuario tiene alguno de sus permisos (mismo filtro que el select de la web)
export const isReportAllowed = (report, permissionNames) =>
  !!report.permissions?.some((permission) => permissionNames.includes(typeof permission === 'string' ? permission : permission.name))

// Primer mensaje de un error de validación (la web muestra solo el primero bajo el campo)
export const firstError = (value) => (Array.isArray(value) ? value[0] : value) ?? null

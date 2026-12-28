/**
 * Lógica de reglas de estándar que la web tiene en Rules/List.js, Create.js y Edit.js. Son funciones puras para que
 * el listado, el formulario y la configuración calculen lo mismo.
 */

/** Lee una ruta tipo 'name' o 'category.name'. Si es una lista de rutas, las une con `separator`. */
export const dataGet = (path, data, defaultValue = undefined, separator) => {
  const getSingleValue = (singlePath) => {
    if (!singlePath) return undefined
    return singlePath
      .replace(/\[(\w+)\]/g, '.$1')
      .replace(/^\./, '')
      .split('.')
      .reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), data)
  }

  if (Array.isArray(path)) {
    const values = path
      .map((p) => getSingleValue(p))
      .filter((value) => value !== undefined && value !== null && value !== '')
    return values.length ? values.join(separator ?? (/(^|.)code$/.test(path[0]) ? ' - ' : ' ')) : defaultValue
  }
  return getSingleValue(path) ?? defaultValue
}

/** Campos de la regla que ya tienen valor (la web usa rule.relations o la propia clave del campo). */
export const isFilled = (rule, key) => !!(rule?.relations?.[key] ?? rule?.[key])

/** Niveles de especificidad con los mismos colores de la web. */
export const specificityLevel = (percentage) => {
  if (percentage === 0) return { label: 'General', color: '#94A3B8' }
  if (percentage < 50) return { label: 'Baja', color: '#F59E0B' }
  if (percentage < 100) return { label: 'Media', color: '#0934a8' }
  return { label: 'Total', color: '#16A34A' }
}

/** Puntos de una regla: cada campo lleno suma su peso. */
export const specificityOf = (fields, rule) => {
  const total = fields.reduce((acc, f) => acc + (f.weight ?? 1), 0)
  const current = fields.reduce((acc, f) => (isFilled(rule, f.key) ? acc + (f.weight ?? 1) : acc), 0)
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0
  return { total, current, percentage, level: specificityLevel(percentage) }
}

/** Campos de escopo (dónde aplica la regla), en su orden, con los datos de su modelo. */
export const scopeFieldsOf = (item, models) =>
  (item?.settings?.scope ?? [])
    .filter((s) => models?.[s.key])
    .map((s) => ({ ...models[s.key], ...s }))

/** Capacidad vacía de una regla: personas, tiempo y unidad (seg | min). */
export const emptyCapacity = { people: 0, time: 0, time_unit: 'seg' }

/**
 * Capacidades guardadas en settings.capacities (RuleCapacitiesField de la web). Las reglas viejas con
 * settings.people/time/time_unit se leen como una sola capacidad.
 */
export const capacitiesFromSettings = (settings) => {
  const capacities = settings?.capacities ?? (settings?.time ? [settings] : [])
  return capacities.length
    ? capacities.map((capacity) => ({
        people: capacity.people ?? 0,
        time: capacity.time ?? 0,
        time_unit: capacity.time_unit === 'min' ? 'min' : 'seg',
      }))
    : [emptyCapacity]
}

/**
 * Medición de productividad del alcance elegido (lots | units | undefined), con herencia: manda la del nivel más
 * específico (operación → subproceso → proceso), como measurementOf de rules/Create.js en la web. `tree` son los
 * procesos con sus subniveles anidados (`field.nested`).
 */
export const measurementOfScope = (scopeFields, tree, scope) => {
  let list = tree ?? []
  let measurement
  scopeFields.forEach((field) => {
    const row = list.find((item) => String(item.id) === String(scope[field.key] ?? ''))
    if (row?.settings?.productivity_measurement) measurement = row.settings.productivity_measurement
    list = row?.[field.nested] ?? []
  })
  return measurement
}

/**
 * Campos de producto, ordenados por peso (el de la configuración). Al editar (`rule`) se agregan al final las condiciones
 * que la regla tiene guardadas pero ya no están en la configuración: pesan 0 y se siguen viendo para poder quitarlas.
 */
export const productFieldsOf = (item, models, rule = null) => {
  const weights = item?.settings?.weights ?? {}
  const scopeKeys = (item?.settings?.scope ?? []).map((s) => s.key)
  const weighted = Object.entries(weights)
    .filter(([key]) => models?.[key])
    .sort(([, a], [, b]) => a - b)
    .map(([key, weight]) => ({ key, weight: weight ?? 1, ...models[key] }))
  const unweighted = Object.keys(rule ? (models ?? {}) : {})
    .filter((key) => !(key in weights) && !scopeKeys.includes(key) && rule[key]?.id != null)
    .map((key) => ({ key, weight: 0, ...models[key] }))
  return [...weighted, ...unweighted]
}

/** Opciones de un campo con el valor guardado en la regla aunque ya no venga en el catálogo (se desactivó). */
export const optionsWithSaved = (field, options, rule) => {
  const saved = rule?.[field.key]
  return saved?.id != null && !options.some((option) => String(option.value) === String(saved.id))
    ? [...options, { label: String(dataGet(field.option ?? 'name', saved, '', ' - ')), value: String(saved.id), raw: saved }]
    : options
}

/** Claves de producto que dependen (en cascada) de `parentKey`. */
export const getDescendants = (productFields, parentKey) =>
  productFields
    .filter((f) => f.param === parentKey)
    .flatMap((f) => [f.key, ...getDescendants(productFields, f.key)])

/** Valor de un campo relacionado dentro de una fila de catálogo (objeto, lista de un elemento o `campo_id`). */
export const getRelatedValue = (row, key) => {
  if (Array.isArray(row?.[key])) return row?.[key].length === 1 ? row?.[key][0]?.id : null
  if (row?.[key] && typeof row?.[key] === 'object') return row?.[key].id
  return row?.[`${key}_id`] ?? null
}

/** Qué otros campos de producto trae cada catálogo: al elegir una fila se rellenan y bloquean esos campos. */
export const relationsOf = (catalogs, productFields, models) => {
  const keys = productFields.map((f) => f.key)
  return Object.fromEntries(
    Object.entries(catalogs).map(([key, options]) => [
      key,
      keys.filter(
        (other) =>
          other !== key &&
          other !== models[key]?.param &&
          options.some((o) => o.raw?.[other] != null || o.raw?.[`${other}_id`] != null),
      ),
    ]),
  )
}

/** Id de un campo guardado en la regla (rule.marca.id), como texto; vacío si no tiene. */
export const idOfRule = (rule, key) => (rule?.[key]?.id != null ? String(rule[key].id) : '')

/**
 * Campos bloqueados por la fila elegida: { campo: campo_que_lo_fija }. Un campo queda atado si la fila de otro campo
 * trae un valor relacionado y ese valor es el que tiene el campo ahora (la web lo rellena y lo bloquea).
 */
export const locksOf = (relations, catalogs, product) => {
  const locks = {}
  Object.entries(relations).forEach(([key, others]) => {
    const row = catalogs[key]?.find((o) => o.value === String(product[key] ?? ''))?.raw
    if (!row) return
    others.forEach((other) => {
      const related = getRelatedValue(row, other)
      if (related != null && String(related) === String(product[other])) locks[other] = key
    })
  })
  return locks
}

/** Respuesta de un catálogo: la lista puede venir como `data` directo o dentro de una clave. */
export const parseList = (body) => (Array.isArray(body?.data) ? body.data : Object.values(body?.data ?? {})[0])

/** Opciones para SelectField a partir de filas de un catálogo (etiqueta según `option` del modelo). */
export const toOptions = (key, list, models) =>
  (list ?? []).map((row) => ({
    label: String(dataGet(models[key]?.option ?? 'name', row, '', ' - ')),
    value: String(row.id),
    raw: row,
  }))

/**
 * Al elegir un valor de producto: rellena los campos relacionados, bloquea los que quedaron atados a este y limpia
 * los descendientes que ya no aplican. Devuelve el nuevo estado; el formulario decide qué catálogos cargar.
 */
export const applyProductChange = ({ key, value, product, lockedBy, catalogs, relations, productFields }) => {
  const row = catalogs[key]?.find((o) => o.value === String(value))?.raw

  const autos = {}
  if (row) {
    ;(relations[key] ?? []).forEach((other) => {
      const v = getRelatedValue(row, other)
      if (v != null) autos[other] = String(v)
    })
  }

  const released = Object.keys(lockedBy).filter((k) => lockedBy[k] === key && !(k in autos))
  const changed = [key, ...Object.keys(autos), ...released]
  const cleared = changed.flatMap((c) => getDescendants(productFields, c))

  const nextProduct = { ...product }
  ;[...released, ...cleared].forEach((c) => {
    nextProduct[c] = ''
  })
  nextProduct[key] = String(value ?? '')
  Object.assign(nextProduct, autos)

  const nextCatalogs = { ...catalogs }
  cleared.forEach((c) => {
    delete nextCatalogs[c]
  })

  return { product: nextProduct, catalogs: nextCatalogs, autos }
}

/** Nombre sugerido (igual que la web): "DONDE APLICA · MA MARCA · TP TIPO...", en mayúsculas. */
export const buildSuggestedName = ({ scopeFields, scopeOptions, scope, productFields, catalogs, product }) => {
  const findName = (list, id) => list?.find((o) => String(o.id ?? o.value) === String(id))?.name ?? list?.find((o) => String(o.value) === String(id))?.label

  const where = scopeFields
    .map((f) => findName(scopeOptions[f.key], scope[f.key]))
    .filter(Boolean)
    .join(' · ')

  const parts = productFields
    .map((f) => {
      const name = findName(catalogs[f.key], product[f.key])
      return name ? `${f.short ?? f.key.slice(0, 2)} ${name}` : null
    })
    .filter(Boolean)

  return [where, ...parts].filter(Boolean).join(' · ').toUpperCase()
}

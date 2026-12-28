/**
 * Lógica de la ficha técnica de un producto (kanri-frontend: views/pages/TechnicalSheets.js, Create.js, Edit.js,
 * processes/Edit.js y los componentes TechnicalSheetDetail*.js y Table*.js). Aquí vive todo lo que no es pantalla:
 * armar el estado de los procesos, cambiar filas de las tablas, el payload que espera el backend y el mapeo de
 * errores 422 a cada campo.
 */

import { changedFields } from '../../utils/changedFields'

// Tipos de modelo que el backend guarda en technical_sheet_details (model_type)
export const PROCESS_MODEL = 'App\\Models\\Process'
export const SUBPROCESS_MODEL = 'App\\Models\\Subprocess'
export const OPERATION_MODEL = 'App\\Models\\Operation'

// Foto delantera/trasera: tipo 3 y subtipo 11 (los mismos de la web). El backend exige el nombre "<código>-D" o "-T"
export const PHOTO_TYPE_ID = 3
export const PHOTO_SUBTYPE_ID = 11

export const DEFAULT_STATUS = 'Pendiente'

// Campos del encabezado que se envían tal cual (la web los copia de technical_sheet al editar)
export const HEADER_FIELDS = [
  'code', 'date', 'collection_id', 'subgroup_id', 'garment_type_id', 'wash_tone_id', 'color_id', 'back_type_id',
  'boot_type_id', 'yoke_type_id', 'waistband_type_id', 'measure_of_waistband', 'physical_sample',
  'number_of_buttons', 'pattern_maker_id', 'observation', 'description',
]

/**
 * Botones (entero) y medida de pretina (con decimales) aceptan 0 y arrancan vacíos. Al escribir se quitan los ceros a la izquierda
 * (con 0 y un 1 queda 1, no 01); 0.5 se respeta.
 */
export const cleanInteger = (value) => String(value ?? '').replace(/\D/g, '').replace(/^0+(?=\d)/, '')
export const cleanDecimal = (value) => {
  const [whole, ...rest] = String(value ?? '').replace(',', '.').replace(/[^\d.]/g, '').split('.')
  const integer = whole.replace(/^0+(?=\d)/, '')
  return rest.length ? `${integer}.${rest.join('')}` : integer
}

// Desde cada estado, a cuáles puede pasar la ficha (nextSheetStatuses de la web; TechnicalSheetStatusService lo valida)
const NEXT_STATUSES = {
  Pendiente: ['En revision', 'Cancelado'],
  'En revision': ['Aprobado', 'Cancelado'],
  Aprobado: ['En revision', 'Cancelado'],
  Cancelado: ['Pendiente'],
}

/** Estados que se ofrecen para una ficha: el que tiene y los siguientes permitidos. */
export const nextSheetStatuses = (statuses, current) =>
  (statuses ?? []).filter((status) => status === current || (NEXT_STATUSES[current] ?? statuses).includes(status))

/** Estados de ficha que admiten lotes (crear una orden de producción o transformar). */
export const SHEET_STATUSES_WITH_LOTS = ['En revision', 'Aprobado']

const LOCKED_STATUSES = ['Aprobado', 'Cancelado']

/**
 * Candado: una ficha guardada en Aprobado o Cancelado que sigue así solo cambia de estado. Para editarla primero se pasa a
 * En revisión o a Pendiente.
 */
export const isSheetLocked = (savedStatus, status = savedStatus) => LOCKED_STATUSES.includes(savedStatus) && LOCKED_STATUSES.includes(status ?? savedStatus)

export const keyOf = (modelType, modelId) => `${modelType}:${modelId}`

/**
 * Subproceso automático (utils/technicalSheetStatus.js de la web): el que NO está marcado "en ficha técnica". Entra solo
 * a la ficha con el estado de su proceso, no se ofrece en "Agregar Subproceso" y se muestra con la etiqueta Automático.
 */
export const isAutomatic = (subprocess) => !subprocess?.settings?.in_technical_sheet

const toList = (value) => (Array.isArray(value) ? value : Object.values(value ?? {}))

/**
 * Cambia el estado de un detalle y lo hereda a lo que tiene dentro (utils/technicalSheetStatus.js de la web): un
 * proceso pasa su estado a sus subprocesos y operaciones, y un subproceso a sus operaciones, solo a los que ya
 * existen en los detalles de la ficha.
 */
export const inheritStatus = (details, modelType, item, status) => {
  // Un detalle Aprobado que cambia de estado queda marcado como reabierto (`reopened`) y la marca se conserva aunque se vuelva a
  // aprobar: así el backend guarda sus filas nuevas en vez de descartarlo por estar ya Aprobado
  const change = (detail) => ({ ...detail, status, ...(detail?.reopened || (detail?.status === 'Aprobado' && status !== 'Aprobado') ? { reopened: true } : {}) })
  const next = { ...details, [keyOf(modelType, item.id)]: change(details[keyOf(modelType, item.id)]) }
  const apply = (type, child) => {
    const key = keyOf(type, child.id)
    if (next[key]) next[key] = change(next[key])
  }
  const applyOperations = (subprocess) => toList(subprocess.operations).forEach((operation) => apply(OPERATION_MODEL, operation))
  if (modelType === PROCESS_MODEL) {
    toList(item.subprocesses).forEach((subprocess) => {
      apply(SUBPROCESS_MODEL, subprocess)
      applyOperations(subprocess)
    })
  } else if (modelType === SUBPROCESS_MODEL) {
    applyOperations(item)
  }
  return next
}

// Lee rutas tipo 'person.names' o 'settings.code' (igual que dataGet de la web)
const readPath = (data, path) => {
  if (!path) return undefined
  return String(path)
    .replace(/\[(\w+)\]/g, '.$1')
    .replace(/^\./, '')
    .split('.')
    .reduce((acc, key) => (acc === null || acc === undefined ? undefined : acc[key]), data)
}

/** Etiqueta de un ítem de catálogo según la ruta `option` de models (una ruta o varias que se unen con espacio) */
export const readLabel = (item, option) => {
  if (Array.isArray(option)) {
    return option
      .map((path) => readPath(item, path))
      .filter((value) => value !== undefined && value !== null && value !== '')
      .join(' ')
  }
  const value = readPath(item, option)
  return value === undefined || value === null ? '' : value
}

// Etiquetas de los catálogos fijos del encabezado (mismas que la web)
const codeName = (item) => `${item.settings?.code ?? 'N/A'} - ${item.name ?? 'N/A'}`
const toOptions = (items, label) => toList(items).map((item) => ({ value: item.id, label: label(item) }))

/** Opciones de los selects del encabezado, por campo */
export const headerOptions = (catalogs) => ({
  collection_id: toOptions(catalogs.collections, (item) => `${item.name} - ${item.description}`),
  subgroup_id: toOptions(catalogs.subgroups, (item) => item.name),
  garment_type_id: toOptions(catalogs.garmentTypes, codeName),
  wash_tone_id: toOptions(catalogs.washTones, codeName),
  color_id: toOptions(catalogs.colors, codeName),
  back_type_id: toOptions(catalogs.backTypes, codeName),
  boot_type_id: toOptions(catalogs.bootTypes, codeName),
  yoke_type_id: toOptions(catalogs.yokeTypes, codeName),
  waistband_type_id: toOptions(catalogs.waistbandTypes, codeName),
  pattern_maker_id: toOptions(
    catalogs.employees,
    (item) => `${item.person?.names} ${item.person?.last_names} | ${item.person?.document} | ${item.position?.name || '-'}`,
  ),
})

/** Tipologías de un proceso: la web solo ofrece las que incluyen ese proceso */
export const typologyOptions = (typologies, processId) =>
  toList(typologies)
    .filter((item) => (item.processes ?? []).some((process) => process.id === processId))
    .map((item) => ({ value: item.id, label: `${item?.settings?.code ?? ''}-${item?.name ?? ''}` }))

/** Etiqueta de la tipología de un detalle, como la web: "código-nombre" (o solo el nombre si no tiene código) */
export const typologyLabel = (typology) =>
  [typology?.settings?.code, typology?.name].filter(Boolean).join('-') || 'Sin tipificación'

/** Color de la etiqueta de estado (los textos son los que devuelve el backend) */
export const statusTone = (status) => {
  if (status === 'Aprobado') return 'success'
  if (status === 'Cancelado') return 'danger'
  if (status === 'En revision') return 'info'
  return 'warning'
}

/** Una tabla tiene estructura si trae encabezado o filas (la web no deja activar una tabla vacía) */
export const hasStructure = (table) => {
  if (!table) return false
  const header = table.header
  const hasHeader = typeof header === 'string' ? header.length > 0 : !!header && Object.keys(header).length > 0
  return hasHeader || (table.body?.length ?? 0) > 0
}

// Las filas de una tabla dinámica se guardan por id (mapa), igual que la web; si no traen id, se numeran desde 1
export const rowsById = (rows) => {
  const out = {}
  let counter = 0
  toList(rows).forEach((row) => {
    counter += 1
    const id = row.id ?? counter
    out[id] = { ...row, id }
  })
  return out
}

/** Detalle nuevo con el esquema del proceso, subproceso u operación (estado Pendiente, como la web) */
export const newDetail = (modelType, modelId, schema, withDinamic) => {
  const settings = { static: { ...(schema?.static ?? {}), insert_values: false, values: {} } }
  if (withDinamic) settings.dinamic = { ...(schema?.dinamic ?? {}), insert_values: false, values: [] }
  return { model_id: modelId, model_type: modelType, status: DEFAULT_STATUS, typology: [], settings }
}

// Detalle guardado: su estructura es la que quedó guardada; el interruptor solo se queda activo si hay tabla
const savedDetail = (saved, schema, withDinamic) => {
  const settings = saved.settings ?? {}
  const fromSaved = (type) => {
    const table = settings[type] ?? schema?.[type] ?? {}
    const values = type === 'dinamic' ? rowsById(table.values) : { ...(table.values ?? {}) }
    return { ...table, insert_values: !!table.insert_values && hasStructure(table), values }
  }
  const detail = {
    model_id: saved.model_id,
    model_type: saved.model_type,
    status: saved.status ?? DEFAULT_STATUS,
    typology: saved.typology ? toList(saved.typology) : [],
    settings: { static: fromSaved('static') },
  }
  if (withDinamic) detail.settings.dinamic = fromSaved('dinamic')
  return detail
}

/** Busca el esquema de un subproceso u operación dentro de los procesos */
export const findSchema = (processes, modelType, id) => {
  for (const process of processes) {
    for (const subprocess of toList(process.subprocesses)) {
      if (modelType === SUBPROCESS_MODEL && subprocess.id === id) return subprocess.settings?.schema
      const operation = toList(subprocess.operations).find((item) => item.id === id)
      if (modelType === OPERATION_MODEL && operation) return operation.settings?.schema
    }
  }
  return undefined
}

/**
 * Estado inicial de la ficha: un detalle por cada proceso (guardado o nuevo) y después los subprocesos y operaciones
 * que ya estaban guardados. Las claves llevan tipo e id, así un proceso y un subproceso con el mismo id no se pisan
 * (la web usa solo el id).
 */
export const buildDetails = (processes, savedDetails = [], { autoAdd = true, defaults = false, washToneId } = {}) => {
  const details = {}
  const dinamicValues = {}
  const staticValues = {}
  const saved = new Map(savedDetails.map((item) => [keyOf(item.model_type, item.model_id), item]))

  const place = (modelType, id, schema, withDinamic) => {
    const key = keyOf(modelType, id)
    const found = saved.get(key)
    const detail = found ? savedDetail(found, schema, withDinamic) : newDetail(modelType, id, schema, withDinamic)
    details[key] = detail
    if (withDinamic) dinamicValues[key] = detail.settings.dinamic.values
    staticValues[key] = detail.settings.static.values
  }

  processes.forEach((process) => place(PROCESS_MODEL, process.id, process.settings?.schema, true))

  savedDetails.forEach((item) => {
    const key = keyOf(item.model_type, item.model_id)
    if (details[key] || item.model_type === PROCESS_MODEL) return
    const withDinamic = item.model_type === SUBPROCESS_MODEL
    place(item.model_type, item.model_id, findSchema(processes, item.model_type, item.model_id), withDinamic)
  })

  // Ficha nueva: nace con la línea básica (el primer subproceso de cada cadena), como la web; el backend la agrega si falta
  if (defaults) {
    processes.forEach((process) =>
      toList(process.subprocesses)
        .filter((subprocess) => startsChain(subprocess, process))
        .forEach((subprocess) => place(SUBPROCESS_MODEL, subprocess.id, subprocess.settings?.schema, true)),
    )
  }

  // Como la web (Create y Edit; la edición de un proceso no lo hace): los subprocesos automáticos que aplican y aún no están
  // en la ficha se agregan con el estado de su proceso (los que no aplican, como LAVADO 3 sin EFECTO TRAPO, no entran)
  if (autoAdd) {
    const synced = syncAutomaticDetails({ details, dinamicValues, staticValues, removedDetails: [] }, processes, washToneId, { removeStale: false })
    return { details: synced.details, dinamicValues: synced.dinamicValues, staticValues: synced.staticValues }
  }

  return { details, dinamicValues, staticValues }
}

/** Subprocesos u operaciones que todavía no están en la ficha y siguen activos (para poder agregarlos) */
export const availableChildren = (items, details, modelType) =>
  toList(items).filter((item) => !details[keyOf(modelType, item.id)] && !item.deleted_at)

/** Lo Aprobado queda cerrado: no se editan sus tablas ni se agregan o quitan sus subprocesos u operaciones (el backend lo valida) */
export const isApproved = (details, key) => details?.[key]?.status === 'Aprobado'

const sameId = (a, b) => Number(a) === Number(b)

// ¿El subproceso (no automático) empieza la cadena de su proceso? Sin anteriores y con siguientes, en un proceso en secuencia
const startsChain = (subprocess, process) =>
  !isAutomatic(subprocess) &&
  !subprocess.deleted_at &&
  process?.settings?.subprocess_flow === 'sequence' &&
  (subprocess.after_subprocesses ?? []).length > 0 &&
  !toList(process?.subprocesses).some(
    (previous) =>
      !previous.deleted_at &&
      (previous.after_subprocesses ?? []).some((next) => sameId(next.id, subprocess.id)) &&
      !previous?.settings?.next_conditions?.[subprocess.id]?.returns,
  )

// Un subproceso (o alguna de sus operaciones activas) ya marcado en la ficha
const isMarked = (subprocess, details) =>
  !!details?.[keyOf(SUBPROCESS_MODEL, subprocess.id)] ||
  toList(subprocess.operations).some((operation) => !operation.deleted_at && details?.[keyOf(OPERATION_MODEL, operation.id)])

// Condición de tono del subproceso anterior hacia este: sin tonos o sin tono de la ficha, siempre pasa
const passesTone = (previous, subprocess, washToneId) => {
  const condition = previous?.settings?.next_conditions?.[subprocess.id]
  const tones = condition?.wash_tone_ids ?? []
  if (!tones.length || !washToneId) return true
  const listed = tones.map(Number).includes(Number(washToneId))
  return condition?.except ? !listed : listed
}

/**
 * ¿La ficha lleva el subproceso? (subprocessApplies de utils/technicalSheetStatus.js de la web). Un automático con «Solo si
 * hace el anterior» solo va si la ficha trae alguno de sus anteriores (p. ej. LAVADO 3 solo con EFECTO TRAPO).
 */
export const subprocessApplies = (subprocess, process, details, washToneId, visited = []) => {
  if (!isAutomatic(subprocess) && !isMarked(subprocess, details)) return false
  if (!subprocess?.settings?.only_after_previous) return true
  if (visited.includes(subprocess.id)) return false

  const subprocesses = toList(process?.subprocesses)
  const opensLine = subprocesses.some((item) =>
    toList(item.operations).some(
      (operation) =>
        !operation.deleted_at &&
        details?.[keyOf(OPERATION_MODEL, operation.id)] &&
        (operation.after_subprocesses ?? []).some((next) => sameId(next.id, subprocess.id)),
    ),
  )

  return (
    opensLine ||
    subprocesses.some(
      (previous) =>
        !previous.deleted_at &&
        (previous.after_subprocesses ?? []).some((next) => sameId(next.id, subprocess.id)) &&
        !previous?.settings?.next_conditions?.[subprocess.id]?.returns &&
        passesTone(previous, subprocess, washToneId) &&
        subprocessApplies(previous, process, details, washToneId, [...visited, subprocess.id]),
    )
  )
}

/**
 * Agrega a la ficha los subprocesos automáticos que aplican y quita los que ya no (syncAutomaticDetails de la web). Recibe y
 * devuelve { details, dinamicValues, staticValues, removedDetails }; si nada cambia devuelve el mismo objeto. Lo quitado que
 * ya estaba guardado (`savedKeys`) se anota en removedDetails, como los retiros manuales.
 */
export const syncAutomaticDetails = (state, processes, washToneId, { removeStale = true, savedKeys = new Set() } = {}) => {
  let { details, dinamicValues, staticValues, removedDetails } = state
  let changed = false

  processes.forEach((process) => {
    const processKey = keyOf(PROCESS_MODEL, process.id)
    if (!state.details[processKey]) return

    toList(process.subprocesses)
      .filter((subprocess) => isAutomatic(subprocess) && !subprocess.deleted_at)
      .forEach((subprocess) => {
        const key = keyOf(SUBPROCESS_MODEL, subprocess.id)
        const applies = subprocessApplies(subprocess, process, state.details, washToneId)

        if (applies && !details[key]) {
          const detail = { ...newDetail(SUBPROCESS_MODEL, subprocess.id, subprocess.settings?.schema, true), status: state.details[processKey].status ?? DEFAULT_STATUS }
          details = { ...details, [key]: detail }
          dinamicValues = { ...dinamicValues, [key]: {} }
          staticValues = { ...staticValues, [key]: {} }
          changed = true
        }

        if (removeStale && !applies && details[key]) {
          const keys = [key, ...toList(subprocess.operations).map((operation) => keyOf(OPERATION_MODEL, operation.id))]
          const omit = (map) => Object.fromEntries(Object.entries(map).filter(([item]) => !keys.includes(item)))
          details = omit(details)
          dinamicValues = omit(dinamicValues)
          staticValues = omit(staticValues)
          if (savedKeys.has(key) && !(removedDetails ?? []).some((item) => keyOf(item.model_type, item.model_id) === key)) {
            removedDetails = [...(removedDetails ?? []), { model_type: SUBPROCESS_MODEL, model_id: Number(subprocess.id), parent_key: processKey }]
          }
          changed = true
        }
      })
  })

  return changed ? { ...state, details, dinamicValues, staticValues, removedDetails } : state
}

// Filas dinámicas: un campo 'derived' toma su valor del catálogo de su campo `depend`
const findModel = (models, predicate) => Object.values(models ?? {}).find(predicate)

/** Recalcula los campos derivados de una fila (muta la fila que recibe; úsese sobre una copia) */
export const deriveRow = (row, body, models, catalogsData) => {
  body
    .filter((field) => field.type === 'derived')
    .forEach((field) => {
      const modelDepend = findModel(models, (model) => model.field === field.depend)
      const auxModelDepend = findModel(models, (model) => model.model === modelDepend?.param)
      const catalogKey = modelDepend?.param ? `${modelDepend.model}_${row[auxModelDepend?.field]}` : modelDepend?.model
      const column = String(field.column ?? '').replace(/_id$/, '')
      const value = catalogsData[catalogKey]?.[row[field.depend]]?.[column]
      if (!Array.isArray(value)) row[field.field] = value ?? null
    })
  return row
}

/** Al cambiar un campo se vacían los que dependen de él, en cascada (sin repetir campos para evitar ciclos) */
export const clearChildren = (row, body, models, parentField, seen = new Set()) => {
  if (seen.has(parentField)) return row
  seen.add(parentField)
  body.forEach((item) => {
    const modelParam = item.param ? findModel(models, (model) => model.model === item.param)?.field : undefined
    const depends = (item.param && modelParam === parentField) || item.depend === parentField
    if (depends) {
      row[item.field] = null
      clearChildren(row, body, models, item.field, seen)
    }
  })
  return row
}

/** Devuelve una fila nueva con `field` cambiado, sus derivados recalculados y sus hijos vaciados */
export const changeRow = (row, body, models, catalogsData, field, value) => {
  const next = { ...row, [field]: value }
  deriveRow(next, body, models, catalogsData)
  return clearChildren(next, body, models, field)
}

/** Opciones de un select, o de un selectdinamic (su catálogo, o el dependiente de `param` según la fila) */
export const selectOptions = (field, catalogsData, models, row) => {
  if (field.type === 'select') {
    return toList(field.options).map((option) => ({ value: String(option).trim(), label: String(option).trim() }))
  }
  const optionPath = findModel(models, (model) => model.model === field.model)?.option
  let items
  if (field.param) {
    const modelParam = findModel(models, (model) => model.model === field.param)?.field
    items = catalogsData[`${field.model}_${row?.[modelParam]}`]
  } else {
    items = catalogsData[field.model]
  }
  // Los desactivados no se ofrecen, salvo el que ya tiene guardada la celda (la ficha lo conserva)
  const current = row?.[field.field]
  return toList(items)
    .filter((item) => !item.deleted_at || String(item.id) === String(current))
    .map((item) => ({ value: item.id, label: readLabel(item, optionPath) }))
}

/** Catálogo que falta para un selectdinamic con `param` (el valor del padre en la fila), o null si no hace falta */
export const dependentCatalog = (field, row, models) => {
  if (!field.param) return null
  const modelParam = findModel(models, (model) => model.model === field.param)?.field
  const value = row?.[modelParam]
  return value ? { model: field.model, modelParam, value } : null
}

// Errores 422: los detalles van en el array de la petición, así que la clave usa su posición (index), no su id
export const detailIndex = (details, key) => Object.keys(details).indexOf(key)

/** true si hay algún error dentro de ese detalle (el punto final evita que el 1 coincida con el 10) */
export const hasDetailErrors = (errors, index) =>
  Object.keys(errors ?? {}).some(
    (path) => path === `technical_sheet_details.${index}` || path.startsWith(`technical_sheet_details.${index}.`),
  )

/**
 * Errores del detalle completo, que la web muestra como "No se puede guardar": el de secuencia que el backend indexa por
 * ID del subproceso u operación (`technical_sheet_details.<id>`, sheetSequenceErrors) y los de lo retirado de la ficha
 * (`removed_details.<n>`, n = posición en la lista enviada) bajo el padre del retirado (`parentKey`).
 */
export const itemErrors = (errors, modelId, removedDetails = [], parentKey = null) => {
  const own = errors?.[`technical_sheet_details.${modelId}`]
  const list = Array.isArray(own) ? [...own] : own ? [own] : []
  // `removedDetails` ya viene filtrado con pendingRemovals: el índice coincide con el de la petición
  removedDetails.forEach((item, position) => {
    if (parentKey && item.parent_key === parentKey) {
      const value = errors?.[`removed_details.${position}`]
      if (value) list.push(...(Array.isArray(value) ? value : [value]))
    }
  })
  return list
}

export const rowErrors = (errors, index, rowId, field) =>
  errors?.[`technical_sheet_details.${index}.settings.dinamic.values.${rowId}.${field}`]

export const cellErrors = (errors, index, field) =>
  errors?.[`technical_sheet_details.${index}.settings.static.values.${field}`]

export const tableErrors = (errors, index, type) => errors?.[`technical_sheet_details.${index}.settings.${type}.values`]

/** Mensajes únicos de todo lo que falló dentro de un detalle (celdas, tablas y el propio detalle), para su icono de error */
export const detailMessages = (errors, modelId) => {
  const prefix = `technical_sheet_details.${modelId}`
  const found = Object.entries(errors ?? {})
    .filter(([key]) => key === prefix || key.startsWith(`${prefix}.`))
    .flatMap(([, messages]) => (Array.isArray(messages) ? messages : [messages]))
  return [...new Set(found.map(String))]
}

/**
 * Un check sin tocar es "No": los booleanos que faltan viajan como false (el servidor exige el campo). Solo en tablas que
 * reciben información: el servidor valida los valores de una tabla en cuanto vienen, así que a una tabla apagada no se le
 * agrega nada (como la web, que envía solo lo que hay).
 */
const withBooleans = (values, fields) => {
  const out = { ...values }
  fields.forEach((field) => {
    if (field.type === 'boolean' && (out[field.field] === undefined || out[field.field] === null || out[field.field] === '')) out[field.field] = false
  })
  return out
}

/**
 * Ubica los errores que el backend no indexa por el id del modelo: los de `technical_sheet_details` sin id (retiros) y
 * los `technical_sheet_details.<n>` de agregar bajo un padre Aprobado, donde n es la posición en la lista enviada. Se
 * buscan los nombres de los procesos, subprocesos y operaciones de la ficha dentro del mensaje y el error se cuelga del
 * primero que aparezca, para que se marque ese puesto en la ficha. Lo que no se pueda ubicar queda como llegó.
 */
export const locateErrors = (errors, processes) => {
  const items = []
  toList(processes).forEach((process) => {
    items.push({ id: process.id, name: process.name })
    toList(process.subprocesses).forEach((subprocess) => {
      items.push({ id: subprocess.id, name: subprocess.name })
      toList(subprocess.operations).forEach((operation) => items.push({ id: operation.id, name: operation.name }))
    })
  })
  const out = {}
  const add = (key, message) => {
    out[key] = [...(out[key] ?? []), message]
  }
  Object.entries(errors ?? {}).forEach(([key, messages]) => {
    const list = [].concat(messages)
    if (key !== 'technical_sheet_details' && !/^technical_sheet_details\.\d+$/.test(key)) {
      list.forEach((message) => add(key, message))
      return
    }
    list.forEach((message) => {
      const text = String(message)
      const found = items
        .filter((item) => item.name && text.includes(item.name))
        .sort((a, b) => text.indexOf(a.name) - text.indexOf(b.name))[0]
      add(found ? `technical_sheet_details.${found.id}` : key, message)
    })
  })
  return out
}

/** Mensajes de un campo como lista */
export const fieldMessages = (errors, field) => {
  const value = errors?.[field]
  return Array.isArray(value) ? value : value ? [value] : []
}

/** Foto nueva con el nombre que exige el backend: "<código>-D" o "-T", con la extensión del archivo */
export const renamePhoto = (file, code, suffix) => {
  const ext = (file.name?.split('.').pop() || (file.type === 'image/png' ? 'png' : 'jpg')).toLowerCase()
  return { ...file, name: `${code}-${suffix}.${ext}` }
}

/**
 * Payload de guardar (crear o editar), como buildPayload de Edit.js: encabezado, fotos, detalles (procesos, subprocesos y
 * operaciones con sus valores) e insumos (un id por tipo). Las operaciones no llevan `dinamic`, igual que en la web. La
 * tipología va como id, y vacía para quitarla.
 *
 * @param {{ form, supplies }|null} saved - Al editar, lo guardado: el encabezado y los insumos viajan solo si cambiaron (un
 *   catálogo desactivado que no se tocó se conserva; reenviarlo lo rechaza el backend)
 * @param {boolean} [onlyDetails] - Edición de un proceso: solo viajan los detalles
 */
export const buildPayload = ({ form, details, dinamicValues, staticValues, supplies, photoD, photoT, removedDetails, saved = null, onlyDetails = false }) => {
  const payload = {}
  const supplyIds = (map) => Object.values(map ?? {}).map((item) => item?.id).filter(Boolean)
  // El backend exige la fecha como AAAA-MM-DD (date_format:Y-m-d); se recorta por si llega con hora
  const headerOf = (source) => ({
    ...Object.fromEntries(HEADER_FIELDS.map((field) => [field, source[field]])),
    date: String(source.date ?? '').slice(0, 10) || null,
    ...(source.status !== undefined ? { status: source.status } : {}),
  })
  if (!onlyDetails) {
    if (saved) {
      Object.assign(payload, changedFields(headerOf(form), headerOf(saved.form)), changedFields({ supplies: supplyIds(supplies) }, { supplies: supplyIds(saved.supplies) }))
    } else {
      Object.assign(payload, headerOf(form), { product_id: form.product_id, supplies: supplyIds(supplies) })
    }
    payload.photo_d = photoD
    payload.photo_t = photoT
  }
  payload.technical_sheet_details = Object.entries(details).map(([key, detail]) => {
    const staticFields = (detail.settings.static?.body ?? []).flat()
    const settings = { static: { ...detail.settings.static, values: detail.settings.static?.insert_values ? withBooleans(staticValues[key] ?? {}, staticFields) : staticValues[key] ?? {} } }
    if (detail.model_type !== OPERATION_MODEL) {
      settings.dinamic = { ...detail.settings.dinamic, values: Object.values(dinamicValues[key] ?? {}).map((row) => (detail.settings.dinamic?.insert_values ? withBooleans(row, detail.settings.dinamic?.body ?? []) : row)) }
    }
    return {
      model_id: detail.model_id,
      model_type: detail.model_type,
      status: detail.status,
      typology: detail.typology?.[0]?.id ?? '',
      settings,
      ...(detail.reopened ? { reopened: true } : {}),
    }
  })
  // Solo al editar (el guardado de crear no lo recibe): los retiros pendientes, sin los que se volvieron a agregar
  if (removedDetails) {
    payload.removed_details = pendingRemovals(removedDetails, details).map(({ model_type, model_id }) => ({ model_type, model_id }))
  }
  return payload
}

/** Retiros de la ficha por enviar: se descartan los que el usuario volvió a agregar (igual que Edit.js de la web) */
export const pendingRemovals = (removedDetails, details) =>
  (removedDetails ?? []).filter((item) => !details[keyOf(item.model_type, item.model_id)])

/** true si la estructura guardada ya no coincide con el esquema actual (la web avisa "versión más reciente") */
export const structureChanged = (current, schema) =>
  JSON.stringify({ header: current?.header ?? null, body: current?.body ?? null }) !==
  JSON.stringify({ header: schema?.header ?? null, body: schema?.body ?? null })

/** Actualizar estructura: toma body y header del esquema y conserva valores e interruptor */
export const applyStructure = (detail, type, schema) => ({
  ...detail,
  settings: {
    ...detail.settings,
    [type]: { ...detail.settings[type], body: schema?.[type]?.body ?? [], header: schema?.[type]?.header },
  },
})

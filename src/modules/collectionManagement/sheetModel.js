/**
 * Lógica pura de las fichas técnicas de Gestión de Colecciones (equivale a lo que la web reparte entre
 * CollectionManagement.js y ManegementCollectionTechnicalSheetRow.js). No toca la interfaz ni la red.
 *
 * Forma de una ficha en memoria (igual que la web):
 *   supplies                { [supplyTypeId]: insumo }        un insumo por tipo
 *   technical_sheet_details { [processId]: { model_id, model_type, status, settings, typology: [{id, name}] } }
 */
export const PROCESS_MODEL = 'App\\Models\\Process'

export const STATUS = {
  PENDING: 'Pendiente',
  REVIEW: 'En revision',
  APPROVED: 'Aprobado',
  CANCELLED: 'Cancelado',
}

export const STATUS_OPTIONS = [
  { label: 'Pendiente', value: STATUS.PENDING },
  { label: 'En revisión', value: STATUS.REVIEW },
  { label: 'Aprobado', value: STATUS.APPROVED },
  { label: 'Cancelado', value: STATUS.CANCELLED },
]

// Un proceso solo se marca Pendiente o En revisión desde esta pantalla (optionsProcess de la web); Aprobado lo
// pone otro módulo y aquí solo se muestra
export const PROCESS_STATUS_OPTIONS = STATUS_OPTIONS.filter((item) => item.value !== STATUS.APPROVED && item.value !== STATUS.CANCELLED)

export const statusLabel = (status) => STATUS_OPTIONS.find((item) => item.value === status)?.label ?? status ?? '—'

/**
 * Tono de StatusPill para cada estado, como statusStyles de la web (StyleManagementCollection.js): Pendiente ámbar,
 * En revisión azul, Aprobado verde y Cancelado rojo.
 */
export const statusTone = (status) => {
  switch (status) {
    case STATUS.APPROVED:
      return 'success'
    case STATUS.REVIEW:
      return 'info'
    case STATUS.CANCELLED:
      return 'danger'
    case STATUS.PENDING:
      return 'warning'
    default:
      return 'gray'
  }
}

// Jerarquía de estados para propagar el avance a los procesos anteriores
const LEVEL = { [STATUS.PENDING]: 0, [STATUS.REVIEW]: 1, [STATUS.APPROVED]: 2 }

export const isNewSheet = (sheet) => String(sheet?.id).startsWith('temp-')

// Una ficha aprobada o cancelada ya no se edita (isLocked de la web)
export const isLocked = (sheet) => sheet?.status === STATUS.APPROVED || sheet?.status === STATUS.CANCELLED

/**
 * isReferenceLocked de la web: Código y Referencia no se tocan en una ficha cancelada, ni en una aprobada o en revisión
 * mientras no se le haya cambiado el estado en esta edición (`original` = versión guardada).
 */
export const isReferenceLocked = (sheet, original) =>
  sheet?.status === STATUS.CANCELLED ||
  ([STATUS.APPROVED, STATUS.REVIEW].includes(sheet?.status) && !!original && original.status === sheet.status)

/** isProcessLocked de la web: con la ficha en Pendiente no se cambian estados ni tipologías de los procesos. */
export const isProcessLocked = (sheet) => isLocked(sheet) || sheet?.status === STATUS.PENDING

/** Referencia visible de la ficha: la referencia del producto o, si no hay, el código. */
export const sheetReference = (sheet) => sheet?.product?.code || sheet?.code || ''

/** Convierte la ficha del backend a la forma en memoria (insumos por tipo y detalles por proceso). */
export const normalizeSheet = (raw) => {
  const supplies = {}
  for (const supply of raw.supplies ?? []) {
    const typeId = supply.supply_type?.[0]?.id
    if (typeId) supplies[typeId] = supply
  }
  const details = {}
  for (const detail of raw.technical_sheet_details ?? []) {
    details[detail.model_id] = detail
  }
  return { ...raw, supplies, technical_sheet_details: details }
}

/** Ficha nueva (aún sin guardar) en una marca y subcategoría, con todos los procesos en Pendiente. */
export const createSheet = ({ collection, trademark, subcategory, processes }) => {
  const details = {}
  for (const process of processes) {
    details[process.id] = {
      model_id: process.id,
      model_type: PROCESS_MODEL,
      status: STATUS.PENDING,
      settings: process.settings?.schema || null,
      typology: [],
    }
  }
  return {
    id: `temp-${Date.now()}`,
    collection_id: collection.id,
    collection,
    status: STATUS.PENDING,
    code: '',
    observation: '',
    product: {
      code: '',
      subcategory_id: subcategory.id,
      trademark_id: trademark.id,
      subcategory,
      trademark,
    },
    supplies: {},
    technical_sheet_details: details,
    photo_d: null,
    photo_t: null,
  }
}

/** Estados que se pueden elegir para la ficha (misma regla de la web). */
export const statusOptionsFor = (sheet) => {
  // La web deshabilita el selector de estado en fichas aprobadas, en revisión y canceladas
  if ([STATUS.CANCELLED, STATUS.APPROVED, STATUS.REVIEW].includes(sheet.status)) return []
  if (isNewSheet(sheet)) return STATUS_OPTIONS
  // Una ficha Pendiente pasa a En revisión o Cancelado; a Aprobado solo se llega desde En revisión (TechnicalSheetStatusService)
  if (sheet.status === STATUS.PENDING) return STATUS_OPTIONS.filter((option) => option.value !== STATUS.APPROVED)
  return STATUS_OPTIONS.filter((option) => option.value !== STATUS.PENDING)
}

/**
 * Cambia el estado general. Una ficha ya guardada no vuelve a Pendiente. Al salir de Pendiente, el código provisional
 * del producto pasa a "Código" de la ficha y la referencia queda por llenar (y al revés), como en la web.
 */
export const applyStatus = (sheet, value) => {
  if (!isNewSheet(sheet) && sheet.status !== STATUS.PENDING && value === STATUS.PENDING) return sheet
  const next = { ...sheet, product: { ...sheet.product }, status: value }
  if (value !== STATUS.PENDING) {
    if (!next.code && next.product.code) {
      next.code = next.product.code
      next.product.code = ''
    }
  } else if (next.code) {
    next.product.code = next.code
    next.code = ''
  }
  return next
}

// Estado de la ficha a partir de sus procesos
const sheetStatusFromDetails = (details) => {
  const statuses = Object.values(details)
    .map((detail) => detail?.status)
    .filter(Boolean)
  if (statuses.length && statuses.every((status) => status === STATUS.APPROVED)) return STATUS.APPROVED
  if (statuses.length && statuses.every((status) => status === STATUS.PENDING)) return STATUS.PENDING
  return STATUS.REVIEW
}

const emptyDetail = (process) => ({
  model_id: process.id,
  model_type: PROCESS_MODEL,
  status: '',
  settings: process.settings?.schema || null,
  typology: [],
})

// Subprocesos y operaciones de un proceso (o las operaciones de un subproceso): innerOf de utils/technicalSheetStatus.js
const innerOf = (id, processes) => {
  const list = Object.values(processes ?? {})
  const process = list.find((item) => Number(item.id) === Number(id))
  if (process) {
    return Object.values(process.subprocesses ?? {}).flatMap((subprocess) => [subprocess, ...Object.values(subprocess.operations ?? {})])
  }
  const subprocess = list.flatMap((item) => Object.values(item.subprocesses ?? {})).find((item) => Number(item.id) === Number(id))
  return Object.values(subprocess?.operations ?? {})
}

/** inheritStatus de la web: el estado pasa al modelo y a los detalles que ya existan de sus subprocesos/operaciones. */
const inheritStatus = (details, id, status, processes) =>
  innerOf(id, processes).reduce(
    (next, model) => (details[model.id] ? { ...next, [model.id]: { ...details[model.id], status } } : next),
    { ...details, [id]: { ...details[id], status } },
  )

/**
 * Cambia el estado de un proceso (heredándolo a sus subprocesos/operaciones). Los procesos anteriores
 * (before_processes) suben al mismo estado si estaban más atrás, y el estado general de la ficha se recalcula.
 */
export const applyProcessStatus = (sheet, process, value, processes) => {
  let details = { ...sheet.technical_sheet_details }
  const touch = (current, isMain) => {
    details[current.id] = details[current.id] ?? emptyDetail(current)
    const status = details[current.id].status
    if (isMain || !status || LEVEL[value] > LEVEL[status]) details = inheritStatus(details, current.id, value, processes)
    for (const previous of current.before_processes ?? []) {
      const found = processes.find((item) => item.id === previous.id)
      if (found) touch(found, false)
    }
  }
  touch(process, true)
  // Una ficha cancelada conserva su estado; si todos los procesos quedan Pendiente, la ficha también conserva el
  // suyo (la web solo cambia el estado general cuando el cálculo no da Pendiente)
  const computed = sheetStatusFromDetails(details)
  const status = sheet.status === STATUS.CANCELLED || computed === STATUS.PENDING ? sheet.status : computed
  return { ...sheet, technical_sheet_details: details, status }
}

/** Asigna la tipología de un proceso (`typology` null la quita). */
export const applyTypology = (sheet, process, typology) => {
  const detail = sheet.technical_sheet_details[process.id] ?? emptyDetail(process)
  return {
    ...sheet,
    technical_sheet_details: {
      ...sheet.technical_sheet_details,
      [process.id]: { ...detail, typology: typology ? [{ id: typology.value, name: typology.label }] : [] },
    },
  }
}

/** Mueve la ficha a otra categoría/subcategoría (el modal "Reasignar" de la web; la marca no cambia). */
export const applyLocation = (sheet, category, subcategory) => ({
  ...sheet,
  product: {
    ...sheet.product,
    subcategory_id: subcategory.id,
    subcategory: { id: subcategory.id, name: subcategory.name, category: [{ id: category.id, name: category.name }] },
  },
})

const extensionOf = (mime) => (String(mime).includes('png') ? 'png' : String(mime).includes('webp') ? 'webp' : 'jpg')

// El backend exige que la foto se llame `<referencia>-D` / `<referencia>-T`; el nombre se arma al guardar
const photoPayload = (photo, suffix, code) => {
  if (!photo) return undefined
  if (photo.local) {
    const type = photo.mimeType || 'image/jpeg'
    return {
      file: { uri: photo.uri, name: `${code || 'SIN-REFERENCIA'}-${suffix}.${extensionOf(type)}`, type },
      photo_type_id: 3,
      photo_subtype_id: 11,
    }
  }
  return { id: photo.id, name: photo.name, file_type_id: photo.file_type_id, file_subtype_id: photo.file_subtype_id }
}

/** Cuerpo que espera POST /management/collections/save (igual que handleSubmit de la web). */
export const buildPayload = (sheet) => ({
  id: isNewSheet(sheet) ? null : sheet.id,
  code: sheet.code,
  product: {
    id: sheet.product.id,
    code: sheet.product.code,
    subcategory_id: sheet.product.subcategory_id,
    trademark_id: sheet.product.trademark_id,
  },
  collection_id: sheet.collection_id,
  garment_type_id: sheet.garment_type_id,
  wash_tone_id: sheet.wash_tone_id,
  boot_type_id: sheet.boot_type_id,
  observation: sheet.observation,
  status: sheet.status,
  supplies: Object.values(sheet.supplies)
    .map((item) => item?.id)
    .filter(Boolean),
  technical_sheet_details: Object.values(sheet.technical_sheet_details).map((item) => ({
    model_type: item.model_type,
    model_id: item.model_id,
    // Vacía (no null, que se omite del envío) para que el backend quite la tipología; si no llega, conserva la guardada
    typology: item.typology?.[0]?.id ?? '',
    status: item.status,
    settings: item.settings || [],
  })),
  photo_d: photoPayload(sheet.photo_d, 'D', sheet.product.code),
  photo_t: photoPayload(sheet.photo_t, 'T', sheet.product.code),
})

/** Mensajes de error del backend para un campo (clave exacta o anidada: `product.code`, `photo_d.file`...). */
export const fieldErrors = (error, field) => {
  const errors = error?.errors
  if (!errors) return []
  return Object.entries(errors)
    .filter(([key]) => key === field || key.startsWith(`${field}.`))
    .flatMap(([, messages]) => (Array.isArray(messages) ? messages : [messages]))
    .map((message) => String(message).trim())
}

/** Errores de un proceso: el backend los numera por la posición en `technical_sheet_details`. */
export const processErrors = (sheet, error, processId) => {
  const index = Object.values(sheet.technical_sheet_details).findIndex((item) => item.model_id === processId)
  return index < 0 ? [] : fieldErrors(error, `technical_sheet_details.${index}`)
}

/** Todos los errores de la ficha en una lista legible: [{ label, message }]. */
export const allErrors = (error) => {
  const errors = error?.errors ?? {}
  return Object.entries(errors).flatMap(([key, messages]) =>
    (Array.isArray(messages) ? messages : [messages]).map((message) => ({
      label: error.attributes?.[key] ?? key,
      message: String(message).trim(),
    })),
  )
}

/** ¿Cambió alguno de estos campos respecto a la ficha de partida? (la celda "modificada" de la tabla web) */
export const changedFields = (sheet, original, fields) =>
  !!original && fields.some((field) => JSON.stringify(sheet?.[field] ?? null) !== JSON.stringify(original?.[field] ?? null))

/** Cuántas fichas hay en cada estado (para el resumen de la colección). */
export const countByStatus = (sheets) => {
  const counts = { [STATUS.PENDING]: 0, [STATUS.REVIEW]: 0, [STATUS.APPROVED]: 0, [STATUS.CANCELLED]: 0 }
  for (const sheet of sheets) {
    if (sheet.status in counts) counts[sheet.status] += 1
  }
  return counts
}

/** 'AAAA-MM-DD' → 'DD/MM/AAAA' (las fechas de vigencia vienen en settings). */
export const formatDate = (value) => (value ? String(value).slice(0, 10).split('-').reverse().join('/') : '—')

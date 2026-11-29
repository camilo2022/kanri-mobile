/**
 * Lógica pura de Gestión de Producción: lo que la web calcula en ManagementProduction.js (agrupación por marca,
 * categoría y subcategoría) y en ProductionOrderRow.js (curva por destino, procesos y estado). No toca la interfaz
 * ni la red.
 *
 * Forma de una orden (lo que devuelve GET /management/production/find/{id}):
 *   cut, status, production_place, supplier_id, priority, settings, color[], fabric, supplier,
 *   production_order_details[] { model_type, model_id, destination, status, settings.date, model,
 *   production_order_detail_quantities[] { size_id, quantity } }
 */
export const PRODUCT_MODEL = 'App\\Models\\Product'
export const PROCESS_MODEL = 'App\\Models\\Process'
export const SUPPLY_MODEL = 'App\\Models\\Supply'

// Mismo orden que la web al pintar la curva
export const DESTINATIONS = ['NACIONAL', 'MEDELLIN', 'STARA']

export const ORDER_STATUS = {
  PENDING: 'Pendiente',
  APPROVED: 'Aprobado',
  CANCELLED: 'Cancelado',
}

export const PLACE = {
  BLESS: 'BLESS',
  SATELITE: 'SATELITE',
}

const PLACE_LABEL = { BLESS: 'Bless', SATELITE: 'Satélite' }

export const placeLabel = (place) => PLACE_LABEL[place] ?? place ?? '—'

/** Tono de StatusPill para el estado de la orden. */
export const orderStatusTone = (status) => {
  if (status === ORDER_STATUS.APPROVED) return 'success'
  if (status === ORDER_STATUS.CANCELLED) return 'danger'
  return 'warning'
}

/** Tono de StatusPill para el estado de un proceso (Pendiente, En revision, Aprobado). */
export const processStatusTone = (status) => {
  if (status === 'Aprobado') return 'success'
  if (status === 'En revision') return 'info'
  return 'gray'
}

/** Etiqueta del estado de un proceso: el backend guarda "En revision" sin tilde y en pantalla va "En revisión". */
export const processStatusLabel = (status) => (status === 'En revision' ? 'En revisión' : status)

/** Fecha 'YYYY-MM-DD' a 'DD/MM/AAAA'. */
export const formatDay = (value) => (value ? String(value).slice(0, 10).split('-').reverse().join('/') : '—')

/** Etiqueta del color como en la web: "código - nombre". */
export const colorLabel = (color) => {
  if (!color) return null
  const code = color.settings?.code
  return [code, color.name].filter(Boolean).join(' - ') || null
}

/** Etiqueta de la tela como en la web: "nombre - descripción" del insumo. */
export const fabricLabel = (fabric) => {
  const supply = fabric?.model
  if (!supply) return null
  return [supply.name, supply.description].filter(Boolean).join(' - ') || null
}

/** Etiqueta del proveedor como en la web: "código - nombre". */
export const supplierLabel = (supplier) => {
  if (!supplier) return null
  return [supplier.settings?.code, supplier.name].filter(Boolean).join(' - ') || null
}

/** Los detalles de un tipo (Product, Process, Supply…) de la orden. */
const detailsOf = (order, modelType) =>
  (order.production_order_details ?? []).filter((detail) => detail.model_type === modelType)

/**
 * Curva de la orden por destino. Cada destino trae su referencia (producto), las cantidades por talla de la marca y
 * el total. Un destino sin detalle sale con total 0 para que la pantalla pueda mostrar "sin curva".
 */
export const curveOf = (order, sizes = []) => {
  const products = detailsOf(order, PRODUCT_MODEL)
  return DESTINATIONS.map((destination) => {
    const detail = products.find((item) => item.destination === destination)
    const quantities = detail?.production_order_detail_quantities ?? []
    const total = quantities.reduce((sum, item) => sum + Number(item.quantity ?? 0), 0)
    return {
      destination,
      reference: detail?.model ? { id: detail.model.id, code: detail.model.code ?? '—' } : null,
      total,
      sizes: sizes.map((size) => ({
        id: size.id,
        name: size.name,
        quantity: Number(quantities.find((item) => item.size_id === size.id)?.quantity ?? 0),
      })),
    }
  })
}

/** Procesos programados de la orden, ordenados por fecha (sin fecha van al final). */
export const processesOf = (order) =>
  detailsOf(order, PROCESS_MODEL)
    .map((detail) => ({
      id: detail.id,
      processId: detail.model_id,
      name: detail.model?.name ?? 'Proceso',
      date: detail.settings?.date ?? null,
      status: detail.status ?? 'Pendiente',
    }))
    .sort((a, b) => (a.date ?? '9999-12-31').localeCompare(b.date ?? '9999-12-31') || a.name.localeCompare(b.name))

/** Total de unidades de la orden (suma de sus curvas). */
export const orderUnits = (order) => curveOf(order).reduce((sum, row) => sum + row.total, 0)

/**
 * Agrupa las fichas técnicas por marca, categoría y subcategoría, igual que la web. Las fichas sin marca, categoría o
 * subcategoría no aparecen (la web hace lo mismo).
 */
export const buildBrandTree = (technicalSheets = []) => {
  const brands = new Map()
  for (const sheet of technicalSheets) {
    const trademark = sheet.product?.trademark
    const subcategory = sheet.product?.subcategory
    const category = subcategory?.category?.[0]
    if (!trademark || !category || !subcategory) continue

    if (!brands.has(trademark.id)) {
      brands.set(trademark.id, { id: trademark.id, name: trademark.name, sizes: trademark.sizes ?? [], categories: new Map() })
    }
    const brand = brands.get(trademark.id)
    if (!brand.categories.has(category.id)) {
      brand.categories.set(category.id, { id: category.id, name: category.name, subcategories: new Map() })
    }
    const cat = brand.categories.get(category.id)
    if (!cat.subcategories.has(subcategory.id)) {
      cat.subcategories.set(subcategory.id, { id: subcategory.id, name: subcategory.name, sheets: [] })
    }
    cat.subcategories.get(subcategory.id).sheets.push(sheet)
  }

  // Los Map se pasan a listas ordenadas por nombre para pintarlas
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'es')
  return [...brands.values()]
    .map((brand) => ({
      ...brand,
      categories: [...brand.categories.values()]
        .map((cat) => ({ ...cat, subcategories: [...cat.subcategories.values()].sort(byName) }))
        .sort(byName),
    }))
    .sort(byName)
}

/**
 * Resumen de la colección para la cabecera: cuántas órdenes hay por estado, por lugar de producción y por prioridad,
 * y cuántas unidades van a cada destino. Las órdenes canceladas no suman unidades.
 */
export const summarize = (technicalSheets = [], levels = []) => {
  const summary = {
    sheets: 0,
    sheetsWithoutOrders: 0,
    orders: 0,
    byStatus: { [ORDER_STATUS.PENDING]: 0, [ORDER_STATUS.APPROVED]: 0, [ORDER_STATUS.CANCELLED]: 0 },
    byPlace: { [PLACE.BLESS]: 0, [PLACE.SATELITE]: 0 },
    byPriority: Object.fromEntries(levels.map((level) => [level.value, 0])),
    units: { NACIONAL: 0, MEDELLIN: 0, STARA: 0, total: 0 },
  }

  for (const sheet of technicalSheets) {
    const orders = sheet.production_orders ?? []
    summary.sheets += 1
    if (orders.length === 0) summary.sheetsWithoutOrders += 1

    for (const order of orders) {
      summary.orders += 1
      if (order.status in summary.byStatus) summary.byStatus[order.status] += 1
      if (order.production_place in summary.byPlace) summary.byPlace[order.production_place] += 1
      if (order.priority in summary.byPriority) summary.byPriority[order.priority] += 1

      if (order.status !== ORDER_STATUS.CANCELLED) {
        for (const row of curveOf(order)) {
          summary.units[row.destination] += row.total
          summary.units.total += row.total
        }
      }
    }
  }

  return summary
}

/** Órdenes de una ficha que cumplen el filtro de estado ('all' muestra todas), ordenadas por lote. */
export const ordersFor = (sheet, status = 'all') => {
  const orders = [...(sheet.production_orders ?? [])].sort((a, b) => String(a.cut).localeCompare(String(b.cut)))
  return status === 'all' ? orders : orders.filter((order) => order.status === status)
}

/* ---------------------------------------------------------------------------------------------------------------
 * Acciones de gestión (etapa 2a): prioridad, estado, lugar de producción y guardado de una orden. La reasignación
 * de curvas tiene su propia lógica en reassignModel.js.
 * ------------------------------------------------------------------------------------------------------------- */

/** Nombres de los campos de la orden para los errores del backend (si el 422 no trae `attributes`). */
export const ORDER_ATTRIBUTES = {
  status: 'Estado',
  production_place: 'Lugar de producción',
  supplier_id: 'Proveedor satélite',
  priority: 'Prioridad',
  cut: 'Lote',
  color_id: 'Color',
  fabric_id: 'Tela',
  curve: 'Curva',
}

/** Nombre legible de una clave de error con índice (curve.NACIONAL, production_order_details.24.settings.date…). */
const nestedLabel = (key) => {
  if (key.startsWith('curve.')) return `Curva ${key.split('.')[1]}`
  if (key.endsWith('.settings.date')) return 'Fecha de programación'
  if (key.startsWith('production_order_details')) return 'Detalles de la orden'
  return key
}

/** Errores del 422 en una lista legible: [{ label, message }]. */
export const errorLines = (error) =>
  Object.entries(error?.errors ?? {}).flatMap(([key, messages]) =>
    (Array.isArray(messages) ? messages : [messages]).map((message) => ({
      label: error.attributes?.[key] ?? ORDER_ATTRIBUTES[key] ?? nestedLabel(key),
      message: String(message).trim(),
    })),
  )

/** Mensajes de un campo, incluidos sus subcampos (por ejemplo `priority.0`). */
export const fieldErrorsOf = (error, field) =>
  Object.entries(error?.errors ?? {})
    .filter(([key]) => key === field || key.startsWith(`${field}.`))
    .flatMap(([, messages]) => (Array.isArray(messages) ? messages : [messages]))
    .map((message) => String(message).trim())

/** Busca una orden dentro de las fichas de la colección. Devuelve { sheet, order } o null. */
export const findOrderIn = (collection, orderId) => {
  for (const sheet of collection?.technical_sheets ?? []) {
    const order = (sheet.production_orders ?? []).find((item) => String(item.id) === String(orderId))
    if (order) return { sheet, order }
  }
  return null
}

/**
 * Criterios marcados de la orden: uno por cada criterio del catálogo. Lo que no está guardado va en false (igual
 * que la web, que usa `?? false`).
 */
export const checksOf = (order, catalog = {}) => {
  const saved = order?.settings?.priority_checks ?? {}
  return Object.fromEntries(Object.keys(catalog).map((key) => [key, Boolean(saved[key])]))
}

/**
 * Nivel de prioridad según los criterios marcados (la regla de ModalDefinePriority.js de la web). Se prueban los
 * niveles de mayor a menor y gana el primero cuyas reglas se cumplen; si ninguno, nivel 1.
 */
export const priorityFor = (checks, rules = []) => {
  const active = Object.keys(checks).filter((key) => checks[key])
  const sorted = rules
    .map((item) => ({ level: Number(item.value), rule: item.rules ?? {} }))
    .sort((a, b) => b.level - a.level)

  for (const { level, rule } of sorted) {
    // required: todos los indicados marcados
    if (rule.required && !rule.required.every((key) => active.includes(key))) continue
    // one_of: al menos uno marcado
    if (rule.one_of && !rule.one_of.some((key) => active.includes(key))) continue
    if (rule.minimum_checks !== undefined && active.length < rule.minimum_checks) continue
    if (rule.maximum_checks !== undefined && active.length > rule.maximum_checks) continue
    // excluded_combinations: si una combinación prohibida está completa, el nivel no aplica
    if (rule.excluded_combinations?.some((combination) => combination.every((key) => active.includes(key)))) continue
    return level
  }
  return 1
}

/** Lo que se edita de la orden. `priority` 0 significa sin prioridad (la web también usa 0). */
export const draftOf = (order, catalog = {}) => ({
  status: order.status ?? null,
  production_place: order.production_place ?? null,
  supplier_id: order.supplier_id ?? null,
  priority: Number(order.priority) || 0,
  checks: checksOf(order, catalog),
})

/** Marca o desmarca un criterio y recalcula la prioridad. */
export const toggleCheck = (draft, key, rules) => {
  const checks = { ...draft.checks, [key]: !draft.checks[key] }
  return { ...draft, checks, priority: priorityFor(checks, rules) }
}

/** Cambia el lugar. Como en la web, si pasa a BLESS se quita el proveedor (el satélite solo aplica a SATELITE). */
export const changePlace = (draft, place) => ({
  ...draft,
  production_place: place,
  supplier_id: place === PLACE.BLESS ? null : draft.supplier_id,
})

/**
 * Detalles tal como los espera POST /management/production/save (igual que normalizedDetails y el armado de la web):
 * - Product (curva): id, destino y tallas con cantidad distinta de 0.
 * - Supply (tela): id, destino y modelo. Process y el resto: también su `settings` (la fecha de programación).
 * Los detalles que no se tocan se reenvían tal cual, para que el backend no los borre.
 */
export const orderDetailsOf = (order) =>
  (order.production_order_details ?? []).map((detail) => {
    const base = {
      id: detail.id ?? null,
      destination: detail.destination ?? null,
      model_id: detail.model_id,
      model_type: detail.model_type,
    }
    if (detail.model_type === PRODUCT_MODEL) {
      return {
        ...base,
        sizes: (detail.production_order_detail_quantities ?? [])
          .filter((size) => Number(size.quantity ?? 0) !== 0)
          .map((size) => ({ id: size.id ?? null, size_id: size.size_id, quantity: Number(size.quantity ?? 0) })),
      }
    }
    if (detail.model_type === SUPPLY_MODEL) return base
    return { ...base, settings: detail.settings ?? null }
  })

/**
 * Cuerpo del POST /management/production/save para una orden existente (no se crean órdenes desde aquí).
 * Sin `reassignment` la orden no recibe unidades (reasigned_curve false). Con `reassignment`
 * ({ reassigned_origins, production_order_details }) va la reasignación de curva, igual que la web.
 */
export const orderPayload = (order, draft, reassignment = null) => ({
  id: order.id,
  technical_sheet_id: order.technical_sheet_id,
  cut: order.cut,
  status: draft.status,
  production_place: draft.production_place,
  // El backend solo cambia el proveedor si llega uno; BLESS va con null, como la web
  supplier_id: draft.production_place === PLACE.SATELITE ? draft.supplier_id : null,
  priority: draft.priority,
  color_id: order.color?.[0]?.id ?? null,
  settings: { ...(order.settings ?? {}), priority_checks: draft.checks },
  reasigned_curve: reassignment !== null,
  ...(reassignment ? { reassigned_origins: reassignment.reassigned_origins } : {}),
  production_order_details: reassignment ? reassignment.production_order_details : orderDetailsOf(order),
})

/**
 * Validaciones de ProductionOrderSaveRequest que se pueden revisar antes de enviar (mismo mensaje del backend):
 * estado, lugar, proveedor si es satélite, prioridad, lote, tela y curva.
 */
export const localErrorsOf = (order, draft) => {
  const errors = {}
  const details = order.production_order_details ?? []
  const required = (field) => {
    errors[field] = ['Es obligatorio.']
  }
  if (!draft.status) required('status')
  if (!draft.production_place) required('production_place')
  if (draft.production_place === PLACE.SATELITE && !draft.supplier_id) required('supplier_id')
  if (!draft.priority) required('priority')
  if (!order.cut) required('cut')
  if (!details.some((detail) => detail.model_type === SUPPLY_MODEL)) required('fabric_id')
  if (!details.some((detail) => detail.model_type === PRODUCT_MODEL)) required('curve')
  return errors
}

/**
 * Aviso de fecha vencida de un proceso (`unworked_dates` de find): la fecha ya pasó y el lote no se trabajó
 * (status 'unworked', rojo: hay que reprogramar) o se trabajó en parte (status 'partial', naranja: solo aviso).
 * Devuelve null si no hay aviso. Igual que unworkedOf de ProductionOrderRow.js de la web.
 */
export const unworkedOf = (unworkedDates, orderId, process) =>
  (unworkedDates ?? []).find(
    (item) =>
      Number(item.production_order_id) === Number(orderId) &&
      Number(item.process_id) === Number(process.processId) &&
      item.date === process.date,
  ) ?? null

/** Texto del aviso de una fecha vencida (mismos textos de la web). */
export const unworkedMessage = (item, now = new Date()) => {
  if (item.status === 'partial') {
    return `Se trabajó en parte: se hizo ${(item.done ?? []).join(', ') || 'una parte'} y falta ${(item.missing ?? []).join(', ')}. Es solo un aviso: lo que falta se programa en el turno.`
  }
  const yesterday = new Date(now)
  yesterday.setDate(yesterday.getDate() - 1)
  const pad = (value) => String(value).padStart(2, '0')
  const yesterdayKey = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`
  const day = new Date(`${item.date}T00:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'long' })
  return `Esta referencia tenías que trabajarla ${item.date === yesterdayKey ? `ayer (${day})` : `el ${day}`}, no la trabajaste; por lo tanto debes reprogramarla.`
}

/**
 * Lotes listos para programar (`ready_references` de find): por proceso, la lista de códigos de referencia sin
 * repetir y el total de referencias distintas (la insignia del botón "Programar" de la web).
 */
export const readyGroups = (readyReferences) => {
  const groups = (readyReferences ?? []).map((group) => ({
    processId: group.process_id,
    process: group.process,
    items: [...new Set((group.references ?? []).map((reference) => reference.code).filter(Boolean))].map((code) => ({
      key: code,
      code,
      label: code,
    })),
  }))
  return { groups, total: groups.reduce((sum, group) => sum + group.items.length, 0) }
}

/**
 * Lotes por reprogramar (botón "Reprogramar" de la web): por cada proceso de `ready_references`, las fechas de
 * `unworked_dates` con status 'unworked' de ese proceso ("BO100 · era el 5 nov"). Al tocar uno se filtra por su código.
 */
export const reprogramGroups = (readyReferences, unworkedDates) => {
  const groups = (readyReferences ?? []).map((group) => ({
    processId: group.process_id,
    process: group.process,
    items: (unworkedDates ?? [])
      .filter((item) => item.status === 'unworked' && Number(item.process_id) === Number(group.process_id))
      .map((item) => ({
        key: `${item.production_order_id}-${item.process_id}`,
        code: item.code,
        label: `${item.reference} · era el ${new Date(`${item.date}T00:00:00`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' })}`,
      })),
  }))
  return { groups, total: groups.reduce((sum, group) => sum + group.items.length, 0) }
}

/**
 * true si la fecha del proceso ya no se puede cambiar: la orden tiene fecha guardada para ese proceso y el lote ya se
 * trabajó en él (`worked_processes` de find). Igual que dateLocked de ProductionOrderRow.js de la web.
 */
export const dateLockedOf = (order, processId, workedProcesses) =>
  !!(order?.production_order_details ?? []).find(
    (detail) => detail.model_type === 'App\\Models\\Process' && Number(detail.model_id) === Number(processId),
  )?.settings?.date &&
  (workedProcesses ?? []).some(
    (item) => Number(item.production_order_id) === Number(order?.id) && Number(item.process_id) === Number(processId),
  )

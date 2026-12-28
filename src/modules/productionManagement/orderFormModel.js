import {
  DESTINATIONS,
  ORDER_STATUS,
  PLACE,
  PROCESS_MODEL,
  PRODUCT_MODEL,
  SUPPLY_MODEL,
  checksOf,
  dateLockedOf,
  unworkedOf,
} from './productionModel'
import { REQUIRED_MESSAGE } from '../../utils/required'

/**
 * Lógica pura del editor completo de una orden de producción (lo que la web hace dentro de ProductionOrderRow.js y
 * en el guardado de ProductionManagement.js): curva editable por destino, constructor de curva, procesos habilitados
 * según el lugar de producción, estado de cada proceso, fecha de programación, siguiente lote y armado del cuerpo de
 * POST /management/production/save. No toca la interfaz ni la red.
 */

const byId = (processes, id) => processes.find((process) => process.id === id)

/** Detalle de la ficha técnica para un proceso (trae la tipología y el estado aprobado por Gerencia). */
export const sheetDetailOf = (sheet, processId) =>
  (sheet?.technical_sheet_details ?? []).find((detail) => detail.model_id === processId) ?? null

/** Todos los procesos que siguen a `start` (incluido), recorriendo after_processes (getProcessLine de la web). */
const lineFrom = (processes, start) => {
  const ids = new Set()
  const visit = (process) => {
    if (!process || ids.has(process.id)) return
    ids.add(process.id)
    ;(process.after_processes ?? []).forEach((next) => visit(byId(processes, next.id)))
  }
  visit(start)
  return ids
}

/**
 * Procesos que aplican al lugar de producción (isProcessEnabled de la web). Corte y los anteriores son comunes; con
 * SATELITE sigue la línea del proceso `production_place`; con BLESS, la otra rama que sale de Corte. Sin lugar,
 * ningún proceso se puede programar.
 */
export const enabledProcessIds = (processes = [], place) => {
  if (!place) return new Set()
  const satellite = processes.find((item) => item?.settings?.paragraph === 'production_place')
  const corteRelation = satellite?.before_processes?.[0]
  const corte = corteRelation ? byId(processes, corteRelation.id) : null
  if (!corte) return new Set()
  const common = [corte.id, ...(corte.before_processes ?? []).map((before) => before.id)]

  let line
  if (place === PLACE.SATELITE) {
    line = lineFrom(processes, satellite)
  } else if (place === PLACE.BLESS) {
    const preparationRelation = (corte.after_processes ?? []).find((after) => after.id !== satellite.id)
    const preparation = preparationRelation ? byId(processes, preparationRelation.id) : null
    if (!preparation) return new Set()
    line = lineFrom(processes, preparation)
  } else {
    return new Set()
  }
  common.forEach((id) => line.add(id))
  return line
}

/** Procesos exclusivos de la línea BLESS (getBlessExclusiveProcessIds de la web). */
const blessExclusiveIds = (processes) => {
  const production = processes.find((item) => item?.settings?.paragraph === 'production')
  const corteRelation = production?.before_processes?.[0]
  const corte = corteRelation ? byId(processes, corteRelation.id) : null
  if (!corte) return new Set()
  const blessStartRelation = (corte.after_processes ?? []).find((next) => next.id !== production.id)
  const blessStart = blessStartRelation ? byId(processes, blessStartRelation.id) : null
  if (!blessStart) return new Set()

  const satelliteIds = lineFrom(processes, production)
  const exclusive = new Set()
  const visit = (process) => {
    if (!process || satelliteIds.has(process.id) || exclusive.has(process.id)) return
    exclusive.add(process.id)
    ;(process.after_processes ?? []).forEach((next) => visit(byId(processes, next.id)))
  }
  visit(blessStart)
  return exclusive
}

/**
 * Estado que la web pinta en la columna de cada proceso (getProcessStatus): el estado del proceso en la ficha
 * técnica; para el proceso `production` de un lote en SATELITE, el estado combinado de los procesos exclusivos de
 * BLESS (Pendiente si alguno falta, En revision si alguno está en revisión, Aprobado si todos lo están).
 */
export const processStatusOf = (process, sheet, processes, place) => {
  if (process?.settings?.paragraph === 'production' && place === PLACE.SATELITE) {
    const ids = [...blessExclusiveIds(processes)]
    if (ids.length === 0) return 'Pendiente'
    const statuses = ids.map((id) => sheetDetailOf(sheet, id)?.status || 'Pendiente')
    if (statuses.some((status) => status === 'Pendiente')) return 'Pendiente'
    if (statuses.some((status) => status === 'En revision')) return 'En revision'
    if (statuses.every((status) => status === 'Aprobado')) return 'Aprobado'
    return 'Pendiente'
  }
  return sheetDetailOf(sheet, process?.id)?.status || 'Pendiente'
}

/** Fechas de programación por proceso del catálogo: { [processId]: { id, model_id, date } } (como la web). */
export const programationOf = (order, processes = []) =>
  Object.fromEntries(
    processes.map((process) => {
      const detail = (order?.production_order_details ?? []).find(
        (item) => item.model_type === PROCESS_MODEL && item.model_id === process.id,
      )
      return [process.id, { id: detail?.id ?? null, model_id: process.id, date: detail?.settings?.date ?? null }]
    }),
  )

/**
 * Filas de procesos para pintar: tipología (de la ficha), si aplica al lugar, si Gerencia aún no lo aprueba
 * (`locked`: la web muestra "PENDIENTE" y no deja poner fecha), la fecha, el estado y el aviso de fecha vencida.
 */
export const processRowsOf = ({ order, sheet, processes = [], place, programation, unworkedDates = [], workedProcesses = [] }) => {
  const enabled = enabledProcessIds(processes, place)
  const dates = programation ?? programationOf(order, processes)
  return processes.map((process) => {
    const detail = sheetDetailOf(sheet, process.id)
    const date = dates[process.id]?.date ?? null
    const warning = order?.id ? unworkedOf(unworkedDates, order.id, { processId: process.id, date }) : null
    return {
      process,
      typology: detail?.typology?.[0]?.name ?? null,
      enabled: enabled.has(process.id),
      locked: detail?.status === 'Pendiente',
      date,
      status: processStatusOf(process, sheet, processes, place),
      warning,
      // Ya trabajada en este proceso: la fecha no se puede cambiar (dateLocked de la web)
      dateLocked: order?.id ? dateLockedOf(order, process.id, workedProcesses) : false,
    }
  })
}

/** Curva editable: una fila por destino con su detalle, referencia y cantidades por talla (como la web). */
export const curveDraftOf = (order, sizes = []) =>
  DESTINATIONS.map((destination) => {
    const detail = (order?.production_order_details ?? []).find(
      (item) => item.model_type === PRODUCT_MODEL && item.destination === destination,
    )
    return {
      id: detail?.id ?? null,
      destination,
      reference_id: detail?.model?.id ?? detail?.model_id ?? null,
      reference_code: detail?.model?.code ?? null,
      quantities: sizes.map((size) => {
        const quantity = (detail?.production_order_detail_quantities ?? []).find((item) => item.size_id === size.id)
        return { id: quantity?.id ?? null, size_id: size.id, quantity: Number(quantity?.quantity ?? 0) }
      }),
    }
  })

export const rowTotal = (row) => (row?.quantities ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)

export const sizeTotal = (curve, sizeId) =>
  curve.reduce((sum, row) => sum + (Number(row.quantities.find((item) => item.size_id === sizeId)?.quantity) || 0), 0)

export const curveTotal = (curve) => curve.reduce((sum, row) => sum + rowTotal(row), 0)

/**
 * Referencias que puede tener cada destino (como la web): NACIONAL y MEDELLIN, el producto de la ficha; STARA, los
 * productos asociados a la ficha (`products`) o el producto STARA recién creado. Siempre con "-" para quitarla.
 */
export const referenceOptionsOf = (sheet, destination, staraProduct = null) => {
  const products =
    destination === 'STARA'
      ? sheet?.products?.length
        ? sheet.products
        : staraProduct
          ? [staraProduct]
          : []
      : sheet?.product
        ? [sheet.product]
        : []
  return [{ label: '-', value: null }, ...products.map((product) => ({ label: product.code, value: product.id }))]
}

/** STARA sin producto asociado: la web muestra "Agregar producto" en vez del selector. */
export const needsStaraProduct = (sheet, staraProduct) => !(sheet?.products?.length > 0) && !staraProduct

/**
 * Constructor de curva que aplica a la ficha (builder de la web): primero el de marca + categoría + subcategoría,
 * luego el de marca + categoría sin subcategorías y por último el de solo marca.
 */
export const builderFor = (builders = [], sheet) => {
  if (!builders?.length || !sheet) return null
  const trademarkId = String(sheet.product?.trademark_id ?? sheet.product?.trademark?.id)
  const categoryId = String(sheet.product?.subcategory?.category?.[0]?.id)
  const subcategoryId = String(sheet.product?.subcategory_id ?? sheet.product?.subcategory?.id)
  const ids = (list) => (list ?? []).map((item) => String(item.id))
  const exact = builders.find(
    (builder) =>
      ids(builder.trademarks).includes(trademarkId) &&
      ids(builder.categories).includes(categoryId) &&
      ids(builder.subcategories).includes(subcategoryId),
  )
  if (exact) return exact
  const byCategory = builders.find(
    (builder) =>
      ids(builder.trademarks).includes(trademarkId) &&
      ids(builder.categories).includes(categoryId) &&
      ids(builder.subcategories).length === 0,
  )
  if (byCategory) return byCategory
  return (
    builders.find(
      (builder) =>
        ids(builder.trademarks).includes(trademarkId) &&
        ids(builder.categories).length === 0 &&
        ids(builder.subcategories).length === 0,
    ) ?? null
  )
}

/** Reparte `total` unidades entre las tallas con los porcentajes del constructor (redondeo por talla, como la web). */
export const applyBuilder = (builder, row, total) => {
  const amount = Number(total)
  if (!builder || !Number.isFinite(amount) || amount < 0) return row
  const percentages = Object.fromEntries(
    (builder.percentages ?? []).map((item) => [item.size?.id ?? item.size_id, Number(item.percentage)]),
  )
  return {
    ...row,
    quantities: row.quantities.map((item) => ({
      ...item,
      quantity: Math.round((amount * Number(percentages[item.size_id] ?? 0)) / 100),
    })),
  }
}

/**
 * Letra del próximo lote de la ficha: la calcula el backend (`next_cut` de find: cuenta también los lotes eliminados, que
 * la pantalla no ve). null cuando la referencia ya usó la Z.
 */
export const nextCutOf = (sheet) => sheet?.next_cut ?? null

/** Colores de una tela: los `color_id` del insumo, etiquetados "código - nombre" como la web. */
export const colorOptionsOf = (fabric) =>
  (fabric?.color_id ?? []).map((color) => ({
    label: [color.settings?.code, color.name].filter(Boolean).join(' - '),
    value: color.id,
  }))

/** Formulario de la orden: la orden guardada o una nueva (Pendiente, siguiente lote, sin curva ni fechas). */
export const formOf = ({ order, sheet, checksCatalog = {}, processes = [], sizes = [] }) => ({
  cut: order ? order.cut : nextCutOf(sheet),
  status: order ? (order.status ?? null) : ORDER_STATUS.PENDING,
  production_place: order?.production_place ?? null,
  supplier_id: order?.supplier_id ?? null,
  priority: Number(order?.priority) || 0,
  checks: checksOf(order, checksCatalog),
  fabric_id: order?.fabric?.model_id ?? null,
  color_id: order?.color?.[0]?.id ?? null,
  curve: curveDraftOf(order, sizes),
  programation: programationOf(order, processes),
  curveTouched: false,
  programationTouched: false,
})

// Filas de curva elegidas en pantalla, con sus cantidades como número
const curveRowsOf = (form) => form.curve.filter((row) => row.reference_id !== null && row.reference_id !== undefined)

const rowSizes = (quantities) => quantities.map((size) => ({ id: size.id ?? null, size_id: size.size_id, quantity: Number(size.quantity ?? 0) }))

const processDetail = (item) => ({
  id: item.id ?? null,
  destination: null,
  model_id: item.model_id,
  model_type: PROCESS_MODEL,
  settings: { date: item.date || null },
})

/** Cuerpo de POST /management/production/save para crear un lote: todo lo de la pantalla. De settings solo la prioridad. */
const createPayloadOf = (sheet, form) => ({
  id: null,
  technical_sheet_id: sheet.id,
  cut: form.cut,
  status: form.status,
  production_place: form.production_place,
  supplier_id: form.production_place === PLACE.SATELITE ? form.supplier_id : null,
  priority: form.priority,
  color_id: form.color_id ?? null,
  settings: { priority_checks: form.checks },
  reasigned_curve: false,
  production_order_details: [
    ...(form.fabric_id ? [{ id: null, destination: null, model_id: form.fabric_id, model_type: SUPPLY_MODEL }] : []),
    ...curveRowsOf(form).map((row) => ({ id: null, destination: row.destination, model_id: row.reference_id, model_type: PRODUCT_MODEL, sizes: rowSizes(row.quantities) })),
    ...Object.values(form.programation)
      .filter((item) => item?.date)
      .map(processDetail),
  ],
})

/**
 * Cuerpo para editar un lote guardado (buildOrderPayload de la web): su id y solo lo que cambió. De la curva, por destino,
 * las tallas modificadas; de los procesos, las fechas cambiadas o quitadas. null si no cambió nada.
 */
const changesPayloadOf = (order, form, original) => {
  const payload = {}
  ;['status', 'priority', 'production_place', 'supplier_id', 'color_id'].forEach((field) => {
    if ((form[field] ?? null) !== (original[field] ?? null)) payload[field] = form[field] ?? null
  })
  if (JSON.stringify(form.checks) !== JSON.stringify(original.checks)) payload.settings = { priority_checks: form.checks }

  const details = []
  if (form.fabric_id && form.fabric_id !== original.fabric_id) {
    details.push({ id: order.fabric?.id ?? null, destination: null, model_id: form.fabric_id, model_type: SUPPLY_MODEL })
  }
  curveRowsOf(form).forEach((row) => {
    const before = original.curve.find((item) => item.destination === row.destination)
    const changed = row.quantities.filter((size) => Number(size.quantity ?? 0) !== Number(before?.quantities.find((item) => item.size_id === size.size_id)?.quantity ?? 0))
    if (row.id ? !changed.length && row.reference_id === before?.reference_id : !changed.length) return
    details.push({ id: row.id ?? null, destination: row.destination, model_id: row.reference_id, model_type: PRODUCT_MODEL, sizes: rowSizes(changed) })
  })
  Object.values(form.programation)
    .filter((item) => item && (item.date || null) !== (original.programation[item.model_id]?.date || null))
    .forEach((item) => details.push(processDetail(item)))
  if (details.length) payload.production_order_details = details

  return Object.keys(payload).length ? { id: order.id, ...payload } : null
}

/** Cuerpo del guardado: completo si el lote es nuevo; si ya existe, solo lo que cambió (null = sin cambios). */
export const savePayloadOf = (order, sheet, form, original) => (order ? changesPayloadOf(order, form, original) : createPayloadOf(sheet, form))

/**
 * Validaciones de ProductionOrderSaveRequest que se revisan antes de enviar, con los mismos mensajes del backend:
 * estado, lugar, proveedor si es satélite y, en un lote nuevo, prioridad, letra, color, tela y curva ("Es obligatorio ingresar
 * curva." en un destino con referencia y sin unidades). Al editar, lo que no se manda se conserva.
 */
export const formErrorsOf = (order, sheet, form) => {
  const errors = {}
  const required = (field) => {
    errors[field] = [REQUIRED_MESSAGE]
  }
  if (!form.status) required('status')
  if (!form.production_place) required('production_place')
  if (form.production_place === PLACE.SATELITE && !form.supplier_id) errors.supplier_id = ['Debes elegir el satélite.']
  if (order) return errors
  if (!form.priority) required('priority')
  if (!form.color_id) required('color_id')
  if (!form.cut) errors.cut = ['No se pueden crear más lotes: esta referencia ya usó el lote Z.']
  const details = createPayloadOf(sheet, form).production_order_details
  if (!details.some((detail) => detail.model_type === SUPPLY_MODEL)) required('fabric_id')
  const products = details.filter((detail) => detail.model_type === PRODUCT_MODEL)
  if (products.length === 0) required('curve')
  products.forEach((detail) => {
    const total = (detail.sizes ?? []).reduce((sum, size) => sum + Number(size.quantity ?? 0), 0)
    if (total === 0) errors[`curve.${detail.destination}`] = ['Es obligatorio ingresar curva.']
  })
  return errors
}

/** Hoy como 'AAAA-MM-DD' en la hora del teléfono (el `min` del input date de la web). */
export const todayKey = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

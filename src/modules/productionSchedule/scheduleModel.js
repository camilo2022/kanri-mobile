
/**
 * Lógica pura del Cronograma de Producción, copiada de kanri-frontend/src/views/pages/productionSchedule/Show.js
 * (filtrar las programaciones por fecha y proceso, agrupar por día y tipo de prenda, sumar unidades). No toca la
 * pantalla ni la red.
 *
 * Forma de una orden (GET /technical_sheets/production_orders/all):
 *   id, cut, production_place (BLESS | SATELITE), technical_sheet { product { code }, garment_type { id, name } },
 *   production_order_details[] { id, model_type, model_id, settings.date,
 *   production_order_detail_quantities[] { quantity } }
 * Un detalle de tipo Process con settings.date es una programación. Los de tipo Product son la curva de la orden.
 * Con `with_typologies` la respuesta es ligera (solo lo que se pinta) y sin lotes cancelados; el nombre del proceso sale del
 * catálogo. El rango y los procesos se filtran aquí, detalle por detalle.
 */
export const PRODUCT_MODEL = 'App\\Models\\Product'
export const PROCESS_MODEL = 'App\\Models\\Process'

export const PLACE = { BLESS: 'BLESS', SATELITE: 'SATELITE' }

const MONTHS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

/** 'AAAA-MM-DD' a 'DD MMM AAAA' en mayúsculas (el título de cada día de la web). */
export const formatScheduleDate = (value) => {
  const [year, month, day] = String(value).slice(0, 10).split('-')
  return `${day} ${MONTHS[Number(month) - 1] ?? ''} ${year}`
}

/** Unidades de la orden: suma todas las cantidades de sus curvas de producto (como calculateItemsUnits). */
export const unitsOf = (order) =>
  (order.production_order_details ?? [])
    .filter((detail) => detail.model_type === PRODUCT_MODEL)
    .reduce(
      (total, detail) =>
        total + (detail.production_order_detail_quantities ?? []).reduce((sum, item) => sum + Number(item.quantity ?? 0), 0),
      0,
    )

/** Referencia como en la web: código del producto de la ficha y lote, separados por guion. */
export const referenceOf = (order) => `${order.technical_sheet?.product?.code || ''}-${order.cut || ''}`

/** Etiqueta del lugar de producción. */
export const placeLabel = (place) => (place === PLACE.SATELITE ? 'Satélite' : place === PLACE.BLESS ? 'Bless' : place || '—')

/**
 * Filtros del cronograma a los parámetros de la API (sin claves vacías). Las fechas son obligatorias en el backend.
 * `with_typologies` hace que cada ficha traiga la tipología de cada proceso (chip y filtro por tipología de la web).
 */
export const scheduleParams = ({ startDate, endDate, processIds = [] }) => ({
  start_date: startDate,
  end_date: endDate,
  ...(processIds.length ? { processes_id: processIds } : {}),
  with_typologies: 1,
})

/** Si la fecha de inicio es posterior a la de fin, se intercambian (como handleFilter de la web). */
export const orderedRange = ({ startDate, endDate }) =>
  startDate && endDate && startDate > endDate ? { startDate: endDate, endDate: startDate } : { startDate, endDate }

/** Errores de los campos de fecha antes de pedir al servidor. Devuelve {} si el rango sirve. */
export const validateRange = ({ startDate, endDate }) => {
  const errors = {}
  if (!startDate) errors.start_date = ['Selecciona la fecha de inicio.']
  if (!endDate) errors.end_date = ['Selecciona la fecha de fin.']
  return errors
}

export const NO_TYPOLOGY = 'Sin tipología'

/**
 * Procesos del catálogo (GET /workflow/processes/all?with_typologies=1) con sus tipologías. Igual que la web, cada
 * tipología recibe una `position` global (ordenadas por settings.code, luego id) que fija su color en todo el cronograma.
 */
export const processCatalogOf = (rows = []) => {
  const typologies = [
    ...new Map(rows.flatMap((process) => process.typologies ?? []).map((typology) => [typology.id, typology])).values(),
  ]
    .sort(
      (a, b) =>
        String(a.settings?.code ?? '').localeCompare(String(b.settings?.code ?? ''), undefined, { numeric: true }) || a.id - b.id,
    )
    .map((typology, position) => ({ id: typology.id, name: typology.name, position }))
  return rows.map((process) => ({
    id: process.id,
    name: process.name,
    typologies: typologies.filter((typology) => (process.typologies ?? []).some((item) => item.id === typology.id)),
  }))
}

/** Clave de una opción del filtro de tipología: "procesoId_tipologiaId" (como el value de la web). */
export const typologyKey = (processId, typologyId) => `${processId}_${typologyId}`

/** Opciones del filtro de tipología según los procesos elegidos; con más de uno, la etiqueta lleva el proceso. */
export const typologyOptionsOf = (processes = [], processIds = []) => {
  const chosen = processes.filter((process) => processIds.map(Number).includes(Number(process.id)))
  return chosen.flatMap((process) =>
    process.typologies.map((typology) => ({
      value: typologyKey(process.id, typology.id),
      label: chosen.length > 1 ? `${process.name}: ${typology.name}` : typology.name,
    })),
  )
}

/**
 * Las órdenes de un proceso agrupadas por tipología (en el orden de las tipologías del proceso y al final "Sin
 * tipología"), con su total de unidades. Es "Agrupar por tipología" de la web.
 */
export const typologyGroupsOf = (processTypologies = [], items = []) =>
  [...processTypologies, null]
    .map((typology) => {
      const own = items.filter((item) => (item.typology?.id ?? null) === (typology?.id ?? null))
      return { typology, items: own, units: own.reduce((total, item) => total + item.units, 0) }
    })
    .filter((group) => group.items.length > 0)

const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'es')

/**
 * Programaciones por día, luego por tipo de prenda y luego por proceso, igual que la web. Cada tarjeta es una orden
 * programada en ese proceso; sus unidades son el total de la orden. En los totales del día y de la prenda cada lote cuenta una
 * sola vez, aunque ese día esté en varios procesos (como la web).
 *
 * @param {Array} orders - órdenes del backend
 * @param {{ processIds?: number[], startDate?: string, endDate?: string, typologyKeys?: string[], reference?: string }} filters -
 *   `reference`: texto que debe traer la referencia (código-lote), sin distinguir mayúsculas
 * @param {Array<{id: number, name: string}>} processes - en el orden en que se muestran los procesos
 */
export const buildSchedule = (orders = [], { processIds = [], startDate = '', endDate = '', typologyKeys = [], reference = '' } = {}, processes = []) => {
  const searched = reference.trim().toUpperCase()
  const ids = processIds.map(Number)
  const processOrder = processes.map((process) => Number(process.id))
  const days = new Map()

  for (const productionOrder of orders) {
    if (searched && !referenceOf(productionOrder).toUpperCase().includes(searched)) continue
    const units = unitsOf(productionOrder)
    for (const detail of productionOrder.production_order_details ?? []) {
      const date = detail.settings?.date ? String(detail.settings.date).slice(0, 10) : null
      const processId = Number(detail.model_id)

      // Solo los detalles de proceso con fecha son programaciones
      if (detail.model_type !== PROCESS_MODEL || !date) continue
      if (ids.length && !ids.includes(processId)) continue
      if (startDate && date < startDate) continue
      if (endDate && date > endDate) continue

      const sheet = productionOrder.technical_sheet
      // Tipología de la ficha en este proceso, con la posición (color) del catálogo
      const typologyId = (sheet?.technical_sheet_details_processes ?? []).find(
        (sheetDetail) => Number(sheetDetail.model_id) === processId,
      )?.typology?.[0]?.id
      const typology =
        processes.find((process) => Number(process.id) === processId)?.typologies?.find((item) => item.id === typologyId) ?? null
      if (typologyKeys.length && !(typology && typologyKeys.includes(typologyKey(processId, typology.id)))) continue

      const garmentId = sheet?.garment_type_id ?? sheet?.garment_type?.id ?? 'sin-prenda'
      const garmentName = sheet?.garment_type?.name ?? 'Sin tipo de prenda'

      if (!days.has(date)) days.set(date, { date, orderIds: new Set(), garments: new Map() })
      const day = days.get(date)
      day.orderIds.add(productionOrder.id)

      if (!day.garments.has(garmentId)) day.garments.set(garmentId, { id: garmentId, name: garmentName, processes: new Map() })
      const garment = day.garments.get(garmentId)

      if (!garment.processes.has(processId)) {
        garment.processes.set(processId, {
          processId,
          name: processes.find((process) => Number(process.id) === processId)?.name ?? 'Proceso',
          typologies: processes.find((process) => Number(process.id) === processId)?.typologies ?? [],
          items: [],
        })
      }

      garment.processes.get(processId).items.push({
        id: detail.id,
        processId,
        orderId: productionOrder.id,
        reference: referenceOf(productionOrder),
        place: productionOrder.production_place,
        units,
        typology,
      })
    }
  }

  const sumUnits = (items) => items.reduce((total, item) => total + item.units, 0)
  // Una tarjeta por lote: el que está en varios procesos cuenta una vez
  const uniqueLots = (items) => [...new Map(items.map((item) => [item.orderId, item])).values()]
  const byProcessOrder = (a, b) => {
    const ra = processOrder.indexOf(a.processId)
    const rb = processOrder.indexOf(b.processId)
    return (ra === -1 ? Infinity : ra) - (rb === -1 ? Infinity : rb) || byName(a, b)
  }

  return [...days.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => {
      const items = [...day.garments.values()].flatMap((garment) => [...garment.processes.values()].flatMap((p) => p.items))
      const garmentTypes = [...day.garments.values()].sort(byName).map((garment) => {
        const processGroups = [...garment.processes.values()]
          .map((group) => ({
            ...group,
            units: sumUnits(group.items),
            items: [...group.items].sort((a, b) => a.reference.localeCompare(b.reference, 'es')),
          }))
          .sort(byProcessOrder)
        return { id: garment.id, name: garment.name, units: sumUnits(uniqueLots(processGroups.flatMap((p) => p.items))), processes: processGroups }
      })

      // Fila "TOTAL" de la web: unidades de cada proceso en el día (todas las prendas), en el orden de los procesos
      const processTotals = [
        ...items.reduce((map, item) => map.set(item.processId, (map.get(item.processId) ?? 0) + item.units), new Map()),
      ]
        .map(([processId, units]) => ({
          processId,
          units,
          name:
            garmentTypes.flatMap((g) => g.processes).find((group) => group.processId === processId)?.name ?? 'Proceso',
        }))
        .sort(byProcessOrder)

      const lots = uniqueLots(items)
      return {
        date: day.date,
        processTotals,
        orders: day.orderIds.size,
        units: sumUnits(lots),
        satellite: sumUnits(lots.filter((item) => item.place === PLACE.SATELITE)),
        bless: sumUnits(lots.filter((item) => item.place === PLACE.BLESS)),
        garmentTypes,
      }
    })
}

/**
 * Cálculos de un registro de trabajo en el celular (kanri-frontend/src/utils/productivityMetrics.js): GET
 * /productivity/details/all/{id} trae los registros en crudo y de aquí salen las unidades, los destinos por talla, las
 * paradas recortadas al trabajo, los minutos y la eficiencia. Si cambia allá, cámbialo aquí.
 */
export const toDate = (value) => {
  if (!value) return null
  const text = String(value)
  return new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(text) ? text : text.replace(' ', 'T'))
}

const pad = (value) => String(value).padStart(2, '0')

const stamp = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`

const round = (value) => Math.round(value * 100) / 100

export const ruleCapacities = (rule) => {
  const settings = rule?.settings ?? {}
  const list = settings.capacities ?? (settings.time ? [settings] : [])
  return list
    .map((capacity) => ({
      people: Number(capacity.people ?? 0),
      time: Number(capacity.time ?? 0),
      time_unit: capacity.time_unit === 'seg' ? 'seg' : 'min',
    }))
    .sort((a, b) => a.people - b.people)
}

const capacityMinutes = (capacity) => {
  const time = Number(capacity?.base_time ?? capacity?.time ?? 0)
  return capacity?.time_unit === 'seg' ? time / 60 : time
}

export const ruleMinutes = (rule) => {
  const first = ruleCapacities(rule)[0]
  return first?.time ? capacityMinutes(first) : null
}

const multiplierMode = (detail, process) => {
  const own = detail.model?.settings?.time_multiplier
  if (['buttons', 'manual', 'none'].includes(own)) return own
  if (!String(detail.model_type).endsWith('Operation')) return null
  const loaded = detail.model?.subprocess?.[0]
  if (loaded) return loaded.settings?.time_multiplier ?? null
  const subprocess = Object.values(process?.subprocesses ?? {}).find((item) =>
    Object.values(item.operations ?? {}).some((operation) => operation.id === detail.model_id),
  )
  return subprocess?.settings?.time_multiplier ?? null
}

export const factorOf = (detail, process) => {
  if (Number(detail.settings?.multiplier) > 0) return Number(detail.settings.multiplier)
  if (multiplierMode(detail, process) === 'buttons') {
    return Math.max(1, Number(detail.production_order?.technical_sheet?.number_of_buttons) || 1)
  }
  return 1
}

export const lotUnits = (productionOrder) =>
  (productionOrder?.production_order_details_product ?? []).reduce(
    (total, detail) =>
      total +
      (detail.production_order_detail_quantities ?? []).reduce(
        (sum, quantity) => sum + Number(quantity.quantity || 0),
        0,
      ),
    0,
  )

export const ingressUnits = (detail) =>
  (detail.movement_details ?? [])
    .filter((movementDetail) => !['Rechazado', 'Cancelado'].includes(movementDetail.status))
    .reduce(
      (total, movementDetail) =>
        total +
        (movementDetail.movement_detail_quantities ?? [])
          .filter((quantity) => quantity.size_id !== null)
          .reduce((sum, quantity) => sum + Number(quantity.quantity || 0), 0),
      0,
    )

export const producedUnits = (detail) =>
  Object.values(detail.settings?.produced ?? {}).reduce(
    (total, units) => total + Number(units || 0),
    0,
  )

export const byLots = (detail) => !!detail.settings?.capacity

export const unitsOf = (detail) => {
  if ((detail.movement_details ?? []).length) {
    return (detail.movement_details ?? []).reduce(
      (total, movementDetail) =>
        total +
        (movementDetail.movement_detail_quantities ?? []).reduce(
          (sum, quantity) => sum + Number(quantity.quantity || 0),
          0,
        ),
      0,
    )
  }
  return detail.settings?.produced ? producedUnits(detail) : null
}

export const destinationsOf = (detail) =>
  (detail.movement_details ?? []).map((movementDetail) => ({
    production_order_detail_id: movementDetail.movement?.production_order_detail_id,
    destination: movementDetail.movement?.production_order_detail?.destination,
    reference: movementDetail.movement?.production_order_detail?.model?.code,
    status: movementDetail.status,
    sizes: (movementDetail.movement_detail_quantities ?? []).map((quantity) => ({
      size_id: quantity.size_id,
      name: quantity.size?.name,
      quantity: Number(quantity.quantity || 0),
    })),
  }))

export const stopsOf = (detail, now = new Date()) => {
  const start = toDate(detail.start)
  if (!start) return []
  const end = detail.end ? toDate(detail.end) : now
  return (detail.stops ?? [])
    .map((stop) => {
      const settings = stop.settings ?? {}
      const from = toDate(settings.start)
      if (!from) return null
      const open = !settings.end
      const to = open ? end : toDate(settings.end)
      const clippedFrom = from > start ? from : start
      const clippedTo = to < end ? to : end
      if (clippedTo <= clippedFrom) return null
      return {
        id: stop.id,
        stop_id: stop.model_id,
        name: settings.name ?? 'PARADA',
        type: settings.type ?? 'unprogrammed',
        start: stamp(clippedFrom),
        end: open && !detail.end ? null : stamp(clippedTo),
        minutes: round((clippedTo - clippedFrom) / 60000),
        from: clippedFrom.getTime(),
        to: clippedTo.getTime(),
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.from - b.from)
}

const deadMinutes = (stops) => {
  let dead = 0
  let cursor = null
  stops.forEach((stop) => {
    const from = cursor && stop.from < cursor ? cursor : stop.from
    if (stop.to > from) {
      dead += (stop.to - from) / 60000
      cursor = stop.to
    }
  })
  return dead
}

export const detailMetrics = (detail, { process = null, now = new Date() } = {}) => {
  const start = toDate(detail.start)
  const stops = stopsOf(detail, now)
  if (!start) {
    return {
      people: 0,
      stops,
      duration_minutes: null,
      stop_minutes: null,
      worked_minutes: null,
      standard_minutes: null,
      efficiency: null,
      units: unitsOf(detail),
    }
  }
  const end = detail.end ? toDate(detail.end) : now
  const people = Math.max(1, (detail.employees ?? []).length)
  const duration = Math.max(0, (end - start) / 60000)
  const dead = deadMinutes(stops)
  const worked = (duration - dead) * people
  const factor = factorOf(detail, process)
  const units = unitsOf(detail)
  const capacity =
    detail.settings?.capacity ??
    ruleCapacities(detail.rule).find((item) => item.people === people) ??
    ruleCapacities(detail.rule)[0]
  const standard = byLots(detail)
    ? capacityMinutes(capacity) * factor * people
    : capacityMinutes(capacity) * factor * (units ?? 0)
  return {
    people,
    stops,
    units,
    duration_minutes: round(duration),
    stop_minutes: round(dead),
    worked_minutes: round(worked),
    standard_minutes: round(standard),
    efficiency: worked > 0 && capacity ? round((standard / worked) * 100) : null,
  }
}

const pivotSettings = (employee) => {
  const settings = employee.pivot?.settings
  if (!settings) return {}
  if (typeof settings === 'string') {
    try {
      return JSON.parse(settings) ?? {}
    } catch {
      return {}
    }
  }
  return settings
}

export const employeesOf = (detail) =>
  (detail.employees ?? []).map((employee) => ({
    ...employee,
    borrowed_from: pivotSettings(employee).borrowed_from ?? null,
    replaces: pivotSettings(employee).replaces ?? null,
  }))

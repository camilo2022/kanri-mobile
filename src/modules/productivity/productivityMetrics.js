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

const DESTINATIONS = ['NACIONAL', 'MEDELLIN', 'STARA']

export const destinationsOf = (detail) => {
  const linked = (detail.movement_details ?? []).map((movementDetail) => ({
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
  if (!linked.length) return []
  const lot = (detail.production_order?.production_order_details_product ?? []).map(
    (destination) => ({
      production_order_detail_id: destination.id,
      destination: destination.destination,
      reference: destination.model?.code,
      status: null,
      sizes: [],
    }),
  )
  const complete = DESTINATIONS.map((name) => {
    const fromLot = lot.find((destination) => destination.destination === name)
    return (
      linked.find(
        (item) =>
          item.production_order_detail_id === fromLot?.production_order_detail_id ||
          item.destination === name,
      ) ??
      fromLot ?? { production_order_detail_id: null, destination: name, reference: null, sizes: [] }
    )
  })
  return [...complete, ...linked.filter((item) => !complete.includes(item))]
}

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

// Descanso del turno (settings.break): cuenta como parada programada de todo registro que lo cruce
export const shiftBreakOf = (shift) => {
  const rest = shift?.settings?.break
  if (!rest?.start || !rest?.end || !shift?.date) return null
  const day = String(shift.date).slice(0, 10)
  const from = toDate(`${day} ${rest.start}`)
  const to = toDate(`${day} ${rest.end}`)
  return from && to && to > from ? { from: from.getTime(), to: to.getTime() } : null
}

const restStop = (rest, start, end) => {
  if (!rest) return null
  const from = Math.max(rest.from, start.getTime())
  const to = Math.min(rest.to, end.getTime())
  if (to <= from) return null
  return {
    id: null,
    stop_id: null,
    name: 'DESCANSO DEL TURNO',
    type: 'programmed',
    start: stamp(new Date(from)),
    end: stamp(new Date(to)),
    minutes: round((to - from) / 60000),
    from,
    to,
  }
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

export const detailMetrics = (detail, { process = null, now = new Date(), shift = null } = {}) => {
  const start = toDate(detail.start)
  let stops = stopsOf(detail, now)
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
  const rest = restStop(shiftBreakOf(shift ?? detail.productivity), start, end)
  if (rest) stops = [...stops, rest].sort((a, b) => a.from - b.from)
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

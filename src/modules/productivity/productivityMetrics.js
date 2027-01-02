/**
 * Cálculos de un registro de trabajo en el celular (kanri-frontend/src/utils/productivityMetrics.js): GET
 * /productivity/details/all/{id} trae los registros en crudo y de aquí salen las unidades, los destinos por talla, las
 * paradas recortadas al trabajo, los minutos y la eficiencia. Lo producido viene en `produced` y la regla congelada en
 * `settings.standard`. Una parada puede ser de parte de las personas (`people`). Si cambia allá, cámbialo aquí.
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

const standardCapacities = (detail) =>
  (detail.settings?.standard?.capacities ?? [])
    .map((capacity) => ({
      people: Number(capacity.people ?? 0),
      time: Number(capacity.time ?? 0),
      time_unit: capacity.time_unit === 'seg' ? 'seg' : 'min',
    }))
    .sort((a, b) => a.people - b.people)

export const standardCapacity = (detail, people) => {
  const capacities = standardCapacities(detail)
  return capacities.find((item) => item.people === people) ?? capacities[0]
}

const capacityMinutes = (capacity) => {
  const time = Number(capacity?.time ?? 0)
  return capacity?.time_unit === 'seg' ? time / 60 : time
}

export const unitMinutes = (detail) => {
  const first = standardCapacities(detail)[0]
  return first?.time ? capacityMinutes(first) : null
}

export const factorOf = (detail) => Number(detail.settings?.standard?.factor?.value) || 1

// Parte del lote que se trabajó en una vuelta que no es la primera (settings.standard.part): prorratea el tiempo por lote
export const partRatio = (detail) => {
  const part = detail.settings?.standard?.part
  return Number(part?.of) > 0 ? Number(part.units) / Number(part.of) : 1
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
  Object.values(detail.produced ?? {}).reduce((total, units) => total + Number(units || 0), 0)

export const byLots = (detail) => detail.settings?.standard?.measurement === 'lot'

export const unitsOf = (detail) => {
  if ((detail.movement_details ?? []).length) {
    return (detail.movement_details ?? [])
      .filter((movementDetail) => !['Rechazado', 'Cancelado'].includes(movementDetail.status))
      .reduce(
        (total, movementDetail) =>
          total +
          (movementDetail.movement_detail_quantities ?? []).reduce(
            (sum, quantity) => sum + Number(quantity.quantity || 0),
            0,
          ),
        0,
      )
  }
  return detail.produced ? producedUnits(detail) : null
}

// ¿El registro solo cerró el lote (finalizó sin unidades)? No hizo prendas: no cuenta en la eficiencia
export const closesLot = (detail) =>
  Boolean(detail.end) &&
  detail.settings?.lot_complete !== undefined &&
  Array.isArray(detail.movement_details) &&
  detail.movement_details.length === 0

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
        name: stop.stop?.name ?? 'PARADA',
        type: stop.stop?.stop_type?.[0]?.settings?.has_defined_time_range ? 'programmed' : 'unprogrammed',
        people: Number(settings.people) || null,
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

export const deadPersonMinutes = (stops, people, from = -Infinity, to = Infinity) => {
  const ranges = stops
    .map((stop) => ({
      from: Math.max(stop.from, from),
      to: Math.min(stop.to, to),
      people: stop.people,
    }))
    .filter((range) => range.to > range.from)
  const points = [...new Set(ranges.flatMap((range) => [range.from, range.to]))].sort(
    (a, b) => a - b,
  )
  return points.slice(0, -1).reduce((dead, point, index) => {
    const active = ranges.filter((range) => range.from <= point && range.to >= points[index + 1])
    if (!active.length) return dead
    const stopped = active.some((range) => !range.people)
      ? people
      : Math.min(
          people,
          active.reduce((total, range) => total + range.people, 0),
        )
    return dead + ((points[index + 1] - point) / 60000) * stopped
  }, 0)
}

export const detailMetrics = (detail, { now = new Date(), shift = null } = {}) => {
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
  const worked = duration * people - deadPersonMinutes(stops, people)
  const factor = factorOf(detail)
  const units = unitsOf(detail)
  const capacity = standardCapacity(detail, people)
  const standard = !capacity
    ? null
    : byLots(detail)
      ? capacityMinutes(capacity) * factor * people * partRatio(detail)
      : capacityMinutes(capacity) * factor * (units ?? 0)
  return {
    people,
    stops,
    units,
    duration_minutes: round(duration),
    stop_minutes: round(dead),
    worked_minutes: round(worked),
    standard_minutes: standard === null ? null : round(standard),
    efficiency:
      worked > 0 && standard !== null && !closesLot(detail)
        ? round((standard / worked) * 100)
        : null,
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

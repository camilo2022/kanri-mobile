/**
 * Tablero de un turno, armado en el celular con el turno y sus registros de trabajo en crudo
 * (GET /productivity/find/{id}). Es el mismo cálculo de kanri-frontend/src/utils/shiftDashboard.js (y shiftStatus.js,
 * EfficiencyFace.js): si cambia allá, cámbialo aquí. Devuelve tres vistas: hora a hora (cada registro en las franjas de hora que tocó),
 * por referencia y por tipo de prenda, con sus totales.
 *
 * - Producido: el total del registro (los +1, lo digitado al finalizar, lo que registró ETIQUETADO o, en un puesto por
 *   lote, el lote completo cuando terminó) repartido entre las franjas que tocó en proporción a los minutos trabajados
 *   en cada una (sin paradas), no por la hora de cada +1: 50 unidades de 10:30 a 11:15 son 33,3 y 16,7. `shown` es
 *   ese reparto en prendas enteras que suman el total (33 y 17). Si no trabajó ni un minuto, todo va a la franja en
 *   que empezó.
 * - Producido de una referencia: el del paso que menos lleva; los puestos de un proceso de «cualquier puesto» (módulos)
 *   suman entre sí. En un proceso por lote en secuencia (cadena) solo cuenta lo entregado (ingresos creados y lo digitado), como el
 *   listado de turnos: lo que no ha llegado al final de la cadena no suma, aunque se haya trabajado.
 * - Cumplimiento = producido ÷ unidades del lote. En la fila de cada franja, producido de la franja ÷ unidades
 *   programadas del registro (settings.scheduled.units); sin programación, ÷ el lote.
 * - Eficiencia = minutos estándar ganados ÷ minutos trabajados (personas × minutos, sin paradas) × 100. En un registro
 *   por unidades con regla es lo producido ÷ la meta entera de cada hora (así la calcula el Siver): en cada segmento
 *   `earned` son las unidades y `worked` la meta, y todo total suma esas dos.
 * - Meta de la hora = meta por hora del turno × la parte de la hora dentro del turno, sin el descanso; su cumplimiento es
 *   lo producido en la hora ÷ esa meta. Es otra medida: la eficiencia va contra la regla, no contra la meta.
 * - Turno sin meta por hora y registros por unidades (módulos): la meta sale de la regla, por registro y por hora =
 *   minutos-persona trabajados en la hora ÷ minutos de la regla por prenda (toda parada y el descanso la bajan, como en
 *   el Siver), redondeada a prendas enteras en cada registro y hora; los totales suman esas metas enteras, como el Siver
 *   (Módulo 1 del 2026-08-31: 677, no 681). La de la hora es la suma de sus registros. Su cumplimiento es el mismo número de la eficiencia; por eso
 *   el tablero muestra la meta en prendas y el porcentaje solo en la eficiencia.
 * - Una parada puede ser de parte de las personas (settings.people; sin él, de todo el registro): descuenta solo sus
 *   minutos-persona. «Tiempo trabajado» es entonces el equivalente por persona.
 */

import {
  byLots as isByLots,
  closesLot,
  deadPersonMinutes,
  factorOf,
  ingressUnits,
  lotUnits,
  partRatio,
  producedUnits,
  shiftBreakOf,
  standardCapacity,
  toDate,
  unitMinutes,
} from '../productivity/productivityMetrics'
import { programsChain } from '../productivity/processWorkstations'

export { toDate }

const HOUR = 60 * 60 * 1000
const SPLIT_TONES = 6

const overlap = (from, to, start, end) =>
  Math.max(0, Math.min(to, end) - Math.max(from, start)) / 60000

export const referenceLabel = (productionOrder) =>
  [productionOrder?.technical_sheet?.product?.code, productionOrder?.cut]
    .filter(Boolean)
    .join('-') || `OP ${productionOrder?.id ?? ''}`

export const shiftHours = (shift) => {
  const start = toDate(`${shift.date} ${shift.start_time}`)
  const end = toDate(`${shift.date} ${shift.end_time}`)
  const first = new Date(start)
  first.setMinutes(0, 0, 0)
  const hours = []
  for (let from = first.getTime(); from < end.getTime(); from += HOUR) {
    hours.push({ from, to: from + HOUR })
  }
  return hours
}

export const ratio = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null)

const record = (detail, process, hours, now, shiftEnd, rest) => {
  const productionOrder = detail.production_order
  const people = Math.max(1, (detail.employees ?? []).length)
  const start = toDate(detail.start).getTime()
  const inProgress = !detail.end
  const end = detail.end ? toDate(detail.end).getTime() : Math.min(now.getTime(), shiftEnd)
  const stops = (detail.stops ?? [])
    .map((stop) => ({
      from: toDate(stop.settings?.start)?.getTime(),
      to: Math.min((toDate(stop.settings?.end) ?? now).getTime(), now.getTime()),
      name: stop.stop?.name ?? 'PARADA',
      programmed: !!stop.stop?.stop_type?.[0]?.settings?.has_defined_time_range,
      people: Number(stop.settings?.people) || null,
      open: !stop.settings?.end || toDate(stop.settings.end) > now,
    }))
    .filter((stop) => stop.from)
  // El descanso del turno es una parada programada de todo registro que lo cruce, sin repetir lo que ya cubren sus paradas
  if (rest) {
    let gaps = [{ from: rest.from, to: rest.to }]
    stops.forEach((stop) => {
      gaps = gaps.flatMap((gap) =>
        stop.to <= gap.from || stop.from >= gap.to
          ? [gap]
          : [
              ...(stop.from > gap.from ? [{ from: gap.from, to: stop.from }] : []),
              ...(stop.to < gap.to ? [{ from: stop.to, to: gap.to }] : []),
            ],
      )
    })
    gaps.forEach((gap) =>
      stops.push({
        from: gap.from,
        to: gap.to,
        name: 'DESCANSO DEL TURNO',
        programmed: true,
        open: false,
      }),
    )
  }
  const clockIn = (from, to) =>
    Math.max(
      0,
      overlap(start, end, from, to) -
        deadPersonMinutes(stops, people, Math.max(from, start), Math.min(to, end)) / people,
    )

  const byLots = isByLots(detail)
  const lot = detail.settings?.standard?.part?.units ?? lotUnits(productionOrder)
  const sequence = programsChain(process)
  const produced = sequence
    ? ingressUnits(detail) + producedUnits(detail)
    : byLots
      ? inProgress
        ? 0
        : ingressUnits(detail) || lot
      : producedUnits(detail) || ingressUnits(detail)
  const unitStandard = (unitMinutes(detail) ?? 0) * factorOf(detail)
  const capacity = standardCapacity(detail, people)
  const standard = byLots
    ? inProgress
      ? 0
      : (capacity?.time_unit === 'seg' ? capacity.time / 60 : Number(capacity?.time || 0)) *
        Number(capacity?.people || people) *
        partRatio(detail)
    : unitStandard * produced

  const clockTotal = clockIn(start, end)

  const segments = hours
    .map((hour, index) => {
      const clock = clockIn(hour.from, hour.to)
      const hourStops = stops
        .map((stop) => ({
          ...stop,
          minutes: overlap(Math.max(stop.from, start), Math.min(stop.to, end), hour.from, hour.to),
        }))
        .filter((stop) => stop.minutes > 0)
      const opens = start >= hour.from && start < hour.to
      const share = clockTotal > 0 ? clock / clockTotal : opens ? 1 : 0
      if (clock <= 0 && !hourStops.length && !share) return null
      const units = produced * share
      const from = Math.max(start, hour.from)
      const to = Math.min(end, hour.to)
      const goal = !byLots && unitStandard > 0 ? Math.round((clock * people) / unitStandard) : null
      return {
        hour: index,
        from,
        to,
        goal,
        clock,
        worked: closesLot(detail) ? 0 : goal === null ? clock * people : goal,
        units,
        earned: goal !== null ? units : standard * share,
        stops: hourStops,
        stopMinutes: hourStops.reduce((total, stop) => total + stop.minutes, 0),
      }
    })
    .filter(Boolean)

  segments.reduce((sum, segment) => {
    segment.shown = Math.round(sum + segment.units) - Math.round(sum)
    return sum + segment.units
  }, 0)

  return {
    id: detail.id,
    workstationKey: `${detail.model_type}:${detail.model_id}`,
    workstation: detail.model?.name ?? 'Puesto',
    productionOrderId: productionOrder?.id,
    reference: referenceLabel(productionOrder),
    garment: productionOrder?.technical_sheet?.garment_type?.name ?? 'SIN TIPO DE PRENDA',
    people,
    employees: (detail.employees ?? []).map((employee) => employee.id),
    lot,
    programmed: Number(detail.settings?.scheduled?.units) || null,
    start,
    end,
    inProgress,
    byLots,
    sequence,
    produced,
    clock: clockTotal,
    worked: segments.reduce((total, segment) => total + segment.worked, 0),
    earned: segments.reduce((total, segment) => total + segment.earned, 0),
    segments,
    stops,
  }
}

const unique = (list) => [...new Set(list)]

// Producido de un grupo de registros de la misma referencia: el del paso que menos lleva
const referenceProduced = (records, anyWorkstation) => {
  if (records[0]?.sequence) return records.reduce((total, item) => total + item.produced, 0)
  const steps = {}
  records.forEach((item) => {
    const step = anyWorkstation ? 'process' : item.workstationKey
    steps[step] = (steps[step] ?? 0) + item.produced
  })
  const values = Object.values(steps)
  return values.length ? Math.min(...values) : 0
}

const summarize = (records, anyWorkstation) => {
  const byReference = {}
  records.forEach((item) => {
    byReference[item.productionOrderId] ??= []
    byReference[item.productionOrderId].push(item)
  })
  const references = Object.values(byReference)
  const produced = references.reduce(
    (total, items) => total + referenceProduced(items, anyWorkstation),
    0,
  )
  const lot = references.reduce((total, items) => total + items[0].lot, 0)
  const earned = records.reduce((total, item) => total + item.earned, 0)
  const worked = records.reduce((total, item) => total + item.worked, 0)
  return {
    references: references.length,
    people: unique(records.flatMap((item) => item.employees)).length,
    lot,
    produced,
    compliance: ratio(produced, lot),
    minutes: records.reduce((total, item) => total + item.clock, 0),
    efficiency: ratio(earned, worked),
    inProgress: records.some((item) => item.inProgress),
  }
}

// Meta por la regla de un grupo de registros (un puesto o el turno): suma de las metas de sus horas contra lo producido
const goalTotal = (records) => {
  const segments = records.flatMap((item) => item.segments)
  const ruled = segments.filter((segment) => segment.goal)
  const goal = ruled.reduce((total, segment) => total + segment.goal, 0)
  const goalUnits = ruled.reduce((total, segment) => total + segment.units, 0)
  return {
    people: unique(records.flatMap((item) => item.employees)).length,
    stopMinutes: segments.reduce((total, segment) => total + segment.stopMinutes, 0),
    units: segments.reduce((total, segment) => total + segment.units, 0),
    goal: goal > 0 ? goal : null,
    goalUnits,
    goalCompliance: goal > 0 ? ratio(goalUnits, goal) : null,
    efficiency: ratio(
      records.reduce((total, item) => total + item.earned, 0),
      records.reduce((total, item) => total + item.worked, 0),
    ),
  }
}

export const programmedGoal = (shift, now = new Date()) => {
  const details = shift.productivity_details ?? []
  const rows = details.filter((detail) => Number(detail.settings?.scheduled?.units) > 0)
  if (!rows.length) return null
  const units = (row) => Number(row.settings.scheduled.units)
  const shareAt = (row) => {
    const start = toDate(row.settings.scheduled.start).getTime()
    const end = toDate(row.settings.scheduled.end ?? row.settings.scheduled.start).getTime()
    if (end <= start) return now.getTime() >= start ? 1 : 0
    return Math.min(Math.max((now.getTime() - start) / (end - start), 0), 1)
  }
  return {
    programmed: true,
    total: rows.reduce((sum, row) => sum + units(row), 0),
    expected: Math.round(rows.reduce((sum, row) => sum + units(row) * shareAt(row), 0)),
    produced: details.reduce(
      (sum, detail) =>
        sum +
        Object.values(detail.produced ?? {}).reduce((total, value) => total + Number(value), 0),
      0,
    ),
    finished: now.getTime() >= toDate(`${shift.date} ${shift.end_time}`).getTime(),
  }
}

export const buildDashboard = (shift, process, now = new Date()) => {
  const hours = shiftHours(shift)
  const shiftStart = toDate(`${shift.date} ${shift.start_time}`).getTime()
  const shiftEnd = toDate(`${shift.date} ${shift.end_time}`).getTime()
  const anyWorkstation = !!process?.settings?.any_workstation
  const rest = shiftBreakOf(shift)
  const restMs = rest
    ? Math.max(0, Math.min(rest.to, shiftEnd) - Math.max(rest.from, shiftStart))
    : 0
  const records = (shift.productivity_details ?? [])
    .filter((detail) => detail.settings?.scanned_at)
    .map((detail) => record(detail, process, hours, now, shiftEnd, rest))
  const splitTone = Object.fromEntries(
    records
      .filter((item) => item.segments.length > 1)
      .sort((a, b) => a.start - b.start)
      .map((item, index) => [item.id, index % SPLIT_TONES]),
  )

  const goalHour = Number(shift.settings?.goal_hour) || 0

  // Hora a hora: cada registro en las franjas que tocó, con su parte de lo producido y sus paradas
  const hourly = hours.map((hour, index) => {
    const restFrom = rest ? Math.max(rest.from, hour.from, shiftStart) : 0
    const restTo = rest ? Math.min(rest.to, hour.to, shiftEnd) : 0
    const hourRest = restTo > restFrom ? { from: restFrom, to: restTo } : null
    const goalMs =
      Math.max(0, Math.min(hour.to, shiftEnd) - Math.max(hour.from, shiftStart)) -
      (hourRest ? hourRest.to - hourRest.from : 0)
    const hourGoal = goalHour ? Math.round((goalHour * goalMs) / HOUR) : null
    const rows = records
      .flatMap((item) =>
        item.segments
          .filter((segment) => segment.hour === index)
          .map((segment) => ({
            ...segment,
            record: item,
            part: item.segments.indexOf(segment) + 1,
            parts: item.segments.length,
            tone: splitTone[item.id] ?? null,
            compliance: ratio(segment.units, item.programmed ?? item.lot),
            goalCompliance: segment.goal ? ratio(segment.units, segment.goal) : null,
            efficiency:
              item.byLots && item.inProgress ? null : ratio(segment.earned, segment.worked),
          })),
      )
      .sort((a, b) => a.from - b.from)
    const earned = rows.reduce((total, row) => total + row.earned, 0)
    const worked = rows.reduce((total, row) => total + row.worked, 0)
    const units = rows.reduce((total, row) => total + row.units, 0)
    const ruled = hourGoal ? [] : rows.filter((row) => row.goal)
    const ruleGoal = ruled.reduce((total, row) => total + row.goal, 0)
    return {
      ...hour,
      rows,
      rest: hourRest,
      goal: hourGoal ?? (ruleGoal > 0 ? ruleGoal : null),
      goalUnits: hourGoal ? units : ruled.reduce((total, row) => total + row.units, 0),
      goalCompliance: hourGoal
        ? ratio(units, hourGoal)
        : ruleGoal > 0
          ? ratio(
              ruled.reduce((total, row) => total + row.units, 0),
              ruleGoal,
            )
          : null,
      units,
      people: unique(rows.flatMap((row) => row.record.employees)).length,
      stopMinutes: rows.reduce((total, row) => total + row.stopMinutes, 0),
      efficiency: ratio(earned, worked),
    }
  })

  // Por referencia
  const groups = {}
  records.forEach((item) => {
    groups[item.productionOrderId] ??= []
    groups[item.productionOrderId].push(item)
  })
  const references = Object.values(groups)
    .map((items) => ({
      reference: items[0].reference,
      garment: items[0].garment,
      workstations: unique(items.map((item) => item.workstation)),
      start: Math.min(...items.map((item) => item.start)),
      end: items.some((item) => item.inProgress)
        ? null
        : Math.max(...items.map((item) => item.end)),
      ...summarize(items, anyWorkstation),
    }))
    .sort((a, b) => a.start - b.start)

  // Por tipo de prenda
  const garments = {}
  records.forEach((item) => {
    garments[item.garment] ??= []
    garments[item.garment].push(item)
  })
  const byGarment = Object.entries(garments)
    .map(([garment, items]) => ({ garment, ...summarize(items, anyWorkstation) }))
    .sort((a, b) => b.produced - a.produced)

  const total = summarize(records, anyWorkstation)

  // Por puesto: la meta total de cada uno y la del turno
  const stations = {}
  records.forEach((item) => {
    stations[item.workstationKey] ??= []
    stations[item.workstationKey].push(item)
  })
  const workstations = Object.values(stations)
    .map((items) => ({ workstation: items[0].workstation, ...goalTotal(items) }))
    .sort((a, b) => a.workstation.localeCompare(b.workstation, 'es', { numeric: true }))
  const goal = goalHour
    ? {
        hour: goalHour,
        total: Math.round((goalHour * (shiftEnd - shiftStart - restMs)) / HOUR),
        expected: Math.round(
          (goalHour *
            (Math.min(Math.max(now.getTime() - shiftStart, 0), shiftEnd - shiftStart) -
              (rest
                ? Math.max(
                    0,
                    Math.min(Math.min(now.getTime(), shiftEnd), rest.to) -
                      Math.max(shiftStart, rest.from),
                  )
                : 0))) /
            HOUR,
        ),
        produced: total.produced,
        finished: now.getTime() >= shiftEnd,
      }
    : null

  return {
    hourly,
    rowGoals: !goalHour && hourly.some((hour) => hour.goal),
    workstations,
    goalTotal: goalTotal(records),
    references,
    garments: byGarment,
    total,
    goal,
    empty: records.length === 0,
  }
}

/**
 * Pestañas del tablero: «General» con todos los registros iniciados y una por cada subproceso del proceso con los
 * registros del subproceso y de sus operaciones. `count` = cuántas referencias distintas tiene cada una.
 */
export const subprocessTabs = (shift, process) => {
  const details = (shift.productivity_details ?? []).filter((detail) => detail.settings?.scanned_at)
  const references = (list) => unique(list.map((detail) => detail.production_order_id)).length
  const isType = (detail, type) => String(detail.model_type).endsWith(type)
  const subprocesses = Object.values(process?.subprocesses ?? {})
  return [
    { key: 'general', name: 'GENERAL', details, count: references(details) },
    ...subprocesses.map((subprocess) => {
      const operations = Object.values(subprocess.operations ?? {}).map((operation) => operation.id)
      const own = details.filter(
        (detail) =>
          (isType(detail, 'Subprocess') && detail.model_id === subprocess.id) ||
          (isType(detail, 'Operation') && operations.includes(detail.model_id)),
      )
      return {
        key: `subprocess-${subprocess.id}`,
        name: subprocess.name,
        details: own,
        count: references(own),
      }
    }),
  ]
}

/**
 * Estado de un turno según su fecha y horario frente a la hora actual del celular (utils/shiftStatus.js de la web;
 * ni /productivity/all ni find traen `status`; también lo usa modules/productivity/shiftModel.js).
 */
export const PENDING = "Por iniciar";
export const IN_PROGRESS = "En curso";
export const FINISHED = "Terminado";

const at = (date, time) =>
  new Date(`${String(date).slice(0, 10)}T${String(time).slice(0, 8)}`);

export const shiftStatus = (shift, now = new Date()) => {
  if (!shift?.date || !shift?.start_time || !shift?.end_time) return null;
  if (now < at(shift.date, shift.start_time)) return PENDING;
  if (now < at(shift.date, shift.end_time)) return IN_PROGRESS;
  return FINISHED;
};

/** Nivel de la eficiencia (EfficiencyFace.js de la web): zero (sin datos), low (<70), medium (70-89), high (90-100), super (>100). */
export const efficiencyLevel = (efficiency) => {
  const value = Number(efficiency) || 0;
  if (value <= 0) return "zero";
  if (value > 100) return "super";
  if (value >= 90) return "high";
  if (value >= 70) return "medium";
  return "low";
};

export const efficiencyMessages = {
  super: "¡Wow! ¡Súper eficientes!",
  high: "¡Excelente trabajo!",
  medium: "¡Bien! Se puede un poco más",
  low: "Hay que mejorar el ritmo",
  zero: "Aún no hay eficiencia",
};

// Caritas de la web → ícono Feather y tinte del tema
export const EFFICIENCY_LOOK = {
  super: { icon: "award", tint: "blue" },
  high: { icon: "smile", tint: "green" },
  medium: { icon: "meh", tint: "amber" },
  low: { icon: "frown", tint: "red" },
  zero: { icon: "minus-circle", tint: "purple" },
};

/** Fecha local de hoy como 'AAAA-MM-DD' (lo que espera `date` en /productivity/all). */
export const today = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** Marca de tiempo (ms) → "7:05 AM". */
export const clockOf = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const hours = date.getHours();
  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
};

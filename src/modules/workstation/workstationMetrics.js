// Capacidad de la regla, tiempo por persona y meta de la referencia en curso de un puesto (cálculos de
// kanri-frontend/src/views/pages/productivity/productivityDetails/Create.js). Lógica pura, sin React.
// Si cambian allá, cámbialos aquí.

import { deadPersonMinutes } from '../productivity/productivityMetrics'

const toDate = (value) => (value ? new Date(String(value).replace(' ', 'T')) : null)

export const personas = (count) => `${count} ${Number(count) === 1 ? 'persona' : 'personas'}`

// Capacidad de la regla para `people` personas: por lotes, la que tenga ese número exacto; por unidades, la de una
// persona repartida entre las que son (time = tiempo base ÷ personas)
export const capacityFor = (rule, people, byUnits) => {
  if (!rule || people < 1) return null
  const capacities = rule.capacities ?? []
  if (!byUnits) return capacities.find((capacity) => Number(capacity.people) === people) ?? null
  const base = capacities[0]
  return base ? { people, time: base.time / people, time_unit: base.time_unit, base_time: base.time } : null
}

// Minutos de un tiempo con su unidad ('seg' | 'min')
export const unitMinutes = (time, timeUnit) => (timeUnit === 'seg' ? Number(time) / 60 : Number(time))

// Horas y minutos (redondeados hacia arriba) de una duración en minutos
export const durationParts = (minutes) => {
  const value = Math.ceil(Number(minutes) || 0)
  return { hours: Math.floor(value / 60), minutes: value % 60 }
}

/**
 * Aviso cuando la regla no tiene tiempo para las personas que van a trabajar (por lotes), o ni siquiera tiene tiempo
 * por persona (por unidades): { title, detail?, capacities?, nearest? }. null si no hay problema o no hay regla.
 */
export const capacityNotice = (scanned, people) => {
  const rule = scanned?.rule
  if (!rule || !people) return null
  const byUnits = scanned.measurement === 'units'
  if (capacityFor(rule, people, byUnits)) return null
  if (byUnits) return { title: 'No hay un tiempo por persona configurado para este trabajo.' }
  const capacities = [...(rule.capacities ?? [])]
    .filter((capacity) => Number(capacity.people) > 0)
    .sort((a, b) => Math.abs(a.people - people) - Math.abs(b.people - people) || Number(a.people) - Number(b.people))
  const nearest = capacities[0]
  return {
    title: `No hay un tiempo de trabajo configurado para ${personas(people)}.`,
    detail: nearest
      ? `La más cercana es para ${personas(nearest.people)}: ${
          Number(nearest.people) < people ? `retira ${personas(people - nearest.people)}` : `agrega ${personas(nearest.people - people)}`
        } del grupo de trabajo.`
      : 'La regla no tiene tiempos configurados; pide que la completen.',
    capacities: [...capacities].sort((a, b) => a.people - b.people),
    nearest,
  }
}

/**
 * Lo que muestra la tarjeta de la regla: regla con las personas y el tiempo que aplican, tiempo por persona (con el
 * multiplicador, por ejemplo botones), meta de unidades y tiempo total estimado. Por unidades y sin meta (`perUnit`),
 * `groupPace` es cada cuánto sale una prenda con las `groupPeople` que trabajan a la vez (null si es una). `work` es el trabajo en curso;
 * `scanned`, la ficha escaneada; `people`, cuántas personas van a trabajar.
 */
export const ruleInfo = (work, scanned, people) => {
  const current = work ?? scanned
  const rule = current?.rule
  const scannedCapacity = !work && rule ? capacityFor(rule, people, scanned?.measurement === 'units') : null
  const shown = work
    ? rule
    : rule && {
        ...rule,
        people: scannedCapacity?.people ?? null,
        time: scannedCapacity?.time ?? null,
        time_unit: scannedCapacity?.time_unit ?? null,
        base_time: scannedCapacity?.base_time ?? null,
      }
  const byUnits = (shown?.base_time !== null && shown?.base_time !== undefined) || scanned?.measurement === 'units'
  const multiplier = current?.multiplier ?? null
  const factor = Number(multiplier?.factor) || 1
  const ruleTime = shown?.base_time ?? rule?.capacities?.[0]?.time ?? null
  const perPerson = byUnits
    ? {
        time: ruleTime === null || ruleTime === undefined ? null : Number(ruleTime) * factor,
        rule_time: ruleTime,
        time_unit: shown?.time_unit ?? rule?.capacities?.[0]?.time_unit,
      }
    : null
  // Con el +1, la meta de la programación (no es un tope); en ETIQUETADO, lo que le falta a la curva del lote
  const quota = work
    ? (work.scheduled?.units ??
      (work.counts_at_finish
        ? (work.destinations ?? []).reduce((total, destination) => total + destination.sizes.reduce((sum, size) => sum + Number(size.quantity || 0), 0), 0)
        : undefined))
    : (scanned?.scheduled?.settings?.scheduled?.units ?? (scanned?.counts_at_finish ? scanned?.pending_units : undefined))
  const hasQuota = quota !== null && quota !== undefined
  const quotaMinutes =
    byUnits && hasQuota && perPerson?.time && shown?.people ? (unitMinutes(perPerson.time, perPerson.time_unit) * quota) / shown.people : null
  const perUnit = byUnits && quotaMinutes === null
  const groupPeople = work ? Number(work.hour?.people) || (work.employees ?? []).length : people
  const groupPace = perUnit && perPerson?.time && groupPeople > 1 ? Math.round((perPerson.time / groupPeople) * 10) / 10 : null
  return { rule, shown, byUnits, multiplier, factor, perPerson, quota: hasQuota ? quota : null, quotaMinutes, perUnit, groupPeople, groupPace }
}

// Segundos que el trabajo estuvo detenido (paradas con su fin, o hasta ahora si siguen abiertas)
export const stopSecondsOf = (work, now) =>
  (work?.stops ?? []).reduce((total, stop) => {
    const from = toDate(stop.start)
    const to = stop.end ? Math.min(toDate(stop.end), now) : now
    return from ? total + Math.max(0, (to - from) / 1000) : total
  }, 0)

export const HOUR_MESSAGES = {
  done: '¡Meta cumplida!',
  super: '¡Wow! Van por encima de la meta',
  high: '¡Ya casi! Están muy cerca',
  medium: '¡Van cerca, sigan así!',
  low: '¡Vamos, aún se puede!',
  zero: 'Arrancó el trabajo: ¡a sumar!',
}

// Nivel de la carita según el avance: zero (sin datos), low (<70), medium (70-89), high (90-100), super (>100)
export const levelOf = (value) => {
  const number = Number(value) || 0
  if (number <= 0) return 'zero'
  if (number > 100) return 'super'
  if (number >= 90) return 'high'
  if (number >= 70) return 'medium'
  return 'low'
}

/**
 * Meta de la referencia en curso: lo que ya debería llevar desde su inicio oficial hasta ahora (o hasta el fin del
 * turno): tiempo trabajado × personas ÷ minutos por unidad, sin el tiempo de las paradas (una parada puede ser de parte
 * de las personas, `people`). Crece con el reloj y es un entero: con decimal mayor que 0,5 sube y con 0,5 o menos baja.
 * `percent` es lo hecho sobre esa meta, con hasta dos decimales (null mientras la meta sea 0); `progress`, lo mismo
 * hasta 100 para la barra. Devuelve null si el trabajo no trae `hour` (solo los procesos con +1).
 */
export const hourStatus = (work, stops, now) => {
  const hour = work?.hour
  if (!hour) return null
  const start = toDate(work.start).getTime()
  const shiftEnd = toDate(work.shift_end)?.getTime() ?? Infinity
  const standard = Number(hour.standard_minutes) || 0
  const people = Number(hour.people) || 1
  const ranges = (stops ?? [])
    .filter((stop) => stop.start)
    .map((stop) => ({
      from: toDate(stop.start).getTime(),
      to: stop.end ? toDate(stop.end).getTime() : now.getTime(),
      people: Number(stop.people) || null,
    }))
  const until = Math.max(start, Math.min(now.getTime(), shiftEnd))
  const minutes = Math.max(0, (until - start) / 60000 - deadPersonMinutes(ranges, people, start, until) / people)
  const goal = standard > 0 ? Math.max(0, Math.ceil((minutes * people) / standard - 0.5)) : 0
  const units = (hour.units_at ?? []).length
  const percent = goal > 0 ? Math.round((units / goal) * 10000) / 100 : null
  const level = levelOf(percent)
  return {
    from: new Date(start),
    goal,
    units,
    percent,
    progress: Math.min(percent ?? 0, 100),
    missing: Math.max(goal - units, 0),
    level,
    message: HOUR_MESSAGES[(percent ?? 0) >= 100 ? 'done' : level],
  }
}

/*
 * Programación de un turno (procesos por unidades): cálculos puros de
 * kanri-frontend/src/views/pages/productivity/productivityDetails/Schedule.js. Si cambian allá, cámbialos aquí.
 *
 * - Cada fila es un puesto + una referencia (orden de producción) + hora de inicio + empleados (+ multiplicador si el
 *   puesto pide «cantidad que se digita»).
 * - Las filas de un mismo paso y referencia se reparten las unidades que le faltan al lote (`share`), salvo en los
 *   puestos por tandas (`estimate.typed`), donde quien programa digita las unidades de cada fila.
 * - Programación por lote (`options.by_lot`, primer proceso sin cadena): quien programa digita la hora de fin y el
 *   tiempo es la diferencia; las unidades son las del lote.
 * - Tiempo estimado = tiempo por unidad (× multiplicador) × unidades ÷ personas; el fin es inicio + tiempo.
 * - Al cambiar una fila, las horas de inicio que no se han editado a mano se acomodan solas (`alignStarts`) para que la
 *   misma referencia no se cruce en otro paso con otro grupo (`crossedLot`).
 * - Las filas que la estación ya escaneó (`locked`) no se editan: muestran lo que trae el servidor.
 */

export const toDate = (value) => (value ? new Date(String(value).replace(' ', 'T')) : null)

// Date → "7:05 AM"
export const formatClock = (date) =>
  date ? `${date.getHours() % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${date.getHours() >= 12 ? 'PM' : 'AM'}` : ''

// Date → "07:05" (valor del campo de hora)
export const clock = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

// Minutos → "45 min" / "2 h" / "1 h 15 min" (redondeado hacia arriba, como la web)
export const formatHours = (minutes) => {
  if (minutes === null || minutes === undefined) return ''
  const total = Math.ceil(Number(minutes) || 0)
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (!hours) return `${rest} min`
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}

export const referenceLabel = (productionOrder) =>
  [productionOrder?.technical_sheet?.product?.code, productionOrder?.cut].filter(Boolean).join('-') || ''

export const workstationKey = (type, id) => `${type}:${id}`

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// "2026-11-05" → "5 de noviembre" (a mano, sin depender del idioma del motor JS)
export const formatDay = (date) => {
  const [, month, day] = String(date).slice(0, 10).split('-').map(Number)
  return month ? `${day} de ${MONTHS[month - 1]}` : ''
}

// 10 unidades en 3 filas → [4, 3, 3]
const share = (units, parts) => Array.from({ length: parts }, (_, index) => Math.floor(units / parts) + (index < units % parts ? 1 : 0))

export const errorMessage = (error, fallback) =>
  Object.values(error?.errors ?? {})?.[0]?.[0] || error?.message || error?.error?.message || fallback

// Huella de una fila para saber si cambió respecto a lo guardado
export const signature = (item) =>
  JSON.stringify([item.workstation, item.production_order_id, item.start, [...item.employees].sort((a, b) => a - b), item.multiplier ?? '', item.units ?? '', item.end ?? ''])

/** Fila guardada (GET /productivity/details/all/{id}, ya aplanada) → fila editable. */
export const fromRow = (row) => {
  const item = {
    key: `row-${row.id}`,
    seq: row.id,
    id: row.id,
    workstation: workstationKey(row.model_type, row.model_id),
    production_order_id: row.production_order_id,
    start: String(row.scheduled?.start ?? row.start).slice(11, 16),
    employees: (row.employees ?? []).map((employee) => employee.id),
    multiplier: row.multiplier ?? '',
    units: row.scheduled?.units ?? '',
    end: String(row.scheduled?.end ?? '').slice(11, 16),
    removed: false,
    errors: {},
    row,
    locked: !!row.scanned_at,
  }
  // `saved`: copia por campo de lo guardado, para editar mandando solo lo que cambió
  const saved = {
    workstation: item.workstation,
    production_order_id: item.production_order_id,
    start: item.start,
    employees: [...item.employees].sort((a, b) => a - b),
    multiplier: item.multiplier,
    units: item.units,
    end: item.end,
  }
  return { ...item, defaultStart: item.start, original: signature(item), saved }
}

/** Estimado de una referencia en un puesto (options.estimates). */
export const estimateOf = (options, productionOrderId, workstation) => {
  const [type, id] = (workstation ?? '').split(':')
  return (options?.estimates ?? []).find(
    (other) => other.production_order_id === productionOrderId && other.model_type === type && String(other.model_id) === id,
  )
}

export const workstationOf = (options, key) => (options?.workstations ?? []).find((item) => workstationKey(item.model_type, item.model_id) === key)

/** ¿El puesto se programa por tandas (las unidades de cada fila las digita quien programa)? */
export const typedOf = (options, workstation) =>
  (options?.estimates ?? []).some((estimate) => estimate.typed && workstationKey(estimate.model_type, estimate.model_id) === workstation)

/** Lo que calcula el celular para una fila ya iniciada: lo que trae el servidor. */
const lockedCalc = (item, now) => {
  const start = toDate(item.row.start)
  const scheduledEnd = toDate(item.row.scheduled?.end)
  const end = item.row.end ? toDate(item.row.end) : scheduledEnd && scheduledEnd > now ? scheduledEnd : now
  return { units: item.row.scheduled?.units ?? null, people: item.employees.length, minutes: item.row.scheduled?.minutes ?? null, start, end }
}

/**
 * Unidades, personas, minutos, inicio, fin y error de cada fila activa, por `key`. `active` son las filas no quitadas,
 * ordenadas por `seq`.
 */
export const computeRows = (active, options, shift, now = new Date()) =>
  Object.fromEntries(
    active.map((item) => {
      if (item.locked) return [item.key, lockedCalc(item, now)]
      const estimate = estimateOf(options, item.production_order_id, item.workstation)
      const start = item.start ? toDate(`${shift.date} ${item.start}:00`) : null
      // Por lote: la hora de fin la digita quien programa
      if (options?.by_lot) {
        const end = item.end ? toDate(`${shift.date} ${item.end}:00`) : null
        return [
          item.key,
          {
            units: item.production_order_id ? (estimate?.units ?? null) : null,
            people: item.employees.length,
            minutes: start && end && end > start ? (end - start) / 60000 : null,
            start,
            end,
          },
        ]
      }
      const sameOrder = active.filter(
        (other) =>
          other.production_order_id === item.production_order_id &&
          estimateOf(options, other.production_order_id, other.workstation)?.step === estimate?.step,
      )
      const lot = sameOrder.filter((other) => !other.row?.end && !typedOf(options, other.workstation))
      const typed = typedOf(options, item.workstation)
      const units = !item.production_order_id
        ? null
        : typed
          ? item.units === '' || item.units === null || item.units === undefined
            ? null
            : Number(item.units)
          : share(estimate?.units ?? 0, lot.length)[lot.findIndex((other) => other.key === item.key)]
      const people = item.employees.length
      const manual = estimate?.multiplier?.mode === 'manual'
      const factor = manual ? Number(item.multiplier) || 0 : 1
      const unitMinutes = (estimate?.time_unit === 'seg' ? Number(estimate.unit_time) / 60 : Number(estimate?.unit_time)) * factor
      const minutes = estimate?.unit_time && people && units !== null && units !== undefined && factor ? (unitMinutes * units) / people : null
      const end = start && minutes !== null ? new Date(start.getTime() + Math.ceil(minutes * 60) * 1000) : null
      const workstation = workstationOf(options, item.workstation)
      const staffError =
        item.production_order_id && !people
          ? workstation?.employees?.length
            ? 'No se puede calcular el tiempo porque esta fila no tiene grupo de trabajo. Agrega personas en «Empleados».'
            : `No se puede calcular el tiempo porque no hay un grupo de trabajo asociado a ${workstation?.name ?? 'este puesto de trabajo'}. Asocia empleados a este puesto o suma personas de otro puesto en «Empleados».`
          : null
      return [
        item.key,
        {
          units,
          people,
          minutes,
          start,
          end,
          error:
            estimate?.error ??
            (options && item.production_order_id && !estimate
              ? 'Esta referencia ya no está disponible en este puesto de trabajo: no le quedan unidades por hacer o no está en revisión en la ficha técnica.'
              : null) ??
            staffError ??
            (item.production_order_id && manual && !factor ? `No se puede calcular el tiempo: digita ${estimate.multiplier.label.toLowerCase()}.` : null),
        },
      ]
    }),
  )

const sameGroup = (item, other) => item.employees.length === other.employees.length && item.employees.every((id) => other.employees.includes(id))

const toMinutes = (time) => {
  const [hours, minutes] = String(time).split(':').map(Number)
  return hours * 60 + minutes
}

const fromMinutes = (total) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

// Minuto del día en que la fila deja de ocupar a su grupo
const endOf = (row, calcs) => {
  const calc = calcs[row.key]
  if (row.locked && calc?.end) return toMinutes(clock(calc.end)) + (calc.end.getSeconds() ? 1 : 0)
  return toMinutes(row.start) + Math.ceil(calc?.minutes ?? 1)
}

/**
 * Relaciones de la cadena entre dos filas (isAncestor / isShared de la web):
 * - `isAncestor(item, other)`: el puesto de `other` va antes que el de `item` para esa referencia (`previous` de cada
 *   referencia en production_orders/all, p. ej. PARCHE antes que RELOJERA);
 * - `isShared(item, other)`: los dos puestos pertenecen a un mismo grupo paralelo (`options.parallel_groups`), así que el
 *   mismo grupo de personas puede trabajarlos a la vez.
 */
export const chainRelations = (options) => {
  const isAncestor = (item, other) =>
    ((options?.orders?.[item.workstation] ?? []).find((option) => option.value === item.production_order_id)?.previous ?? []).some(
      (previous) => workstationKey(previous.model_type, previous.model_id) === other.workstation,
    )
  const isShared = (item, other) =>
    (options?.parallel_groups ?? []).some((group) =>
      [item, other].every((row) => group.some((workstation) => workstationKey(workstation.model_type, workstation.model_id) === row.workstation)),
    )
  return { isAncestor, isShared, isRelated: (item, other) => isAncestor(item, other) || isAncestor(other, item) }
}

const noRelation = () => false

// Filas anteriores de la cadena (mismo grupo paralelo y misma referencia) de las que depende la hora de inicio de `item`
export const chainAnchors = (item, list, isAncestor = noRelation, isShared = noRelation) =>
  item.locked || !item.production_order_id
    ? []
    : list.filter(
        (other) =>
          other.key !== item.key &&
          !other.removed &&
          !other.row?.end &&
          other.production_order_id === item.production_order_id &&
          isShared(item, other) &&
          isAncestor(item, other),
      )

// Minuto más temprano en que puede iniciar: con el mismo grupo, a la vez que el anterior; con otro, cuando este termina
export const chainMinimum = (item, anchors, calcs) =>
  anchors.length ? Math.max(...anchors.map((other) => (sameGroup(item, other) ? toMinutes(other.start) : endOf(other, calcs)))) : null

/**
 * Acomoda solas las horas de inicio de las filas que nadie ha tocado a mano (alignStarts de la web): primero las que no
 * dependen de nadie en la cadena; una fila con anteriores de la cadena (`chainAnchors`) arranca a la vez que su anterior
 * si es el mismo grupo o cuando termina si es otro; las demás arrancan con su pareja (mismo grupo en un puesto
 * paralelo, o la tanda del mismo paso) o, si no, cuando termina la fila que la cruzaría con otro grupo.
 * `isTyped(workstation)`: puestos por tandas o por lote (no se acomodan); `isSameStep(item, other)`; `floor`: "HH:MM"
 * mínimo para filas libres (la hora actual si el turno está en curso, o ''); `changed`: { key, values } de la fila que
 * se acaba de cambiar.
 */
export const alignStarts = (list, calcs, isTyped, isSameStep, floor, isAncestor = noRelation, isShared = noRelation, changed = null) => {
  const fixed = (item) => item.startEdited || (item.id && !item.touched)
  const chained = (item) => chainAnchors(item, list, isAncestor, isShared).length > 0
  const depth = (item) =>
    list.filter((other) => !other.removed && other.production_order_id === item.production_order_id && isAncestor(item, other)).length
  const order = list.map((item, index) => ({ item, index })).sort((a, b) => depth(a.item) - depth(b.item) || a.index - b.index)
  const done = order.reduce((aligned, { item }, position) => {
    if (
      item.removed ||
      (fixed(item) && !chained(item)) ||
      !item.production_order_id ||
      (!item.employees.length && !chained(item)) ||
      isTyped(item.workstation)
    ) {
      return [...aligned, item]
    }
    const others = [
      ...aligned,
      ...order
        .slice(position + 1)
        .map((entry) => entry.item)
        .filter(fixed),
    ].filter(
      (other) => !other.removed && !other.row?.end && !isTyped(other.workstation) && other.production_order_id === item.production_order_id,
    )
    const anchors = chainAnchors(item, others, isAncestor, isShared)
    const least = chainMinimum(item, anchors, calcs)
    if (least !== null) {
      const manual = item.startEdited || item.id
      const start =
        item.key === changed?.key && (manual || 'start' in changed.values)
          ? item.start
          : manual || anchors.some((other) => sameGroup(item, other))
            ? fromMinutes(Math.max(least, toMinutes(item.start)))
            : fromMinutes(least)
      return [...aligned, { ...item, start }]
    }
    if (fixed(item)) return [...aligned, item]
    const free = (other) => !other.locked && other.start >= floor
    const sameStep = others.filter((other) => isSameStep(item, other) && free(other))
    const shared = others.filter((other) => !isSameStep(item, other) && isShared(item, other))
    const partner =
      shared.find((other) => sameGroup(item, other) && free(other) && !isAncestor(other, item)) ??
      sameStep.find((other) => sameStep.filter((row) => row.start === other.start).every((row) => !row.employees.some((id) => item.employees.includes(id))))
    const minutes = Math.ceil(calcs[item.key]?.minutes ?? 1)
    const start = others
      .filter((other) => !isSameStep(item, other) && !isShared(item, other))
      .sort((x, y) => toMinutes(x.start) - toMinutes(y.start))
      .reduce(
        (time, other) => (toMinutes(time) < endOf(other, calcs) && toMinutes(other.start) < toMinutes(time) + minutes ? fromMinutes(endOf(other, calcs)) : time),
        partner?.start ?? item.defaultStart ?? item.start,
      )
    return [...aligned, { ...item, start }]
  }, [])
  return list.map((item) => done.find((other) => other.key === item.key) ?? item)
}

/**
 * Aviso si la hora de inicio va antes de lo que permite la cadena (chainErrors de la web). `relations` sale de
 * chainRelations; `shiftDate` es la fecha del turno.
 */
export const chainErrorsOf = (item, active, calcs, options, relations, shiftDate) => {
  const anchors = chainAnchors(item, active, relations.isAncestor, relations.isShared)
  const least = chainMinimum(item, anchors, calcs)
  if (least === null || toMinutes(item.start) >= least) return []
  const anchor = anchors.find((other) => (sameGroup(item, other) ? toMinutes(other.start) === least : endOf(other, calcs) === least))
  const name = workstationOf(options, item.workstation)?.name ?? 'Este puesto'
  const previous = workstationOf(options, anchor?.workstation)?.name ?? 'el puesto anterior'
  const at = formatClock(toDate(`${shiftDate} ${fromMinutes(least)}:00`))
  return [
    anchor && sameGroup(item, anchor)
      ? `${name} va después de ${previous}: con el mismo grupo arranca a la vez, desde las ${at}.`
      : `${name} va después de ${previous}: prográmala desde las ${at}, cuando termina ${previous}.`,
  ]
}

/**
 * ¿Las dos filas de la misma referencia pueden coincidir en el tiempo? Tandas, el mismo paso, o puestos de un mismo
 * grupo paralelo trabajados por el mismo grupo (o que no dependen uno del otro). Igual que canCross de la web.
 */
export const canCross = (options, item, other, relations = { isShared: noRelation, isRelated: noRelation }) =>
  typedOf(options, item.workstation) ||
  typedOf(options, other.workstation) ||
  estimateOf(options, item.production_order_id, item.workstation)?.step === estimateOf(options, other.production_order_id, other.workstation)?.step ||
  (relations.isShared(item, other) && (sameGroup(item, other) || !relations.isRelated(item, other)))

/** Filas de la misma referencia que se cruzan con la fila en otro paso y con otro grupo (no se puede guardar así). */
export const crossedLot = (item, list, calcs, cross) => {
  const own = calcs[item.key]
  if (!item.production_order_id || !own?.start) return []
  const ownEnd = own.end ?? new Date(own.start.getTime() + 60000)
  return list.filter((other) => {
    const range = calcs[other.key]
    if (other.key === item.key || other.production_order_id !== item.production_order_id || other.row?.end || !range?.start || cross(item, other)) return false
    const otherEnd = range.end ?? new Date(range.start.getTime() + 60000)
    return range.start < ownEnd && own.start < otherEnd
  })
}

/**
 * Por qué un empleado no está libre en el horario de la fila: cruzado con otra fila de esta programación o con un
 * trabajo de otro turno (options.busy). null si está libre. Un mismo grupo puede trabajar a la vez dos puestos de la
 * misma referencia si son de un mismo grupo paralelo (`isShared`; no cuenta como cruce).
 */
export const busyLabel = (item, employeeId, { active, calcs, options, isShared = noRelation }) => {
  const own = calcs[item.key]
  if (!own?.start) return null
  const ownEnd = own.end ?? new Date(own.start.getTime() + 60000)
  const crossed = active.find((other) => {
    const range = calcs[other.key]
    if (other.key === item.key || !range?.start || !other.employees.includes(employeeId)) return false
    if (
      other.workstation !== item.workstation &&
      (!item.production_order_id || (other.production_order_id === item.production_order_id && isShared(item, other)))
    ) {
      return false
    }
    const otherEnd = range.end ?? new Date(range.start.getTime() + 60000)
    return range.start < ownEnd && own.start < otherEnd
  })
  if (!crossed) {
    const elsewhere = (options?.busy ?? []).find(
      (other) => other.employees.includes(employeeId) && toDate(other.start) < ownEnd && own.start < toDate(other.end),
    )
    return elsewhere ? `Ocupado en ${elsewhere.name} de ${formatClock(toDate(elsewhere.start))} a ${formatClock(toDate(elsewhere.end))}` : null
  }
  const range = calcs[crossed.key]
  return `Ocupado en ${workstationOf(options, crossed.workstation)?.name ?? 'otro puesto'} de ${formatClock(range.start)} a ${formatClock(range.end)}`
}

/** Errores del servidor (422) de una fila que tocan alguno de los campos (incluye los de cada empleado: employees.0…). */
export const fieldError = (errors, ...fields) =>
  Object.entries(errors ?? {})
    .filter(([field]) => fields.some((name) => field === name || field.startsWith(`${name}.`)))
    .flatMap(([, messages]) => messages)

const sameValue = (a, b) => String(a ?? '') === String(b ?? '')

/**
 * Cuerpo parcial para editar una fila guardada (como changedPayload de Schedule.js de la web): solo lo que cambió, más
 * `pending_employees` siempre (contexto de los cruces; no es un campo). El puesto va en pareja (model_type + model_id) y,
 * si cambia, se vuelven a mandar `multiplier`, `units` y `end` (no se heredan del puesto anterior). Sin productivity_id.
 * Si solo queda `pending_employees`, la fila no cambió.
 */
export const changedPayloadOf = (item, { typed = false, byLot = false, pending = {} } = {}) => {
  const saved = item.saved ?? {}
  const [modelType, modelId] = (item.workstation ?? '').split(':')
  const workstationChanged = item.workstation !== saved.workstation
  const employees = [...item.employees].sort((a, b) => a - b)
  return {
    pending_employees: pending,
    ...(workstationChanged ? { model_type: modelType || null, model_id: modelId ? Number(modelId) : null } : {}),
    ...(!sameValue(item.production_order_id, saved.production_order_id) ? { production_order_id: item.production_order_id } : {}),
    ...(!sameValue(item.start, saved.start) ? { start: item.start || null } : {}),
    ...(JSON.stringify(employees) !== JSON.stringify(saved.employees) ? { employees } : {}),
    ...(workstationChanged || !sameValue(item.multiplier, saved.multiplier) ? { multiplier: item.multiplier === '' ? null : item.multiplier } : {}),
    ...(workstationChanged || !sameValue(item.units, saved.units)
      ? { units: typed && item.units !== '' && item.units !== null && item.units !== undefined ? Number(item.units) : null }
      : {}),
    ...(byLot && (workstationChanged || !sameValue(item.end, saved.end)) ? { end: item.end || null } : {}),
  }
}

/**
 * Cuerpo de store / update de una fila (el mismo de la web). `typed`: el puesto es por tandas (se manda `units`);
 * `byLot`: programación por lote (se manda `end`); `pending`: empleados de las filas pendientes por id.
 */
export const payloadOf = (item, shiftId, { typed = false, byLot = false, pending = {} } = {}) => {
  const [modelType, modelId] = (item.workstation ?? '').split(':')
  return {
    pending_employees: pending,
    productivity_id: Number(shiftId),
    model_type: modelType || null,
    model_id: modelId ? Number(modelId) : null,
    production_order_id: item.production_order_id,
    start: item.start || null,
    employees: item.employees,
    multiplier: item.multiplier === '' ? null : item.multiplier,
    units: typed && item.units !== '' && item.units !== null && item.units !== undefined ? Number(item.units) : null,
    end: byLot ? item.end || null : null,
  }
}

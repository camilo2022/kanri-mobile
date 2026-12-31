// Lógica pura del registro de trabajo en un puesto: lectura de QR, formatos y cálculos. Sin React, para que
// la pantalla y los componentes solo muestren lo que aquí se calcula.

import { capacityNotice } from './workstationMetrics'

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

// QR del puesto: la web lee el parámetro ?qr=<uuid> de la dirección …/productivity?qr=<uuid>
export const workstationTokenFromText = (text) => {
  const match = String(text).match(new RegExp(`[?&]qr=(${UUID})`, 'i'))
  if (match) return { token: match[1] }
  return { error: 'Ese código no es el QR de un puesto de trabajo.' }
}

// Los dos PDF impresos de una orden llevan en su QR el uuid de la orden (igual que la web):
// - PDF de la orden:         …/technical_sheets/production_orders/pdf/<uuid>?signature=…
// - PDF de la ficha técnica: …/technical_sheets/pdf/<uuid>?signature=…
export const productionOrderUuidFromText = (text) => {
  const match = String(text).match(new RegExp(`(?:production_orders|technical_sheets)/pdf/(${UUID})`, 'i'))
  if (match) return { uuid: match[1] }
  return { error: 'Ese código no es el QR de una ficha técnica ni de una orden de producción.' }
}

// "2026-10-24 07:00:00" → fecha local
export const toDate = (value) => (value ? new Date(String(value).replace(' ', 'T')) : null)

// "07:00" → "7:00 AM"
export const formatTime = (time) => {
  if (!time) return ''
  const [hours, minutes] = time.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

// Hora de una fecha y hora completas: "2026-10-24 07:00:00" → "7:00 AM"
export const formatDateTime = (value) => (value ? formatTime(String(value).slice(11, 16)) : '—')

// Búsqueda por palabras sueltas, como el filtro de las listas de la web ("juan perez" encuentra "Pérez, Juan")
export const matchesWords = (text, search) =>
  String(search ?? '')
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .every((word) => String(text ?? '').toLowerCase().includes(word))

// "2026-10-24 07:00:00" → "24/10/2026"
export const formatDate = (value) => (value ? String(value).slice(0, 10).split('-').reverse().join('/') : '')

// Hora de un Date → "7:00 AM" (formatDateTime espera el texto del backend, no un Date)
export const clockOf = (date) =>
  formatTime(`${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`)

// Parada abierta que se muestra (openStop de la web): una programada deja de mostrarse cuando llega su fin
export const activeOpenStop = (work, now) => {
  const stop = work?.open_stop
  if (!stop) return null
  return stop.type !== 'programmed' || now < toDate(stop.end) ? stop : null
}

// Cronómetro: segundos → "01:25:07"
export const formatClock = (seconds) => {
  const value = Math.max(Math.floor(seconds), 0)
  return [Math.floor(value / 3600), Math.floor((value % 3600) / 60), value % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
}

// Minutos → "1 h 15 min" / "45 min"; menos de un minuto, en segundos: "30 s"
export const formatMinutes = (minutes) => {
  const seconds = Math.round((Number(minutes) || 0) * 60)
  if (seconds > 0 && seconds < 60) return `${seconds} s`
  const value = Math.round(Number(minutes) || 0)
  if (value < 60) return `${value} min`
  return `${Math.floor(value / 60)} h${value % 60 ? ` ${value % 60} min` : ''}`
}

export const formatNumber = (value) => Number(value ?? 0).toLocaleString('es-CO')

// "2026-10-24" → "Sábado" y "24 de octubre", por separado para mostrar el día grande
export const dateParts = (date) => {
  if (!date) return { weekday: '', day: '' }
  const value = new Date(`${date}T00:00:00`)
  const weekday = value.toLocaleDateString('es-CO', { weekday: 'long' })
  return {
    weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
    day: value.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' }),
  }
}

// Avance del turno según la hora actual: porcentaje transcurrido y cuánto falta
export const shiftProgress = (shift, now) => {
  const toMinutes = (time) => {
    const [hours, minutes] = String(time ?? '0:0').split(':').map(Number)
    return hours * 60 + minutes
  }
  const start = toMinutes(shift?.start_time)
  const end = toMinutes(shift?.end_time)
  const current = now.getHours() * 60 + now.getMinutes()
  const total = Math.max(end - start, 1)
  const percentage = Math.min(Math.max(((current - start) / total) * 100, 0), 100)
  const left = end - current
  const text =
    left <= 0
      ? 'El turno ya terminó'
      : left < 60
        ? `Faltan ${left} min para terminar`
        : `Faltan ${Math.floor(left / 60)} h ${left % 60} min para terminar`
  return { percentage: Math.round(percentage), text }
}

// Día del próximo turno en palabras, como nextShiftDay de la web: "Hoy", "Mañana" o "El lunes, 27 de octubre"
export const nextShiftDay = (date, now) => {
  const day = new Date(`${date}T00:00:00`)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((day - today) / 86400000)
  if (days === 0) return 'Hoy'
  if (days === 1) return 'Mañana'
  return `El ${day.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}`
}

// Cuánto falta para que empiece el próximo turno (countdown de la web)
export const countdown = (start, now) => {
  const minutes = Math.ceil((start - now) / 60000)
  if (minutes <= 0) return 'Está por empezar…'
  if (minutes < 60) return `Empieza en ${minutes} min`
  if (minutes < 1440) return `Empieza en ${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
  const days = Math.floor(minutes / 1440)
  return `Empieza en ${days} ${days === 1 ? 'día' : 'días'}`
}

// Datos de la referencia en dos grupos, igual que la tabla de la web
export const referenceRows = (scanned) => ({
  left: [
    ['LOTE', scanned?.production_order?.lot],
    ['CONSECUTIVO', scanned?.production_order?.code],
    ['MARCA', scanned?.reference?.trademark],
    ['GRUPO', scanned?.reference?.group],
  ],
  right: [
    ['COLECCIÓN', scanned?.reference?.collection],
    ['CATEGORÍA', scanned?.reference?.category],
    ['SUBCATEGORÍA', scanned?.reference?.subcategory],
    ['SUBGRUPO', scanned?.reference?.subgroup],
  ],
})

// Por qué se eligió la regla, en una frase
export const ruleReason = (rule) => {
  const masters = (rule?.criteria ?? []).filter((criterion) => criterion.points !== null)
  if (!masters.length) {
    return 'Es la regla general del proceso: no hay otra más específica para esta referencia.'
  }
  const labels = masters.map((criterion) => criterion.label.toLowerCase())
  const list = labels.length > 1 ? `${labels.slice(0, -1).join(', ')} y ${labels.at(-1)}` : labels[0]
  return `Es la más específica para esta referencia: coincide en ${list} y suma ${rule.points} puntos.`
}

// Paradas del trabajo en curso, por hora de inicio. El backend ya trae cada una con su `type` (programmed /
// unprogrammed); si el turno trajera paradas propias (shift.stops) se suman como programadas
export const workStops = (shift, work) =>
  [
    ...(shift?.stops ?? []).map((stop) => ({ ...stop, type: 'programmed' })),
    ...(work?.stops ?? []).map((stop) => ({ ...stop, type: stop.type ?? 'unprogrammed' })),
  ].sort((a, b) => String(a.start).localeCompare(String(b.start)))

const shiftDay = (date) => String(date ?? '').slice(0, 10)

const localDay = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/**
 * Puesto, proceso y turno a partir de la respuesta cruda de GET /productivity/details/workstation/{token} (igual que
 * stationOf de la web, productivityDetails/Create.js). El puesto viene con sus padres (operación → subprocess[0] →
 * process[0]; subproceso → process[0]) y los turnos cuelgan del proceso. El turno es el del registro en curso (por su
 * fin) o el que está abierto ahora; `next` es el siguiente si no hay ninguno abierto.
 */
export const stationOf = (ws, productivityDetail, now) => {
  const subprocess = ws.subprocess?.[0] ?? null
  const process = subprocess?.process?.[0] ?? ws.process?.[0] ?? ws
  const type = subprocess ? 'operation' : process !== ws ? 'subprocess' : 'process'
  const path = [process !== ws ? process.name : null, subprocess?.name, ws.name].filter(Boolean).join(' › ')
  const shifts = (process.productivities ?? []).map((item) => ({ ...item, date: shiftDay(item.date) }))
  const today = localDay(now)
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
  const shift = productivityDetail
    ? shifts.find((item) => `${item.date} ${item.end_time}` === productivityDetail.shift_end)
    : shifts.find((item) => item.date === today && item.start_time <= time && item.end_time > time)
  const next = shifts.find((item) => item.date > today || (item.date === today && item.start_time > time))
  return { workstation: { ...ws, type, path }, process, shift: shift ?? null, next: next ?? null }
}

/**
 * Catálogo crudo de paradas (GET /productivity/details/stops) separado como la web: programada si su tipo tiene
 * settings.has_defined_time_range (dura settings.range_time minutos y termina sola); si no, no programada.
 */
export const stopCatalog = (stops) => {
  const programmed = (stop) => !!stop.stop_type?.[0]?.settings?.has_defined_time_range
  return {
    programmed: (stops ?? [])
      .filter(programmed)
      .map((stop) => ({ id: stop.id, name: stop.name, minutes: Number(stop.settings?.range_time ?? 0) })),
    unprogrammed: (stops ?? []).filter((stop) => !programmed(stop)).map((stop) => ({ id: stop.id, name: stop.name })),
  }
}

// Lo programado lo trabaja el grupo del líder (no se retira ni se refuerza): solo quien está ocupado en otro trabajo
// en curso se cambia, uno por uno, por alguien libre del proceso (`scanned.replacements`)
export const busyMembers = (scanned) => (scanned?.programmed ? (scanned.employees ?? []).filter((employee) => employee.busy_in) : [])

// Reemplazo elegido para un programado ocupado (replacements: { id del programado: id del que entra })
export const replacementOf = (scanned, replacements, employee) =>
  (scanned?.replacements ?? []).find((option) => option.id === replacements?.[employee.id]) ?? null

// Programados ocupados que todavía no tienen reemplazo
export const pendingReplacements = (scanned, replacements) =>
  busyMembers(scanned).filter((employee) => !replacementOf(scanned, replacements, employee))

// Cuerpo `replaces` para iniciar: { id del que entra: id del programado ocupado }
export const replacesPayload = (scanned, replacements) =>
  Object.fromEntries(
    busyMembers(scanned)
      .map((employee) => [replacementOf(scanned, replacements, employee)?.id, employee.id])
      .filter(([incoming]) => incoming),
  )

// Empleados que van a trabajar: sin programar, los del puesto que no se retiraron más los de refuerzo que se agregaron;
// programado, el grupo del líder (sin los ocupados) más los reemplazos elegidos
export const workingEmployees = (scanned, removed = [], added = [], replacements = {}) => {
  const busy = busyMembers(scanned)
  return [
    ...(scanned?.employees ?? []).filter((employee) => !removed.includes(employee.id) && !busy.includes(employee)),
    ...busy.map((employee) => replacementOf(scanned, replacements, employee)).filter(Boolean),
    ...(scanned?.borrowable ?? []).filter((employee) => added.includes(employee.id)),
  ]
}

// Primer motivo por el que no se puede iniciar el trabajo con la ficha escaneada (null si se puede). Los textos son los
// de la web (Create.js); `names` trae el nombre del puesto, del proceso, si se retiró a alguien y si se está eligiendo
// grupo (`pickingGroup`), todo opcional
export const startBlock = (scanned, people, pending = 0, names = {}) => {
  if (!scanned) return null
  const processName = names.process ?? 'este proceso'
  const stationName = names.workstation ?? 'este puesto'
  if (scanned.sequence?.ready === false) {
    return `¡Espera! No puedes iniciar esta referencia. ${scanned.sequence.message ?? 'El lote aún no termina en el puesto anterior.'} Primero debe terminar en el puesto anterior; después sí se trabaja aquí.`
  }
  const registered = scanned.registered
  if (registered) {
    const when = registered.end
      ? `Se trabajó el ${formatDate(registered.start)} de ${formatDateTime(registered.start)} a ${formatDateTime(registered.end)}.`
      : `Se está trabajando desde el ${formatDate(registered.start)} a las ${formatDateTime(registered.start)}.`
    return `Esta referencia ya pasó por ${stationName}: no se puede volver a trabajar aquí. ${when}`
  }
  const counters = scanned.measurement === 'units' ? scanned.counters : null
  if (counters && !counters.details?.length) {
    return `Esta referencia aún no ha llegado a ${processName}: no se puede iniciar. No hay traslados aprobados hacia ${processName}, así que no hay unidades para trabajar. Primero se debe trasladar y aprobar el lote en Movimientos.`
  }
  if (counters && !counters.current) {
    return `Esta referencia ya está completa en ${processName}: no se puede iniciar. Ya se hicieron las ${formatNumber(counters.produced)} unidades recibidas.`
  }
  // Eligiendo grupo todavía no hay personas: el aviso lo da la tarjeta "¿Qué grupo eres?"
  if (names.pickingGroup) return null
  // free_start: el líder aún no programa el puesto, así que cualquier referencia lista se puede iniciar
  if (counters && !scanned.scheduled && !scanned.free_start) {
    return `Esta referencia no está programada para ${stationName} en este turno: no se puede iniciar.`
  }
  if (!people) {
    return !(scanned.employees ?? []).length && !names.removed ? `No hay empleados asociados a ${stationName}.` : 'No hay personas para trabajar.'
  }
  if (pending) return `Elige quién reemplaza a ${pending === 1 ? 'la persona ocupada' : 'las personas ocupadas'} del grupo programado.`
  // La regla no tiene tiempo para tantas personas (por lotes) o no tiene tiempo por persona (por unidades)
  const capacity = capacityNotice(scanned, people)
  if (capacity) return capacity.detail ? `${capacity.title} ${capacity.detail}` : capacity.title
  return null
}

/**
 * Trabajo con los toques de +1 / −1 que todavía no contesta el servidor (withTaps de la web): el contador cambia al
 * instante y la respuesta lo corrige. `taps` es la suma de los toques pendientes (positiva o negativa).
 */
export const withTaps = (work, taps) => {
  if (!work?.counters || !taps) return work
  const total = taps > 0 ? taps : Math.min(-taps, Number(work.produced ?? 0))
  let left = total
  const rows = (work.counters.details ?? []).map((row) => ({ ...row }))
  ;(taps > 0 ? rows : [...rows].reverse()).forEach((row) => {
    const take = Math.max(0, Math.min(left, taps > 0 ? row.received - row.produced : row.produced))
    row.produced += taps > 0 ? take : -take
    left -= take
  })
  const moved = (total - left) * Math.sign(taps)
  // La tarjeta «Esta referencia» cuenta los +1 del registro: también cambian al instante (solo importa cuántos son)
  const unitsAt = work.hour?.units_at ?? []
  return {
    ...work,
    hour: work.hour
      ? { ...work.hour, units_at: moved > 0 ? [...unitsAt, ...Array(moved).fill(null)] : unitsAt.slice(0, Math.max(unitsAt.length + moved, 0)) }
      : work.hour,
    produced: Number(work.produced ?? 0) + moved,
    units_limit: work.units_limit ? { ...work.units_limit, available: work.units_limit.available - moved } : work.units_limit,
    counters: {
      ...work.counters,
      details: rows,
      produced: Number(work.counters.produced ?? 0) + moved,
      current: rows.find((row) => row.produced < row.received)?.movement_detail_id ?? null,
    },
  }
}

// Mensaje para mostrar: el primer error de validación (422), o el mensaje del backend (otros errores: { error: { message } })
export const errorMessage = (error, fallback) =>
  Object.values(error?.errors ?? {})?.[0]?.[0] ||
  error?.error?.message ||
  error?.message ||
  fallback

// Unidades por destino y talla, precargadas con la curva actual: { [detalle]: { [talla]: '20' } }
export const initialQuantities = (destinations) =>
  Object.fromEntries(
    (destinations ?? []).map((destination) => [
      destination.production_order_detail_id,
      Object.fromEntries(destination.sizes.map((size) => [size.size_id, String(size.quantity)])),
    ]),
  )

// Tallas de todos los destinos, sin repetir y en el orden en que aparecen
export const allSizes = (destinations) => {
  const sizes = new Map()
  ;(destinations ?? []).forEach((destination) =>
    destination.sizes.forEach((size) => {
      if (!sizes.has(size.size_id)) sizes.set(size.size_id, { id: size.size_id, name: size.name })
    }),
  )
  return [...sizes.values()]
}

// Unidades que le faltan al lote: la curva pendiente que llega precargada en los destinos
export const pendingUnits = (destinations) =>
  (destinations ?? []).reduce((total, destination) => total + (destination.sizes ?? []).reduce((sum, size) => sum + Number(size.quantity || 0), 0), 0)

// Cantidad de una celda (vacía o no numérica cuenta como 0)
export const cellQuantity = (quantities, detailId, sizeId) =>
  Number(quantities[detailId]?.[sizeId]) || 0

// Lista para el backend: todas las celdas de cada destino con su talla (incluidas las que van en 0)
export const finishPayload = (destinations, quantities) =>
  destinations.flatMap((destination) =>
    destination.sizes.map((size) => ({
      production_order_detail_id: destination.production_order_detail_id,
      size_id: size.size_id,
      quantity: cellQuantity(quantities, destination.production_order_detail_id, size.size_id),
    })),
  )

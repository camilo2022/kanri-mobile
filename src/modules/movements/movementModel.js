/**
 * Reglas de Movimientos, copiadas de la web (kanri-frontend/src/views/pages/Movements.js, movements/List.js y
 * movements/Show.js) para que los números salgan igual en el celular. Son funciones puras: no tocan la pantalla.
 */

export const APPROVED = 'Aprobado'
export const PENDING = 'Pendiente'
export const DECLINED = 'Rechazado'
export const CANCELLED = 'Cancelado'

// Tipo de modelo de un ingreso que viene de productividad: el registro de trabajo del puesto (productivity_details),
// que trae su turno en `productivity` y el proceso del turno en `productivity.model` (MovementController carga
// ProductivityDetail con ['model', 'productivity' => ['model']])
const PRODUCTIVITY_DETAIL = 'App\\Models\\ProductivityDetail'

/**
 * ¿El ingreso se puede rechazar? El que viene de productividad no: son unidades que el proceso ya trabajó, así que solo se
 * aprueba (completo o con menos unidades).
 */
export const canDecline = (detail) => detail.model_type !== PRODUCTIVITY_DETAIL

/**
 * Aviso de que el traslado ya no estaba pendiente (lo resolvieron en otro lado), o null si el fallo es otro. Llega bajo
 * `movement_detail_id` (o `status` en el backend anterior), como otros motivos: se distingue por el texto.
 */
export const notPendingMessage = (error) =>
  [error?.errors?.movement_detail_id, error?.errors?.status].flat().find((message) => /pendiente/i.test(String(message ?? ''))) ?? null

/** Motivos que dio el servidor al fallar una acción: todos los del 422 o, si no hay, su mensaje general. */
export const failureMessages = (error, fallback) => {
  const messages = Object.values(error?.errors ?? {})
    .flat()
    .filter((message) => typeof message === 'string')
  return messages.length ? messages : [error?.error?.message ?? error?.message ?? fallback]
}

/** 'AAAA-MM-DD...' → 'dd/mm/aaaa' (vacío si no hay fecha) */
export const formatDate = (value) => {
  const day = String(value ?? '').slice(0, 10)
  return day ? day.split('-').reverse().join('/') : ''
}

const pad = (value) => String(value).padStart(2, '0')

/**
 * Fecha y hora para mostrar. El backend manda 'AAAA-MM-DD HH:mm:ss' (hora local, sin zona), que se muestra tal cual.
 * Si trae zona (ISO con Z o con desfase), se convierte a la hora del celular.
 */
export const formatDateTime = (value) => {
  if (!value) return '—'
  const text = String(value)
  if (/([zZ]|[+-]\d{2}:?\d{2})$/.test(text)) {
    const date = new Date(text)
    if (!Number.isNaN(date.getTime())) {
      return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }
  }
  const [day, time = ''] = text.replace('T', ' ').split(' ')
  return `${formatDate(day)} ${time.slice(0, 5)}`.trim()
}

/**
 * Ingresos del primer proceso (Corte): su origen es el registro de trabajo de productividad. Igual que la web
 * (Movements.js, withProductivityOrigins), se completan como un traslado más (model_type / model_id del registro, el
 * destino del movimiento y el proceso del turno como `model`) y se nombran "PRODUCTIVIDAD · TURNO dd/mm/aaaa", para
 * que la tabla de ingresos y la hoja de decisión se lean igual.
 */
export const withProductivityOrigins = (movement) => ({
  ...movement,
  movement_details_input: (movement?.movement_details_input ?? []).map((detail) => {
    if (detail.model_type !== PRODUCTIVITY_DETAIL || !detail.model) return detail
    const shift = detail.model.productivity
    const date = formatDate(shift?.date)
    return {
      ...detail,
      model: {
        ...detail.model,
        model_type: PRODUCTIVITY_DETAIL,
        model_id: detail.model.id,
        production_order_detail_id: movement.production_order_detail_id,
        production_order_detail: movement.production_order_detail,
        model: { ...shift?.model, name: date ? `PRODUCTIVIDAD · TURNO ${date}` : 'PRODUCTIVIDAD' },
      },
    }
  }),
})

export const quantityOf = (detail) =>
  (detail?.movement_detail_quantities ?? []).reduce((total, item) => total + Number(item.quantity ?? 0), 0)

// Cantidad de una talla dentro de un detalle
export const quantityForSize = (detail, sizeId) =>
  Number(
    (detail?.movement_detail_quantities ?? []).find((item) => Number(item.size_id) === Number(sizeId))?.quantity ?? 0,
  )

// Redistribuciones de tallas dentro de un detalle (se suman solo las que tocan la talla pedida)
const redistributedSum = (detail, key, sizeId) =>
  (detail?.movement_detail_redistributions ?? [])
    .filter((item) => Number(item[key]) === Number(sizeId))
    .reduce((total, item) => total + Number(item.quantity ?? 0), 0)

export const approvedInputs = (movement) =>
  (movement?.movement_details_input ?? []).filter((detail) => detail.status === APPROVED)

// Salidas que todavía cuentan para el inventario: aprobadas y pendientes
export const openOutputs = (movement) =>
  (movement?.movement_details_output ?? []).filter(
    (detail) => detail.status === APPROVED || detail.status === PENDING,
  )

/**
 * Curva del movimiento por talla, igual que la tabla de la web:
 * - original: curva del proceso (cantidades de la orden)
 * - ingreso: suma de ingresos aprobados
 * - salida: suma de salidas aprobadas o pendientes (sin redistribuciones, como la fila SALIDA de la web)
 * - saldo: ingreso menos salida ajustada con redistribuciones; es la cuenta `curve` de Show.js que la web usa para
 *   saber qué queda disponible para trasladar
 */
export const curveBySize = (movement, sizes = []) => {
  const original = {}
  const ingreso = {}
  const salida = {}
  const saldo = {}
  const production = movement?.production_order_detail?.production_order_detail_quantities ?? []

  sizes.forEach((size) => {
    original[size.id] = Number(production.find((item) => Number(item.size_id) === Number(size.id))?.quantity ?? 0)
    ingreso[size.id] = approvedInputs(movement).reduce((total, detail) => total + quantityForSize(detail, size.id), 0)
    salida[size.id] = openOutputs(movement).reduce((total, detail) => total + quantityForSize(detail, size.id), 0)
    const adjusted = openOutputs(movement).reduce(
      (total, detail) =>
        total +
        quantityForSize(detail, size.id) -
        redistributedSum(detail, 'input_size_id', size.id) +
        redistributedSum(detail, 'output_size_id', size.id),
      0,
    )
    saldo[size.id] = ingreso[size.id] - adjusted
  })

  return { original, ingreso, salida, saldo }
}

export const sumValues = (values) => Object.values(values).reduce((total, value) => total + Number(value || 0), 0)

/**
 * Totales de un grupo de detalles (la fila de cabecera de cada estado en la web): unidades por talla y el total.
 * @param {Array} details - detalles del grupo
 * @param {Array} sizes - tallas de la marca (ordenadas)
 */
export const groupTotals = (details = [], sizes = []) => {
  const bySize = Object.fromEntries(sizes.map((size) => [size.id, 0]))
  let total = 0
  details.forEach((detail) => {
    ;(detail.movement_detail_quantities ?? []).forEach((item) => {
      const value = Number(item.quantity ?? 0)
      if (bySize[item.size_id] !== undefined) bySize[item.size_id] += value
      total += value
    })
  })
  return { bySize, total }
}

// Cantidades registradas de un detalle tal como se envían al backend (id del registro, talla y cantidad)
export const registeredQuantities = (detail) =>
  (detail?.movement_detail_quantities ?? []).map((item) => ({
    id: item.id ?? null,
    size_id: item.size_id ?? null,
    quantity: item.quantity ?? null,
  }))

const DECISION_STATUS = { approve: APPROVED, decline: DECLINED, cancel: CANCELLED }

/**
 * Cuerpo de POST /movements/approve, /decline y /cancel (mismo armado que SummaryMovementSection.js de la web, uno
 * a uno y masivo). Lo usan la hoja de decisión y las acciones masivas.
 *
 * `movement_origin_id`: los tres Requests del backend (Approve, Decline y Cancel) exigen que sea el movimiento que
 * recibe el traslado (movement_details.movement_id). En aprobar y rechazar es este movimiento; en cancelar, que se
 * hace desde el que envía, es el movimiento de destino: con el id propio el backend responde 422 "El detalle no
 * pertenece al movimiento indicado" (la web envía `item.model_id` al cancelar y el backend actual lo rechazaría).
 *
 * @param {'approve'|'decline'|'cancel'} kind
 * @param {Object} detail - detalle de ingreso o salida
 * @param {Object} movement - movimiento abierto (respaldo del id)
 * @param {Array} [quantities] - cantidades aprobadas ({ id, size_id, quantity }); si no se pasan, las registradas
 * @param {string|null} [observation] - observación de rechazo o cancelación (ya en mayúsculas)
 */
export const decisionPayload = ({ kind, detail, movement, quantities, observation = null }) => {
  const base = {
    movement_origin_id: detail.movement_id ?? movement?.id,
    movement_detail_id: detail.id,
    origin: {
      production_order_detail_id: detail.model?.production_order_detail_id,
      process: { model_type: detail.model?.model_type, model_id: detail.model?.model_id },
    },
    destination: {
      production_order_detail_id: detail.movement?.production_order_detail_id,
      process: { model_type: detail.movement?.model_type, model_id: detail.movement?.model_id },
    },
    redistributions: [],
    status: DECISION_STATUS[kind],
  }

  if (kind === 'approve') {
    // Igual que la web: id del registro (si existe) y la cantidad aprobada; se descartan los vacíos sin registro
    const approved = (quantities ?? registeredQuantities(detail))
      .map((item) => ({ id: item.id ?? null, size_id: item.size_id, quantity: Number(item.quantity || 0) }))
      .filter((item) => item.id !== null || item.quantity !== 0)
    return { ...base, quantities: approved }
  }

  // Rechazar y cancelar envían las cantidades tal como están, más la observación
  return { ...base, quantities: registeredQuantities(detail), observation }
}

// Color del indicador de cada destino (los mismos de .destination-indicator en la web)
export const DESTINATION_COLORS = { NACIONAL: '#3b82f6', MEDELLIN: '#8b5cf6', STARA: '#10b981' }

/** Datos de una fila del listado, con las mismas cuentas que la tabla de la web. */
export const movementRow = (movement) => {
  const detail = movement.production_order_detail ?? {}
  const model = detail.model ?? {}
  const sheet = model.technical_sheet ?? detail.production_order?.technical_sheet ?? {}
  const approvedTotal = approvedInputs(movement).reduce((total, item) => total + quantityOf(item), 0)
  const outputTotal = openOutputs(movement).reduce((total, item) => total + quantityOf(item), 0)

  return {
    id: movement.id,
    status: movement.status ?? '-',
    trademark: model.trademark?.name ?? '-',
    collection: `${sheet.collection?.name ?? '-'}${sheet.collection?.description ? ` - ${sheet.collection.description}` : ''}`,
    garmentType: sheet.garment_type?.name ? `${sheet.garment_type.settings?.code ?? 'N/A'} - ${sheet.garment_type.name}` : '-',
    category: model.subcategory?.category?.[0]?.name ?? '-',
    subcategory: model.subcategory?.name ?? '-',
    color: [sheet.color?.settings?.code, sheet.color?.name].filter(Boolean).join(' - ') || '-',
    reference: `${model.code ?? '-'}-${detail.production_order?.cut ?? '-'}`,
    destination: detail.destination ?? '-',
    process: movement.model?.name ?? '-',
    processColor: movement.model?.settings?.color ?? null,
    batch: (detail.production_order_detail_quantities ?? []).reduce((total, item) => total + Number(item.quantity ?? 0), 0),
    approved: approvedTotal,
    inventory: approvedTotal - outputTotal,
    pending: (movement.movement_details_input ?? [])
      .filter((item) => item.status === PENDING)
      .reduce((total, item) => total + quantityOf(item), 0),
  }
}

// Color de la etiqueta de estado del movimiento. Lo calcula el backend (MovementDetailService::refreshOriginStatus) al
// crear o editar un traslado y al aprobarlo, rechazarlo o cancelarlo: Ingreso = no ha enviado nada; Salida = envió
// todo lo recibido y se lo aceptaron; Movimiento = envió una parte o lo enviado sigue pendiente (rechazados y
// cancelados no cuentan). Por eso tras cada acción se vuelve a pedir el movimiento en vez de calcularlo aquí.
export const movementTone = (status) => ({ Ingreso: 'success', Movimiento: 'info', Salida: 'danger' })[status] ?? 'gray'

// Color de la etiqueta de estado de cada detalle
export const detailTone = (status) =>
  ({ [APPROVED]: 'success', [PENDING]: 'warning', [DECLINED]: 'danger', [CANCELLED]: 'orange' })[status] ?? 'gray'

// Nombre de quien registró o actualizó un detalle
export const personName = (user) => {
  const person = user?.employee?.person
  if (!person) return '—'
  return `${person.names ?? ''} ${person.last_names ?? ''}`.trim() || '—'
}

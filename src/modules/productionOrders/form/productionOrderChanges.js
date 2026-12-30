/**
 * Edición parcial de una orden de producción (kanri-frontend/src/utils/productionOrderChanges.js adaptado a las
 * estructuras del formulario móvil: curves[].sizes, rows, pieces, rolls y lengths). Compara lo que muestra el formulario
 * con la orden guardada (normalizando números, sin depender del orden de las filas) y devuelve solo lo que cambió:
 * - escalares cambiados (eficiencia, ancho, corte, estado, lugar, proveedor, tela, color, observación, bolsillo);
 * - production_order_details: solo los elementos cambiados (curva de un destino, tela, pieza o rollo);
 * - removed_details: lo que se quitó (un destino queda en 0, una pieza o un rollo se eliminan; la tela no se quita);
 * - settings (largos) solo si cambiaron.
 * Funciones puras: no tocan la pantalla.
 */
import { changedFields } from '../../../utils/changedFields'
import traceLines from '../../../utils/traceLines'
import { MODEL_PIECE, MODEL_PRODUCT, MODEL_SUPPLY, STROKES_PHOTO } from './productionOrderFormModel'

const number = (value) => Number(value ?? 0) || 0

const sorted = (list) => [...list].sort()

const sizeLine = (size) => `${size.size_id}:${number(size.quantity)}`

const withQuantity = (sizes) => Object.values(sizes ?? {}).filter((size) => number(size.quantity) > 0)

const canonical = (sizes) => sorted(withQuantity(sizes).map(sizeLine)).join(',')

// Curvas del formulario con producto y alguna cantidad, por destino
const currentProducts = (curves) =>
  Object.fromEntries(
    (curves ?? [])
      .filter((curve) => curve.productId !== null && curve.productId !== undefined && withQuantity(curve.sizes).length > 0)
      .map((curve) => [curve.location, { model_id: Number(curve.productId), canon: canonical(curve.sizes), sizes: curve.sizes }]),
  )

// Curvas guardadas en la orden, por destino
const savedProducts = (details) =>
  Object.fromEntries(
    details
      .filter((detail) => detail.model_type === MODEL_PRODUCT)
      .filter((detail) => withQuantity(detail.production_order_detail_quantities).length > 0)
      .map((detail) => [
        detail.destination,
        {
          model_id: Number(detail.model_id),
          canon: canonical(detail.production_order_detail_quantities),
          sizeIds: withQuantity(detail.production_order_detail_quantities).map((size) => Number(size.size_id)),
        },
      ]),
  )

// Una pieza o un rollo en 0 viaja en 0 (el servidor dice en su fila que falta la cantidad); quitarlos es con el botón de eliminar
const quantities = (items, key, quantity) =>
  Object.fromEntries(items.map((item) => [key(item), number(quantity(item))]))

/** Elementos de production_order_details que cambiaron y los que se quitaron (removed_details) */
export const detailElements = ({ curves, rows, pieces, rolls, order, fabricId, fabricChanged }) => {
  const saved = order?.production_order_details ?? []
  const details = []
  const removed = []

  const current = currentProducts(curves)
  const stored = savedProducts(saved)

  for (const destination of new Set([...Object.keys(current), ...Object.keys(stored)])) {
    const now = current[destination]
    const before = stored[destination]

    if (now && (!before || now.canon !== before.canon || now.model_id !== before.model_id)) {
      details.push({
        destination,
        model_id: now.model_id,
        model_type: MODEL_PRODUCT,
        sizes: Object.values(now.sizes)
          // Una talla guardada que quedó en 0 viaja en 0: si no llega, el backend da por hecho que conserva sus unidades
          .filter((size) => number(size.quantity) !== 0 || before?.sizeIds.includes(Number(size.size_id)))
          .map((size) => ({ id: size.id, size_id: size.size_id, quantity: number(size.quantity) })),
      })
    } else if (!now && before) {
      removed.push({ model_type: MODEL_PRODUCT, model_id: before.model_id, destination })
    }
  }

  // La tela va completa (todas sus filas) si cambió alguna cantidad o la tela misma
  const fabricNow = canonical((rows ?? []).flatMap((row) => Object.values(row.sizes ?? {})))
  const fabricBefore = canonical(
    saved.filter((detail) => detail.model_type === MODEL_SUPPLY).flatMap((detail) => detail.production_order_detail_quantities ?? []),
  )

  if (fabricNow !== fabricBefore || fabricChanged) {
    details.push({
      model_id: fabricId,
      model_type: MODEL_SUPPLY,
      destination: null,
      rows: (rows ?? [])
        .filter((row) => Object.values(row.sizes).some((size) => size.quantity > 0))
        .map((row) => ({
          id: row.id,
          sizes: Object.values(row.sizes)
            .filter((size) => size.quantity > 0)
            .map((size) => ({ id: size.id, size_id: size.size_id, quantity: size.quantity })),
        })),
    })
  }

  const compare = (type, now, before) => {
    for (const id of new Set([...Object.keys(now), ...Object.keys(before)])) {
      if (now[id] === undefined) {
        removed.push({ model_type: type, model_id: Number(id) })
      } else if (now[id] !== before[id]) {
        details.push({ model_id: Number(id), model_type: type, destination: null, settings: { quantity: now[id] } })
      }
    }
  }

  compare(
    MODEL_PIECE,
    quantities(pieces ?? [], (item) => item.piece, (item) => item.quantity),
    quantities(order?.pieces ?? [], (item) => item.model_id, (item) => item.settings?.quantity),
  )
  compare(
    MODEL_SUPPLY,
    quantities(rolls ?? [], (item) => item.id, (item) => item.utilized),
    quantities(order?.rolls ?? [], (item) => item.model_id, (item) => item.settings?.quantity),
  )

  return { details, removed }
}

const lines = (settings) => sorted(traceLines(settings).map((item) => `${number(item.large)}|${number(item.quantity)}`))

const sameNumber = (a, b) => number(a) === number(b)

/**
 * Cuerpo parcial para editar la orden. `general` es el estado del formulario (con `cut`); `order` la orden guardada.
 * Devuelve { payload, isEmpty }. La ficha técnica no se manda (no se cambia al editar).
 */
export const productionOrderChanges = ({ general, order, curves, rows, lengths, pieces, rolls, reassignedOrigins = null }) => {
  // Lo guardado con los mismos valores por defecto con que se carga el formulario
  const saved = {
    cut: order.cut ?? '',
    observation: order.observation ?? '',
    status: order.status || 'Pendiente',
    production_place: order.production_place || 'BLESS',
    fabric_id: order.fabric?.model?.id ?? null,
    color_id: order.color?.[0]?.id ?? null,
  }
  const changes = {
    ...changedFields(Object.fromEntries(Object.keys(saved).map((key) => [key, general[key]])), saved),
    ...(sameNumber(general.efficiency, order.efficiency) ? {} : { efficiency: general.efficiency }),
    ...(sameNumber(general.width, order.width) ? {} : { width: general.width }),
    ...(Boolean(general.pocket_fabric) === Boolean(order.pocket_fabric) ? {} : { pocket_fabric: general.pocket_fabric }),
  }
  // El proveedor solo aplica a SATELITE (con BLESS el backend rechaza supplier_id y él mismo lo limpia)
  if (general.production_place === 'SATELITE' && String(general.supplier_id ?? '') !== String(order.supplier_id ?? '')) {
    changes.supplier_id = general.supplier_id
  }

  const settingsChanged = JSON.stringify(lines(lengths)) !== JSON.stringify(lines(order.settings))

  const { details, removed } = detailElements({
    curves,
    rows,
    pieces,
    rolls,
    order,
    fabricId: general.fabric_id,
    fabricChanged: 'fabric_id' in changes,
  })

  const payload = {
    ...changes,
    ...(settingsChanged ? { settings: lengths.map((item) => ({ large: item.large, quantity: item.quantity })) } : {}),
    ...(details.length ? { production_order_details: details } : {}),
    ...(removed.length ? { removed_details: removed } : {}),
  }
  // Archivo de trazos nuevo elegido en el celular (sin archivo nuevo se conserva el actual)
  if (general.trazos?.uri) payload.strokes_file = { file: general.trazos, ...STROKES_PHOTO }
  // Reasignación de curva (Reasignar Lote)
  if (reassignedOrigins) {
    payload.reasigned_curve = true
    payload.reassigned_origins = reassignedOrigins
  }

  return { payload, isEmpty: Object.keys(payload).length === 0 }
}

/** Posición de cada pieza y rollo en el production_order_details enviado (para mostrar los errores en su fila) */
export const sentPositionsOf = (details) => {
  const pieces = {}
  const rolls = {}
  details.forEach((detail, index) => {
    if (detail.model_type === MODEL_PIECE) pieces[detail.model_id] = index
    else if (detail.model_type === MODEL_SUPPLY && detail.settings) rolls[detail.model_id] = index
  })
  return { pieces, rolls }
}

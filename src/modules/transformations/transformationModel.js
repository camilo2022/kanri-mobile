import { DESTINATIONS, DESTINATION_LABELS, curveTotal, quantityForSize, sizesOf } from '../productionOrders/productionOrderModel'

/**
 * Reglas de las transformaciones de una orden, copiadas de kanri-frontend (Transformation.js, Create.js y
 * ProductionOrderController::update_origin_curve del backend). Son funciones puras, sin pantalla.
 *
 * Una transformación crea una orden nueva (destino) que toma curva de una o más órdenes de origen. El backend guarda
 * el vínculo en production_order_details con model_type = ProductionOrder y model_id = id del origen.
 */

// Clases de modelo tal como las manda el backend. Van con doble \ porque son textos JSON; con una sola \ JS las
// deforma (ver el informe): por eso aquí están escritas bien.
export const PRODUCTION_ORDER_MODEL = 'App\\Models\\ProductionOrder'
export const PRODUCT_MODEL = 'App\\Models\\Product'

/** Ids de las órdenes de origen de una orden (sin repetir), en el orden en que llegan */
export const originIdsOf = (order) => {
  const ids = []
  if (order?.model_type === PRODUCTION_ORDER_MODEL && order.model_id) ids.push(Number(order.model_id))
  const reassigned = order?.reassignments ?? []
  reassigned.forEach((item) => {
    if (item.model_type === PRODUCTION_ORDER_MODEL && item.model_id) ids.push(Number(item.model_id))
  })
  return [...new Set(ids)]
}

/** Detalle de curva de producto de una orden para un destino (o null) */
export const curveOf = (order, destination) =>
  (order?.production_order_details ?? []).find(
    (item) => item.model_type === PRODUCT_MODEL && item.destination === destination,
  ) ?? null

/**
 * Filas para comparar origen y destino por destino. Solo entran los destinos donde el origen o el destino tienen
 * curva. Las tallas salen del destino (o del origen si el destino no tiene tallas cargadas).
 */
export const transformationRows = (origin, destination) => {
  const sizes = sizesOf(destination).length ? sizesOf(destination) : sizesOf(origin)
  return DESTINATIONS.map((code) => {
    const originCurve = curveOf(origin, code)
    const destinationCurve = curveOf(destination, code)
    if (!originCurve && !destinationCurve) return null
    return {
      destination: code,
      label: DESTINATION_LABELS[code],
      originTotal: curveTotal(originCurve),
      destinationTotal: curveTotal(destinationCurve),
      sizes: sizes.map((size) => ({
        id: size.id,
        name: size.name,
        origin: quantityForSize(originCurve, size.id),
        destination: quantityForSize(destinationCurve, size.id),
      })),
    }
  }).filter(Boolean)
}

// ---------------------------------------------------------------------------------------------------------------
// Etapa 1: nueva referencia y ficha de la transformación (formulario de origen y destino)
// ---------------------------------------------------------------------------------------------------------------

/**
 * Marca de una referencia por su prefijo, igual que findTrademarkByCode de la web: la marca se detecta sola al
 * escribir el código. Solo cuenta si una única marca encaja; si encajan varias o ninguna, devuelve null.
 */
export const trademarkOfReference = (reference, trademarks = []) => {
  if (!reference) return null
  const code = String(reference).toUpperCase()
  const matches = (trademarks ?? []).filter((trademark) =>
    (trademark.settings?.validations ?? []).some((validation) => {
      const match = String(validation.regex ?? '').match(/\/\^([A-Z0-9]+)\[0-9/)
      if (!match) return false
      const prefix = match[1]
      return prefix.startsWith(code) || code.startsWith(prefix)
    }),
  )
  return matches.length === 1 ? matches[0] : null
}

// Campos de la ficha nueva que la web copia de la ficha del producto al entrar (InformationTransformation)
export const SHEET_COPY_FIELDS = [
  'date', 'status', 'collection_id', 'subgroup_id', 'garment_type_id', 'wash_tone_id', 'color_id', 'back_type_id',
  'boot_type_id', 'yoke_type_id', 'waistband_type_id', 'measure_of_waistband', 'physical_sample', 'number_of_buttons',
  'pattern_maker_id', 'observation', 'description',
]

/** Valores iniciales del formulario a partir de la ficha del producto (vacío si no tiene ficha) */
export const initialHeaderOf = (sheet) => {
  const values = {}
  SHEET_COPY_FIELDS.forEach((field) => {
    values[field] = sheet?.[field] ?? null
  })
  values.physical_sample = !!sheet?.physical_sample
  return values
}

// ---------------------------------------------------------------------------------------------------------------
// Etapa 2: curva de la transformación y saldo del origen (cascada de la web: calculateCascadeStockForSize)
// ---------------------------------------------------------------------------------------------------------------

// Orden en que la web descuenta la curva del origen: primero Nacional, luego Medellín y al final Stara
export const CASCADE_ORDER = ['NACIONAL', 'MEDELLIN', 'STARA']

/**
 * Cantidad de curva del origen por destino y talla: { NACIONAL: { [sizeId]: n }, ... }.
 * Son las cantidades actuales de la orden de origen (ya descontadas de lo que se reasignó antes).
 */
export const originStockOf = (origin, sizes = []) =>
  Object.fromEntries(
    DESTINATIONS.map((code) => {
      const detail = curveOf(origin, code)
      return [code, Object.fromEntries(sizes.map((size) => [size.id, Number(quantityForSize(detail, size.id) ?? 0)]))]
    }),
  )

/**
 * Lo que queda en el origen por destino para una talla después de quitar la demanda de la transformación. La demanda
 * total de la talla se cubre con el origen en el orden de CASCADE_ORDER: lo que no alcanza no se descuenta de nadie
 * (igual que la web, que deja en 0 el destino que se agota).
 */
export const cascadeBalances = (stock, demand, sizeId) => {
  let pending = DESTINATIONS.reduce((total, code) => total + Number(demand?.[code]?.[sizeId] ?? 0), 0)
  const balances = {}
  CASCADE_ORDER.forEach((code) => {
    const available = Number(stock?.[code]?.[sizeId] ?? 0)
    if (pending > 0) {
      if (available >= pending) {
        balances[code] = available - pending
        pending = 0
      } else {
        balances[code] = 0
        pending -= available
      }
    } else {
      balances[code] = available
    }
  })
  return balances
}

/** Solo dígitos para cantidades (la web no deja escribir e, +, -, punto ni coma) */
export const onlyDigits = (text) => String(text ?? '').replace(/\D/g, '')

/** Curva vacía de un destino: { [sizeId]: 0 } para cada talla */
export const emptyCurve = (sizes = []) => Object.fromEntries(sizes.map((size) => [size.id, 0]))

/**
 * Saldo del origen por talla: suma las filas de origen que el usuario marcó para reasignar (igual que availablePerSize
 * de la web). `fromOrigin` = { NACIONAL: bool, MEDELLIN: bool, STARA: bool }.
 */
export const poolPerSize = (stock, fromOrigin, sizes = []) =>
  Object.fromEntries(
    sizes.map((size) => [
      size.id,
      DESTINATIONS.reduce(
        (total, code) => total + (fromOrigin?.[code] ? Number(stock?.[code]?.[size.id] ?? 0) : 0),
        0,
      ),
    ]),
  )

/** Unidades pedidas por talla, sumando todos los destinos */
export const requestedPerSize = (curves, sizes = []) =>
  Object.fromEntries(
    sizes.map((size) => [size.id, DESTINATIONS.reduce((total, code) => total + Number(curves?.[code]?.[size.id] ?? 0), 0)]),
  )

/**
 * Lo que aún se puede repartir a un destino en una talla: saldo del origen menos lo pedido a los demás destinos.
 * Igual que la web (maxAllowed = maxAvailable - (asignado - celda actual)).
 */
export const maxForCell = (pool, curves, code, sizeId) => {
  const requested = DESTINATIONS.reduce((total, item) => total + Number(curves?.[item]?.[sizeId] ?? 0), 0)
  const current = Number(curves?.[code]?.[sizeId] ?? 0)
  return Math.max(0, Number(pool?.[sizeId] ?? 0) - (requested - current))
}

/** Total de una curva destino (suma de tallas) */
export const curveSum = (curve) => Object.values(curve ?? {}).reduce((total, value) => total + Number(value || 0), 0)

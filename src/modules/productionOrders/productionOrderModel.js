import { formatDateTime } from '../movements/movementModel'

/**
 * Reglas de Órdenes de Producción, copiadas de la web (kanri-frontend/src/views/pages/ProductionOrders.js,
 * productionOrder/List.js y ProductionOrderRow.js) para que los números salgan iguales en el celular. Son funciones
 * puras: no tocan la pantalla.
 */

// Tipos de modelo de los detalles de una orden, tal como los manda el backend (clases de Eloquent)
export const PRODUCT_MODEL = 'App\\Models\\Product'
export const SUPPLY_MODEL = 'App\\Models\\Supply'
export const PIECE_MODEL = 'App\\Models\\Piece'

// Destinos de la curva, en el mismo orden que la web
export const DESTINATIONS = ['NACIONAL', 'MEDELLIN', 'STARA']

export const DESTINATION_LABELS = {
  NACIONAL: 'Nacional',
  MEDELLIN: 'Medellín',
  STARA: 'Stara',
}

/** Color de la etiqueta de estado (igual que getStatusClass de la web) */
export const statusTone = (status) => {
  switch (status) {
    case 'Aprobado':
      return 'success'
    case 'Pendiente':
      return 'warning'
    case 'Cancelado':
      return 'danger'
    case 'En revision':
      return 'info'
    default:
      return 'gray'
  }
}

/** Referencia: el producto de la ficha y, si hay curva Stara, el producto de la ficha Stara (como la web) */
export const referenceOf = (order) => {
  const product = order?.technical_sheet?.product?.code ?? '-'
  const hasStara = (order?.production_order_details ?? []).some((item) => item.destination === 'STARA')
  const stara = order?.technical_sheet?.products?.[0]?.code
  return hasStara && stara ? `${product} | ${stara}` : product
}

/**
 * Cantidad de la orden, igual que la columna "Cantidad" de la web: suma las cantidades del primer detalle de tipo
 * Supply. La web no suma las curvas de producto; se replica tal cual (ver el informe).
 */
export const totalOf = (order) => {
  const supply = (order?.production_order_details ?? []).find((item) => item.model_type === SUPPLY_MODEL)
  return (supply?.production_order_detail_quantities ?? []).reduce((total, item) => total + Number(item.quantity ?? 0), 0)
}

/** Detalle de curva de producto para un destino (o null si la orden no tiene esa curva) */
export const curveDetail = (order, destination) =>
  (order?.production_order_details ?? []).find(
    (item) => item.model_type === PRODUCT_MODEL && item.destination === destination,
  ) ?? null

/** Tallas del producto de la ficha: en orden y con nombre (vienen de trademark.sizes, como en la web) */
export const sizesOf = (order) => order?.technical_sheet?.product?.trademark?.sizes ?? []

/** Cantidad de una talla dentro de una curva */
export const quantityForSize = (detail, sizeId) =>
  Number(
    (detail?.production_order_detail_quantities ?? []).find((item) => Number(item.size_id) === Number(sizeId))
      ?.quantity ?? 0,
  )

/** Total de una curva (suma de todas sus tallas) */
export const curveTotal = (detail) =>
  (detail?.production_order_detail_quantities ?? []).reduce((total, item) => total + Number(item.quantity ?? 0), 0)

/** Piezas de la orden con su cantidad (settings.quantity). Vienen de production_order_details porque ahí va el modelo */
export const piecesOf = (order) =>
  (order?.production_order_details ?? [])
    .filter((item) => item.model_type === PIECE_MODEL)
    .map((item) => ({
      id: item.id,
      name: item.model?.name ?? `Pieza ${item.model_id}`,
      quantity: Number(item.settings?.quantity ?? 0),
    }))

/** Rollos: detalles de tela con settings.quantity (lo que la web muestra en la tabla de rollos) */
export const rollsOf = (order) =>
  (order?.rolls ?? []).map((item) => ({
    id: item.id,
    name: item.model?.name ?? `Rollo ${item.model_id}`,
    quantity: Number(item.settings?.quantity ?? 0),
    // Metros que registró el primer proceso al finalizar (null = aún no)
    used: item.settings?.used ?? null,
  }))

/** Fecha y hora para mostrar (formato del módulo de movimientos) */
export const dateTimeOf = (value) => formatDateTime(value)

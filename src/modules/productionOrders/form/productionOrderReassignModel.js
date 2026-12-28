import { DESTINATIONS, MODEL_PRODUCT } from './productionOrderFormModel'

/**
 * Reasignación de curva dentro del formulario de la orden (kanri-frontend/src/components/ModalAddReassignmentCurve.js,
 * el botón "Reasignar Lote" de TableCurveSpecifications). La orden que se crea o edita recibe unidades por talla de
 * una o más órdenes de origen; al guardar la orden, el backend las descuenta (reassigned_origins). Son funciones puras.
 *
 * Forma interna, igual que la web: por cada orden de origen hay
 * - `curve`: su curva por destino ({ location, reference, product_id, sizes: { [talla]: { id, size_id, name, quantity } } });
 * - `destination`: lo que se pasa a la orden actual (mismo formato, con el producto elegido por destino);
 * - `rows`: qué destinos del origen cuentan como stock disponible ({ NACIONAL, MEDELLIN, STARA }).
 */
const same = (a, b) => String(a) === String(b)

/** Los tres destinos marcados (valor por defecto de la web) */
export const allRows = () => Object.fromEntries(DESTINATIONS.map((location) => [location, true]))

const emptySizeCells = (sizes) =>
  Object.fromEntries(sizes.map((size) => [size.id, { id: null, size_id: size.id, name: size.name, quantity: 0 }]))

/**
 * Órdenes que pueden dar unidades (como la web): productos originales con ficha técnica, de la misma subcategoría y
 * del mismo grupo de marca que el producto de la orden. Cada opción lleva la curva de producto de esa orden y las tallas
 * de la marca de su producto. Se excluye la orden que se está editando (no puede darse unidades a sí misma).
 *
 * getReassignableOrders de la web: las órdenes que ya están en trazabilidad (`in_traceability`, ya empezaron a
 * producirse) y los lotes cancelados no se ofrecen, y el producto de `originId` (la orden de la que sale una transformación) entra siempre,
 * aunque no sea original ni de la misma subcategoría o grupo.
 */
export const originOptionsOf = (products = [], product, excludeId = null, originId = null) => {
  const options = new Map()
  const group = product?.trademark?.group?.[0]?.id
  products.forEach((item) => {
    if (!item.technical_sheet) return
    const isOrigin = originId !== null && (item.technical_sheet.production_orders ?? []).some((order) => same(order.id, originId))
    if (!isOrigin) {
      if (!item.original) return
      if (!same(item.subcategory_id, product?.subcategory_id)) return
      if (!same(item.trademark?.group?.[0]?.id, group)) return
    }
    ;(item.technical_sheet.production_orders ?? []).forEach((order) => {
      if (order.in_traceability || order.status === 'Cancelado') return
      if (excludeId !== null && same(order.id, excludeId)) return
      options.set(order.id, {
        label: `${item.code}-${order.cut}`,
        value: order.id,
        curveDetails: (order.production_order_details ?? []).filter((detail) => detail.model_type === MODEL_PRODUCT),
        sizes: item.trademark?.sizes ?? [],
      })
    })
  })
  return [...options.values()]
}

/** Curva del origen por destino (buildCurveData de la web); los destinos sin detalle quedan en cero */
export const curveOfOrigin = (reference) =>
  DESTINATIONS.map((location) => {
    const detail = reference.curveDetails.find((item) => item.destination === location)
    return {
      location,
      reference: detail?.model?.code ?? null,
      product_id: detail ? detail.model_id : null,
      sizes: Object.fromEntries(
        reference.sizes.map((size) => {
          const found = (detail?.production_order_detail_quantities ?? []).find((item) => Number(item.size_id) === Number(size.id))
          return [size.id, { id: found?.id ?? null, size_id: size.id, name: size.name, quantity: Number(found?.quantity ?? 0) }]
        }),
      ),
    }
  })

/** Reparto vacío hacia la orden actual (buildDestinationData de la web) */
export const emptyDestination = (reference) =>
  DESTINATIONS.map((location) => ({ location, reference: null, product_id: null, sizes: emptySizeCells(reference.sizes) }))

/** Reparto ya guardado (buildDestinationDataFromExisting de la web), para volver a abrir "Editar Reasignación" */
export const destinationFromSaved = (reference, saved) =>
  DESTINATIONS.map((location) => {
    const existing = (saved?.reassigned_details ?? []).find((row) => row.location === location)
    return {
      location,
      reference: existing?.reference ?? null,
      product_id: existing?.product_id ?? null,
      sizes: Object.fromEntries(
        reference.sizes.map((size) => {
          const found = existing?.sizes?.[size.id]
          return [size.id, { id: found?.id ?? null, size_id: size.id, name: size.name, quantity: Number(found?.quantity || 0) }]
        }),
      ),
    }
  })

/** Destinos marcados de un origen guardado (selected_rows → { NACIONAL: bool, … }) */
export const rowsFromSaved = (saved) =>
  saved?.selected_rows
    ? saved.selected_rows.reduce((acc, location) => ({ ...acc, [location]: true }), { NACIONAL: false, MEDELLIN: false, STARA: false })
    : allRows()

/** Suma de una talla en una lista de filas por destino */
const sumSize = (rows, sizeId) => rows.reduce((total, row) => total + Number(row.sizes?.[sizeId]?.quantity || 0), 0)

/** Total de unidades de una lista de filas por destino */
export const unitsOf = (rows) => rows.reduce((total, row) => total + Object.values(row.sizes ?? {}).reduce((sub, size) => sub + Number(size.quantity || 0), 0), 0)

/**
 * Límites por talla de un origen: stock = suma de sus destinos marcados; asignado = lo ya repartido; saldo = stock − asignado
 * (los tres números que muestran "DISPONIBLE PARA REASIGNAR" y el tope de cada casilla).
 */
export const limitsOf = (reference, curve, destination, rows) =>
  Object.fromEntries(
    reference.sizes.map((size) => {
      const stock = curve.reduce((total, row) => (rows[row.location] ? total + Number(row.sizes?.[size.id]?.quantity || 0) : total), 0)
      const assigned = sumSize(destination, size.id)
      return [size.id, { maxAvailable: stock, assigned, remaining: stock - assigned }]
    }),
  )

/**
 * Cambia una casilla del reparto. Como la web, un valor por encima de lo que queda de esa talla se ignora y la casilla
 * queda como estaba.
 */
export const setDestinationQuantity = (destination, limits, locationIndex, sizeId, text) => {
  const quantity = text === '' ? 0 : Number(text)
  const current = Number(destination[locationIndex]?.sizes?.[sizeId]?.quantity || 0)
  const others = (limits[sizeId]?.assigned || 0) - current
  const max = (limits[sizeId]?.maxAvailable || 0) - others
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > max) return destination
  return destination.map((row, index) =>
    index === locationIndex
      ? { ...row, sizes: { ...row.sizes, [sizeId]: { ...row.sizes[sizeId], quantity } } }
      : row,
  )
}

/**
 * Cómo queda el stock de cada destino del origen para una talla: lo pedido se descuenta en orden NACIONAL → MEDELLIN →
 * STARA (el mismo recorrido del backend). Solo informativo: es lo que la web muestra con la cifra tachada y la flecha.
 */
export const cascadeBalances = (sizeId, curve, destination) => {
  let pending = destination.reduce((total, row) => total + Number(row.sizes?.[sizeId]?.quantity || 0), 0)
  const balances = {}
  DESTINATIONS.forEach((location) => {
    const stock = Number(curve.find((row) => row.location === location)?.sizes?.[sizeId]?.quantity || 0)
    if (pending > 0) {
      if (stock >= pending) {
        balances[location] = stock - pending
        pending = 0
      } else {
        balances[location] = 0
        pending -= stock
      }
    } else {
      balances[location] = stock
    }
  })
  return balances
}

/**
 * Curva que recibe la orden actual (totalDestinationData de la web): una fila por destino que suma lo que dan todos los
 * orígenes elegidos; el producto del destino es el último elegido en cualquiera de ellos.
 */
export const totalDestinationOf = (selected, destinationById, sizes) => {
  const totals = DESTINATIONS.map((location) => ({
    location,
    product_id: null,
    sizes: Object.fromEntries(sizes.map((size) => [size.id, { id: null, size_id: size.id, name: size.name, quantity: 0 }])),
  }))
  selected.forEach((reference) => {
    ;(destinationById[reference.value] ?? []).forEach((row) => {
      const total = totals.find((item) => item.location === row.location)
      if (!total) return
      if (row.product_id) total.product_id = row.product_id
      sizes.forEach((size) => {
        total.sizes[size.id].quantity += Number(row.sizes?.[size.id]?.quantity || 0)
      })
    })
  })
  return totals
}

/**
 * Lo que se guarda al aceptar (originCurves de la web): por origen, su curva ya descontada, el reparto y los destinos
 * marcados (en orden NACIONAL → MEDELLIN → STARA, que es como el backend los recorre).
 */
export const originsToSave = ({ selected, curveById, destinationById, rowsById, sizes }) =>
  selected.map((reference) => {
    const reassigned = destinationById[reference.value] ?? []
    const rows = rowsById[reference.value] ?? allRows()
    return {
      production_order_id: reference.value,
      curve: (curveById[reference.value] ?? []).map((originRow) => {
        const row = reassigned.find((item) => item.location === originRow.location)
        return {
          ...originRow,
          sizes: Object.fromEntries(
            sizes.map((size) => {
              const original = Number(originRow.sizes?.[size.id]?.quantity || 0)
              const given = Number(row?.sizes?.[size.id]?.quantity || 0)
              return [size.id, { ...originRow.sizes?.[size.id], size_id: size.id, quantity: Math.max(0, original - given) }]
            }),
          ),
        }
      }),
      reassigned_details: reassigned,
      selected_rows: DESTINATIONS.filter((location) => rows[location]),
    }
  })

/** Curvas del formulario (formato de la pantalla) a partir de las filas por destino de la reasignación */
export const curvesFromTotals = (totals, sizes) =>
  totals.map((row) => ({
    location: row.location,
    productId: row.product_id,
    sizes: Object.fromEntries(
      sizes.map((size) => [size.id, { id: null, size_id: size.id, name: size.name, quantity: Number(row.sizes?.[size.id]?.quantity || 0) }]),
    ),
  }))

/** `reassigned_origins` tal como lo manda la web (solo los tres campos que lee el backend) */
export const reassignedOriginsPayload = (origins) =>
  (origins ?? []).map((item) => ({
    production_order_id: item.production_order_id,
    reassigned_details: item.reassigned_details,
    selected_rows: item.selected_rows,
  }))

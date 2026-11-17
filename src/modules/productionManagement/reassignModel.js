import {
  DESTINATIONS,
  PRODUCT_MODEL,
  PROCESS_MODEL,
  SUPPLY_MODEL,
  curveOf,
  orderDetailsOf,
} from './productionModel'

/**
 * Lógica de la reasignación de curvas (ModalAddReassignmentCurveProgramation.js de la web) sin interfaz. Una orden
 * de origen cede unidades por talla; la orden destino las recibe por destino y referencia. El backend descuenta de
 * las órdenes de origen (update_origin_curve) a partir de `reassigned_origins`.
 *
 * Forma interna: `grid[destino][talla] = unidades` para cada orden de origen; `rows[origen][destino]` marca los
 * destinos de la orden de origen que cuentan como disponibles (como `selectedRows` de la web).
 */
const sameId = (a, b) => String(a) === String(b)

/** Destinos marcados por defecto: todos (como la web). */
export const allRows = () => Object.fromEntries(DESTINATIONS.map((location) => [location, true]))

/** Sin producto asignado en ningún destino (como la web: "-"). */
export const emptyProducts = () => Object.fromEntries(DESTINATIONS.map((location) => [location, null]))

/**
 * Opciones de producto por destino, como la web: NACIONAL y MEDELLIN ofrecen la referencia de la ficha; STARA ofrece
 * la primera referencia "products" de la ficha (product_stara). Siempre incluye "-" para no asignar.
 */
export const productOptionsOf = (technicalSheet) => {
  const main = technicalSheet?.product ?? null
  const stara = technicalSheet?.products?.[0] ?? null
  const toOptions = (product) => [
    { label: '-', value: null },
    ...(product ? [{ label: product.code, value: product.id }] : []),
  ]
  return {
    NACIONAL: toOptions(main),
    MEDELLIN: toOptions(main),
    STARA: toOptions(stara),
  }
}

/**
 * Órdenes que pueden dar unidades (como la web): productos originales con ficha no pendiente; se excluye la orden
 * destino. Cada opción lleva la orden y las tallas de su marca, para leer su curva.
 */
export const originOptionsOf = (products = [], receiverId) => {
  const options = new Map()
  products
    .filter((product) => product.original && product.technical_sheet?.status !== 'Pendiente')
    .forEach((product) => {
      ;(product.technical_sheet?.production_orders ?? []).forEach((order) => {
        // in_traceability (ProductCollection): la orden ya empezó a producirse y no puede dar unidades
        if (order.in_traceability || sameId(order.id, receiverId) || options.has(order.id)) return
        options.set(order.id, {
          value: order.id,
          label: `${product.code}-${order.cut}`,
          order,
          sizes: product.trademark?.sizes ?? [],
        })
      })
    })
  return [...options.values()]
}

/** Cantidad por talla que la orden de origen puede dar: suma de su curva en los destinos marcados. */
export const availableOf = (option, rows, sizes) => {
  const curve = curveOf(option.order, option.sizes)
  return Object.fromEntries(
    sizes.map((size) => [
      size.id,
      curve.reduce((sum, row) => {
        if (!rows[row.destination]) return sum
        const found = row.sizes.find((item) => sameId(item.id, size.id))
        return sum + (found?.quantity ?? 0)
      }, 0),
    ]),
  )
}

/** Cuadrícula vacía de una orden de origen: todos los destinos y tallas en 0. */
export const emptyGrid = (sizes) =>
  Object.fromEntries(DESTINATIONS.map((location) => [location, Object.fromEntries(sizes.map((size) => [size.id, 0]))]))

/** Unidades ya asignadas a una talla, sumando los tres destinos. */
const assignedTo = (grid, sizeId) => DESTINATIONS.reduce((sum, location) => sum + (grid[location][sizeId] ?? 0), 0)

/** Saldo de la talla: lo disponible menos lo asignado en todos los destinos. */
export const remainingOf = (available, grid, sizeId) => (available[sizeId] ?? 0) - assignedTo(grid, sizeId)

/** Lo máximo que puede recibir una celda: el saldo menos lo que ya aportan las otras celdas de la talla. */
export const maxFor = (available, grid, location, sizeId) =>
  (available[sizeId] ?? 0) - (assignedTo(grid, sizeId) - (grid[location][sizeId] ?? 0))

/** Hay unidades asignadas en la cuadrícula. Como la web, entonces los destinos disponibles ya no se pueden cambiar. */
export const hasAssigned = (grid) => DESTINATIONS.some((location) => Object.values(grid[location] ?? {}).some((value) => value > 0))

/**
 * Stock de la orden de origen que quedaría en un destino para una talla (tabla de stock de la web, con la lectura del
 * backend): lo asignado se descuenta de los destinos marcados en orden NACIONAL → MEDELLIN → STARA; los no marcados
 * no cambian. `curve` es curveOf(orden de origen).
 */
export const cascadeBalances = (curve, rows, grid, sizeId) => {
  let pending = assignedTo(grid, sizeId)
  return Object.fromEntries(
    DESTINATIONS.map((location, index) => {
      const stock = curve[index]?.sizes.find((item) => sameId(item.id, sizeId))?.quantity ?? 0
      if (!rows[location] || pending <= 0) return [location, stock]
      const taken = Math.min(stock, pending)
      pending -= taken
      return [location, stock - taken]
    }),
  )
}

/** Cambia una celda. Como la web, un valor por encima del saldo se ignora y la celda queda como estaba. */
export const setQuantity = (grid, available, location, sizeId, text) => {
  const quantity = text === '' ? 0 : Number(text)
  if (!Number.isInteger(quantity) || quantity < 0) return grid
  if (quantity > maxFor(available, grid, location, sizeId)) return grid
  return { ...grid, [location]: { ...grid[location], [sizeId]: quantity } }
}

/** Al quitar el producto de un destino, sus cantidades en todas las órdenes de origen pasan a 0 (como la web). */
export const clearLocation = (grids, location) =>
  Object.fromEntries(
    Object.entries(grids).map(([id, grid]) => [
      id,
      { ...grid, [location]: Object.fromEntries(Object.keys(grid[location]).map((sizeId) => [sizeId, 0])) },
    ]),
  )

/**
 * `reassigned_origins` tal como lo manda la web: por cada orden de origen, sus destinos (con el producto del destino
 * y las cantidades por talla) y los destinos marcados como `selected_rows` en orden NACIONAL → MEDELLIN → STARA.
 */
export const reassignedOriginsOf = ({ selected, rowsByOrigin, grids, productsByLocation, sizes }) =>
  selected.map((option) => {
    const rows = rowsByOrigin[option.value]
    const grid = grids[option.value]
    return {
      production_order_id: option.value,
      reassigned_details: DESTINATIONS.map((location) => ({
        location,
        reference: null,
        product_id: productsByLocation[location] ?? null,
        sizes: Object.fromEntries(
          sizes.map((size) => [
            size.id,
            { id: null, size_id: size.id, name: size.name, quantity: grid[location][size.id] ?? 0 },
          ]),
        ),
      })),
      selected_rows: DESTINATIONS.filter((location) => rows[location]),
    }
  })

/**
 * Curva que recibe la orden destino (como la web): una fila por destino con referencia, sumando lo que dan todas las
 * órdenes de origen. Los destinos sin referencia no se envían.
 */
export const receiverCurveOf = ({ selected, grids, productsByLocation, sizes, order }) =>
  DESTINATIONS.filter((location) => productsByLocation[location] !== null && productsByLocation[location] !== undefined).map(
    (location) => {
      const modelId = productsByLocation[location]
      const existing = (order.production_order_details ?? []).find(
        (detail) => detail.model_id === modelId && detail.destination === location,
      )
      return {
        id: existing?.id ?? null,
        destination: location,
        model_id: modelId,
        model_type: PRODUCT_MODEL,
        sizes: sizes.map((size) => ({
          id: null,
          size_id: size.id,
          quantity: selected.reduce((sum, option) => sum + (grids[option.value][location][size.id] ?? 0), 0),
        })),
      }
    },
  )

/**
 * Detalles de la orden destino al guardar: el primer tela, las nuevas filas de curva, los procesos y el resto (igual
 * que el armado de la web). Sustituyen la curva anterior de la orden.
 */
export const reassignDetailsOf = (order, curve) => {
  const details = orderDetailsOf(order)
  const supply = details.find((detail) => detail.model_type === SUPPLY_MODEL)
  return [
    ...(supply ? [supply] : []),
    ...curve,
    ...details.filter((detail) => detail.model_type === PROCESS_MODEL),
    ...details.filter((detail) => ![SUPPLY_MODEL, PRODUCT_MODEL, PROCESS_MODEL].includes(detail.model_type)),
  ]
}

/** Unidades totales que recibe la orden destino (suma de sus filas de curva). */
export const unitsOf = (row) => row.sizes.reduce((sum, size) => sum + Number(size.quantity ?? 0), 0)

/**
 * Modelo y reglas del formulario de orden de producción (kanri-frontend/src/views/pages/technicalSheets/productionOrder/
 * Create.js, Edit.js y las tablas de la web). Son funciones puras: no tocan la pantalla.
 *
 * Cubre los datos generales, las curvas por destino, las agrupaciones de tela, los largos, las piezas y los rollos.
 * Sirve para crear (store) y para editar (update): al editar, las curvas, filas, largos, piezas y rollos salen de la
 * orden guardada (ver curvesFromOrder, rowsFromQuantities, piecesFromOrder y rollsFromOrder).
 */

// Tipos de modelo de los detalles, con las barras dobles de PHP en JavaScript (en una cadena simple, '\M' se pierde)
export const MODEL_PRODUCT = 'App\\Models\\Product'
export const MODEL_SUPPLY = 'App\\Models\\Supply'
export const MODEL_PIECE = 'App\\Models\\Piece'

// Tipo y subtipo de foto con que la web guarda el archivo de trazos
export const STROKES_PHOTO = { photo_type_id: 3, photo_subtype_id: 13 }

// Destinos de la curva, en el mismo orden que la web
export const DESTINATIONS = ['NACIONAL', 'MEDELLIN', 'STARA']
export const DESTINATION_LABELS = { NACIONAL: 'Nacional', MEDELLIN: 'Medellín', STARA: 'Stara' }

// Tope de filas de agrupación (la web deshabilita "Agregar Fila" al llegar a 4)
export const MAX_GROUPS = 4

// Por encima de esta cantidad (cm²) la web marca el excedente en rojo
export const MAX_CM2 = 15000

/**
 * Letra de lote a partir del número de órdenes que ya tiene la ficha: 0 → A, 25 → Z, 26 → AA (igual que la web).
 * La web toma el total de órdenes con papelera incluida; la pantalla hace lo mismo.
 */
export const cutFor = (index) => {
  let consecutive = ''
  let current = Number(index) || 0
  while (current >= 0) {
    consecutive = String.fromCharCode((current % 26) + 65) + consecutive
    current = Math.floor(current / 26) - 1
  }
  return consecutive
}

// Celdas de talla vacías: una por talla del producto, con el mismo formato que usa la web
const emptySizes = (sizes) =>
  sizes.reduce((acc, size) => {
    acc[size.id] = { id: null, size_id: size.id, name: size.name, quantity: 0 }
    return acc
  }, {})

/** Una curva por destino, sin producto elegido (como la web: productId null) */
export const emptyCurves = (sizes) =>
  DESTINATIONS.map((location) => ({ location, productId: null, sizes: emptySizes(sizes) }))

/** Una fila de agrupación de tela para empezar */
export const emptyRows = (sizes) => [{ id: 1, sizes: emptySizes(sizes) }]

/** Suma de las cantidades de una fila o de una curva */
export const sumSizes = (sizes) => Object.values(sizes ?? {}).reduce((total, size) => total + Number(size.quantity || 0), 0)

/** Suma de una talla dentro de una lista de filas o de curvas */
export const sizeTotal = (list, sizeId) =>
  (list ?? []).reduce((total, item) => total + Number(item.sizes?.[sizeId]?.quantity || 0), 0)

/** Cuánto hay de cada talla en las curvas por destino: sirve para bloquear las tallas que no tienen curva */
export const curveLimits = (curves, sizes) =>
  sizes.reduce((acc, size) => {
    acc[size.id] = sizeTotal(curves, size.id)
    return acc
  }, {})

/**
 * Largos por agrupación: una fila por cantidad distinta de la curva (igual que TableLengthCurveGroup de la web). Se
 * conserva el largo que ya se había escrito para esa cantidad.
 */
export const lengthGroupsOf = (rows, previous = []) => {
  const groups = {}
  rows.forEach((row) =>
    Object.values(row.sizes).forEach((size) => {
      if (!size.quantity) return
      groups[size.quantity] = [...(groups[size.quantity] ?? []), size.name]
    }),
  )
  return Object.entries(groups).map(([quantity, names]) => ({
    quantity: Number(quantity),
    sizes: names,
    large: previous.find((item) => item.quantity === Number(quantity))?.large ?? '',
  }))
}

/**
 * Indicadores de metros, promedio y cm² (igual que la web): metros = largo × cantidad; unidades = cantidad × tallas
 * del grupo; promedio = metros / unidades (3 decimales); cm² = ancho × promedio × 10000.
 */
export const kpisOf = (lengths, width, editing = false) => {
  const rawMeters = lengths.reduce((acc, item) => acc + (Number(item.large) || 0) * (Number(item.quantity) || 0), 0)
  const units = lengths.reduce((acc, item) => acc + (Number(item.quantity) || 0) * (item.sizes?.length || 0), 0)
  // Edit.js de la web redondea los metros a 3 decimales y muestra el cm² con 2 decimales (hacia abajo); Create.js no
  const meters = editing ? Math.round(rawMeters * 1000) / 1000 : rawMeters
  const average = units > 0 ? Number((meters / units).toFixed(3)) : 0
  const cm2 = editing
    ? (Math.floor((Number(width) || 0) * average * 10000 * 100) / 100).toFixed(2)
    : Math.round((Number(width) || 0) * average * 10000)
  return { meters, average, cm2, excess: Number(cm2) > MAX_CM2 }
}

/**
 * Compara lo producido en las agrupaciones con lo que pide la curva de producto, talla por talla.
 * Devuelve la diferencia (producido − esperado): negativa = faltan unidades, positiva = sobran.
 */
export const differenceBySize = (rows, curves, sizes) =>
  sizes.reduce((acc, size) => {
    acc[size.id] = sizeTotal(rows, size.id) - sizeTotal(curves, size.id)
    return acc
  }, {})

const toSizeLine = (size) => ({ id: size.id, size_id: size.size_id, quantity: size.quantity })

/**
 * Curvas de una orden guardada (el useEffect de Edit.js de la web): una por destino, con el id de cada cantidad para
 * que el backend la actualice. Un destino sin detalle queda sin producto (productId null).
 */
export const curvesFromOrder = (order, sizes) =>
  DESTINATIONS.map((location) => {
    const detail = (order?.production_order_details ?? []).find(
      (item) => item.model_type === MODEL_PRODUCT && item.destination === location,
    )
    const quantities = detail?.production_order_detail_quantities ?? []
    return {
      location,
      productId: detail ? detail.model_id : null,
      sizes: sizes.reduce((acc, size) => {
        const found = quantities.find((item) => Number(item.size_id) === Number(size.id))
        acc[size.id] = { id: found?.id ?? null, size_id: size.id, name: size.name, quantity: Number(found?.quantity ?? 0) }
        return acc
      }, {}),
    }
  })

/**
 * Detalle de tela de una orden. La web toma el primer detalle Supply; aquí se prefiere el de la tela de la orden, que
 * es el que tiene las cantidades por talla (los rollos también son Supply).
 */
export const fabricDetailOf = (order, fabricId) => {
  const supplies = (order?.production_order_details ?? []).filter((item) => item.model_type === MODEL_SUPPLY)
  return supplies.find((item) => Number(item.model_id) === Number(fabricId)) ?? supplies[0] ?? null
}

/**
 * Agrupaciones de tela a partir de las cantidades guardadas. El backend no guarda la fila: solo cada talla con su id.
 * Como Edit.js de la web, cada cantidad va a la primera fila que aún no tenga esa talla. Es una reconstrucción: si la
 * orden tenía filas con la misma talla repetida, puede quedar agrupada distinto (ver el informe).
 */
export const rowsFromQuantities = (quantities, sizes) => {
  const rows = []
  quantities.forEach((quantity) => {
    let row = rows.find((item) => item.sizes[quantity.size_id] === undefined)
    if (!row) {
      row = { id: rows.length + 1, sizes: {} }
      rows.push(row)
    }
    row.sizes[quantity.size_id] = { id: quantity.id, size_id: quantity.size_id, quantity: Number(quantity.quantity) }
  })
  rows.forEach((row) =>
    sizes.forEach((size) => {
      row.sizes[size.id] ??= { id: null, size_id: size.id, quantity: 0 }
      row.sizes[size.id].name = size.name
    }),
  )
  return rows
}

/** Largos guardados por cantidad, como texto: { [cantidad]: largo } (el mapa que usa la pantalla) */
export const largesFromSettings = (settings) =>
  Object.fromEntries((Array.isArray(settings) ? settings : []).map((item) => [item.quantity, String(item.large ?? '')]))

/** Piezas de una orden (order.pieces): cantidad como texto, igual que el campo de la tabla */
export const piecesFromOrder = (order) =>
  (order?.pieces ?? []).map((row, index) => ({
    id: index + 1,
    piece: row.model_id,
    quantity: String(row.settings?.quantity ?? ''),
  }))

/**
 * Rollos de una orden (order.rolls). `available` descuenta lo que usan OTRAS órdenes (como Edit.js), porque la orden
 * actual ya tiene su propia cantidad.
 */
export const rollsFromOrder = (order) =>
  (order?.rolls ?? []).map((row) => {
    const values = row.model?.settings?.values ?? {}
    const usedByOthers = (row.model?.production_order_details ?? [])
      .filter((item) => item.production_order_id !== order.id)
      .reduce((total, item) => total + Number(item.settings?.quantity ?? 0), 0)
    return {
      id: row.model_id,
      name: row.model?.name ?? '',
      description: row.model?.description ?? '',
      width: values.width ?? 0,
      meters: Number(values.meters ?? 0),
      available: Number(values.meters ?? 0) - usedByOthers,
      utilized: String(row.settings?.quantity ?? 0),
    }
  })

// Texto de un valor de rollo para mostrar (como renderCellValue de la web)
const displayValue = (value) => {
  if (value === null || value === undefined || value === '') return '-'
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'object' ? (item?.name ?? '-') : item)).join(', ')
  if (typeof value === 'object') return value.name ?? '-'
  return String(value)
}

/**
 * Rollo tal como aparece en el listado de rollos: campos del tipo ROLLO (las mismas columnas de la web) y lo usado y
 * disponible. Los metros salen de settings.values, igual que los valida el backend.
 */
export const rollViewOf = (supply, form = []) => {
  const values = supply.settings?.values ?? {}
  const meters = Number(supply.meters ?? values.meters ?? 0)
  const used = (supply.production_order_details ?? []).reduce(
    (total, item) => total + Number(item.settings?.quantity ?? 0),
    0,
  )
  const fields = form
    .filter((field) => field.type !== 'selectdinamic' || field.cardinality === 'single')
    .map((field) => ({ label: field.label ?? field.field, value: displayValue(supply[field.field] ?? values[field.field]) }))
  return {
    id: supply.id,
    name: supply.name ?? '',
    description: supply.description ?? '',
    width: values.width ?? 0,
    meters,
    used,
    available: meters - used,
    fields,
  }
}

/** ¿El rollo es de la tela elegida? (la web filtra por supply_id.id, en la página que ya trajo) */
export const rollBelongsTo = (supply, fabricId) => Number(supply.supply_id?.id) === Number(fabricId)

/** Piezas que la web manda: una fila por pieza con su cantidad (aunque no tenga pieza, el backend lo rechaza) */
export const piecesDetails = (pieces) =>
  pieces.map((item) => ({
    model_id: item.piece,
    model_type: MODEL_PIECE,
    destination: null,
    settings: { quantity: Number(item.quantity) },
  }))

/**
 * Rollos que la web manda: detalle Supply sin filas de talla. Si la cantidad nunca se escribió, va null (la web manda
 * NaN, que el JSON convierte en null y el backend responde "La cantidad del rollo es obligatoria").
 */
export const rollsDetails = (rolls) =>
  rolls.map((item) => ({
    model_id: item.id,
    model_type: MODEL_SUPPLY,
    destination: null,
    settings: { quantity: item.utilized === undefined ? null : Number(item.utilized) },
  }))

/** Curvas con producto: al crear se usa el producto de la ficha (como la web); al editar, el que tiene cada destino */
export const productDetailsOf = (curves, productId, editing) =>
  curves
    .filter((curve) => curve.productId !== null)
    .map((curve) => ({
      destination: curve.location,
      model_id: editing ? curve.productId : productId,
      model_type: MODEL_PRODUCT,
      sizes: Object.values(curve.sizes).filter((size) => size.quantity !== 0).map(toSizeLine),
    }))

/**
 * Posición de cada pieza y rollo dentro de production_order_details (el backend reporta los errores con ese índice):
 * 0 = tela, luego las curvas con producto, luego las piezas y al final los rollos.
 */
export const detailPositions = ({ curves, pieces, rolls }) => {
  const start = 1 + curves.filter((curve) => curve.productId !== null).length
  return {
    pieces: pieces.map((_, index) => start + index),
    rolls: rolls.map((_, index) => start + pieces.length + index),
  }
}

/**
 * Archivo de trazos: uno elegido en el celular va como archivo; el del lote A que se hereda al crear va como
 * strokes_file_id (el backend lo copia a la orden nueva, ProductionOrderController@store). Sin trazos, null.
 */
const strokesPayload = (trazos) => {
  if (!trazos) return null
  if (trazos.strokesFileId) return { strokes_file_id: trazos.strokesFileId }
  return { file: trazos, ...STROKES_PHOTO }
}

/**
 * Arma el cuerpo que espera el backend (ProductionOrderStoreRequest / ProductionOrderUpdateRequest), con las mismas
 * reglas que handleSubmit de la web:
 * - la tela va como detalle Supply con las filas de talla que tengan cantidad;
 * - cada curva con producto va como detalle Product (solo tallas con cantidad distinta de cero);
 * - las piezas y los rollos van como detalles después de las curvas (ver detailPositions);
 * - los largos van en `settings`;
 * - el archivo de trazos va en `strokes_file.file` (sin archivo nuevo, null: al editar se conserva el actual).
 *
 * Al crear, la curva Stara se guarda con el producto de la ficha (model_id = productId), como hace la web. Al editar,
 * cada curva se guarda con su producto (como Edit.js).
 */
export const buildPayload = ({
  technicalSheetId,
  productId,
  general,
  curves,
  rows,
  lengths,
  pieces = [],
  rolls = [],
  editing = false,
  reassignment = null,
}) => ({
  technical_sheet_id: technicalSheetId,
  efficiency: general.efficiency,
  cut: general.cut,
  fabric_id: general.fabric_id,
  color_id: general.color_id,
  width: general.width,
  pocket_fabric: general.pocket_fabric,
  observation: general.observation,
  status: general.status,
  production_place: general.production_place,
  supplier_id: general.production_place === 'SATELITE' ? general.supplier_id : '',
  // Reasignación de curva (Reasignar Lote): `reassignment.origins` ya viene con el formato reassigned_origins
  reasigned_curve: !!reassignment,
  reassigned_origins: reassignment?.origins ?? [],
  settings: lengths.map((item) => ({ large: item.large, quantity: item.quantity })),
  strokes_file: strokesPayload(general.trazos),
  production_order_details: [
    {
      model_id: general.fabric_id,
      model_type: MODEL_SUPPLY,
      destination: null,
      rows: rows
        .filter((row) => Object.values(row.sizes).some((size) => size.quantity > 0))
        .map((row) => ({
          id: row.id,
          sizes: Object.values(row.sizes).filter((size) => size.quantity > 0).map(toSizeLine),
        })),
    },
    ...productDetailsOf(curves, productId, editing),
    ...piecesDetails(pieces),
    ...rollsDetails(rolls),
  ],
})

/** Total de piezas (suma de cantidades, como el "Total cantidades" de la web) */
export const piecesTotal = (pieces) =>
  pieces.reduce((total, item) => {
    const quantity = parseFloat(item.quantity)
    return Number.isNaN(quantity) ? total : total + quantity
  }, 0)

/** Totales de los rollos: metros, disponibles y utilizados (los totales de la tabla de la web) */
export const rollTotals = (rolls) =>
  rolls.reduce(
    (acc, item) => ({
      meters: acc.meters + (Number.isNaN(parseFloat(item.meters)) ? 0 : parseFloat(item.meters)),
      available: acc.available + (Number.isNaN(parseFloat(item.available)) ? 0 : parseFloat(item.available)),
      utilized: acc.utilized + (Number.isNaN(parseFloat(item.utilized)) ? 0 : parseFloat(item.utilized)),
    }),
    { meters: 0, available: 0, utilized: 0 },
  )

/** Lee el texto pegado de Excel: pieza, tabulador y cantidad (sin cantidad, 1), igual que handlePasteChange de la web */
export const parsePasted = (text) =>
  text
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const columns = line.split('\t')
      return { piece: columns[0] || '', quantity: columns[1] || '1' }
    })

/** Pieza del catálogo que coincide con el nombre pegado (sin distinguir mayúsculas ni espacios, como la web) */
export const pieceByName = (catalog, name) =>
  catalog.find((option) => String(option.label).trim().toLowerCase() === String(name ?? '').trim().toLowerCase()) ??
  null

/**
 * Mezcla piezas nuevas con las que ya hay: si la pieza existe, cambia su cantidad; si no, agrega una fila (igual que
 * handleInsert de la web).
 */
export const mergePieces = (current, incoming) => {
  const next = current.map((item) => ({ ...item }))
  let nextId = Math.max(0, ...next.map((item) => item.id)) + 1
  incoming.forEach((row) => {
    const found = next.find((item) => item.piece === row.piece)
    if (found) {
      found.quantity = row.quantity
    } else {
      next.push({ id: nextId, piece: row.piece, quantity: row.quantity })
      nextId += 1
    }
  })
  return next
}

/** Errores de la curva de un destino (las claves llevan el modelo y el destino: production_order_details.App\Models\Product.NACIONAL.model_id) */
export const curveErrorsOf = (errors, location) =>
  Object.entries(errors ?? {})
    .filter(([key]) => key.includes(MODEL_PRODUCT) && key.includes(`.${location}.`))
    .flatMap(([, messages]) => messages)

/** Mensajes de un campo del 422, o null si no hay */
export const fieldErrorsOf = (errors, ...keys) => {
  const found = keys.map((key) => errors?.[key]).find((messages) => messages?.length)
  return found ?? null
}

/** Errores de una fila de pieza o rollo, según su posición en production_order_details */
export const rowErrorsOf = (errors, position) =>
  fieldErrorsOf(
    errors,
    `production_order_details.${position}.settings.quantity`,
    `production_order_details.${position}.model_id`,
  )

/** Todos los mensajes del 422, aplanados (para el aviso general del formulario) */
export const allErrorMessages = (errors) => Object.values(errors ?? {}).flat()

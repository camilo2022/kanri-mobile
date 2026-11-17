import { DESTINATIONS } from '../productionOrders/productionOrderModel'
import { buildPayload as buildSheetPayload, renamePhoto, PHOTO_SUBTYPE_ID, PHOTO_TYPE_ID } from '../technicalSheets/sheetModel'
import { PRODUCT_MODEL } from './transformationModel'

/**
 * Payloads de la transformación, copiados de kanri-frontend (transformations/Create.js handleSubmit y
 * ProductionOrderController/TransformationStoreRequest). Son funciones puras: no tocan la pantalla.
 *
 * Filas de la curva (como `data` de la web): una por destino (NACIONAL, MEDELLIN, STARA), con
 * `product_id` (null si el destino no está incluido) y `sizes` por id de talla.
 */

const numberOf = (value) => Number(value ?? 0)

/**
 * Filas de la curva nueva. `included` marca los destinos que tienen producto (la web solo manda los que tienen
 * product_id); `productCodes` es el código de producto de cada destino.
 */
export const destinationRowsOf = ({ curves, included, productCodes, sizes = [] }) =>
  DESTINATIONS.map((code) => ({
    location: code,
    product_id: included?.[code] ? (productCodes?.[code] ?? null) : null,
    sizes: Object.fromEntries(
      sizes.map((size) => [
        size.id,
        { id: null, size_id: size.id, name: size.name, quantity: numberOf(curves?.[code]?.[size.id]) },
      ]),
    ),
  }))

/**
 * `reassigned_origins` de la transformación (buildReassignedOrigins de la web): por cada orden de origen elegida en
 * "Reasignar Lote", los destinos de los que se descuenta (selected_rows) y, por destino, las tallas con unidades que
 * existen en la marca de la referencia nueva. Se quitan los destinos sin tallas y los orígenes sin nada que dar.
 * El backend (ProductionOrderCurveService::reassign) descuenta esas unidades del origen; la móvil ya no edita la orden
 * de origen por su cuenta.
 */
export const buildReassignedOrigins = (origins, sizes = []) => {
  const allowed = new Set(sizes.map((size) => String(size.id)))
  return (origins ?? [])
    .map((origin) => ({
      production_order_id: origin.production_order_id,
      selected_rows: origin.selected_rows,
      reassigned_details: (origin.reassigned_details ?? [])
        .map((row) => ({
          location: row.location,
          sizes: Object.values(row.sizes ?? {})
            .filter((size) => numberOf(size.quantity) > 0 && allowed.has(String(size.size_id)))
            .map((size) => ({ size_id: size.size_id, quantity: numberOf(size.quantity) })),
        }))
        .filter((row) => row.sizes.length > 0),
    }))
    .filter((origin) => origin.reassigned_details.length > 0)
}

/**
 * POST /technical_sheets/transformations/store. `sheet` = borrador de la ficha (form, details, dinamicValues,
 * staticValues, supplies, photoD, photoT). `stara` = { code, trademark_id } si el destino Stara está incluido.
 */
export const buildStorePayload = ({
  sheetId,
  sheet,
  productCode,
  trademarkId,
  subcategoryId,
  reassignedOrigins = [],
  rows,
  stara,
}) => {
  const photoOf = (photo, suffix) =>
    photo?.file
      ? { ...photo, file: renamePhoto(photo.file, productCode ?? '', suffix) }
      : photo

  const technicalSheet = buildSheetPayload({
    form: { ...sheet.form, product_id: undefined, date: String(sheet.form.date ?? '').slice(0, 10) || null },
    details: sheet.details,
    dinamicValues: sheet.dinamicValues,
    staticValues: sheet.staticValues,
    supplies: sheet.supplies,
    photoD: photoOf(sheet.photoD, 'D'),
    photoT: photoOf(sheet.photoT, 'T'),
  })

  return {
    technical_sheet_id: sheetId,
    product: { code: productCode, trademark_id: trademarkId, subcategory_id: subcategoryId },
    technical_sheet: technicalSheet,
    production_order: {
      cut: 'A',
      status: 'Pendiente',
      production_order_details: rows
        .filter((row) => row.product_id !== null)
        .map((row) => ({
          destination: row.location,
          model_type: PRODUCT_MODEL,
          sizes: Object.values(row.sizes)
            .filter((size) => size.quantity !== 0)
            .map((size) => ({ id: size.id, size_id: size.size_id, quantity: size.quantity })),
        }))
        .filter((item) => item.sizes.length > 0),
    },
    ...(stara ? { product_stara: { code: stara.code, trademark_id: stara.trademark_id, subcategory_id: subcategoryId } } : {}),
    reasigned_curve: reassignedOrigins.length > 0,
    reassigned_origins: reassignedOrigins,
  }
}

/** Foto de la ficha con el sufijo que exige el backend (sin archivo nuevo, se conserva la del producto) */
export const photoValue = (file) => ({ file, photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID })

/** Errores 422 que no tienen campo en pantalla (para listarlos al pie, sin perderlos) */
export const unshownErrors = (errors, shownKeys) =>
  Object.entries(errors ?? {})
    .filter(([key]) => !shownKeys.includes(key))
    .flatMap(([key, messages]) => (Array.isArray(messages) ? messages : [messages]).map((message) => `${message}`))

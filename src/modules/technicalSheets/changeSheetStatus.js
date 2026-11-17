import TechnicalSheetsService from '../../services/technicalSheets.service'
import { fetchSheetData } from './useTechnicalSheetData'
import { buildInitial } from './SheetEditor'
import { PHOTO_SUBTYPE_ID, PHOTO_TYPE_ID, buildPayload } from './sheetModel'

/**
 * Cambia el estado de la ficha técnica de un producto sin abrir ninguna pantalla: como la web, carga la ficha completa y
 * la guarda con el estado nuevo (el backend recibe siempre la ficha entera). Lanza el error del servidor si falla.
 */
export default async function changeSheetStatus(productId, status) {
  const data = await fetchSheetData(productId)
  if (!data.sheet) throw new Error('Este producto no tiene ficha técnica.')
  const init = buildInitial(data, productId)
  const payload = buildPayload({
    form: { ...init.form, status },
    details: init.details,
    dinamicValues: init.dinamicValues,
    staticValues: init.staticValues,
    supplies: init.supplies,
    photoD: { photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID },
    photoT: { photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID },
  })
  return TechnicalSheetsService.update(data.sheet.id, payload)
}

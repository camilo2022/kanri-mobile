import SheetSummary from '../../../../modules/technicalSheets/SheetSummary'
import { useRouteParams } from '../../../../navigation/params'

/**
 * Ficha técnica de un producto (/products/technical-sheet): resumen, cambio de estado y lista de procesos.
 * Crear, editar y editar un proceso están en subrutas de esta carpeta. El id del producto llega por memoria.
 */
const TechnicalSheetView = () => {
  const { id } = useRouteParams(['id'])
  return <SheetSummary productId={id} />
}

export default TechnicalSheetView

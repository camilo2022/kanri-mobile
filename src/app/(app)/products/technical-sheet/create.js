import SheetEditor from '../../../../modules/technicalSheets/SheetEditor'
import { useRouteParams } from '../../../../navigation/params'

// Crear la ficha técnica de un producto (/products/technical-sheet/create). El id del producto llega por memoria
const TechnicalSheetCreate = () => {
  const { id } = useRouteParams(['id'])
  return <SheetEditor productId={id} mode="create" />
}

export default TechnicalSheetCreate

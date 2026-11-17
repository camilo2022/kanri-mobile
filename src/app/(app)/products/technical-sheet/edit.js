import SheetEditor from '../../../../modules/technicalSheets/SheetEditor'
import { useRouteParams } from '../../../../navigation/params'

// Editar la ficha técnica completa (/products/technical-sheet/edit). El id del producto llega por memoria
const TechnicalSheetEdit = () => {
  const { id } = useRouteParams(['id'])
  return <SheetEditor productId={id} mode="edit" />
}

export default TechnicalSheetEdit

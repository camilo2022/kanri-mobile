import SheetEditor from '../../../../../modules/technicalSheets/SheetEditor'
import { useRouteParams } from '../../../../../navigation/params'

// Editar un proceso de la ficha (/products/technical-sheet/processes/edit). `id` = producto, `processId` = proceso
const TechnicalSheetProcess = () => {
  const { id, processId } = useRouteParams(['id', 'processId'])
  return <SheetEditor productId={id} mode="process" processId={processId} />
}

export default TechnicalSheetProcess

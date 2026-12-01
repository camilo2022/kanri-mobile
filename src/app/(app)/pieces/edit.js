import PiecesEdit from '../../../modules/pieces/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar pieza (/pieces/edit). El id llega por memoria (ver navigation/params.js)
const PiecesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <PiecesEdit id={id} />
}

export default PiecesEditScreen

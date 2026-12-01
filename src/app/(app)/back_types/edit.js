import BackTypesEdit from '../../../modules/backTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de trasero (/back_types/edit). El id llega por memoria (ver navigation/params.js)
const BackTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <BackTypesEdit id={id} />
}

export default BackTypesEditScreen

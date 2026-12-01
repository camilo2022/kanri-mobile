import StopTypesEdit from '../../../modules/stopTypes/Edit'
import { useRouteParams } from '../../../navigation/params'

// Editar tipo de parada (/stop_types/edit). El id llega por memoria (ver navigation/params.js)
const StopTypesEditScreen = () => {
  const { id } = useRouteParams(['id'])
  return <StopTypesEdit id={id} />
}

export default StopTypesEditScreen

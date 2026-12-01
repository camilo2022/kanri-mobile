import StopCreateForm from '../../../../modules/stopTypes/stops/Create'
import { useRouteParams } from '../../../../navigation/params'

// Crear parada del tipo indicado (/stop_types/children/create). `id` es el tipo y llega por memoria
const StopCreateScreen = () => {
  const { id } = useRouteParams(['id'])
  return <StopCreateForm stopTypeId={id} />
}

export default StopCreateScreen

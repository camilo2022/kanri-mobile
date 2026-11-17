import StopForm from '../../../../modules/stopTypes/StopForm'
import { useRouteParams } from '../../../../navigation/params'

// Crear parada del tipo indicado (/stop_types/children/create). `id` es el tipo y llega por memoria
const StopCreate = () => {
  const { id } = useRouteParams(['id'])
  return <StopForm stopTypeId={id} />
}

export default StopCreate

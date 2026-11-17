import StopForm from '../../../../modules/stopTypes/StopForm'
import { useRouteParams } from '../../../../navigation/params'

// Editar parada (/stop_types/children/edit). `id` es el tipo y `childId` la parada; llegan por memoria
const StopEdit = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <StopForm stopTypeId={id} stopId={childId} />
}

export default StopEdit

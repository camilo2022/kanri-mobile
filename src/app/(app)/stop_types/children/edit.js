import StopEditForm from '../../../../modules/stopTypes/stops/Edit'
import { useRouteParams } from '../../../../navigation/params'

// Editar parada (/stop_types/children/edit). `id` es el tipo y `childId` la parada; llegan por memoria
const StopEditScreen = () => {
  const { id, childId } = useRouteParams(['id', 'childId'])
  return <StopEditForm stopTypeId={id} stopId={childId} />
}

export default StopEditScreen

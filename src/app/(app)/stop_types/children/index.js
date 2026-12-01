import StopsList from '../../../../modules/stopTypes/stops/List'
import { useRouteParams } from '../../../../navigation/params'

// Paradas de un registro (/stop_types/children). `id` es el registro padre y llega por memoria (ver navigation/params.js)
const StopsListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <StopsList parentId={id} parentName={name} subtitle={`Tipo de Parada: ${name ?? `#${id}`}`} />
}

export default StopsListScreen

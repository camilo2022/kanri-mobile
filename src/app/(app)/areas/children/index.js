import PositionsList from '../../../../modules/areas/positions/List'
import { useRouteParams } from '../../../../navigation/params'

// Cargos de un registro (/areas/children). `id` es el registro padre y llega por memoria (ver navigation/params.js)
const PositionsListScreen = () => {
  const { id, name } = useRouteParams(['id'])
  return <PositionsList parentId={id} parentName={name} subtitle={`Área: ${name ?? `#${id}`}`} />
}

export default PositionsListScreen

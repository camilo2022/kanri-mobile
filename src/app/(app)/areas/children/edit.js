import PositionsEdit from '../../../../modules/areas/positions/Edit'
import { useRouteParams } from '../../../../navigation/params'

// `id` es el registro padre y `childId` el de cargos
const PositionsEditScreen = () => {
  const { id, childId, name } = useRouteParams(['id', 'childId'])
  return <PositionsEdit id={childId} parentId={id} parentLabel={`Área: ${name ?? `#${id}`}`} />
}

export default PositionsEditScreen

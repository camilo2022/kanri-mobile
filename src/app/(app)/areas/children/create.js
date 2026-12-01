import PositionsCreate from '../../../../modules/areas/positions/Create'
import { useRouteParams } from '../../../../navigation/params'

const PositionsCreateScreen = () => {
  const { id, name } = useRouteParams(['id'])
  // Muestra a qué registro pertenece
  return <PositionsCreate parentId={id} parentLabel={`Área: ${name ?? `#${id}`}`} />
}

export default PositionsCreateScreen
